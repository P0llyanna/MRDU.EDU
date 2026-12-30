import "jsr:@supabase/functions-js/edge-runtime.d.ts"
import { createClient } from "jsr:@supabase/supabase-js@2"
import { corsHeaders, errorResponse } from "./utils/response.ts"
import { authorizeTaskCaller } from "./middleware/authorization.ts"
import {
  handleCreateTask,
  handleDeleteTask,
  handleGetAdminTaskReport,
  handleGetAdminTasks,
  handleGetFacultySharedTasks,
  handleGetOrCreateShareLink,
  handleGetTaskById,
  handleGetTaskClassAssignments,
  handleGetTaskFacultyAccess,
  handleGetTasks,
  handleGetTasksBySubject,
  handleGetTasksForSubjects,
  handleRegenerateShareLink,
  handleRevokeShareLink,
  handleSetTaskFacultyAccess,
  handleUpdateTask,
} from "./handlers/tasks.ts"
import {
  handleGetAllSubmissionsForCR,
  handleGetAllSubmissionsForTasks,
  handleGetTaskSubmissions,
  handleRecordSubmission,
  handleUnmarkSubmission,
  handleUpdateSubmissionDate,
} from "./handlers/submissions.ts"
import {
  handleGetCRNotifications,
  handleMarkCRNotificationRead,
} from "./handlers/notifications.ts"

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

    const auth = await authorizeTaskCaller(req, supabaseAdmin, serviceRoleKey)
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
      case 'get-admin-tasks':
        return await handleGetAdminTasks(supabaseAdmin, auth.ctx, {
          departmentId: body.departmentId ? String(body.departmentId) : undefined,
          yearId: body.yearId ? String(body.yearId) : undefined,
          createdByRole: body.createdByRole ? String(body.createdByRole) : undefined,
        })
      case 'get-admin-task-report':
        return await handleGetAdminTaskReport(supabaseAdmin, auth.ctx, String(body.taskId || ''))
      case 'get-faculty-shared-tasks':
        return await handleGetFacultySharedTasks(supabaseAdmin, auth.ctx)
      case 'get-task-faculty-access':
        return await handleGetTaskFacultyAccess(supabaseAdmin, auth.ctx, String(body.taskId || ''))
      case 'set-task-faculty-access':
        return await handleSetTaskFacultyAccess(
          supabaseAdmin,
          auth.ctx,
          String(body.taskId || ''),
          Array.isArray(body.facultyIds) ? body.facultyIds : []
        )
      case 'get-or-create-share-link':
        return await handleGetOrCreateShareLink(supabaseAdmin, auth.ctx, String(body.taskId || ''))
      case 'regenerate-share-link':
        return await handleRegenerateShareLink(supabaseAdmin, auth.ctx, String(body.taskId || ''))
      case 'revoke-share-link':
        return await handleRevokeShareLink(supabaseAdmin, auth.ctx, String(body.taskId || ''))
      case 'get-task-by-id':
        return await handleGetTaskById(supabaseAdmin, auth.ctx, String(body.taskId || ''))
      case 'get-tasks':
        return await handleGetTasks(supabaseAdmin, auth.ctx, body.crId ? String(body.crId) : undefined)
      case 'get-tasks-by-subject':
        return await handleGetTasksBySubject(
          supabaseAdmin,
          auth.ctx,
          String(body.subjectId || ''),
          body.classId ?? null,
          Array.isArray(body.classAliases) ? body.classAliases : undefined
        )
      case 'get-tasks-for-subjects':
        return await handleGetTasksForSubjects(
          supabaseAdmin,
          auth.ctx,
          Array.isArray(body.subjectIds) ? body.subjectIds : [],
          body.crId ? String(body.crId) : undefined,
          body.classId ?? null,
          Array.isArray(body.classAliases) ? body.classAliases : undefined
        )
      case 'create-task':
        return await handleCreateTask(
          supabaseAdmin,
          auth.ctx,
          body.input || {},
          body.crId ? String(body.crId) : undefined
        )
      case 'get-task-class-assignments':
        return await handleGetTaskClassAssignments(supabaseAdmin, auth.ctx, String(body.taskId || ''))
      case 'update-task':
        return await handleUpdateTask(supabaseAdmin, auth.ctx, String(body.taskId || ''), body.updates || {})
      case 'delete-task':
      case 'delete-task-for-classes':
        return await handleDeleteTask(
          supabaseAdmin,
          auth.ctx,
          String(body.taskId || ''),
          Array.isArray(body.classIds) ? body.classIds : undefined
        )

      case 'get-task-submissions':
        return await handleGetTaskSubmissions(supabaseAdmin, auth.ctx, String(body.taskId || ''))
      case 'get-all-submissions-for-cr':
        return await handleGetAllSubmissionsForCR(
          supabaseAdmin,
          auth.ctx,
          body.crId ? String(body.crId) : undefined
        )
      case 'get-all-submissions-for-tasks':
        return await handleGetAllSubmissionsForTasks(
          supabaseAdmin,
          auth.ctx,
          Array.isArray(body.taskIds) ? body.taskIds : []
        )
      case 'record-submission':
        return await handleRecordSubmission(
          supabaseAdmin,
          auth.ctx,
          String(body.taskId || ''),
          String(body.rollNumber || ''),
          String(body.submissionDate || '')
        )
      case 'unmark-submission':
        return await handleUnmarkSubmission(
          supabaseAdmin,
          auth.ctx,
          String(body.taskId || ''),
          String(body.rollNumber || '')
        )
      case 'update-submission-date':
        return await handleUpdateSubmissionDate(
          supabaseAdmin,
          auth.ctx,
          String(body.taskId || ''),
          String(body.rollNumber || ''),
          body.submissionDate ?? null
        )

      case 'get-cr-notifications':
        return await handleGetCRNotifications(supabaseAdmin, auth.ctx)
      case 'mark-cr-notification-read':
        return await handleMarkCRNotificationRead(
          supabaseAdmin,
          auth.ctx,
          body.notificationId ? String(body.notificationId) : undefined,
          Boolean(body.markAll)
        )

      default:
        return errorResponse(`Unknown action: "${action}"`, 404)
    }
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Internal server error'
    return errorResponse(message, 500)
  }
})
