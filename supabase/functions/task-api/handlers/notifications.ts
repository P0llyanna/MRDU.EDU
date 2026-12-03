import { SupabaseClient } from "jsr:@supabase/supabase-js@2"
import { TaskCallerContext } from "../middleware/authorization.ts"
import { errorResponse, jsonResponse } from "../utils/response.ts"

function getTodayIstDateString(): string {
  const istMs = Date.now() + 5.5 * 60 * 60 * 1000
  return new Date(istMs).toISOString().slice(0, 10)
}

export async function handleGetCRNotifications(
  supabaseAdmin: SupabaseClient,
  ctx: TaskCallerContext
): Promise<Response> {
  if (!ctx.userId || ctx.role !== 'cr') {
    return errorResponse('CR profile is required.', 403)
  }

  const threeDaysAgo = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString()
  const todayIst = getTodayIstDateString()

  const { data, error } = await supabaseAdmin
    .from('notifications')
    .select('*')
    .eq('recipient_type', 'cr')
    .eq('cr_id', ctx.userId)
    .gte('created_at', threeDaysAgo)
    .or(`scheduled_date.is.null,scheduled_date.lte.${todayIst}`)
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .limit(50)

  if (error) {
    return errorResponse(`Failed to load CR notifications: ${error.message}`, 500)
  }

  const notifications = (data || []).map((n: any) => ({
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
    unreadCount,
    notifications,
  })
}

export async function handleMarkCRNotificationRead(
  supabaseAdmin: SupabaseClient,
  ctx: TaskCallerContext,
  notificationId?: string,
  markAll?: boolean
): Promise<Response> {
  if (!ctx.userId || ctx.role !== 'cr') {
    return errorResponse('CR profile is required.', 403)
  }

  const nowIso = new Date().toISOString()

  if (markAll) {
    const { error } = await supabaseAdmin
      .from('notifications')
      .update({ is_read: true, read_at: nowIso })
      .eq('recipient_type', 'cr')
      .eq('cr_id', ctx.userId)
      .eq('is_read', false)

    if (error) {
      return errorResponse(`Failed to mark CR notifications read: ${error.message}`, 500)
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
    .eq('recipient_type', 'cr')
    .eq('cr_id', ctx.userId)

  if (error) {
    return errorResponse(`Failed to mark CR notification read: ${error.message}`, 500)
  }

  return jsonResponse({ success: true })
}
