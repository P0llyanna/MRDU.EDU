import { getRedisClient } from "./redis.ts"

export const CACHE_VERSION = "v1"
export const CYCLE_DURATION_SECONDS = 12 * 60 * 60 // 12 hours (43,200s)

export const CACHE_TTLS = {
  CYCLE_SECONDS: CYCLE_DURATION_SECONDS,
  ROLL_ALIAS: CYCLE_DURATION_SECONDS,
  STUDENT_DASHBOARD: CYCLE_DURATION_SECONDS,
  TASK_DETAILS: CYCLE_DURATION_SECONDS,
  STUDENT_ROSTER: CYCLE_DURATION_SECONDS,
  ACADEMIC_META: CYCLE_DURATION_SECONDS,
  TASK_ITEM: CYCLE_DURATION_SECONDS,
  TASK_SUBMISSIONS: CYCLE_DURATION_SECONDS,
  EPOCH: CYCLE_DURATION_SECONDS,
  PREWARM_STATUS: CYCLE_DURATION_SECONDS * 2,
  FAILURE_LOG: CYCLE_DURATION_SECONDS * 2,
} as const

export interface ActiveCacheCycle {
  cycleId: string
  startedAtMs: number
  expiresAtMs: number
}

export const cacheKeys = {
  activeCycle: () => `${CACHE_VERSION}:cycle:active`,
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
  // Reverse-index sets for targeted updates (no KEYS/SCAN needed)
  taskStudents: (taskId: string) => `${CACHE_VERSION}:idx:task-students:${taskId}`,
  taskDetailRolls: (taskId: string) => `${CACHE_VERSION}:idx:task-detail-rolls:${taskId}`,
  deptStudents: (deptId: string) => `${CACHE_VERSION}:idx:dept-students:${deptId}`,
  // Locks & recovery
  prewarmLock: () => `${CACHE_VERSION}:lock:prewarm`,
  fillLock: (key: string) => `${CACHE_VERSION}:lock:fill:${key}`,
  deptEpoch: (deptId: string) => `${CACHE_VERSION}:epoch:dept:${deptId}`,
  taskEpoch: (taskId: string) => `${CACHE_VERSION}:epoch:task:${taskId}`,
  globalEpoch: () => `${CACHE_VERSION}:epoch:global`,
  prewarmStatus: () => `${CACHE_VERSION}:prewarm:status`,
  invalidationFailures: () => `${CACHE_VERSION}:cache:update-failures`,
}

/**
 * Computes remaining seconds until the active 12-hour cycle boundary.
 * Never restarts the 12-hour cycle on targeted updates or cache misses.
 */
export function getRemainingCycleTtlSeconds(cycle: ActiveCacheCycle | null): number {
  if (!cycle || !cycle.expiresAtMs) return CYCLE_DURATION_SECONDS
  const remaining = Math.floor((cycle.expiresAtMs - Date.now()) / 1000)
  return Math.max(1, Math.min(remaining, CYCLE_DURATION_SECONDS))
}

/**
 * Reads the active 12-hour cycle metadata, or initializes a new 12-hour cycle if none exists.
 */
export async function getOrInitActiveCycle(): Promise<ActiveCacheCycle> {
  const now = Date.now()
  const fallback: ActiveCacheCycle = {
    cycleId: `cycle-${now}-${crypto.randomUUID().slice(0, 8)}`,
    startedAtMs: now,
    expiresAtMs: now + CYCLE_DURATION_SECONDS * 1000,
  }

  const redis = getRedisClient()
  if (!redis) return fallback

  try {
    const existing = await redis.get<ActiveCacheCycle>(cacheKeys.activeCycle())
    if (existing && existing.cycleId && existing.expiresAtMs > now + 1000) {
      return existing
    }
    await redis.set(cacheKeys.activeCycle(), fallback, { ex: CYCLE_DURATION_SECONDS })
    return fallback
  } catch {
    return fallback
  }
}

/**
 * Starts a fresh 12-hour cycle (used by scheduled/manual prewarm at cycle boundary).
 */
export async function startNewCacheCycle(): Promise<ActiveCacheCycle> {
  const now = Date.now()
  const cycle: ActiveCacheCycle = {
    cycleId: `cycle-${now}-${crypto.randomUUID().slice(0, 8)}`,
    startedAtMs: now,
    expiresAtMs: now + CYCLE_DURATION_SECONDS * 1000,
  }
  const redis = getRedisClient()
  if (redis) {
    try {
      await redis.set(cacheKeys.activeCycle(), cycle, { ex: CYCLE_DURATION_SECONDS })
    } catch {
      // Fall back to in-memory cycle object
    }
  }
  return cycle
}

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

export async function cacheSet<T>(
  key: string,
  value: T,
  ttlSeconds?: number
): Promise<boolean> {
  const redis = getRedisClient()
  if (!redis) return false
  try {
    let ttl = ttlSeconds
    if (ttl === undefined) {
      const cycle = await getOrInitActiveCycle()
      ttl = getRemainingCycleTtlSeconds(cycle)
    }
    await redis.set(key, value, { ex: Math.max(1, ttl) })
    return true
  } catch {
    return false
  }
}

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

export async function cacheSetAdd(
  setKey: string,
  members: string[],
  ttlSeconds: number
): Promise<void> {
  const redis = getRedisClient()
  if (!redis || members.length === 0) return
  try {
    const pipe = redis.pipeline()
    pipe.sadd(setKey, ...(members as [string, ...string[]]))
    pipe.expire(setKey, Math.max(1, ttlSeconds))
    await pipe.exec()
  } catch {
    // Best-effort reverse index
  }
}

export async function cacheSetMembers(setKey: string): Promise<string[]> {
  const redis = getRedisClient()
  if (!redis) return []
  try {
    const members = await redis.smembers(setKey)
    return Array.isArray(members) ? members.map(String) : []
  } catch {
    return []
  }
}

export async function acquireLock(
  lockKey: string,
  ttlSeconds = 5
): Promise<string | null> {
  const redis = getRedisClient()
  if (!redis) return null
  const token = crypto.randomUUID()
  try {
    const res = await redis.set(lockKey, token, { nx: true, ex: ttlSeconds })
    return res === "OK" ? token : null
  } catch {
    return null
  }
}

export async function releaseLock(lockKey: string, token: string | null): Promise<void> {
  const redis = getRedisClient()
  if (!redis || !token) return
  try {
    const current = await redis.get<string>(lockKey)
    if (current === token) {
      await redis.del(lockKey)
    }
  } catch {
    // Lock has short TTL as safety net
  }
}

export interface CacheFailureRecord {
  operation: string
  target: string
  reason: string
  failedAt: string
}

export async function recordCacheFailure(
  operation: string,
  target: string,
  reason: string
): Promise<void> {
  const redis = getRedisClient()
  if (!redis) return
  try {
    const entry: CacheFailureRecord = {
      operation,
      target,
      reason,
      failedAt: new Date().toISOString(),
    }
    const pipe = redis.pipeline()
    pipe.lpush(cacheKeys.invalidationFailures(), JSON.stringify(entry))
    pipe.ltrim(cacheKeys.invalidationFailures(), 0, 199)
    pipe.expire(cacheKeys.invalidationFailures(), CACHE_TTLS.FAILURE_LOG)
    await pipe.exec()
  } catch {
    // Best-effort failure log
  }
}

export async function getCacheFailures(limit = 50): Promise<CacheFailureRecord[]> {
  const redis = getRedisClient()
  if (!redis) return []
  try {
    const raw = await redis.lrange<string>(cacheKeys.invalidationFailures(), 0, limit - 1)
    return (raw || []).map((item) => {
      try {
        return typeof item === "string" ? JSON.parse(item) : (item as unknown as CacheFailureRecord)
      } catch {
        return { operation: "unknown", target: String(item), reason: "unparseable", failedAt: "" }
      }
    })
  } catch {
    return []
  }
}

/**
 * Fallback invalidation helper (used when targeted update fails or during full resets).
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
      await recordCacheFailure("invalidate", [...keys, ...epochs].join(","), msg)
      return { ok: false }
    }
  }
}
