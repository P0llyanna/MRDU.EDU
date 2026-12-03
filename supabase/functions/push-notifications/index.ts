import "jsr:@supabase/functions-js/edge-runtime.d.ts"
import { createClient, type SupabaseClient } from "jsr:@supabase/supabase-js@2"

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-push-dispatch-secret',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

function errorResponse(message: string, status = 400): Response {
  return jsonResponse({ success: false, error: message }, status)
}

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

function isValidExpoPushToken(token: string): boolean {
  const trimmed = (token || '').trim()
  return (
    (trimmed.startsWith('ExponentPushToken[') || trimmed.startsWith('ExpoPushToken[')) &&
    trimmed.endsWith(']') &&
    trimmed.length > 20
  )
}

async function resolveStudentFromRoll(
  supabaseAdmin: SupabaseClient,
  rawRoll: string
): Promise<{ canonicalRoll: string; rollKey: string; classId: string | null } | null> {
  const cleanRoll = (rawRoll || '').trim()
  if (!cleanRoll || cleanRoll.length > 64 || !/^[a-zA-Z0-9_-]+$/.test(cleanRoll)) {
    return null
  }

  const targetKey = normalizeRollKey(cleanRoll)
  if (!targetKey) return null

  const { data: crList } = await supabaseAdmin
    .from('cr_profiles')
    .select('id, name, class_name, department_id, dept_code, starting_roll_no, ending_roll_no, le_dept_code, le_starting_roll_no, le_ending_roll_no')

  const { data: classes } = await supabaseAdmin
    .from('department_classes')
    .select('id, department_id, name, assigned_roll_numbers')

  // First check department_classes.assigned_roll_numbers (most accurate)
  for (const dc of classes || []) {
    const matched = (dc.assigned_roll_numbers || []).find(
      (r: string) => normalizeRollKey(r) === targetKey
    )
    if (matched) {
      return {
        canonicalRoll: matched,
        rollKey: targetKey,
        classId: dc.id,
      }
    }
  }

  // Fallback to cr_profiles roll ranges
  for (const cr of crList || []) {
    const matchRange = (prefix: string | null, startStr: string | null, endStr: string | null) => {
      if (!startStr || !endStr) return false
      const startNum = parseInt(startStr.replace(/\D/g, ''), 10)
      const endNum = parseInt(endStr.replace(/\D/g, ''), 10)
      if (isNaN(startNum) || isNaN(endNum)) return false
      const parts = targetKey.split(':')
      if (prefix && parts.length === 2) {
        const num = parseInt(parts[1], 10)
        return parts[0] === prefix.trim().toUpperCase() && num >= startNum && num <= endNum
      }
      if (!prefix && parts.length === 1) {
        const num = parseInt(parts[0], 10)
        return num >= startNum && num <= endNum
      }
      return false
    }

    if (
      matchRange(cr.dept_code, cr.starting_roll_no, cr.ending_roll_no) ||
      matchRange(cr.le_dept_code, cr.le_starting_roll_no, cr.le_ending_roll_no)
    ) {
      const className = (cr.class_name || cr.name || '').trim().toLowerCase()
      const dc = (classes || []).find(
        (c: any) =>
          c.department_id === cr.department_id &&
          String(c.name || '').trim().toLowerCase() === className
      )
      return {
        canonicalRoll: cleanRoll.toUpperCase(),
        rollKey: targetKey,
        classId: dc?.id || null,
      }
    }
  }

  return null
}

async function handleRegisterDevice(
  req: Request,
  supabaseAdmin: SupabaseClient,
  body: Record<string, any>
): Promise<Response> {
  const expoPushToken = String(body.expoPushToken || '').trim()
  const accountType = String(body.accountType || '').trim()
  const platform = ['ios', 'android', 'web'].includes(String(body.platform || ''))
    ? String(body.platform)
    : 'unknown'
  const deviceName = body.deviceName ? String(body.deviceName).slice(0, 120) : null

  if (!isValidExpoPushToken(expoPushToken)) {
    return errorResponse('Valid Expo push token is required.', 400)
  }
  if (!['student', 'cr', 'faculty'].includes(accountType)) {
    return errorResponse('accountType must be student, cr, or faculty.', 400)
  }

  const nowIso = new Date().toISOString()

  if (accountType === 'student') {
    const rollNumber = String(body.rollNumber || '').trim()
    const resolved = await resolveStudentFromRoll(supabaseAdmin, rollNumber)
    if (!resolved) {
      return errorResponse('Student record not found for push registration.', 404)
    }

    const { error } = await supabaseAdmin
      .from('push_device_tokens')
      .upsert(
        {
          expo_push_token: expoPushToken,
          account_type: 'student',
          user_id: null,
          cr_id: null,
          faculty_id: null,
          student_roll_number: resolved.canonicalRoll,
          student_roll_key: resolved.rollKey,
          class_id: resolved.classId,
          platform,
          device_name: deviceName,
          is_active: true,
          last_seen_at: nowIso,
          updated_at: nowIso,
        },
        { onConflict: 'expo_push_token' }
      )

    if (error) {
      return errorResponse(`Failed to register student push token: ${error.message}`, 500)
    }

    return jsonResponse({ success: true, accountType: 'student', classId: resolved.classId })
  }

  // CR and Faculty require a valid Supabase Auth JWT
  const authHeader = req.headers.get('Authorization') || req.headers.get('authorization') || ''
  const jwt = authHeader.replace(/^Bearer\s+/i, '').trim()
  if (!jwt) {
    return errorResponse('Authorization token is required for CR/Faculty push registration.', 401)
  }

  const { data: userData, error: userErr } = await supabaseAdmin.auth.getUser(jwt)
  if (userErr || !userData?.user) {
    return errorResponse('Invalid or expired session token.', 401)
  }

  const userId = userData.user.id

  if (accountType === 'faculty') {
    const { data: fp, error: fpErr } = await supabaseAdmin
      .from('faculty_profiles')
      .select('id, is_active')
      .eq('user_id', userId)
      .maybeSingle()

    if (fpErr || !fp || !fp.is_active) {
      return errorResponse('Active faculty profile not found.', 403)
    }

    const { error } = await supabaseAdmin
      .from('push_device_tokens')
      .upsert(
        {
          expo_push_token: expoPushToken,
          account_type: 'faculty',
          user_id: userId,
          cr_id: null,
          faculty_id: fp.id,
          student_roll_number: null,
          student_roll_key: null,
          class_id: null,
          platform,
          device_name: deviceName,
          is_active: true,
          last_seen_at: nowIso,
          updated_at: nowIso,
        },
        { onConflict: 'expo_push_token' }
      )

    if (error) {
      return errorResponse(`Failed to register faculty push token: ${error.message}`, 500)
    }

    return jsonResponse({ success: true, accountType: 'faculty', facultyId: fp.id })
  }

  // accountType === 'cr'
  const { data: crProfile, error: crErr } = await supabaseAdmin
    .from('cr_profiles')
    .select('id, role')
    .eq('id', userId)
    .maybeSingle()

  if (crErr || !crProfile || (crProfile.role && crProfile.role !== 'cr')) {
    return errorResponse('Authorized CR profile not found.', 403)
  }

  const { error } = await supabaseAdmin
    .from('push_device_tokens')
    .upsert(
      {
        expo_push_token: expoPushToken,
        account_type: 'cr',
        user_id: userId,
        cr_id: crProfile.id,
        faculty_id: null,
        student_roll_number: null,
        student_roll_key: null,
        class_id: null,
        platform,
        device_name: deviceName,
        is_active: true,
        last_seen_at: nowIso,
        updated_at: nowIso,
      },
      { onConflict: 'expo_push_token' }
    )

  if (error) {
    return errorResponse(`Failed to register CR push token: ${error.message}`, 500)
  }

  return jsonResponse({ success: true, accountType: 'cr', crId: crProfile.id })
}

function constantTimeEqual(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  }
  return diff === 0
}

async function handleUnregisterDevice(
  req: Request,
  supabaseAdmin: SupabaseClient,
  body: Record<string, any>
): Promise<Response> {
  const expoPushToken = String(body.expoPushToken || '').trim()
  if (!expoPushToken) {
    return errorResponse('expoPushToken is required.', 400)
  }

  const nowIso = new Date().toISOString()
  let query = supabaseAdmin
    .from('push_device_tokens')
    .update({ is_active: false, updated_at: nowIso })
    .eq('expo_push_token', expoPushToken)

  const authHeader = req.headers.get('Authorization') || req.headers.get('authorization') || ''
  const jwt = authHeader.replace(/^Bearer\s+/i, '').trim()

  let authenticatedUserId: string | null = null
  if (jwt) {
    const { data: userData } = await supabaseAdmin.auth.getUser(jwt)
    if (userData?.user?.id) {
      authenticatedUserId = userData.user.id
    }
  }

  if (authenticatedUserId) {
    query = query.eq('user_id', authenticatedUserId)
  } else if (body.rollNumber) {
    const rollKey = normalizeRollKey(String(body.rollNumber))
    if (!rollKey) {
      return errorResponse('Valid rollNumber is required to unregister a student device.', 400)
    }
    query = query.eq('account_type', 'student').eq('student_roll_key', rollKey)
  } else {
    return errorResponse('Authentication or student rollNumber is required to unregister a device.', 401)
  }

  const { error } = await query
  if (error) {
    return errorResponse(`Failed to unregister push token: ${error.message}`, 500)
  }

  return jsonResponse({ success: true })
}

async function handleDispatchNotification(
  req: Request,
  supabaseAdmin: SupabaseClient,
  body: Record<string, any>
): Promise<Response> {
  const providedSecret = req.headers.get('x-push-dispatch-secret') || ''
  const { data: secretRow } = await supabaseAdmin
    .from('internal_config')
    .select('value')
    .eq('key', 'push_dispatch_secret')
    .maybeSingle()

  if (!secretRow?.value || !constantTimeEqual(providedSecret, secretRow.value)) {
    return errorResponse('Unauthorized push dispatch request.', 401)
  }

  const notificationId = String(body.notificationId || '').trim()
  if (!notificationId) {
    return errorResponse('notificationId is required.', 400)
  }

  const { data: notif, error: notifErr } = await supabaseAdmin
    .from('notifications')
    .select('*')
    .eq('id', notificationId)
    .maybeSingle()

  if (notifErr || !notif) {
    return errorResponse('Notification not found.', 404)
  }

  // Resolve active device tokens for this notification's recipient
  let tokens: string[] = []

  if (notif.recipient_type === 'class' && notif.class_id) {
    const { data } = await supabaseAdmin
      .from('push_device_tokens')
      .select('expo_push_token')
      .eq('account_type', 'student')
      .eq('class_id', notif.class_id)
      .eq('is_active', true)
    tokens = (data || []).map((r: any) => r.expo_push_token)
  } else if (notif.recipient_type === 'student' && notif.student_roll_number) {
    const rollKey = normalizeRollKey(notif.student_roll_number)
    const { data } = await supabaseAdmin
      .from('push_device_tokens')
      .select('expo_push_token')
      .eq('account_type', 'student')
      .eq('student_roll_key', rollKey)
      .eq('is_active', true)
    tokens = (data || []).map((r: any) => r.expo_push_token)
  } else if (notif.recipient_type === 'cr' && notif.cr_id) {
    const { data } = await supabaseAdmin
      .from('push_device_tokens')
      .select('expo_push_token')
      .eq('account_type', 'cr')
      .eq('cr_id', notif.cr_id)
      .eq('is_active', true)
    tokens = (data || []).map((r: any) => r.expo_push_token)
  } else if (notif.recipient_type === 'faculty' && notif.faculty_id) {
    const { data } = await supabaseAdmin
      .from('push_device_tokens')
      .select('expo_push_token')
      .eq('account_type', 'faculty')
      .eq('faculty_id', notif.faculty_id)
      .eq('is_active', true)
    tokens = (data || []).map((r: any) => r.expo_push_token)
  }

  const uniqueTokens = Array.from(new Set(tokens.filter(isValidExpoPushToken)))
  if (uniqueTokens.length === 0) {
    return jsonResponse({ success: true, dispatched: 0, reason: 'no_active_tokens' })
  }

  // Idempotency check: skip tokens already sent or permanently unregistered for this notification_id;
  // allow retrying previously failed tokens.
  const { data: existingLogs } = await supabaseAdmin
    .from('push_delivery_logs')
    .select('expo_push_token, status')
    .eq('notification_id', notif.id)
    .in('expo_push_token', uniqueTokens)
    .in('status', ['sent', 'device_not_registered'])

  const alreadySentSet = new Set((existingLogs || []).map((l: any) => l.expo_push_token))
  const pendingTokens = uniqueTokens.filter((t) => !alreadySentSet.has(t))

  if (pendingTokens.length === 0) {
    return jsonResponse({ success: true, dispatched: 0, reason: 'already_dispatched' })
  }

  const channelId = notif.notification_type === 'new_task' ? 'new-tasks' : 'reminders'
  let sentCount = 0
  let failedCount = 0

  // Send in chunks of 100 per Expo Push API limits
  for (let i = 0; i < pendingTokens.length; i += 100) {
    const chunk = pendingTokens.slice(i, i + 100)
    const messages = chunk.map((token) => ({
      to: token,
      sound: 'default',
      title: notif.title,
      body: notif.message,
      priority: 'high',
      channelId,
      data: {
        notificationId: notif.id,
        recipientType: notif.recipient_type,
        notificationType: notif.notification_type,
        taskId: notif.task_id,
        classId: notif.class_id,
      },
    }))

    try {
      const sendBatch = async () =>
        await fetch('https://exp.host/--/api/v2/push/send', {
          method: 'POST',
          headers: {
            Accept: 'application/json',
            'Accept-encoding': 'gzip, deflate',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(messages),
        })

      let expoRes = await sendBatch()
      if (expoRes.status >= 500) {
        await new Promise((r) => setTimeout(r, 500))
        expoRes = await sendBatch()
      }

      const expoJson = await expoRes.json().catch(() => null)
      const tickets = Array.isArray(expoJson?.data) ? expoJson.data : []

      const logRows: any[] = []
      const deadTokens: string[] = []

      chunk.forEach((token, idx) => {
        const ticket = tickets[idx]
        if (ticket?.status === 'ok') {
          sentCount++
          logRows.push({
            notification_id: notif.id,
            expo_push_token: token,
            status: 'sent',
            ticket_id: ticket.id || null,
            error_message: null,
          })
        } else {
          failedCount++
          const errCode = ticket?.details?.error || ''
          const errMsg = ticket?.message || (expoRes.ok ? 'Unknown Expo push error' : `HTTP ${expoRes.status}`)
          const isUnregistered = errCode === 'DeviceNotRegistered'
          if (isUnregistered) {
            deadTokens.push(token)
          }
          logRows.push({
            notification_id: notif.id,
            expo_push_token: token,
            status: isUnregistered ? 'device_not_registered' : 'failed',
            ticket_id: null,
            error_message: String(errMsg).slice(0, 500),
          })
        }
      })

      if (logRows.length > 0) {
        await supabaseAdmin
          .from('push_delivery_logs')
          .upsert(logRows, { onConflict: 'notification_id,expo_push_token', ignoreDuplicates: false })
      }

      if (deadTokens.length > 0) {
        await supabaseAdmin
          .from('push_device_tokens')
          .update({ is_active: false, updated_at: new Date().toISOString() })
          .in('expo_push_token', deadTokens)
      }
    } catch (err: unknown) {
      failedCount += chunk.length
      const errMsg = err instanceof Error ? err.message : 'Expo Push API network error'
      const logRows = chunk.map((token) => ({
        notification_id: notif.id,
        expo_push_token: token,
        status: 'failed',
        ticket_id: null,
        error_message: String(errMsg).slice(0, 500),
      }))
      await supabaseAdmin
        .from('push_delivery_logs')
        .upsert(logRows, { onConflict: 'notification_id,expo_push_token', ignoreDuplicates: false })
    }
  }

  return jsonResponse({
    success: true,
    notificationId: notif.id,
    dispatched: sentCount,
    failed: failedCount,
  })
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }
  if (req.method !== 'POST') {
    return errorResponse('Method not allowed.', 405)
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
    if (!supabaseUrl || !serviceRoleKey) {
      return errorResponse('Server misconfiguration.', 500)
    }

    const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    })

    let body: Record<string, any> = {}
    try {
      const text = await req.text()
      if (text) body = JSON.parse(text)
    } catch {
      return errorResponse('Invalid JSON request body.', 400)
    }

    const action = String(body.action || '')

    switch (action) {
      case 'register-device':
        return await handleRegisterDevice(req, supabaseAdmin, body)
      case 'unregister-device':
        return await handleUnregisterDevice(req, supabaseAdmin, body)
      case 'dispatch-notification':
        return await handleDispatchNotification(req, supabaseAdmin, body)
      default:
        return errorResponse(`Unknown action: "${action}"`, 404)
    }
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Internal server error'
    return errorResponse(msg, 500)
  }
})
