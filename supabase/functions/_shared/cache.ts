import { getRedisClient } from "./redis.ts"

export const CACHE_VERSION = "v1"

export const CACHE_TTLS = {
  ROLL_ALIAS: 3600, // 1 hour: roll -> canonical roll & dept mapping
  STUDENT_DASHBOARD: 120, // 2 minutes: student dashboard (also event-invalidated)
  TASK_DETAILS: 90, // 90 seconds: task details + class stats (also event-invalidated)
  STUDENT_ROSTER: 600, // 10 minutes: department/year/class student lists
  ACADEMIC_META: 1800, // 30 minutes: subjects, classes, departments
  TASK_ITEM: 180, // 3 minutes: single task row
  TASK_SUBMISSIONS: 90, // 90 seconds: submissions for a task
  EPOCH: 86400, // 24 hours: invalidation epoch counters
  PREWARM_STATUS: 86400, // 24 hours: last prewarm report
} as const

export const cacheKeys = {
  rollAlias: (rawRoll: string) =>
    `${CACHE_VERSION}:student:roll-alias:${rawRoll.trim().toUpperCase()}`,
  studentDashboard: (canonicalRoll: string) =>
    `${CACHE_VERSION}:student:dashboard:${canonicalRoll.trim().toUpperCase()}`,
  studentTaskDetails: (taskId: string, canonicalRoll?: string | null) =>
    `${CACHE_VERSION}:student:task-details:${taskId}:${
      canonicalRoll ? canonicalRoll.trim().toUpperCase() : "ANON"
    }`,
  studentsByDept: (deptId: string) =>
    `${CACHE_VERSION}:students:dept:${deptId}`,
  studentsByDeptYear: (deptId: string, yearId: string) =>
    `${CACHE_VERSION}:students:dept-year:${deptId}:${yearId}`,
  studentsForClass: (deptId: string, classId: string) =>
    `${CACHE_VERSION}:students:class:${deptId}:${classId}`,
  subjectsByDept: (deptId?: string | null) =>
    `${CACHE_VERSION}:academic:subjects:${deptId || "all"}`,
  classesByDeptYear: (deptId: string, yearId: string) =>
    `${CACHE_VERSION}:academic:classes:${deptId}:${yearId}`,
  taskById: (taskId: string) => `${CACHE_VERSION}:task:by-id:${taskId}`,
  taskSubmissions: (taskId: string) =>
    `${CACHE_VERSION}:task:submissions:${taskId}`,
  deptEpoch: (deptId: string) => `${CACHE_VERSION}:epoch:dept:${deptId}`,
  taskEpoch: (taskId: string) => `${CACHE_VERSION}:epoch:task:${taskId}`,
  globalEpoch: () => `${CACHE_VERSION}:epoch:global`,
  prewarmStatus: () => `${CACHE_VERSION}:prewarm:status`,
  invalidationFailures: () => `${CACHE_VERSION}:cache:invalidation-failures`,
}

/**
 * Safely reads JSON from Redis. Never throws; returns null on miss or Redis outage.
 */
export async function cacheGet<T>(key: string): Promise<T | null> {
  const redis = getRedisClient()
  if (!redis) return null
  try {
    const val = await redis.get<T>(key)
    return val ?? null
  } catch {
    return null
  }
}

/**
 * Safely reads multiple keys in one HTTP round-trip via MGET.
 */
export async function cacheMGet<T extends unknown[]>(
  ...keys: string[]
): Promise<(T[number] | null)[]> {
  const redis = getRedisClient()
  if (!redis || keys.length === 0) return keys.map(() => null)
  try {
    const results = await redis.mget<T>(...keys)
    return results.map((r) => (r ?? null) as T[number] | null)
  } catch {
    return keys.map(() => null)
  }
}

/**
 * Safely writes JSON to Redis with TTL. Never throws.
 */
export async function cacheSet<T>(
  key: string,
  value: T,
  ttlSeconds: number
): Promise<boolean> {
  const redis = getRedisClient()
  if (!redis) return false
  try {
    await redis.set(key, value, { ex: ttlSeconds })
    return true
  } catch {
    return false
  }
}

/**
 * Safely deletes one or more keys from Redis. Never throws.
 */
export async function cacheDel(...keys: string[]): Promise<boolean> {
  const redis = getRedisClient()
  if (!redis || keys.length === 0) return false
  try {
    await redis.del(...keys)
    return true
  } catch {
    return false
  }
}

/**
 * Atomically increments an epoch key and refreshes its TTL.
 * Used for O(1) invalidation of scoped student/task caches without KEYS/SCAN.
 */
export async function bumpEpoch(epochKey: string): Promise<number | null> {
  const redis = getRedisClient()
  if (!redis) return null
  try {
    const pipeline = redis.pipeline()
    pipeline.incr(epochKey)
    pipeline.expire(epochKey, CACHE_TTLS.EPOCH)
    const res = await pipeline.exec<[number, number]>()
    return typeof res?.[0] === "number" ? res[0] : null
  } catch {
    return null
  }
}

/**
 * Records a failed invalidation for observability and retryable recovery.
 */
async function recordInvalidationFailure(
  target: string,
  reason: string
): Promise<void> {
  const redis = getRedisClient()
  if (!redis) return
  try {
    const entry = JSON.stringify({
      target,
      reason,
      failedAt: new Date().toISOString(),
    })
    const pipeline = redis.pipeline()
    pipeline.lpush(cacheKeys.invalidationFailures(), entry)
    pipeline.ltrim(cacheKeys.invalidationFailures(), 0, 99)
    pipeline.expire(cacheKeys.invalidationFailures(), 3600)
    await pipeline.exec()
  } catch {
    // Best-effort failure logging; never block caller
  }
}

/**
 * Invalidates specific keys and/or bumps epoch keys with 1 automatic retry.
 */
export async function invalidateCache(options: {
  keys?: string[]
  epochs?: string[]
}): Promise<{ ok: boolean }> {
  const redis = getRedisClient()
  if (!redis) return { ok: false }

  const keys = (options.keys || []).filter(Boolean)
  const epochs = (options.epochs || []).filter(Boolean)
  if (keys.length === 0 && epochs.length === 0) return { ok: true }

  const runOnce = async () => {
    const pipeline = redis.pipeline()
    if (keys.length > 0) {
      pipeline.del(...keys)
    }
    for (const ep of epochs) {
      pipeline.incr(ep)
      pipeline.expire(ep, CACHE_TTLS.EPOCH)
    }
    await pipeline.exec()
  }

  try {
    await runOnce()
    return { ok: true }
  } catch (firstErr) {
    // One retry for transient network errors
    try {
      await runOnce()
      return { ok: true }
    } catch (secondErr) {
      const msg =
        secondErr instanceof Error
          ? secondErr.message
          : firstErr instanceof Error
            ? firstErr.message
            : "Unknown invalidation error"
      await recordInvalidationFailure(
        [...keys, ...epochs].join(","),
        msg
      )
      return { ok: false }
    }
  }
}
