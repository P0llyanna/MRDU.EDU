import { SupabaseClient } from "jsr:@supabase/supabase-js@2"
import { AcademicCallerContext, canAccessDepartment } from "../middleware/authorization.ts"
import { errorResponse, jsonResponse } from "../utils/response.ts"

export async function handleGetDepartments(
  supabaseAdmin: SupabaseClient,
  ctx: AcademicCallerContext
): Promise<Response> {
  let query = supabaseAdmin.from('departments').select('*').order('name', { ascending: true })

  if (!ctx.isAdmin) {
    if (ctx.role === 'cr' && ctx.departmentId) {
      query = query.eq('id', ctx.departmentId)
    } else if (ctx.role === 'faculty') {
      if (ctx.facultyDepartmentIds.length === 0) {
        return jsonResponse({ success: true, data: [] })
      }
      query = query.in('id', ctx.facultyDepartmentIds)
    } else {
      return jsonResponse({ success: true, data: [] })
    }
  }

  const { data, error } = await query
  if (error) return errorResponse(`Failed to load departments: ${error.message}`, 500)

  const departments = (data || []).map((row: any) => ({
    id: row.id,
    name: row.name,
    code: row.code ?? row.short_code ?? null,
    sectionCount: row.no_auto_sections ? 0 : (row.section_count ?? 0),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }))

  return jsonResponse({ success: true, data: departments })
}

export async function handleGetSections(
  supabaseAdmin: SupabaseClient,
  ctx: AcademicCallerContext,
  departmentId?: string
): Promise<Response> {
  if (departmentId && !canAccessDepartment(ctx, departmentId)) {
    return errorResponse('Unauthorized: Cannot access sections for this department.', 403)
  }

  let query = supabaseAdmin
    .from('department_sections')
    .select('*')
    .order('section_name', { ascending: true })

  if (departmentId) {
    query = query.eq('department_id', departmentId)
  } else if (!ctx.isAdmin) {
    if (ctx.role === 'cr' && ctx.departmentId) {
      query = query.eq('department_id', ctx.departmentId)
    } else if (ctx.role === 'faculty') {
      if (ctx.facultyDepartmentIds.length === 0) return jsonResponse({ success: true, data: [] })
      query = query.in('department_id', ctx.facultyDepartmentIds)
    } else {
      return jsonResponse({ success: true, data: [] })
    }
  }

  const { data, error } = await query
  if (error) return errorResponse(`Failed to load sections: ${error.message}`, 500)

  const sections = (data || []).map((row: any) => ({
    id: row.id,
    departmentId: row.department_id,
    sectionName: row.section_name,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }))

  return jsonResponse({ success: true, data: sections })
}
