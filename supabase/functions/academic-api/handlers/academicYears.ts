import { SupabaseClient } from "jsr:@supabase/supabase-js@2"
import { AcademicCallerContext, canAccessDepartment } from "../middleware/authorization.ts"
import { errorResponse, jsonResponse } from "../utils/response.ts"

function mapYear(row: any) {
  return {
    id: row.id,
    departmentId: row.department_id,
    name: row.name,
    order: row.order ?? 0,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

export async function handleGetYearsByDepartment(
  supabaseAdmin: SupabaseClient,
  ctx: AcademicCallerContext,
  departmentId: string
): Promise<Response> {
  if (!departmentId) return jsonResponse({ success: true, data: [] })
  if (!canAccessDepartment(ctx, departmentId)) {
    return errorResponse('Unauthorized: Cannot access academic years for this department.', 403)
  }

  const { data, error } = await supabaseAdmin
    .from('academic_years')
    .select('*')
    .eq('department_id', departmentId)
    .order('order', { ascending: true })
    .order('created_at', { ascending: true })

  if (error) return errorResponse(`Failed to load academic years: ${error.message}`, 500)
  return jsonResponse({ success: true, data: (data || []).map(mapYear) })
}

export async function handleAddYear(
  supabaseAdmin: SupabaseClient,
  ctx: AcademicCallerContext,
  departmentId: string,
  name: string
): Promise<Response> {
  if (!ctx.isAdmin) return errorResponse('Unauthorized: Administrator privileges required.', 403)
  const cleanName = (name || '').trim()
  if (!departmentId) return errorResponse('Department ID is required to add an academic year.', 400)
  if (!cleanName) return errorResponse('Academic year name cannot be empty.', 400)

  const { data: existing } = await supabaseAdmin
    .from('academic_years')
    .select('id, name, order')
    .eq('department_id', departmentId)

  const duplicate = (existing || []).some(
    (y: any) => String(y.name).trim().toLowerCase() === cleanName.toLowerCase()
  )
  if (duplicate) {
    return errorResponse(`Academic year "${cleanName}" already exists for this department.`, 409)
  }

  const now = new Date().toISOString()
  const yearId = crypto.randomUUID()
  const order = (existing || []).length + 1

  const { data, error } = await supabaseAdmin
    .from('academic_years')
    .insert({
      id: yearId,
      department_id: departmentId,
      name: cleanName,
      order,
      created_at: now,
      updated_at: now,
    })
    .select()
    .single()

  if (error || !data) {
    return errorResponse(`Failed to save academic year: ${error?.message || 'Database error'}`, 500)
  }

  return jsonResponse({ success: true, data: mapYear(data) }, 201)
}

export async function handleUpdateYear(
  supabaseAdmin: SupabaseClient,
  ctx: AcademicCallerContext,
  departmentId: string,
  yearId: string,
  newName: string
): Promise<Response> {
  if (!ctx.isAdmin) return errorResponse('Unauthorized: Administrator privileges required.', 403)
  const cleanName = (newName || '').trim()
  if (!departmentId || !yearId) return errorResponse('Department ID and Year ID are required.', 400)
  if (!cleanName) return errorResponse('Academic year name cannot be empty.', 400)

  const { data: currentYears } = await supabaseAdmin
    .from('academic_years')
    .select('id, name')
    .eq('department_id', departmentId)

  const existing = (currentYears || []).find((y: any) => y.id === yearId)
  if (!existing) return errorResponse('Academic year not found.', 404)

  const duplicate = (currentYears || []).some(
    (y: any) => y.id !== yearId && String(y.name).trim().toLowerCase() === cleanName.toLowerCase()
  )
  if (duplicate) {
    return errorResponse(`Another academic year with name "${cleanName}" already exists in this department.`, 409)
  }

  const { data, error } = await supabaseAdmin
    .from('academic_years')
    .update({ name: cleanName, updated_at: new Date().toISOString() })
    .eq('department_id', departmentId)
    .eq('id', yearId)
    .select()
    .single()

  if (error || !data) {
    return errorResponse(`Failed to update academic year: ${error?.message || 'Database error'}`, 500)
  }

  return jsonResponse({ success: true, data: mapYear(data) })
}

export async function handleDeleteYear(
  supabaseAdmin: SupabaseClient,
  ctx: AcademicCallerContext,
  departmentId: string,
  yearId: string
): Promise<Response> {
  if (!ctx.isAdmin) return errorResponse('Unauthorized: Administrator privileges required.', 403)
  if (!departmentId || !yearId) return errorResponse('Department ID and Year ID are required.', 400)

  const { error } = await supabaseAdmin
    .from('academic_years')
    .delete()
    .eq('department_id', departmentId)
    .eq('id', yearId)

  if (error) return errorResponse(`Failed to delete academic year: ${error.message}`, 500)
  return jsonResponse({ success: true })
}
