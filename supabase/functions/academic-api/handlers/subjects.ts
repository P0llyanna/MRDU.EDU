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

function mapSubject(row: any, yearId?: string) {
  return {
    id: row.id,
    departmentId: row.department_id,
    ...(yearId ? { yearId } : {}),
    name: row.name,
    code: row.code ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

export async function handleGetSubjects(
  supabaseAdmin: SupabaseClient,
  ctx: AcademicCallerContext,
  departmentId?: string
): Promise<Response> {
  let targetDeptId = departmentId

  if (!targetDeptId && ctx.role === 'cr' && ctx.departmentId) {
    targetDeptId = ctx.departmentId
  }

  if (targetDeptId && targetDeptId !== 'all' && !canAccessDepartment(ctx, targetDeptId)) {
    return errorResponse('Unauthorized: Cannot access subjects for this department.', 403)
  }

  let query = supabaseAdmin.from('subjects').select('*').order('name', { ascending: true })
  if (targetDeptId && targetDeptId !== 'all') {
    const cacheKey = cacheKeys.subjectsByDept(targetDeptId)
    const cached = await cacheGet<any[]>(cacheKey)
    if (cached) {
      return jsonResponse({ success: true, data: cached }, 200, { 'X-Cache': 'HIT' })
    }
    query = query.eq('department_id', targetDeptId)
  } else if (!ctx.isAdmin) {
    if (ctx.role === 'faculty') {
      if (ctx.facultyDepartmentIds.length === 0) return jsonResponse({ success: true, data: [] })
      query = query.in('department_id', ctx.facultyDepartmentIds)
    } else if (ctx.role === 'cr' && ctx.departmentId) {
      query = query.eq('department_id', ctx.departmentId)
    }
  }

  const { data, error } = await query
  if (error) return errorResponse(`Failed to load subjects: ${error.message}`, 500)

  const mapped = (data || []).map((r: any) => mapSubject(r))
  if (targetDeptId && targetDeptId !== 'all') {
    await cacheSet(cacheKeys.subjectsByDept(targetDeptId), mapped, CACHE_TTLS.ACADEMIC_META)
  }
  return jsonResponse({ success: true, data: mapped }, 200, {
    'X-Cache': targetDeptId && targetDeptId !== 'all' ? 'MISS' : 'BYPASS',
  })
}

export async function handleGetYearSubjects(
  supabaseAdmin: SupabaseClient,
  ctx: AcademicCallerContext,
  departmentId: string,
  yearId: string
): Promise<Response> {
  if (!departmentId || !yearId) return jsonResponse({ success: true, data: [] })
  if (!canAccessDepartment(ctx, departmentId)) {
    return errorResponse('Unauthorized: Cannot access subjects for this department.', 403)
  }

  const [subjectsRes, assocRes] = await Promise.all([
    supabaseAdmin.from('subjects').select('*').eq('department_id', departmentId).order('name', { ascending: true }),
    supabaseAdmin.from('department_year_subjects').select('subject_id').eq('department_id', departmentId).eq('year_id', yearId),
  ])

  if (subjectsRes.error) {
    return errorResponse(`Failed to load subjects: ${subjectsRes.error.message}`, 500)
  }

  const dbSubjects = (subjectsRes.data || []).map((r: any) => mapSubject(r, yearId))
  if (dbSubjects.length === 0) return jsonResponse({ success: true, data: [] })

  const mappedIds = (assocRes.data || []).map((r: any) => r.subject_id)
  if (mappedIds.length > 0) {
    const map = new Map(dbSubjects.map((s) => [s.id, s]))
    const valid = mappedIds.map((id: string) => map.get(id)).filter(Boolean)
    valid.sort((a: any, b: any) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }))
    return jsonResponse({ success: true, data: valid })
  }

  return jsonResponse({ success: true, data: dbSubjects })
}

export async function handleCreateSubject(
  supabaseAdmin: SupabaseClient,
  ctx: AcademicCallerContext,
  departmentId: string,
  name: string,
  code?: string | null
): Promise<Response> {
  if (!ctx.isAdmin) return errorResponse('Unauthorized: Administrator privileges required.', 403)
  const cleanName = (name || '').trim()
  const cleanCode = code && code.trim() ? code.trim().toUpperCase() : null

  if (!departmentId) return errorResponse('Department ID is required.', 400)
  if (!cleanName) return errorResponse('Subject name cannot be empty.', 400)

  const { data: existing } = await supabaseAdmin
    .from('subjects')
    .select('id, name')
    .eq('department_id', departmentId)
    .ilike('name', cleanName)
    .maybeSingle()

  if (existing) {
    return errorResponse(`Subject "${cleanName}" already exists in this department.`, 409)
  }

  const now = new Date().toISOString()
  const { data, error } = await supabaseAdmin
    .from('subjects')
    .insert({
      department_id: departmentId,
      name: cleanName,
      code: cleanCode,
      created_at: now,
      updated_at: now,
    })
    .select()
    .single()

  if (error || !data) {
    return errorResponse(`Failed to create subject: ${error?.message || 'Database error'}`, 500)
  }

  return jsonResponse({ success: true, data: mapSubject(data) }, 201)
}

export async function handleAddYearSubject(
  supabaseAdmin: SupabaseClient,
  ctx: AcademicCallerContext,
  departmentId: string,
  yearId: string,
  name: string,
  code?: string | null
): Promise<Response> {
  if (!ctx.isAdmin) return errorResponse('Unauthorized: Administrator privileges required.', 403)
  const cleanName = (name || '').trim()
  const cleanCode = code && code.trim() ? code.trim().toUpperCase() : null

  if (!departmentId || !yearId) {
    return errorResponse('Department ID and Year ID are required to add a subject.', 400)
  }
  if (!cleanName) return errorResponse('Subject name cannot be empty.', 400)

  // Check existing subject in department
  const { data: existingDeptSubj } = await supabaseAdmin
    .from('subjects')
    .select('*')
    .eq('department_id', departmentId)
    .ilike('name', cleanName)
    .maybeSingle()

  let subjectRow = existingDeptSubj
  if (!subjectRow) {
    const now = new Date().toISOString()
    const { data: inserted, error: insErr } = await supabaseAdmin
      .from('subjects')
      .insert({
        department_id: departmentId,
        name: cleanName,
        code: cleanCode,
        created_at: now,
        updated_at: now,
      })
      .select()
      .single()

    if (insErr || !inserted) {
      return errorResponse(`Failed to create subject: ${insErr?.message || 'Database error'}`, 500)
    }
    subjectRow = inserted
  }

  await supabaseAdmin.from('department_year_subjects').upsert(
    {
      department_id: departmentId,
      year_id: yearId,
      subject_id: subjectRow.id,
    },
    { onConflict: 'department_id,year_id,subject_id' }
  )

  return jsonResponse({ success: true, data: mapSubject(subjectRow, yearId) }, 201)
}

export async function handleUpdateSubject(
  supabaseAdmin: SupabaseClient,
  ctx: AcademicCallerContext,
  id: string,
  name: string,
  code?: string | null
): Promise<Response> {
  if (!ctx.isAdmin) return errorResponse('Unauthorized: Administrator privileges required.', 403)
  const cleanName = (name || '').trim()
  const cleanCode = code && code.trim() ? code.trim().toUpperCase() : null

  if (!id) return errorResponse('Subject ID is required.', 400)
  if (!cleanName) return errorResponse('Subject name cannot be empty.', 400)

  const { data, error } = await supabaseAdmin
    .from('subjects')
    .update({
      name: cleanName,
      code: cleanCode,
      updated_at: new Date().toISOString(),
    })
    .eq('id', id)
    .select()
    .single()

  if (error || !data) {
    return errorResponse(`Failed to update subject: ${error?.message || 'Database error'}`, 500)
  }

  await invalidateCache({
    keys: [cacheKeys.subjectsByDept(data.department_id)],
    epochs: [cacheKeys.deptEpoch(data.department_id)],
  })

  return jsonResponse({ success: true, data: mapSubject(data) })
}

export async function handleDeleteSubject(
  supabaseAdmin: SupabaseClient,
  ctx: AcademicCallerContext,
  id: string,
  departmentId?: string
): Promise<Response> {
  if (!ctx.isAdmin) return errorResponse('Unauthorized: Administrator privileges required.', 403)
  if (!id) return errorResponse('Subject ID is required.', 400)

  if (departmentId) {
    await supabaseAdmin
      .from('department_year_subjects')
      .delete()
      .eq('department_id', departmentId)
      .eq('subject_id', id)
  } else {
    await supabaseAdmin.from('department_year_subjects').delete().eq('subject_id', id)
  }

  const { error } = await supabaseAdmin.from('subjects').delete().eq('id', id)
  if (error) return errorResponse(`Failed to delete subject: ${error.message}`, 500)

  await invalidateCache({
    keys: departmentId ? [cacheKeys.subjectsByDept(departmentId)] : [],
    epochs: [departmentId ? cacheKeys.deptEpoch(departmentId) : cacheKeys.globalEpoch()],
  })

  return jsonResponse({ success: true })
}

export async function handleDeleteSubjectsForYear(
  supabaseAdmin: SupabaseClient,
  ctx: AcademicCallerContext,
  departmentId: string,
  yearId: string
): Promise<Response> {
  if (!ctx.isAdmin) return errorResponse('Unauthorized: Administrator privileges required.', 403)
  if (!departmentId || !yearId) return errorResponse('Department ID and Year ID are required.', 400)

  const { error } = await supabaseAdmin
    .from('department_year_subjects')
    .delete()
    .eq('department_id', departmentId)
    .eq('year_id', yearId)

  if (error) return errorResponse(`Failed to delete year subject mappings: ${error.message}`, 500)
  await invalidateCache({
    keys: [cacheKeys.subjectsByDept(departmentId)],
    epochs: [cacheKeys.deptEpoch(departmentId)],
  })
  return jsonResponse({ success: true })
}
