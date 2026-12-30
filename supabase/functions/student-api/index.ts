import "jsr:@supabase/functions-js/edge-runtime.d.ts"
import { createClient } from "jsr:@supabase/supabase-js@2"
import { corsHeaders, errorResponse } from "./utils/response.ts"
import { handleGetDashboard } from "./handlers/dashboard.ts"
import { handleGetTaskDetails } from "./handlers/taskDetails.ts"
import { handleResolveShareToken } from "./handlers/shareLink.ts"
import { handleSubmitFormResponse, handleDeleteFormResponse } from "./handlers/formSubmission.ts"
import {
  handleGetStudentNotifications,
  handleMarkStudentNotificationRead,
} from "./handlers/notifications.ts"

Deno.serve(async (req: Request) => {
  // 1. Handle CORS preflight
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  // 2. Enforce read-only methods (students cannot mutate records)
  if (req.method !== 'GET' && req.method !== 'POST') {
    return errorResponse('Method not allowed. Student API is read-only.', 405)
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')

    if (!supabaseUrl || !serviceRoleKey) {
      return errorResponse('Server misconfiguration: missing Supabase environment variables.', 500)
    }

    const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    })

    const url = new URL(req.url)
    const pathParts = url.pathname
      .replace(/^\/student-api\/?/, '')
      .replace(/^\/functions\/v1\/student-api\/?/, '')
      .split('/')
      .filter(Boolean)
    const resource = pathParts[0] || ''

    let body: Record<string, unknown> = {}
    if (req.method === 'POST') {
      try {
        const text = await req.text()
        if (text) body = JSON.parse(text)
      } catch {
        return errorResponse('Invalid JSON request body.', 400)
      }
    }

    const action = String(body.action || url.searchParams.get('action') || '')

    // Route 1: Student Dashboard Data
    if (
      (req.method === 'GET' && resource === 'dashboard') ||
      action === 'get-dashboard'
    ) {
      const rollNumber = String(body.rollNumber ?? url.searchParams.get('roll') ?? '')
      return await handleGetDashboard(supabaseAdmin, rollNumber)
    }

    // Route 2: Individual Task Details
    if (
      (req.method === 'GET' && resource === 'task-details') ||
      action === 'get-task-details'
    ) {
      const taskId = String(body.taskId ?? url.searchParams.get('taskId') ?? '')
      const rawRoll = body.rollNumber ?? url.searchParams.get('roll') ?? null
      const rollNumber = rawRoll != null ? String(rawRoll) : null
      return await handleGetTaskDetails(supabaseAdmin, taskId, rollNumber)
    }

    // Route 3: Student Notifications (last 3 days)
    if (
      (req.method === 'GET' && resource === 'notifications') ||
      action === 'get-notifications'
    ) {
      const rollNumber = String(body.rollNumber ?? url.searchParams.get('roll') ?? '')
      return await handleGetStudentNotifications(supabaseAdmin, rollNumber)
    }

    // Route 4: Mark Student Notification(s) as Read
    if (req.method === 'POST' && action === 'mark-notification-read') {
      const rollNumber = String(body.rollNumber ?? '')
      const notificationId = body.notificationId ? String(body.notificationId) : undefined
      const markAll = Boolean(body.markAll)
      return await handleMarkStudentNotificationRead(supabaseAdmin, rollNumber, notificationId, markAll)
    }

    // Route 2B: Resolve Shareable Form Token
    if (
      (req.method === 'GET' && resource === 'resolve-share-token') ||
      action === 'resolve-share-token'
    ) {
      const shareToken = String(body.shareToken ?? url.searchParams.get('shareToken') ?? '')
      const rawRoll = body.rollNumber ?? url.searchParams.get('roll') ?? null
      const rollNumber = rawRoll != null ? String(rawRoll) : null
      return await handleResolveShareToken(supabaseAdmin, shareToken, rollNumber)
    }

    // Route 5: Submit or Resubmit Form Task Response
    if (req.method === 'POST' && action === 'submit-form-response') {
      const taskId = String(body.taskId ?? '')
      const rollNumber = String(body.rollNumber ?? '')
      const responseText = typeof body.responseText === 'string' ? body.responseText : ''
      const formAnswers = body.formAnswers ?? undefined
      const shareToken = typeof body.shareToken === 'string' ? body.shareToken : null
      return await handleSubmitFormResponse(supabaseAdmin, taskId, rollNumber, responseText, formAnswers, req, shareToken)
    }

    // Route 6: Delete Form Task Response
    if (req.method === 'POST' && action === 'delete-form-response') {
      const taskId = String(body.taskId ?? '')
      const rollNumber = String(body.rollNumber ?? '')
      return await handleDeleteFormResponse(supabaseAdmin, taskId, rollNumber, req)
    }

    return errorResponse(`Endpoint not found: ${req.method} ${url.pathname}`, 404)
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Internal server error'
    return errorResponse(message, 500)
  }
})
