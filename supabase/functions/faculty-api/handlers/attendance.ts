import { SupabaseClient } from "jsr:@supabase/supabase-js@2"
import { CallerContext } from "../middleware/authorization.ts"
import { errorResponse, jsonResponse } from "../utils/response.ts"

const VALID_SESSIONS = new Set(['Forenoon', 'Afternoon'])
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function formatDisplayDate(dateStr: string): string {
  try {
    const [y, m, d] = dateStr.split('-').map((n) => parseInt(n, 10))
    const dt = new Date(Date.UTC(y, m - 1, d))
    if (isNaN(dt.getTime())) return dateStr
    return new Intl.DateTimeFormat('en-GB', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    }).format(dt)
  } catch {
    return dateStr
  }
}

function sanitizeSession(session: Record<string, any> | null, includeToken = false): Record<string, any> | null {
  if (!session) return null
  const copy = { ...session }
  if (!includeToken) {
    delete copy.lock_token
  }
  return copy
}

async function resolveActiveFaculty(
  supabaseAdmin: SupabaseClient,
  ctx: CallerContext,
  requestedFacultyId?: string
): Promise<{ facultyId: string; facultyName: string } | { error: string; status: number }> {
  if (ctx.role === 'faculty') {
    if (!ctx.facultyId || !ctx.facultyActive) {
      return { error: 'Unauthorized: Active faculty account required.', status: 403 }
    }
    const { data: fac } = await supabaseAdmin
      .from('faculty_profiles')
      .select('id, name, is_active')
      .eq('id', ctx.facultyId)
      .maybeSingle()

    if (!fac || !fac.is_active) {
      return { error: 'This faculty account has been deactivated.', status: 403 }
    }
    return { facultyId: fac.id, facultyName: fac.name }
  }

  if (ctx.isAdmin && requestedFacultyId && UUID_REGEX.test(requestedFacultyId)) {
    const { data: fac } = await supabaseAdmin
      .from('faculty_profiles')
      .select('id, name, is_active')
      .eq('id', requestedFacultyId)
      .maybeSingle()

    if (!fac || !fac.is_active) {
      return { error: 'Target faculty account not found or inactive.', status: 403 }
    }
    return { facultyId: fac.id, facultyName: fac.name }
  }

  return { error: 'Unauthorized: Faculty authentication required for attendance.', status: 403 }
}

async function verifyFacultyClassAuthorization(
  supabaseAdmin: SupabaseClient,
  facultyId: string,
  classId: string
): Promise<{
  authorized: boolean
  classRow?: {
    id: string
    department_id: string
    year_id: string
    name: string
    assigned_roll_numbers: string[] | null
  }
}> {
  const { data: classRow } = await supabaseAdmin
    .from('department_classes')
    .select('id, department_id, year_id, name, assigned_roll_numbers')
    .eq('id', classId)
    .maybeSingle()

  if (!classRow) {
    return { authorized: false }
  }

  const [yearAssignRes, classAssignRes] = await Promise.all([
    supabaseAdmin
      .from('faculty_year_assignments')
      .select('id')
      .eq('faculty_id', facultyId)
      .eq('department_id', classRow.department_id)
      .eq('year_id', classRow.year_id)
      .maybeSingle(),
    supabaseAdmin
      .from('faculty_class_assignments')
      .select('id')
      .eq('faculty_id', facultyId)
      .eq('class_id', classId)
      .maybeSingle(),
  ])

  if (!yearAssignRes.data && !classAssignRes.data) {
    return { authorized: false }
  }

  return {
    authorized: true,
    classRow: classRow as any,
  }
}

async function fetchClassStudents(
  supabaseAdmin: SupabaseClient,
  departmentId: string,
  classId: string,
  assignedRollNumbers: string[] | null
): Promise<
  Array<{
    id: string
    departmentId: string
    yearId: string
    rollNumber: string
    entryType: string
    name: string
    contact: string
    classId: string | null
  }>
> {
  const { data: studentsData, error } = await supabaseAdmin
    .from('students')
    .select('id, department_id, year_id, roll_number, entry_type, name, contact, class_id')
    .eq('department_id', departmentId)
    .order('roll_number', { ascending: true })

  if (error) {
    throw new Error(`Failed to fetch students for class: ${error.message}`)
  }

  const allStudents = (studentsData || []).map((row: any) => ({
    id: row.id,
    departmentId: row.department_id,
    yearId: row.year_id || '',
    rollNumber: row.roll_number,
    entryType: row.entry_type || 'regular',
    name: row.name || '',
    contact: row.contact || '',
    classId: row.class_id || null,
  }))

  const byClassId = allStudents.filter((s) => s.classId === classId)
  if (byClassId.length > 0) {
    return byClassId
  }

  if (Array.isArray(assignedRollNumbers) && assignedRollNumbers.length > 0) {
    const rollSet = new Set(assignedRollNumbers.map((r) => String(r).toUpperCase()))
    return allStudents.filter((s) => rollSet.has(String(s.rollNumber).toUpperCase()))
  }

  return []
}

function validateSessionParams(classId: string, attendanceDate: string, sessionType: string): string | null {
  if (!classId || typeof classId !== 'string') return 'Class ID is required.'
  if (!DATE_REGEX.test(attendanceDate)) return 'Valid attendance date (YYYY-MM-DD) is required.'
  if (!VALID_SESSIONS.has(sessionType)) return 'Session must be Forenoon or Afternoon.'
  return null
}

export async function handleGetAttendanceClasses(
  supabaseAdmin: SupabaseClient,
  ctx: CallerContext,
  requestedFacultyId?: string
): Promise<Response> {
  const fac = await resolveActiveFaculty(supabaseAdmin, ctx, requestedFacultyId)
  if ('error' in fac) return errorResponse(fac.error, fac.status)

  const [yearAssignRes, classAssignRes] = await Promise.all([
    supabaseAdmin
      .from('faculty_year_assignments')
      .select('department_id, year_id')
      .eq('faculty_id', fac.facultyId),
    supabaseAdmin
      .from('faculty_class_assignments')
      .select('class_id')
      .eq('faculty_id', fac.facultyId),
  ])

  if (yearAssignRes.error) return errorResponse(yearAssignRes.error.message, 500)
  if (classAssignRes.error) return errorResponse(classAssignRes.error.message, 500)

  const yearPairs = new Set(
    (yearAssignRes.data || []).map((y: any) => `${y.department_id}::${y.year_id}`)
  )
  const assignedDeptIds = Array.from(
    new Set((yearAssignRes.data || []).map((y: any) => y.department_id).filter(Boolean))
  )
  const assignedYearIds = Array.from(
    new Set((yearAssignRes.data || []).map((y: any) => y.year_id).filter(Boolean))
  )
  const legacyClassIds = Array.from(
    new Set((classAssignRes.data || []).map((a: any) => a.class_id).filter(Boolean))
  )

  if (assignedDeptIds.length === 0 && legacyClassIds.length === 0) {
    return jsonResponse({ success: true, data: [] })
  }

  const [deptYearClassesRes, legacyClassesRes] = await Promise.all([
    assignedDeptIds.length > 0 && assignedYearIds.length > 0
      ? supabaseAdmin
          .from('department_classes')
          .select('id, department_id, year_id, name, student_count')
          .in('department_id', assignedDeptIds)
          .in('year_id', assignedYearIds)
      : Promise.resolve({ data: [], error: null }),
    legacyClassIds.length > 0
      ? supabaseAdmin
          .from('department_classes')
          .select('id, department_id, year_id, name, student_count')
          .in('id', legacyClassIds)
      : Promise.resolve({ data: [], error: null }),
  ])

  if (deptYearClassesRes.error) return errorResponse(deptYearClassesRes.error.message, 500)
  if (legacyClassesRes.error) return errorResponse(legacyClassesRes.error.message, 500)

  const classMap = new Map<string, any>()
  for (const c of deptYearClassesRes.data || []) {
    if (yearPairs.has(`${c.department_id}::${c.year_id}`)) {
      classMap.set(c.id, c)
    }
  }
  for (const c of legacyClassesRes.data || []) {
    classMap.set(c.id, c)
  }
  const classes = Array.from(classMap.values())

  const deptIds = Array.from(new Set((classes || []).map((c: any) => c.department_id).filter(Boolean)))
  const yearIds = Array.from(new Set((classes || []).map((c: any) => c.year_id).filter(Boolean)))

  const [deptsRes, yearsRes] = await Promise.all([
    deptIds.length > 0
      ? supabaseAdmin.from('departments').select('id, name').in('id', deptIds)
      : Promise.resolve({ data: [], error: null }),
    yearIds.length > 0
      ? supabaseAdmin.from('academic_years').select('id, name').in('id', yearIds)
      : Promise.resolve({ data: [], error: null }),
  ])

  const deptMap = new Map((deptsRes.data || []).map((d: any) => [d.id, d.name]))
  const yearMap = new Map((yearsRes.data || []).map((y: any) => [y.id, y.name]))

  const sorted = (classes || [])
    .map((c: any) => ({
      id: c.id,
      departmentId: c.department_id,
      departmentName: deptMap.get(c.department_id) || '',
      yearId: c.year_id,
      yearName: yearMap.get(c.year_id) || '',
      name: c.name,
      studentCount: c.student_count || 0,
    }))
    .sort((a: any, b: any) =>
      String(a.name).localeCompare(String(b.name), undefined, { numeric: true, sensitivity: 'base' })
    )

  return jsonResponse({ success: true, data: sorted })
}

export async function handleAcquireAttendanceLock(
  supabaseAdmin: SupabaseClient,
  ctx: CallerContext,
  body: Record<string, any>
): Promise<Response> {
  const fac = await resolveActiveFaculty(supabaseAdmin, ctx, body.facultyId)
  if ('error' in fac) return errorResponse(fac.error, fac.status)

  const classId = String(body.classId || '').trim()
  const attendanceDate = String(body.attendanceDate || '').trim()
  const sessionType = String(body.sessionType || '').trim()
  const ttlSeconds = body.ttlSeconds !== undefined ? Number(body.ttlSeconds) : 120

  const validationError = validateSessionParams(classId, attendanceDate, sessionType)
  if (validationError) return errorResponse(validationError, 400)

  const authz = await verifyFacultyClassAuthorization(supabaseAdmin, fac.facultyId, classId)
  if (!authz.authorized || !authz.classRow) {
    return errorResponse('Unauthorized: You are not assigned to manage attendance for this class.', 403)
  }

  const { data: rpcResult, error: rpcErr } = await supabaseAdmin.rpc('acquire_attendance_lock', {
    p_department_id: authz.classRow.department_id,
    p_year_id: authz.classRow.year_id,
    p_class_id: classId,
    p_attendance_date: attendanceDate,
    p_session_type: sessionType,
    p_faculty_id: fac.facultyId,
    p_faculty_name: fac.facultyName,
    p_ttl_seconds: Number.isFinite(ttlSeconds) ? ttlSeconds : 120,
  })

  if (rpcErr) {
    return errorResponse(`Failed to acquire attendance lock: ${rpcErr.message}`, 500)
  }

  if (!rpcResult?.acquired) {
    const conflictMsg = `Attendance for ${authz.classRow.name} — ${sessionType} on ${formatDisplayDate(attendanceDate)} is currently being marked by another faculty member. You can access and edit it after they submit their changes.`
    return jsonResponse(
      {
        success: false,
        acquired: false,
        conflict: !!rpcResult?.conflict,
        code: rpcResult?.code || 'LOCKED_BY_OTHER',
        error: rpcResult?.conflict ? conflictMsg : (rpcResult?.error || 'Could not acquire attendance lock.'),
        session: sanitizeSession(rpcResult?.session || null, false),
      },
      rpcResult?.conflict ? 409 : 400
    )
  }

  const session = rpcResult.session
  const [students, recordsRes] = await Promise.all([
    fetchClassStudents(
      supabaseAdmin,
      authz.classRow.department_id,
      classId,
      authz.classRow.assigned_roll_numbers
    ),
    supabaseAdmin
      .from('attendance_records')
      .select('id, session_id, student_id, roll_number, status, marked_by_faculty_id, created_at, updated_at')
      .eq('session_id', session.id),
  ])

  if (recordsRes.error) {
    return errorResponse(`Failed to fetch existing attendance records: ${recordsRes.error.message}`, 500)
  }

  return jsonResponse({
    success: true,
    acquired: true,
    session: sanitizeSession(session, true),
    classInfo: {
      id: authz.classRow.id,
      departmentId: authz.classRow.department_id,
      yearId: authz.classRow.year_id,
      name: authz.classRow.name,
    },
    students,
    records: recordsRes.data || [],
  })
}

export async function handleRenewAttendanceLock(
  supabaseAdmin: SupabaseClient,
  ctx: CallerContext,
  body: Record<string, any>
): Promise<Response> {
  const fac = await resolveActiveFaculty(supabaseAdmin, ctx, body.facultyId)
  if ('error' in fac) return errorResponse(fac.error, fac.status)

  const sessionId = String(body.sessionId || '').trim()
  const lockToken = String(body.lockToken || '').trim()
  const lockVersion = Number(body.lockVersion)
  const ttlSeconds = body.ttlSeconds !== undefined ? Number(body.ttlSeconds) : 120

  if (!UUID_REGEX.test(sessionId) || !UUID_REGEX.test(lockToken) || !Number.isFinite(lockVersion)) {
    return errorResponse('Valid sessionId, lockToken, and lockVersion are required.', 400)
  }

  const { data: rpcResult, error: rpcErr } = await supabaseAdmin.rpc('renew_attendance_lock', {
    p_session_id: sessionId,
    p_faculty_id: fac.facultyId,
    p_lock_token: lockToken,
    p_lock_version: lockVersion,
    p_ttl_seconds: Number.isFinite(ttlSeconds) ? ttlSeconds : 120,
  })

  if (rpcErr) return errorResponse(`Failed to renew lock: ${rpcErr.message}`, 500)

  if (!rpcResult?.renewed) {
    return jsonResponse(
      {
        success: false,
        renewed: false,
        code: rpcResult?.code || 'LOCK_LOST',
        error: rpcResult?.error || 'Editing lock is no longer valid.',
      },
      409
    )
  }

  return jsonResponse({
    success: true,
    renewed: true,
    session: sanitizeSession(rpcResult.session, true),
  })
}

export async function handleReleaseAttendanceLock(
  supabaseAdmin: SupabaseClient,
  ctx: CallerContext,
  body: Record<string, any>
): Promise<Response> {
  const fac = await resolveActiveFaculty(supabaseAdmin, ctx, body.facultyId)
  if ('error' in fac) return errorResponse(fac.error, fac.status)

  const sessionId = String(body.sessionId || '').trim()
  const lockToken = String(body.lockToken || '').trim()
  const lockVersion = Number(body.lockVersion)

  if (!UUID_REGEX.test(sessionId) || !UUID_REGEX.test(lockToken) || !Number.isFinite(lockVersion)) {
    return errorResponse('Valid sessionId, lockToken, and lockVersion are required.', 400)
  }

  const { data: rpcResult, error: rpcErr } = await supabaseAdmin.rpc('release_attendance_lock', {
    p_session_id: sessionId,
    p_faculty_id: fac.facultyId,
    p_lock_token: lockToken,
    p_lock_version: lockVersion,
  })

  if (rpcErr) return errorResponse(`Failed to release lock: ${rpcErr.message}`, 500)

  return jsonResponse({
    success: !!rpcResult?.released,
    released: !!rpcResult?.released,
    code: rpcResult?.code,
    session: sanitizeSession(rpcResult?.session || null, false),
  })
}

export async function handleSubmitAttendance(
  supabaseAdmin: SupabaseClient,
  ctx: CallerContext,
  body: Record<string, any>
): Promise<Response> {
  const fac = await resolveActiveFaculty(supabaseAdmin, ctx, body.facultyId)
  if ('error' in fac) return errorResponse(fac.error, fac.status)

  const sessionId = String(body.sessionId || '').trim()
  const lockToken = String(body.lockToken || '').trim()
  const lockVersion = Number(body.lockVersion)
  const records = Array.isArray(body.records) ? body.records : []

  if (!UUID_REGEX.test(sessionId) || !UUID_REGEX.test(lockToken) || !Number.isFinite(lockVersion)) {
    return errorResponse('Valid sessionId, lockToken, and lockVersion are required.', 400)
  }

  if (records.length === 0) {
    return errorResponse('Attendance records cannot be empty.', 400)
  }

  // Verify session exists and faculty is authorized for its class
  const { data: existingSession, error: sessErr } = await supabaseAdmin
    .from('attendance_sessions')
    .select('id, class_id, department_id')
    .eq('id', sessionId)
    .maybeSingle()

  if (sessErr) return errorResponse(sessErr.message, 500)
  if (!existingSession) return errorResponse('Attendance session not found.', 404)

  const authz = await verifyFacultyClassAuthorization(supabaseAdmin, fac.facultyId, existingSession.class_id)
  if (!authz.authorized || !authz.classRow) {
    return errorResponse('Unauthorized: You are not assigned to submit attendance for this class.', 403)
  }

  // Validate every student in the class has a finalized status ('present' | 'absent')
  const classStudents = await fetchClassStudents(
    supabaseAdmin,
    authz.classRow.department_id,
    existingSession.class_id,
    authz.classRow.assigned_roll_numbers
  )

  const validStudentIds = new Set(classStudents.map((s) => s.id))
  const submittedStatusByStudent = new Map<string, 'present' | 'absent'>()

  for (const r of records) {
    const sid = String(r?.studentId || '').trim()
    const status = String(r?.status || '').trim()
    if (!UUID_REGEX.test(sid) || !validStudentIds.has(sid)) {
      return errorResponse('Invalid student record included in attendance submission.', 400)
    }
    if (submittedStatusByStudent.has(sid)) {
      return errorResponse('Duplicate student record included in attendance submission.', 400)
    }
    if (status !== 'present' && status !== 'absent') {
      return errorResponse('Each student status must be present or absent.', 400)
    }
    submittedStatusByStudent.set(sid, status)
  }

  if (classStudents.length === 0) {
    return errorResponse('No students enrolled in this class to submit attendance.', 400)
  }

  if (submittedStatusByStudent.size !== classStudents.length) {
    return errorResponse('Submitted attendance roster does not match the expected class roster.', 400)
  }

  const finalizedRecords = classStudents.map((s) => ({
    studentId: s.id,
    rollNumber: s.rollNumber,
    status: submittedStatusByStudent.get(s.id)!,
  }))

  const { data: rpcResult, error: rpcErr } = await supabaseAdmin.rpc('submit_attendance_atomic', {
    p_session_id: sessionId,
    p_faculty_id: fac.facultyId,
    p_lock_token: lockToken,
    p_lock_version: lockVersion,
    p_records: finalizedRecords,
  })

  if (rpcErr) {
    return errorResponse(`Failed to save attendance: ${rpcErr.message}`, 500)
  }

  if (!rpcResult?.success) {
    const isConflict = rpcResult?.code === 'LOCK_CONFLICT' || rpcResult?.code === 'LOCK_EXPIRED'
    return jsonResponse(
      {
        success: false,
        code: rpcResult?.code || 'SUBMIT_FAILED',
        error: rpcResult?.error || 'Failed to submit attendance.',
      },
      isConflict ? 409 : 400
    )
  }

  const { data: savedRecords } = await supabaseAdmin
    .from('attendance_records')
    .select('id, session_id, student_id, roll_number, status, marked_by_faculty_id, created_at, updated_at')
    .eq('session_id', sessionId)

  return jsonResponse({
    success: true,
    savedCount: rpcResult.savedCount,
    session: sanitizeSession(rpcResult.session, false),
    records: savedRecords || [],
  })
}

export async function handleFetchAttendance(
  supabaseAdmin: SupabaseClient,
  ctx: CallerContext,
  body: Record<string, any>
): Promise<Response> {
  const fac = await resolveActiveFaculty(supabaseAdmin, ctx, body.facultyId)
  if ('error' in fac) return errorResponse(fac.error, fac.status)

  const classId = String(body.classId || '').trim()
  const attendanceDate = String(body.attendanceDate || '').trim()
  const sessionType = String(body.sessionType || '').trim()

  const validationError = validateSessionParams(classId, attendanceDate, sessionType)
  if (validationError) return errorResponse(validationError, 400)

  const authz = await verifyFacultyClassAuthorization(supabaseAdmin, fac.facultyId, classId)
  if (!authz.authorized || !authz.classRow) {
    return errorResponse('Unauthorized: You are not assigned to view attendance for this class.', 403)
  }

  const [sessionRes, students] = await Promise.all([
    supabaseAdmin
      .from('attendance_sessions')
      .select('*')
      .eq('class_id', classId)
      .eq('attendance_date', attendanceDate)
      .eq('session_type', sessionType)
      .maybeSingle(),
    fetchClassStudents(
      supabaseAdmin,
      authz.classRow.department_id,
      classId,
      authz.classRow.assigned_roll_numbers
    ),
  ])

  if (sessionRes.error) {
    return errorResponse(`Failed to fetch attendance session: ${sessionRes.error.message}`, 500)
  }

  const session = sessionRes.data
  if (!session || session.submission_status !== 'submitted') {
    return jsonResponse({
      success: true,
      found: false,
      message: 'No submitted attendance found for the selected class, date, and session.',
      session: sanitizeSession(session, false),
      classInfo: {
        id: authz.classRow.id,
        departmentId: authz.classRow.department_id,
        yearId: authz.classRow.year_id,
        name: authz.classRow.name,
      },
      students,
      records: [],
    })
  }

  const { data: records, error: recErr } = await supabaseAdmin
    .from('attendance_records')
    .select('id, session_id, student_id, roll_number, status, marked_by_faculty_id, created_at, updated_at')
    .eq('session_id', session.id)

  if (recErr) {
    return errorResponse(`Failed to fetch attendance records: ${recErr.message}`, 500)
  }

  return jsonResponse({
    success: true,
    found: true,
    session: sanitizeSession(session, false),
    classInfo: {
      id: authz.classRow.id,
      departmentId: authz.classRow.department_id,
      yearId: authz.classRow.year_id,
      name: authz.classRow.name,
    },
    students,
    records: records || [],
  })
}

export async function handleGetAttendanceLockStatus(
  supabaseAdmin: SupabaseClient,
  ctx: CallerContext,
  body: Record<string, any>
): Promise<Response> {
  const fac = await resolveActiveFaculty(supabaseAdmin, ctx, body.facultyId)
  if ('error' in fac) return errorResponse(fac.error, fac.status)

  const classId = String(body.classId || '').trim()
  const attendanceDate = String(body.attendanceDate || '').trim()
  const sessionType = String(body.sessionType || '').trim()

  const validationError = validateSessionParams(classId, attendanceDate, sessionType)
  if (validationError) return errorResponse(validationError, 400)

  const authz = await verifyFacultyClassAuthorization(supabaseAdmin, fac.facultyId, classId)
  if (!authz.authorized) {
    return errorResponse('Unauthorized: You are not assigned to this class.', 403)
  }

  const { data: session, error } = await supabaseAdmin
    .from('attendance_sessions')
    .select('*')
    .eq('class_id', classId)
    .eq('attendance_date', attendanceDate)
    .eq('session_type', sessionType)
    .maybeSingle()

  if (error) return errorResponse(error.message, 500)

  return jsonResponse({
    success: true,
    session: sanitizeSession(session, false),
  })
}
