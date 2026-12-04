import { SupabaseClient } from "jsr:@supabase/supabase-js@2"
import { AcademicCallerContext, canAccessDepartment } from "../middleware/authorization.ts"
import { errorResponse, jsonResponse } from "../utils/response.ts"
import {
  CACHE_TTLS,
  cacheGet,
  cacheKeys,
  cacheSet,
  invalidateCache,
} from "../../_shared/cache.ts"

function mapDbRowToClass(row: any) {
  return {
    id: row.id,
    departmentId: row.department_id,
    yearId: row.year_id,
    name: row.name,
    regularFirstRoll: row.regular_first_roll || null,
    regularLastRoll: row.regular_last_roll || null,
    lateralFirstRoll: row.lateral_first_roll || null,
    lateralLastRoll: row.lateral_last_roll || null,
    transferFirstRoll: row.transfer_first_roll || null,
    transferLastRoll: row.transfer_last_roll || null,
    studentCount: row.student_count ?? 0,
    assignedRollNumbers: Array.isArray(row.assigned_roll_numbers) ? row.assigned_roll_numbers : [],
    assignedStudentIds: Array.isArray(row.assigned_student_ids) ? row.assigned_student_ids : [],
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

function getMatchingStudentsForRange(
  students: any[],
  firstRoll: string,
  lastRoll: string,
  entryCategory: string
): any[] {
  const firstIdx = students.findIndex((s) => s.roll_number === firstRoll)
  const lastIdx = students.findIndex((s) => s.roll_number === lastRoll)

  if (firstIdx === -1) {
    throw new Error(`Selected ${entryCategory} first roll number (${firstRoll}) is not in the saved student list.`)
  }
  if (lastIdx === -1) {
    throw new Error(`Selected ${entryCategory} last roll number (${lastRoll}) is not in the saved student list.`)
  }
  if (firstIdx > lastIdx) {
    throw new Error(
      `First roll number (${firstRoll}) must be at or before last roll number (${lastRoll}) for ${entryCategory}.`
    )
  }

  return students.slice(firstIdx, lastIdx + 1)
}

export async function handleGetClasses(
  supabaseAdmin: SupabaseClient,
  ctx: AcademicCallerContext,
  departmentId: string,
  yearId: string
): Promise<Response> {
  if (!departmentId || !yearId) return jsonResponse({ success: true, data: [] })
  if (!canAccessDepartment(ctx, departmentId)) {
    return errorResponse('Unauthorized: Cannot access classes for this department.', 403)
  }

  const cacheKey = cacheKeys.classesByDeptYear(departmentId, yearId)
  const cached = await cacheGet<any[]>(cacheKey)
  if (cached) {
    return jsonResponse({ success: true, data: cached }, 200, { 'X-Cache': 'HIT' })
  }

  const { data, error } = await supabaseAdmin
    .from('department_classes')
    .select('*')
    .eq('department_id', departmentId)
    .eq('year_id', yearId)

  if (error) return errorResponse(`Failed to load classes: ${error.message}`, 500)

  const sorted = (data || [])
    .map(mapDbRowToClass)
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }))

  await cacheSet(cacheKey, sorted, CACHE_TTLS.ACADEMIC_META)
  return jsonResponse({ success: true, data: sorted }, 200, { 'X-Cache': 'MISS' })
}

export async function handleGetAllClassesForDepartment(
  supabaseAdmin: SupabaseClient,
  ctx: AcademicCallerContext,
  departmentId: string
): Promise<Response> {
  if (!departmentId) return jsonResponse({ success: true, data: [] })
  if (!canAccessDepartment(ctx, departmentId)) {
    return errorResponse('Unauthorized: Cannot access classes for this department.', 403)
  }

  const { data, error } = await supabaseAdmin
    .from('department_classes')
    .select('*')
    .eq('department_id', departmentId)

  if (error) return errorResponse(`Failed to load department classes: ${error.message}`, 500)

  const sorted = (data || [])
    .map(mapDbRowToClass)
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }))

  return jsonResponse({ success: true, data: sorted })
}

export async function handleGetClassByName(
  supabaseAdmin: SupabaseClient,
  ctx: AcademicCallerContext,
  departmentId: string,
  className: string
): Promise<Response> {
  if (!departmentId || !className) return jsonResponse({ success: true, data: null })
  if (!canAccessDepartment(ctx, departmentId)) {
    return errorResponse('Unauthorized: Cannot access classes for this department.', 403)
  }

  const { data, error } = await supabaseAdmin
    .from('department_classes')
    .select('*')
    .eq('department_id', departmentId)
    .ilike('name', className.trim())
    .maybeSingle()

  if (error) return errorResponse(`Failed to find class: ${error.message}`, 500)
  return jsonResponse({ success: true, data: data ? mapDbRowToClass(data) : null })
}

export async function handleGetClassById(
  supabaseAdmin: SupabaseClient,
  ctx: AcademicCallerContext,
  departmentId: string,
  classId: string
): Promise<Response> {
  if (!departmentId || !classId) return jsonResponse({ success: true, data: null })
  if (!canAccessDepartment(ctx, departmentId)) {
    return errorResponse('Unauthorized: Cannot access classes for this department.', 403)
  }

  const { data, error } = await supabaseAdmin
    .from('department_classes')
    .select('*')
    .eq('department_id', departmentId)
    .eq('id', classId)
    .maybeSingle()

  if (error) return errorResponse(`Failed to find class: ${error.message}`, 500)
  return jsonResponse({ success: true, data: data ? mapDbRowToClass(data) : null })
}

export async function handleGetStudentsForClass(
  supabaseAdmin: SupabaseClient,
  ctx: AcademicCallerContext,
  departmentId: string,
  classId: string
): Promise<Response> {
  if (!departmentId || !classId) return jsonResponse({ success: true, data: [] })
  if (!canAccessDepartment(ctx, departmentId)) {
    return errorResponse('Unauthorized: Cannot access students for this department.', 403)
  }

  const cacheKey = cacheKeys.studentsForClass(departmentId, classId)
  const cached = await cacheGet<any[]>(cacheKey)
  if (cached) {
    return jsonResponse({ success: true, data: cached }, 200, { 'X-Cache': 'HIT' })
  }

  const [studentsRes, classRes] = await Promise.all([
    supabaseAdmin
      .from('students')
      .select('*')
      .eq('department_id', departmentId)
      .order('roll_number', { ascending: true }),
    supabaseAdmin
      .from('department_classes')
      .select('assigned_roll_numbers')
      .eq('id', classId)
      .eq('department_id', departmentId)
      .maybeSingle(),
  ])

  if (studentsRes.error) {
    return errorResponse(`Failed to load students: ${studentsRes.error.message}`, 500)
  }

  const allStudents = (studentsRes.data || []).map((row: any) => ({
    id: row.id,
    departmentId: row.department_id,
    yearId: row.year_id || '',
    rollNumber: row.roll_number,
    entryType: row.entry_type || 'regular',
    name: row.name || '',
    contact: row.contact || '',
    classId: row.class_id || null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }))

  const byClassId = allStudents.filter((s) => s.classId === classId)
  if (byClassId.length > 0) {
    await cacheSet(cacheKey, byClassId, CACHE_TTLS.STUDENT_ROSTER)
    return jsonResponse({ success: true, data: byClassId }, 200, { 'X-Cache': 'MISS' })
  }

  const assignedRolls = classRes.data?.assigned_roll_numbers
  if (Array.isArray(assignedRolls) && assignedRolls.length > 0) {
    const rollSet = new Set(assignedRolls.map((r: string) => String(r).toUpperCase()))
    const matched = allStudents.filter((s) => rollSet.has(s.rollNumber.toUpperCase()))
    await cacheSet(cacheKey, matched, CACHE_TTLS.STUDENT_ROSTER)
    return jsonResponse({
      success: true,
      data: matched,
    }, 200, { 'X-Cache': 'MISS' })
  }

  await cacheSet(cacheKey, [], CACHE_TTLS.STUDENT_ROSTER)
  return jsonResponse({ success: true, data: [] }, 200, { 'X-Cache': 'MISS' })
}

export async function handleAddClass(
  supabaseAdmin: SupabaseClient,
  ctx: AcademicCallerContext,
  departmentId: string,
  yearId: string,
  name: string
): Promise<Response> {
  if (!ctx.isAdmin) return errorResponse('Unauthorized: Administrator privileges required.', 403)
  const cleanName = (name || '').trim()
  if (!departmentId || !yearId) {
    return errorResponse('Department ID and Year ID are required to add a class.', 400)
  }
  if (!cleanName) return errorResponse('Class name cannot be empty.', 400)

  const { data: existing } = await supabaseAdmin
    .from('department_classes')
    .select('id, name')
    .eq('department_id', departmentId)
    .eq('year_id', yearId)

  const duplicate = (existing || []).some(
    (c: any) => String(c.name).trim().toLowerCase() === cleanName.toLowerCase()
  )
  if (duplicate) {
    return errorResponse(`A class named "${cleanName}" already exists for this year.`, 409)
  }

  const classId = crypto.randomUUID()
  const now = new Date().toISOString()

  await supabaseAdmin.from('class_configurations').insert({
    id: classId,
    starting_roll_number: 1,
    ending_roll_number: 1,
    is_active: true,
  })

  const { data, error } = await supabaseAdmin
    .from('department_classes')
    .insert({
      id: classId,
      department_id: departmentId,
      year_id: yearId,
      name: cleanName,
      regular_first_roll: null,
      regular_last_roll: null,
      lateral_first_roll: null,
      lateral_last_roll: null,
      transfer_first_roll: null,
      transfer_last_roll: null,
      student_count: 0,
      assigned_roll_numbers: [],
      assigned_student_ids: [],
      created_at: now,
      updated_at: now,
    })
    .select()
    .single()

  if (error || !data) {
    return errorResponse(`Failed to create class: ${error?.message || 'Database error'}`, 500)
  }

  return jsonResponse({ success: true, data: mapDbRowToClass(data) }, 201)
}

export async function handleUpdateClass(
  supabaseAdmin: SupabaseClient,
  ctx: AcademicCallerContext,
  departmentId: string,
  yearId: string,
  classId: string,
  newName: string
): Promise<Response> {
  if (!ctx.isAdmin) return errorResponse('Unauthorized: Administrator privileges required.', 403)
  const cleanName = (newName || '').trim()
  if (!cleanName) return errorResponse('Class name cannot be empty.', 400)

  const { data: existingClasses } = await supabaseAdmin
    .from('department_classes')
    .select('id, name')
    .eq('department_id', departmentId)
    .eq('year_id', yearId)

  if (!(existingClasses || []).some((c: any) => c.id === classId)) {
    return errorResponse('Class not found.', 404)
  }

  const duplicate = (existingClasses || []).some(
    (c: any) => c.id !== classId && String(c.name).trim().toLowerCase() === cleanName.toLowerCase()
  )
  if (duplicate) {
    return errorResponse(`Another class named "${cleanName}" already exists for this year.`, 409)
  }

  const { data, error } = await supabaseAdmin
    .from('department_classes')
    .update({ name: cleanName, updated_at: new Date().toISOString() })
    .eq('department_id', departmentId)
    .eq('year_id', yearId)
    .eq('id', classId)
    .select()
    .single()

  if (error || !data) {
    return errorResponse(`Failed to update class: ${error?.message || 'Database error'}`, 500)
  }

  return jsonResponse({ success: true, data: mapDbRowToClass(data) })
}

export async function handleSaveClassSettings(
  supabaseAdmin: SupabaseClient,
  ctx: AcademicCallerContext,
  departmentId: string,
  yearId: string,
  classId: string,
  settings: {
    regularFirstRoll: string
    regularLastRoll: string
    lateralFirstRoll?: string | null
    lateralLastRoll?: string | null
    transferFirstRoll?: string | null
    transferLastRoll?: string | null
  }
): Promise<Response> {
  if (!ctx.isAdmin) return errorResponse('Unauthorized: Administrator privileges required.', 403)
  if (!departmentId || !yearId || !classId) {
    return errorResponse('Department ID, Year ID, and Class ID are required.', 400)
  }

  const [classesRes, studentsRes] = await Promise.all([
    supabaseAdmin
      .from('department_classes')
      .select('*')
      .eq('department_id', departmentId)
      .eq('year_id', yearId),
    supabaseAdmin
      .from('students')
      .select('*')
      .eq('department_id', departmentId)
      .eq('year_id', yearId),
  ])

  const existingClasses = classesRes.data || []
  const targetClass = existingClasses.find((c: any) => c.id === classId)
  if (!targetClass) return errorResponse('Class not found.', 404)

  const allStudents = studentsRes.data || []
  const regularStudents = allStudents
    .filter((s: any) => (s.entry_type || 'regular') === 'regular')
    .sort((a: any, b: any) => String(a.roll_number).localeCompare(String(b.roll_number), undefined, { numeric: true }))
  const lateralStudents = allStudents
    .filter((s: any) => s.entry_type === 'lateral')
    .sort((a: any, b: any) => String(a.roll_number).localeCompare(String(b.roll_number), undefined, { numeric: true }))
  const transferStudents = allStudents
    .filter((s: any) => s.entry_type === 'transfer')
    .sort((a: any, b: any) => String(a.roll_number).localeCompare(String(b.roll_number), undefined, { numeric: true }))

  const cleanRegFirst = settings.regularFirstRoll?.trim()
  const cleanRegLast = settings.regularLastRoll?.trim()
  if (!cleanRegFirst || !cleanRegLast) {
    return errorResponse('Regular students first and last roll numbers are required.', 400)
  }

  let assignedRegular: any[] = []
  let assignedLateral: any[] = []
  let assignedTransfer: any[] = []

  try {
    assignedRegular = getMatchingStudentsForRange(regularStudents, cleanRegFirst, cleanRegLast, 'regular students')

    const cleanLatFirst = settings.lateralFirstRoll?.trim() || ''
    const cleanLatLast = settings.lateralLastRoll?.trim() || ''
    if ((cleanLatFirst && !cleanLatLast) || (!cleanLatFirst && cleanLatLast)) {
      return errorResponse('Please select both the lateral entry first and last roll numbers, or leave both empty.', 400)
    }
    if (cleanLatFirst && cleanLatLast) {
      assignedLateral = getMatchingStudentsForRange(lateralStudents, cleanLatFirst, cleanLatLast, 'lateral entry students')
    }

    const cleanTransFirst = settings.transferFirstRoll?.trim() || ''
    const cleanTransLast = settings.transferLastRoll?.trim() || ''
    if ((cleanTransFirst && !cleanTransLast) || (!cleanTransFirst && cleanTransLast)) {
      return errorResponse('Please select both the transfer entry first and last roll numbers, or leave both empty.', 400)
    }
    if (cleanTransFirst && cleanTransLast) {
      assignedTransfer = getMatchingStudentsForRange(transferStudents, cleanTransFirst, cleanTransLast, 'transfer entry students')
    }
  } catch (err: any) {
    return errorResponse(err.message || 'Invalid roll number range.', 400)
  }

  const prospectiveStudents = [...assignedRegular, ...assignedLateral, ...assignedTransfer]
  const otherClasses = existingClasses.filter((c: any) => c.id !== classId)

  for (const student of prospectiveStudents) {
    for (const otherClass of otherClasses) {
      const isAssigned =
        (Array.isArray(otherClass.assigned_roll_numbers) && otherClass.assigned_roll_numbers.includes(student.roll_number)) ||
        (Array.isArray(otherClass.assigned_student_ids) && otherClass.assigned_student_ids.includes(student.id))
      if (isAssigned) {
        return errorResponse(
          `Roll number "${student.roll_number}" is already assigned to class "${otherClass.name}". A student cannot be assigned to conflicting classes in the same department and year.`,
          409
        )
      }
    }
  }

  const now = new Date().toISOString()
  await supabaseAdmin.from('class_configurations').upsert(
    {
      id: classId,
      starting_roll_number: 1,
      ending_roll_number: prospectiveStudents.length || 1,
      is_active: true,
      updated_at: now,
    },
    { onConflict: 'id' }
  )

  const assignedRollNumbers = prospectiveStudents.map((s) => s.roll_number)
  const assignedStudentIds = prospectiveStudents.map((s) => s.id)
  const cleanLatFirst = settings.lateralFirstRoll?.trim() || ''
  const cleanLatLast = settings.lateralLastRoll?.trim() || ''
  const cleanTransFirst = settings.transferFirstRoll?.trim() || ''
  const cleanTransLast = settings.transferLastRoll?.trim() || ''

  const { data, error } = await supabaseAdmin
    .from('department_classes')
    .update({
      regular_first_roll: cleanRegFirst,
      regular_last_roll: cleanRegLast,
      lateral_first_roll: cleanLatFirst && cleanLatLast ? cleanLatFirst : null,
      lateral_last_roll: cleanLatFirst && cleanLatLast ? cleanLatLast : null,
      transfer_first_roll: cleanTransFirst && cleanTransLast ? cleanTransFirst : null,
      transfer_last_roll: cleanTransFirst && cleanTransLast ? cleanTransLast : null,
      student_count: prospectiveStudents.length,
      assigned_roll_numbers: assignedRollNumbers,
      assigned_student_ids: assignedStudentIds,
      updated_at: now,
    })
    .eq('department_id', departmentId)
    .eq('year_id', yearId)
    .eq('id', classId)
    .select()
    .single()

  if (error || !data) {
    return errorResponse(`Failed to save class settings: ${error?.message || 'Database error'}`, 500)
  }

  // Update students.class_id
  if (assignedStudentIds.length > 0) {
    await supabaseAdmin
      .from('students')
      .update({ class_id: classId, updated_at: now })
      .in('id', assignedStudentIds)
  }
  const targetSet = new Set(assignedStudentIds)
  const toUnassign = allStudents
    .filter((s: any) => s.class_id === classId && !targetSet.has(s.id))
    .map((s: any) => s.id)
  if (toUnassign.length > 0) {
    await supabaseAdmin
      .from('students')
      .update({ class_id: null, updated_at: now })
      .in('id', toUnassign)
  }

  await invalidateCache({
    keys: [
      cacheKeys.classesByDeptYear(departmentId, yearId),
      cacheKeys.studentsByDept(departmentId),
      cacheKeys.studentsByDeptYear(departmentId, yearId),
      cacheKeys.studentsForClass(departmentId, classId),
    ],
    epochs: [cacheKeys.deptEpoch(departmentId)],
  })

  return jsonResponse({ success: true, data: mapDbRowToClass(data) })
}

export async function handleDeleteClass(
  supabaseAdmin: SupabaseClient,
  ctx: AcademicCallerContext,
  departmentId: string,
  yearId: string,
  classId: string
): Promise<Response> {
  if (!ctx.isAdmin) return errorResponse('Unauthorized: Administrator privileges required.', 403)

  const { error } = await supabaseAdmin
    .from('department_classes')
    .delete()
    .eq('department_id', departmentId)
    .eq('year_id', yearId)
    .eq('id', classId)

  if (error) return errorResponse(`Failed to delete class: ${error.message}`, 500)

  await supabaseAdmin
    .from('students')
    .update({ class_id: null, updated_at: new Date().toISOString() })
    .eq('class_id', classId)

  await supabaseAdmin.from('class_configurations').delete().eq('id', classId)

  await invalidateCache({
    keys: [
      cacheKeys.classesByDeptYear(departmentId, yearId),
      cacheKeys.studentsByDept(departmentId),
      cacheKeys.studentsByDeptYear(departmentId, yearId),
      cacheKeys.studentsForClass(departmentId, classId),
    ],
    epochs: [cacheKeys.deptEpoch(departmentId)],
  })

  return jsonResponse({ success: true })
}

export async function handleDeleteClassesForYear(
  supabaseAdmin: SupabaseClient,
  ctx: AcademicCallerContext,
  departmentId: string,
  yearId: string
): Promise<Response> {
  if (!ctx.isAdmin) return errorResponse('Unauthorized: Administrator privileges required.', 403)

  const { error } = await supabaseAdmin
    .from('department_classes')
    .delete()
    .eq('department_id', departmentId)
    .eq('year_id', yearId)

  if (error) return errorResponse(`Failed to delete classes for year: ${error.message}`, 500)
  await invalidateCache({
    keys: [
      cacheKeys.classesByDeptYear(departmentId, yearId),
      cacheKeys.studentsByDept(departmentId),
      cacheKeys.studentsByDeptYear(departmentId, yearId),
    ],
    epochs: [cacheKeys.deptEpoch(departmentId)],
  })
  return jsonResponse({ success: true })
}
