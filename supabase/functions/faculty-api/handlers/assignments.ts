import { SupabaseClient } from "jsr:@supabase/supabase-js@2"
import { CallerContext } from "../middleware/authorization.ts"
import { errorResponse, jsonResponse } from "../utils/response.ts"
import { hydrateFacultyByRow } from "./profile.ts"

export async function handleSaveAssignments(
  supabaseAdmin: SupabaseClient,
  ctx: CallerContext,
  facultyId: string,
  departmentIds: string[],
  assignments: Array<{ departmentId: string; yearId: string; subjectId?: string; classId?: string }>
): Promise<Response> {
  if (!ctx.isAdmin) {
    return errorResponse('Unauthorized: Administrator privileges required.', 403)
  }
  if (!facultyId) {
    return errorResponse('Faculty ID is required.', 400)
  }

  const now = new Date().toISOString()

  const deptRows = (departmentIds || []).map((deptId) => ({
    faculty_id: facultyId,
    department_id: deptId,
    created_at: now,
  }))

  const yearSet = new Set<string>()
  const yearRows: any[] = []
  for (const a of assignments || []) {
    if (a.yearId) {
      const key = `${a.departmentId}:${a.yearId}`
      if (!yearSet.has(key)) {
        yearSet.add(key)
        yearRows.push({
          faculty_id: facultyId,
          department_id: a.departmentId,
          year_id: a.yearId,
          created_at: now,
        })
      }
    }
  }

  const subjSet = new Set<string>()
  const subjRows: any[] = []
  for (const a of assignments || []) {
    if (a.subjectId && a.yearId) {
      const key = `${a.departmentId}:${a.yearId}:${a.subjectId}`
      if (!subjSet.has(key)) {
        subjSet.add(key)
        subjRows.push({
          faculty_id: facultyId,
          department_id: a.departmentId,
          year_id: a.yearId,
          subject_id: a.subjectId,
          created_at: now,
        })
      }
    }
  }

  const classSet = new Set<string>()
  const classRows: any[] = []
  for (const a of assignments || []) {
    if (a.classId && a.yearId) {
      const key = `${a.departmentId}:${a.yearId}:${a.classId}`
      if (!classSet.has(key)) {
        classSet.add(key)
        classRows.push({
          faculty_id: facultyId,
          department_id: a.departmentId,
          year_id: a.yearId,
          class_id: a.classId,
          created_at: now,
        })
      }
    }
  }

  await Promise.all([
    supabaseAdmin.from('faculty_department_assignments').delete().eq('faculty_id', facultyId),
    supabaseAdmin.from('faculty_year_assignments').delete().eq('faculty_id', facultyId),
    supabaseAdmin.from('faculty_subject_assignments').delete().eq('faculty_id', facultyId),
    supabaseAdmin.from('faculty_class_assignments').delete().eq('faculty_id', facultyId),
  ])

  const inserts: PromiseLike<any>[] = []
  if (deptRows.length > 0) inserts.push(supabaseAdmin.from('faculty_department_assignments').insert(deptRows))
  if (yearRows.length > 0) inserts.push(supabaseAdmin.from('faculty_year_assignments').insert(yearRows))
  if (subjRows.length > 0) inserts.push(supabaseAdmin.from('faculty_subject_assignments').insert(subjRows))
  if (classRows.length > 0) inserts.push(supabaseAdmin.from('faculty_class_assignments').insert(classRows))

  const results = await Promise.all(inserts)
  for (const res of results) {
    if (res?.error) {
      return errorResponse(`Failed to save assignments: ${res.error.message}`, 500)
    }
  }

  return jsonResponse({ success: true })
}

export async function handleToggleStatus(
  supabaseAdmin: SupabaseClient,
  ctx: CallerContext,
  id: string,
  setActive?: boolean
): Promise<Response> {
  if (!ctx.isAdmin) {
    return errorResponse('Unauthorized: Administrator privileges required.', 403)
  }
  if (!id) {
    return errorResponse('Faculty ID is required.', 400)
  }

  const { data: existing, error: fetchErr } = await supabaseAdmin
    .from('faculty_profiles')
    .select('*')
    .eq('id', id)
    .maybeSingle()

  if (fetchErr) return errorResponse(fetchErr.message, 500)
  if (!existing) return errorResponse('Faculty account not found.', 404)

  const nextStatus = setActive !== undefined ? !!setActive : !existing.is_active

  const { data: updated, error: updErr } = await supabaseAdmin
    .from('faculty_profiles')
    .update({
      is_active: nextStatus,
      updated_at: new Date().toISOString(),
    })
    .eq('id', id)
    .select('*')
    .single()

  if (updErr || !updated) {
    return errorResponse(`Failed to update faculty status: ${updErr?.message || 'Unknown error'}`, 500)
  }

  const hydrated = await hydrateFacultyByRow(supabaseAdmin, updated)
  return jsonResponse({ success: true, data: hydrated })
}
