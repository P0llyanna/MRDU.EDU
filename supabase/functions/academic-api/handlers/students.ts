import { SupabaseClient } from "jsr:@supabase/supabase-js@2"
import { AcademicCallerContext, canAccessDepartment } from "../middleware/authorization.ts"
import { errorResponse, jsonResponse } from "../utils/response.ts"
import {
  cacheGet,
  cacheKeys,
  cacheSet,
  invalidateCache,
} from "../../_shared/cache.ts"
import { refreshSingleStudentCache } from "../../_shared/targetedUpdates.ts"

function mapStudent(row: any) {
  return {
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
  }
}

export async function handleGetStudentsByDepartment(
  supabaseAdmin: SupabaseClient,
  ctx: AcademicCallerContext,
  departmentId: string
): Promise<Response> {
  if (!departmentId) return jsonResponse({ success: true, data: [] })
  if (!canAccessDepartment(ctx, departmentId)) {
    return errorResponse('Unauthorized: Cannot access students for this department.', 403)
  }

  const cacheKey = cacheKeys.studentsByDept(departmentId)
  const cached = await cacheGet<any[]>(cacheKey)
  if (cached) {
    return jsonResponse({ success: true, data: cached }, 200, { 'X-Cache': 'HIT' })
  }

  const { data, error } = await supabaseAdmin
    .from('students')
    .select('*')
    .eq('department_id', departmentId)
    .order('roll_number', { ascending: true })

  if (error) return errorResponse(`Failed to load students: ${error.message}`, 500)
  const mapped = (data || []).map(mapStudent)
  await cacheSet(cacheKey, mapped)
  return jsonResponse({ success: true, data: mapped }, 200, { 'X-Cache': 'MISS' })
}

export async function handleGetStudentsByDepartmentAndYear(
  supabaseAdmin: SupabaseClient,
  ctx: AcademicCallerContext,
  departmentId: string,
  yearId: string
): Promise<Response> {
  if (!departmentId || !yearId) return jsonResponse({ success: true, data: [] })
  if (!canAccessDepartment(ctx, departmentId)) {
    return errorResponse('Unauthorized: Cannot access students for this department.', 403)
  }

  const cacheKey = cacheKeys.studentsByDeptYear(departmentId, yearId)
  const cached = await cacheGet<any[]>(cacheKey)
  if (cached) {
    return jsonResponse({ success: true, data: cached }, 200, { 'X-Cache': 'HIT' })
  }

  const { data, error } = await supabaseAdmin
    .from('students')
    .select('*')
    .eq('department_id', departmentId)
    .eq('year_id', yearId)
    .order('roll_number', { ascending: true })

  if (error) return errorResponse(`Failed to load students: ${error.message}`, 500)
  const mapped = (data || []).map(mapStudent)
  await cacheSet(cacheKey, mapped)
  return jsonResponse({ success: true, data: mapped }, 200, { 'X-Cache': 'MISS' })
}

export async function handleCheckConflicts(
  supabaseAdmin: SupabaseClient,
  ctx: AcademicCallerContext,
  departmentId: string,
  rollNumbers: string[]
): Promise<Response> {
  if (!ctx.isAdmin) return errorResponse('Unauthorized: Administrator privileges required.', 403)
  if (!rollNumbers || rollNumbers.length === 0) {
    return jsonResponse({ success: true, conflicts: [] })
  }

  const rollSet = new Set(rollNumbers.map((r) => String(r).toUpperCase()))
  const { data, error } = await supabaseAdmin.from('students').select('roll_number')
  if (error) return errorResponse(`Failed to check conflicts: ${error.message}`, 500)

  const conflicts: string[] = []
  for (const row of data || []) {
    if (row.roll_number && rollSet.has(String(row.roll_number).toUpperCase())) {
      if (!conflicts.includes(row.roll_number)) {
        conflicts.push(row.roll_number)
      }
    }
  }

  return jsonResponse({ success: true, conflicts, departmentId })
}

export async function handleAddStudentsBatch(
  supabaseAdmin: SupabaseClient,
  ctx: AcademicCallerContext,
  departmentId: string,
  yearId: string,
  entryType: string,
  rollNumbers: string[]
): Promise<Response> {
  if (!ctx.isAdmin) return errorResponse('Unauthorized: Administrator privileges required.', 403)
  if (!departmentId || !yearId) {
    return errorResponse('Department ID and Year ID are required.', 400)
  }
  if (!rollNumbers || rollNumbers.length === 0) {
    return jsonResponse({ success: true, addedCount: 0 })
  }

  const rollSet = new Set(rollNumbers.map((r) => String(r).toUpperCase()))
  const { data: existingRows } = await supabaseAdmin.from('students').select('roll_number')
  const conflicts: string[] = []
  for (const row of existingRows || []) {
    if (row.roll_number && rollSet.has(String(row.roll_number).toUpperCase())) {
      conflicts.push(row.roll_number)
    }
  }

  if (conflicts.length > 0) {
    return jsonResponse({
      success: true,
      batchSuccess: false,
      addedCount: 0,
      conflicts,
    })
  }

  const chunkSize = 500
  let addedCount = 0
  for (let i = 0; i < rollNumbers.length; i += chunkSize) {
    const slice = rollNumbers.slice(i, i + chunkSize)
    const payload = slice.map((roll) => ({
      roll_number: roll,
      department_id: departmentId,
      year_id: yearId,
      entry_type: entryType || 'regular',
      name: '',
      contact: '',
      submitted: false,
      submission_date: null,
    }))

    const { data, error } = await supabaseAdmin.from('students').insert(payload).select('id')
    if (error) {
      return errorResponse(`Failed to save students: ${error.message}`, 500)
    }
    addedCount += (data || []).length
  }

  await invalidateCache({
    keys: [
      cacheKeys.studentsByDept(departmentId),
      cacheKeys.studentsByDeptYear(departmentId, yearId),
    ],
  })

  return jsonResponse({ success: true, batchSuccess: true, addedCount })
}

export async function handleUpdateStudent(
  supabaseAdmin: SupabaseClient,
  ctx: AcademicCallerContext,
  departmentId: string,
  studentId: string,
  updates: { name?: string; contact?: string }
): Promise<Response> {
  if (!ctx.isAdmin) return errorResponse('Unauthorized: Administrator privileges required.', 403)
  if (!departmentId || !studentId) {
    return errorResponse('Department ID and Student ID are required.', 400)
  }

  const { data: existing, error: fetchErr } = await supabaseAdmin
    .from('students')
    .select('*')
    .eq('id', studentId)
    .eq('department_id', departmentId)
    .maybeSingle()

  if (fetchErr) return errorResponse(fetchErr.message, 500)
  if (!existing) return errorResponse('Student record not found.', 404)

  const updatedName = updates.name !== undefined ? updates.name.trim() : (existing.name || '')
  const updatedContact = updates.contact !== undefined ? updates.contact.trim() : (existing.contact || '')

  const { data, error } = await supabaseAdmin
    .from('students')
    .update({
      name: updatedName,
      contact: updatedContact,
      updated_at: new Date().toISOString(),
    })
    .eq('id', studentId)
    .select()
    .single()

  if (error || !data) {
    return errorResponse(`Failed to update student: ${error?.message || 'Database error'}`, 500)
  }

  await refreshSingleStudentCache(supabaseAdmin, departmentId, data)

  return jsonResponse({ success: true, data: mapStudent(data) })
}

export async function handleDeleteStudent(
  supabaseAdmin: SupabaseClient,
  ctx: AcademicCallerContext,
  departmentId: string,
  studentId: string
): Promise<Response> {
  if (!ctx.isAdmin) return errorResponse('Unauthorized: Administrator privileges required.', 403)
  if (!studentId) return errorResponse('Student ID is required.', 400)

  const { data: existingDel } = await supabaseAdmin
    .from('students')
    .select('roll_number, year_id, class_id')
    .eq('id', studentId)
    .eq('department_id', departmentId)
    .maybeSingle()

  const { error } = await supabaseAdmin
    .from('students')
    .delete()
    .eq('id', studentId)
    .eq('department_id', departmentId)

  if (error) return errorResponse(`Failed to delete student: ${error.message}`, 500)

  const delKeys = [cacheKeys.studentsByDept(departmentId)]
  if (existingDel?.roll_number) {
    delKeys.push(cacheKeys.studentDashboard(existingDel.roll_number))
    delKeys.push(cacheKeys.rollAlias(existingDel.roll_number))
  }
  if (existingDel?.year_id) delKeys.push(cacheKeys.studentsByDeptYear(departmentId, existingDel.year_id))
  if (existingDel?.class_id) delKeys.push(cacheKeys.studentsForClass(departmentId, existingDel.class_id))
  await invalidateCache({ keys: delKeys })

  return jsonResponse({ success: true })
}

export async function handleDeleteStudentsForYear(
  supabaseAdmin: SupabaseClient,
  ctx: AcademicCallerContext,
  departmentId: string,
  yearId: string,
  entryType?: string
): Promise<Response> {
  if (!ctx.isAdmin) return errorResponse('Unauthorized: Administrator privileges required.', 403)
  if (!departmentId || !yearId) {
    return errorResponse('Department ID and Year ID are required.', 400)
  }

  let query = supabaseAdmin
    .from('students')
    .delete()
    .eq('department_id', departmentId)
    .eq('year_id', yearId)

  if (entryType) {
    query = query.eq('entry_type', entryType)
  }

  const { data, error } = await query.select('id')
  if (error) return errorResponse(`Failed to delete students: ${error.message}`, 500)

  await invalidateCache({
    keys: [
      cacheKeys.studentsByDept(departmentId),
      cacheKeys.studentsByDeptYear(departmentId, yearId),
    ],
  })

  return jsonResponse({ success: true, removedCount: (data || []).length })
}

export async function handleAssignStudentsToClass(
  supabaseAdmin: SupabaseClient,
  ctx: AcademicCallerContext,
  departmentId: string,
  yearId: string,
  classId: string,
  studentIds: string[]
): Promise<Response> {
  if (!ctx.isAdmin) return errorResponse('Unauthorized: Administrator privileges required.', 403)
  const now = new Date().toISOString()

  if (studentIds.length > 0) {
    await supabaseAdmin
      .from('students')
      .update({ class_id: classId, updated_at: now })
      .in('id', studentIds)
  }

  const targetSet = new Set(studentIds)
  const { data: prev } = await supabaseAdmin
    .from('students')
    .select('id, class_id')
    .eq('department_id', departmentId)
    .eq('year_id', yearId)
    .eq('class_id', classId)

  const toUnassign = (prev || []).filter((s: any) => !targetSet.has(s.id)).map((s: any) => s.id)
  if (toUnassign.length > 0) {
    await supabaseAdmin
      .from('students')
      .update({ class_id: null, updated_at: now })
      .in('id', toUnassign)
  }

  await invalidateCache({
    keys: [
      cacheKeys.studentsByDept(departmentId),
      cacheKeys.studentsByDeptYear(departmentId, yearId),
      cacheKeys.studentsForClass(departmentId, classId),
      cacheKeys.classesByDeptYear(departmentId, yearId),
    ],
  })

  return jsonResponse({ success: true })
}

export async function handleUnassignStudentsFromClass(
  supabaseAdmin: SupabaseClient,
  ctx: AcademicCallerContext,
  classId: string
): Promise<Response> {
  if (!ctx.isAdmin) return errorResponse('Unauthorized: Administrator privileges required.', 403)
  const { error } = await supabaseAdmin
    .from('students')
    .update({ class_id: null, updated_at: new Date().toISOString() })
    .eq('class_id', classId)

  if (error) return errorResponse(`Failed to unassign students: ${error.message}`, 500)
  await invalidateCache({ epochs: [cacheKeys.globalEpoch()] })
  return jsonResponse({ success: true })
}

export async function handleBulkUpdateStudentNames(
  supabaseAdmin: SupabaseClient,
  ctx: AcademicCallerContext,
  departmentId: string,
  yearId: string,
  entries: Array<{ studentId: string; name: string }>
): Promise<Response> {
  if (!ctx.isAdmin) return errorResponse('Unauthorized: Administrator privileges required.', 403)
  if (!departmentId || !yearId) {
    return errorResponse('Department ID and Year ID are required.', 400)
  }
  if (!Array.isArray(entries) || entries.length === 0) {
    return jsonResponse({ success: true, updated: [], failed: [] })
  }

  const { data: existingRows, error: fetchErr } = await supabaseAdmin
    .from('students')
    .select('id, roll_number, class_id')
    .eq('department_id', departmentId)
    .eq('year_id', yearId)

  if (fetchErr) {
    return errorResponse(`Failed to load target students: ${fetchErr.message}`, 500)
  }

  const existingById = new Map<string, { id: string; roll_number: string; class_id: string | null }>()
  for (const row of existingRows || []) {
    existingById.set(String(row.id), row)
  }

  const updated: any[] = []
  const failed: Array<{ studentId: string; error: string }> = []
  const cacheKeysToInvalidate = new Set<string>([
    cacheKeys.studentsByDept(departmentId),
    cacheKeys.studentsByDeptYear(departmentId, yearId),
  ])

  const now = new Date().toISOString()
  const chunkSize = 25

  for (let i = 0; i < entries.length; i += chunkSize) {
    const slice = entries.slice(i, i + chunkSize)
    const results = await Promise.all(
      slice.map(async (entry) => {
        const sid = String(entry.studentId || '').trim()
        const cleanName = String(entry.name || '').trim()
        const existing = existingById.get(sid)
        if (!existing) {
          return { ok: false as const, studentId: sid, error: 'Student not found in this department and year.' }
        }
        const { data, error } = await supabaseAdmin
          .from('students')
          .update({ name: cleanName, updated_at: now })
          .eq('id', sid)
          .eq('department_id', departmentId)
          .eq('year_id', yearId)
          .select()
          .single()

        if (error || !data) {
          return { ok: false as const, studentId: sid, error: error?.message || 'Database update failed.' }
        }
        return { ok: true as const, data, existing }
      })
    )

    for (const res of results) {
      if (res.ok) {
        updated.push(mapStudent(res.data))
        if (res.existing.roll_number) {
          cacheKeysToInvalidate.add(cacheKeys.studentDashboard(res.existing.roll_number))
        }
        if (res.existing.class_id) {
          cacheKeysToInvalidate.add(cacheKeys.studentsForClass(departmentId, res.existing.class_id))
        }
      } else {
        failed.push({ studentId: res.studentId, error: res.error })
      }
    }
  }

  await invalidateCache({ keys: Array.from(cacheKeysToInvalidate) })

  return jsonResponse({
    success: true,
    updated,
    failed,
  })
}
