import { Redis } from "npm:@upstash/redis@1.34.3"

let redisClient: Redis | null = null
let initError: string | null = null

/**
 * Returns a singleton Upstash Redis client initialized from Supabase Edge Function secrets.
 * Never exposes or logs credentials. Returns null if secrets are missing or initialization fails.
 */
export function getRedisClient(): Redis | null {
  if (redisClient) return redisClient
  if (initError) return null

  const url = Deno.env.get("UPSTASH_REDIS_REST_URL")?.trim()
  const token = Deno.env.get("UPSTASH_REDIS_REST_TOKEN")?.trim()

  if (!url || !token) {
    initError = "Upstash Redis secrets are not configured in Edge Function environment."
    return null
  }

  try {
    redisClient = new Redis({
      url,
      token,
      retry: {
        retries: 2,
        backoff: (retryCount: number) => Math.min(50 * Math.pow(2, retryCount), 300),
      },
    })
    return redisClient
  } catch (err) {
    initError = err instanceof Error ? err.message : "Failed to initialize Redis client."
    return null
  }
}

export function isRedisConfigured(): boolean {
  return Boolean(
    Deno.env.get("UPSTASH_REDIS_REST_URL")?.trim() &&
      Deno.env.get("UPSTASH_REDIS_REST_TOKEN")?.trim()
  )
}

export interface RedisConnectivityResult {
  ok: boolean
  configured: boolean
  ping?: string
  writeOk?: boolean
  readMatch?: boolean
  deleteOk?: boolean
  latencyMs?: number
  error?: string
}

/**
 * Executes a safe connectivity test: PING, SET temporary key, GET, and DEL.
 * Never logs or returns credentials.
 */
export async function verifyRedisConnection(): Promise<RedisConnectivityResult> {
  const configured = isRedisConfigured()
  if (!configured) {
    return {
      ok: false,
      configured: false,
      error: "UPSTASH_REDIS_REST_URL or UPSTASH_REDIS_REST_TOKEN is missing.",
    }
  }

  const client = getRedisClient()
  if (!client) {
    return {
      ok: false,
      configured: true,
      error: initError || "Redis client initialization failed.",
    }
  }

  const testKey = `v1:health:verify:${crypto.randomUUID()}`
  const testValue = { ok: true, ts: Date.now() }
  const startedAt = performance.now()

  try {
    const ping = await client.ping()
    await client.set(testKey, testValue, { ex: 30 })
    const readBack = await client.get<{ ok: boolean; ts: number }>(testKey)
    const deleted = await client.del(testKey)
    const latencyMs = Math.round(performance.now() - startedAt)

    const readMatch = Boolean(readBack && readBack.ok === true && readBack.ts === testValue.ts)
    const writeOk = true
    const deleteOk = deleted >= 1

    return {
      ok: ping === "PONG" && writeOk && readMatch && deleteOk,
      configured: true,
      ping,
      writeOk,
      readMatch,
      deleteOk,
      latencyMs,
    }
  } catch (err) {
    return {
      ok: false,
      configured: true,
      latencyMs: Math.round(performance.now() - startedAt),
      error: err instanceof Error ? err.message : "Redis connectivity test failed.",
    }
  }
}
