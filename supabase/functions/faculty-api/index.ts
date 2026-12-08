import "jsr:@supabase/functions-js/edge-runtime.d.ts"
import { createClient } from "jsr:@supabase/supabase-js@2"
import { corsHeaders, errorResponse } from "./utils/response.ts"
import { authorizeCaller } from "./middleware/authorization.ts"
import {
  handleCheckUsernameUnique,
  handleGetFacultyById,
  handleGetFacultyByUserId,
  handleGetFacultyByUsername,
  handleGetFacultyList,
} from "./handlers/profile.ts"
import {
  handleGetAuthorizedDashboardData,
  handleVerifyAccess,
} from "./handlers/dashboard.ts"
import {
  handleSaveAssignments,
  handleToggleStatus,
} from "./handlers/assignments.ts"
import {
  handleAcquireAttendanceLock,
  handleFetchAttendance,
  handleGetAttendanceClasses,
  handleGetAttendanceLockStatus,
  handleReleaseAttendanceLock,
  handleRenewAttendanceLock,
  handleSubmitAttendance,
} from "./handlers/attendance.ts"

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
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

    const auth = await authorizeCaller(req, supabaseAdmin, serviceRoleKey)
    if (!auth.ctx) {
      return errorResponse(auth.error || 'Unauthorized.', auth.status || 401)
    }

    const url = new URL(req.url)
    let body: Record<string, any> = {}
    if (req.method === 'POST' || req.method === 'PUT' || req.method === 'PATCH' || req.method === 'DELETE') {
      try {
        const text = await req.text()
        if (text) body = JSON.parse(text)
      } catch {
        return errorResponse('Invalid JSON request body.', 400)
      }
    }

    const action = String(body.action || url.searchParams.get('action') || '')

    switch (action) {
      case 'get-faculty-list':
        return await handleGetFacultyList(supabaseAdmin, auth.ctx)
      case 'get-faculty-by-id':
        return await handleGetFacultyById(supabaseAdmin, auth.ctx, String(body.id || ''))
      case 'get-faculty-by-username':
        return await handleGetFacultyByUsername(supabaseAdmin, auth.ctx, String(body.username || ''))
      case 'get-faculty-by-user-id':
        return await handleGetFacultyByUserId(supabaseAdmin, auth.ctx, String(body.userId || ''))
      case 'check-username-unique':
        return await handleCheckUsernameUnique(
          supabaseAdmin,
          String(body.username || ''),
          body.excludeFacultyId ? String(body.excludeFacultyId) : undefined
        )
      case 'get-authorized-dashboard':
        return await handleGetAuthorizedDashboardData(supabaseAdmin, auth.ctx, String(body.facultyId || ''))
      case 'verify-department-access':
        return await handleVerifyAccess(
          supabaseAdmin,
          auth.ctx,
          String(body.facultyId || ''),
          'department',
          String(body.departmentId || '')
        )
      case 'verify-subject-access':
        return await handleVerifyAccess(
          supabaseAdmin,
          auth.ctx,
          String(body.facultyId || ''),
          'subject',
          String(body.subjectId || '')
        )
      case 'verify-class-access':
        return await handleVerifyAccess(
          supabaseAdmin,
          auth.ctx,
          String(body.facultyId || ''),
          'class',
          String(body.classId || '')
        )
      case 'save-assignments':
        return await handleSaveAssignments(
          supabaseAdmin,
          auth.ctx,
          String(body.facultyId || ''),
          Array.isArray(body.departmentIds) ? body.departmentIds : [],
          Array.isArray(body.assignments) ? body.assignments : []
        )
      case 'toggle-faculty-status':
        return await handleToggleStatus(
          supabaseAdmin,
          auth.ctx,
          String(body.id || ''),
          body.setActive !== undefined ? Boolean(body.setActive) : undefined
        )
      case 'get-attendance-classes':
        return await handleGetAttendanceClasses(
          supabaseAdmin,
          auth.ctx,
          body.facultyId ? String(body.facultyId) : undefined
        )
      case 'acquire-attendance-lock':
        return await handleAcquireAttendanceLock(supabaseAdmin, auth.ctx, body)
      case 'renew-attendance-lock':
        return await handleRenewAttendanceLock(supabaseAdmin, auth.ctx, body)
      case 'release-attendance-lock':
        return await handleReleaseAttendanceLock(supabaseAdmin, auth.ctx, body)
      case 'submit-attendance':
        return await handleSubmitAttendance(supabaseAdmin, auth.ctx, body)
      case 'fetch-attendance':
        return await handleFetchAttendance(supabaseAdmin, auth.ctx, body)
      case 'get-attendance-lock-status':
        return await handleGetAttendanceLockStatus(supabaseAdmin, auth.ctx, body)
      default:
        return errorResponse(`Unknown action: "${action}"`, 404)
    }
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Internal server error'
    return errorResponse(message, 500)
  }
})
