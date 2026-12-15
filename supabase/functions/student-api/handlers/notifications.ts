import type { SupabaseClient } from "jsr:@supabase/supabase-js@2"
import { jsonResponse, errorResponse } from "../utils/response.ts"
import { resolveStudentAndCR, type CRProfileRow } from "../utils/rollMatcher.ts"

function normalizeRollKey(roll: string): string {
  const clean = (roll || '').trim().toUpperCase()
  if (!clean) return ''
  const prefixMatch = clean.match(/^([A-Z0-9]*[A-Z])0*(\d+)$/)
  if (prefixMatch) {
    return `${prefixMatch[1]}:${parseInt(prefixMatch[2], 10)}`
  }
  if (/^\d+$/.test(clean)) {
    return String(parseInt(clean, 10))
  }
  return clean
}

interface ResolvedStudentContext {
  canonicalRoll: string
  classRoll: string
  classId: string | null
  className: string
  departmentId: string | null
}

async function resolveStudentContext(
  supabaseAdmin: SupabaseClient,
  rawRollNumber: string
): Promise<{ student?: ResolvedStudentContext; error?: Response }> {
  const cleanRoll = (rawRollNumber || '').trim()
  if (!cleanRoll) {
    return { error: errorResponse('Roll number is required.', 400) }
  }
  if (cleanRoll.length > 64 || !/^[a-zA-Z0-9_-]+$/.test(cleanRoll)) {
    return { error: errorResponse('Invalid roll number format.', 400) }
  }

  const { data: crList, error: crError } = await supabaseAdmin
    .from('cr_profiles')
    .select('id, name, class_name, department_id, section_id, dept_code, starting_roll_no, ending_roll_no, le_dept_code, le_starting_roll_no, le_ending_roll_no')

  if (crError) {
    return { error: errorResponse('Unable to verify student record.', 500, 'database_error') }
  }

  const matched = await resolveStudentAndCR(supabaseAdmin, cleanRoll, (crList || []) as CRProfileRow[])
  if (!matched) {
    return { error: errorResponse('Student not found.', 404, 'not_found') }
  }

  const { cr, canonicalRoll } = matched
  const className = (cr.class_name || cr.name || '').trim()
  let classId: string | null = null
  let classRoll = canonicalRoll

  if (cr.department_id && className) {
    const { data: dc } = await supabaseAdmin
      .from('department_classes')
      .select('id, name, assigned_roll_numbers')
      .eq('department_id', cr.department_id)
      .ilike('name', className)
      .maybeSingle()

    if (dc) {
      classId = dc.id
      const targetKey = normalizeRollKey(canonicalRoll)
      const matchedAssigned = (dc.assigned_roll_numbers || []).find(
        (r: string) => normalizeRollKey(r) === targetKey
      )
      if (matchedAssigned) {
        classRoll = matchedAssigned
      }
    }
  }

  return {
    student: {
      canonicalRoll,
      classRoll,
      classId,
      className,
      departmentId: cr.department_id || null,
    },
  }
}

function getTodayIstDateString(): string {
  // IST is fixed UTC+05:30 (no DST)
  const istMs = Date.now() + 5.5 * 60 * 60 * 1000
  return new Date(istMs).toISOString().slice(0, 10)
}

export async function handleGetStudentNotifications(
  supabaseAdmin: SupabaseClient,
  rawRollNumber: string
): Promise<Response> {
  const resolved = await resolveStudentContext(supabaseAdmin, rawRollNumber)
  if (resolved.error || !resolved.student) return resolved.error!

  const { canonicalRoll, classRoll, classId, className } = resolved.student
  const threeDaysAgo = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString()
  const todayIst = getTodayIstDateString()
  const rollVariants = Array.from(new Set([classRoll, canonicalRoll].filter(Boolean)))

  const [classNotifRes, studentNotifRes] = await Promise.all([
    classId
      ? supabaseAdmin
          .from('notifications')
          .select('*')
          .eq('recipient_type', 'class')
          .eq('class_id', classId)
          .gte('created_at', threeDaysAgo)
          .order('created_at', { ascending: false })
          .order('id', { ascending: false })
          .limit(50)
      : Promise.resolve({ data: [], error: null }),
    supabaseAdmin
      .from('notifications')
      .select('*')
      .eq('recipient_type', 'student')
      .in('student_roll_number', rollVariants)
      .gte('created_at', threeDaysAgo)
      .or(`scheduled_date.is.null,scheduled_date.lte.${todayIst}`)
      .order('created_at', { ascending: false })
      .order('id', { ascending: false })
      .limit(50),
  ])

  if (classNotifRes.error) {
    return errorResponse(`Failed to load class notifications: ${classNotifRes.error.message}`, 500)
  }
  if (studentNotifRes.error) {
    return errorResponse(`Failed to load student notifications: ${studentNotifRes.error.message}`, 500)
  }

  const classNotifs = classNotifRes.data || []
  const studentNotifs = studentNotifRes.data || []

  let readClassNotifIds = new Set<string>()
  if (classNotifs.length > 0) {
    const classNotifIds = classNotifs.map((n: any) => n.id)
    const { data: reads } = await supabaseAdmin
      .from('notification_reads')
      .select('notification_id')
      .in('notification_id', classNotifIds)
      .in('student_roll_number', rollVariants)

    readClassNotifIds = new Set((reads || []).map((r: any) => r.notification_id))
  }

  const merged = [
    ...classNotifs.map((n: any) => ({
      id: n.id,
      recipientType: n.recipient_type,
      notificationType: n.notification_type,
      taskId: n.task_id,
      classId: n.class_id,
      className: n.class_name || className,
      title: n.title,
      message: n.message,
      metadata: n.metadata || {},
      scheduledDate: n.scheduled_date,
      isRead: readClassNotifIds.has(n.id),
      createdAt: n.created_at,
    })),
    ...studentNotifs.map((n: any) => ({
      id: n.id,
      recipientType: n.recipient_type,
      notificationType: n.notification_type,
      taskId: n.task_id,
      classId: n.class_id,
      className: n.class_name || className,
      title: n.title,
      message: n.message,
      metadata: n.metadata || {},
      scheduledDate: n.scheduled_date,
      isRead: Boolean(n.is_read),
      createdAt: n.created_at,
    })),
  ].sort((a, b) => {
    const timeDiff = new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    if (timeDiff !== 0) return timeDiff
    return String(b.id).localeCompare(String(a.id))
  })

  const unreadCount = merged.filter((n) => !n.isRead).length

  return jsonResponse({
    success: true,
    classId,
    className,
    rollNumber: classRoll,
    unreadCount,
    notifications: merged,
  })
}

export async function handleMarkStudentNotificationRead(
  supabaseAdmin: SupabaseClient,
  rawRollNumber: string,
  notificationId?: string,
  markAll?: boolean
): Promise<Response> {
  const resolved = await resolveStudentContext(supabaseAdmin, rawRollNumber)
  if (resolved.error || !resolved.student) return resolved.error!

  const { canonicalRoll, classRoll, classId } = resolved.student
  const rollVariants = Array.from(new Set([classRoll, canonicalRoll].filter(Boolean)))
  const nowIso = new Date().toISOString()
  const threeDaysAgo = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString()

  if (markAll) {
    // 1. Mark all individual student notifications as read
    await supabaseAdmin
      .from('notifications')
      .update({ is_read: true, read_at: nowIso })
      .eq('recipient_type', 'student')
      .in('student_roll_number', rollVariants)
      .eq('is_read', false)

    // 2. Mark all recent class notifications as read in notification_reads
    if (classId) {
      const { data: classNotifs } = await supabaseAdmin
        .from('notifications')
        .select('id')
        .eq('recipient_type', 'class')
        .eq('class_id', classId)
        .gte('created_at', threeDaysAgo)

      if (classNotifs && classNotifs.length > 0) {
        const rows = classNotifs.map((n: any) => ({
          notification_id: n.id,
          student_roll_number: classRoll,
          read_at: nowIso,
        }))
        await supabaseAdmin
          .from('notification_reads')
          .upsert(rows, { onConflict: 'notification_id,student_roll_number', ignoreDuplicates: true })
      }
    }

    return jsonResponse({ success: true })
  }

  if (!notificationId) {
    return errorResponse('Notification ID is required.', 400)
  }

  const { data: notif, error: notifErr } = await supabaseAdmin
    .from('notifications')
    .select('id, recipient_type, class_id, student_roll_number')
    .eq('id', notificationId)
    .maybeSingle()

  if (notifErr) {
    return errorResponse(`Failed to look up notification: ${notifErr.message}`, 500)
  }
  if (!notif) {
    return errorResponse('Notification not found.', 404)
  }

  if (notif.recipient_type === 'class') {
    if (!classId || notif.class_id !== classId) {
      return errorResponse('Unauthorized: Notification does not belong to your class.', 403)
    }
    const { error: upsertErr } = await supabaseAdmin
      .from('notification_reads')
      .upsert(
        {
          notification_id: notif.id,
          student_roll_number: classRoll,
          read_at: nowIso,
        },
        { onConflict: 'notification_id,student_roll_number', ignoreDuplicates: true }
      )
    if (upsertErr) {
      return errorResponse(`Failed to mark notification read: ${upsertErr.message}`, 500)
    }
    return jsonResponse({ success: true })
  }

  if (notif.recipient_type === 'student') {
    if (!rollVariants.includes(String(notif.student_roll_number || ''))) {
      return errorResponse('Unauthorized: Notification does not belong to your account.', 403)
    }
    const { error: updateErr } = await supabaseAdmin
      .from('notifications')
      .update({ is_read: true, read_at: nowIso })
      .eq('id', notif.id)
    if (updateErr) {
      return errorResponse(`Failed to mark notification read: ${updateErr.message}`, 500)
    }
    return jsonResponse({ success: true })
  }

  return errorResponse('Unauthorized notification type.', 403)
}
