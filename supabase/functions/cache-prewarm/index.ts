import "jsr:@supabase/functions-js/edge-runtime.d.ts"
import { createClient } from "jsr:@supabase/supabase-js@2"
import { verifyRedisConnection } from "../_shared/redis.ts"
import { cacheGet, cacheKeys, getCacheFailures } from "../_shared/cache.ts"
import { prewarmStudentCaches } from "../_shared/prewarm.ts"

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
}

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  })
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders })

  const supabaseUrl = Deno.env.get("SUPABASE_URL")
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")
  if (!supabaseUrl || !serviceRoleKey) {
    return json({ success: false, error: "Server misconfiguration." }, 500)
  }

  const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  })

  // Strict Admin / Service-Role / Cron-Secret Authorization
  const cronSecretHeader = req.headers.get("x-prewarm-secret")?.trim()
  const expectedCronSecret = Deno.env.get("PREWARM_CRON_SECRET")?.trim()
  let isAuthorized = Boolean(
    expectedCronSecret && cronSecretHeader && cronSecretHeader === expectedCronSecret
  )

  if (!isAuthorized) {
    const authHeader = req.headers.get("authorization")
    if (!authHeader) return json({ success: false, error: "Missing Authorization header." }, 401)
    const token = authHeader.replace(/^Bearer\s+/i, "").trim()
    if (!token) return json({ success: false, error: "Invalid Authorization header." }, 401)

    isAuthorized = token === serviceRoleKey
    if (!isAuthorized) {
      const { data: { user }, error } = await supabaseAdmin.auth.getUser(token)
      if (error || !user) {
        return json({ success: false, error: "Invalid or expired authentication session." }, 401)
      }
      if (user.app_metadata?.role === "admin") {
        isAuthorized = true
      } else {
        const { data: cr } = await supabaseAdmin
          .from("cr_profiles")
          .select("role")
          .eq("id", user.id)
          .maybeSingle()
        if (cr?.role === "admin") isAuthorized = true
      }
    }
  }

  if (!isAuthorized) {
    return json({ success: false, error: "Unauthorized: Administrator privileges required." }, 403)
  }

  let body: Record<string, any> = {}
  if (req.method === "POST") {
    try {
      const text = await req.text()
      if (text) body = JSON.parse(text)
    } catch {
      return json({ success: false, error: "Invalid JSON body." }, 400)
    }
  }

  const action = String(body.action || "prewarm")

  if (action === "test-redis") {
    const res = await verifyRedisConnection()
    return json({ success: res.ok, ...res }, res.ok ? 200 : 503)
  }

  if (action === "status") {
    const [lastPrewarm, activeCycle, failures] = await Promise.all([
      cacheGet(cacheKeys.prewarmStatus()),
      cacheGet(cacheKeys.activeCycle()),
      getCacheFailures(25),
    ])
    return json({ success: true, lastPrewarm, activeCycle, failures })
  }

  const report = await prewarmStudentCaches(supabaseAdmin, {
    departmentId: body.departmentId ? String(body.departmentId) : undefined,
    yearId: body.yearId ? String(body.yearId) : undefined,
    batchSize: body.batchSize ? Number(body.batchSize) : undefined,
    includeDashboards: body.includeDashboards !== false,
    newCycle: body.newCycle !== undefined ? Boolean(body.newCycle) : undefined,
  })

  if (report.skipped) {
    return json({ success: false, skipped: true, report }, 409)
  }

  return json({ success: report.ok, report }, report.ok ? 200 : 500)
})
