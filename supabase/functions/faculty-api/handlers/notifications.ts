import { SupabaseClient } from "jsr:@supabase/supabase-js@2"
import { CallerContext } from "../middleware/authorization.ts"
import { errorResponse, jsonResponse } from "../utils/response.ts"

function getTodayIstDateString(): string {
  const istMs = Date.now() + 5.5 * 60 * 60 * 1000
  return new Date(istMs).toISOString().slice(0, 10)
}

export async function handleGetFacultyNotifications(
  supabaseAdmin: SupabaseClient,
  ctx: CallerContext
): Promise<Response> {
  if (!ctx.facultyId) {
    return jsonResponse({
      success: true,
      facultyId: null,
      unreadCount: 0,
      notifications: [],
    })
  }

  const threeDaysAgo = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString()
  const todayIst = getTodayIstDateString()

  const [{ data, error }, { data: subjRows, error: subjErr }] = await Promise.all([
    supabaseAdmin
      .from('notifications')
      .select('*')
      .eq('recipient_type', 'faculty')
      .eq('faculty_id', ctx.facultyId)
      .gte('created_at', threeDaysAgo)
      .or(`scheduled_date.is.null,scheduled_date.lte.${todayIst}`)
      .order('created_at', { ascending: false })
      .order('id', { ascending: false })
      .limit(50),
    supabaseAdmin
      .from('faculty_subject_assignments')
      .select('subject_id')
      .eq('faculty_id', ctx.facultyId),
  ])

  if (error) {
    return errorResponse(`Failed to load faculty notifications: ${error.message}`, 500)
  }
  if (subjErr) {
    return errorResponse(`Failed to verify faculty subject assignments: ${subjErr.message}`, 500)
  }

  const assignedSubjectIds = new Set(
    (subjRows || []).map((r: any) => String(r.subject_id)).filter(Boolean)
  )

  const rawRows = data || []
  const taskIdsNeedingLookup = Array.from(
    new Set(
      rawRows
        .filter((n: any) => n.task_id && !n.metadata?.subjectId)
        .map((n: any) => String(n.task_id))
    )
  )

  const taskSubjectMap = new Map<string, string | null>()
  if (taskIdsNeedingLookup.length > 0) {
    const { data: taskRows } = await supabaseAdmin
      .from('tasks')
      .select('id, subject_id')
      .in('id', taskIdsNeedingLookup)
    for (const t of taskRows || []) {
      taskSubjectMap.set(String(t.id), t.subject_id ? String(t.subject_id) : null)
    }
  }

  const authorizedRows = rawRows.filter((n: any) => {
    const metaSubjectId = n.metadata?.subjectId ? String(n.metadata.subjectId) : null
    const resolvedSubjectId =
      metaSubjectId || (n.task_id ? taskSubjectMap.get(String(n.task_id)) ?? null : null)
    if (resolvedSubjectId) {
      return assignedSubjectIds.has(resolvedSubjectId)
    }
    return true
  })

  const notifications = authorizedRows.map((n: any) => ({
    id: n.id,
    recipientType: n.recipient_type,
    notificationType: n.notification_type,
    taskId: n.task_id,
    classId: n.class_id,
    className: n.class_name,
    title: n.title,
    message: n.message,
    metadata: n.metadata || {},
    scheduledDate: n.scheduled_date,
    isRead: Boolean(n.is_read),
    createdAt: n.created_at,
  }))

  const unreadCount = notifications.filter((n: any) => !n.isRead).length

  return jsonResponse({
    success: true,
    facultyId: ctx.facultyId,
    unreadCount,
    notifications,
  })
}

export async function handleMarkFacultyNotificationRead(
  supabaseAdmin: SupabaseClient,
  ctx: CallerContext,
  notificationId?: string,
  markAll?: boolean
): Promise<Response> {
  if (!ctx.facultyId) {
    return errorResponse('Faculty profile is required.', 403)
  }

  const nowIso = new Date().toISOString()

  if (markAll) {
    const { error } = await supabaseAdmin
      .from('notifications')
      .update({ is_read: true, read_at: nowIso })
      .eq('recipient_type', 'faculty')
      .eq('faculty_id', ctx.facultyId)
      .eq('is_read', false)

    if (error) {
      return errorResponse(`Failed to mark notifications read: ${error.message}`, 500)
    }
    return jsonResponse({ success: true })
  }

  if (!notificationId) {
    return errorResponse('Notification ID is required.', 400)
  }

  const { error } = await supabaseAdmin
    .from('notifications')
    .update({ is_read: true, read_at: nowIso })
    .eq('id', notificationId)
    .eq('recipient_type', 'faculty')
    .eq('faculty_id', ctx.facultyId)

  if (error) {
    return errorResponse(`Failed to mark notification read: ${error.message}`, 500)
  }

  return jsonResponse({ success: true })
}
