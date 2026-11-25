import { SupabaseClient } from "jsr:@supabase/supabase-js@2"
import { CallerContext, canAccessFacultyId } from "../middleware/authorization.ts"
import { errorResponse, jsonResponse } from "../utils/response.ts"

export interface HydratedAssignment {
  departmentId: string
  yearId: string
  subjectId?: string
  classId?: string
}

export async function hydrateFacultyByRow(
  supabaseAdmin: SupabaseClient,
  row: any
) {
  const id = row.id
  const [deptsRes, yearsRes, subjsRes, classesRes] = await Promise.all([
    supabaseAdmin.from('faculty_department_assignments').select('*').eq('faculty_id', id),
    supabaseAdmin.from('faculty_year_assignments').select('*').eq('faculty_id', id),
    supabaseAdmin.from('faculty_subject_assignments').select('*').eq('faculty_id', id),
    supabaseAdmin.from('faculty_class_assignments').select('*').eq('faculty_id', id),
  ])

  const dAssocs = deptsRes.data || []
  const yAssocs = yearsRes.data || []
  const sAssocs = subjsRes.data || []
  const cAssocs = classesRes.data || []

  const departmentIds = Array.from(new Set(dAssocs.map((d: any) => d.department_id)))
  const yearIds = Array.from(new Set(yAssocs.map((y: any) => y.year_id)))
  const subjectIds = Array.from(new Set(sAssocs.map((s: any) => s.subject_id)))
  const classIds = Array.from(new Set(cAssocs.map((c: any) => c.class_id)))

  const assignments: HydratedAssignment[] = []

  for (const deptId of departmentIds) {
    const dYears = yAssocs.filter((y: any) => y.department_id === deptId)

    for (const y of dYears) {
      const ySubs = sAssocs.filter((s: any) => s.department_id === deptId && s.year_id === y.year_id)
      const yClasses = cAssocs.filter((c: any) => c.department_id === deptId && c.year_id === y.year_id)

      for (const s of ySubs) {
        if (yClasses.length > 0) {
          for (const c of yClasses) {
            assignments.push({
              departmentId: deptId,
              yearId: y.year_id,
              subjectId: s.subject_id,
              classId: c.class_id,
            })
          }
        } else {
          assignments.push({
            departmentId: deptId,
            yearId: y.year_id,
            subjectId: s.subject_id,
          })
        }
      }

      if (ySubs.length === 0 && yClasses.length > 0) {
        for (const c of yClasses) {
          assignments.push({
            departmentId: deptId,
            yearId: y.year_id,
            classId: c.class_id,
          })
        }
      }

      if (ySubs.length === 0 && yClasses.length === 0) {
        assignments.push({
          departmentId: deptId,
          yearId: y.year_id,
        })
      }
    }

    if (dYears.length === 0) {
      assignments.push({
        departmentId: deptId,
        yearId: '',
      })
    }
  }

  return {
    id: row.id,
    name: row.name,
    username: row.username,
    role: 'faculty' as const,
    isActive: row.is_active,
    mustChangePassword: row.must_change_password ?? false,
    departmentIds,
    yearIds,
    subjectIds,
    classIds,
    assignments,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

export async function handleGetFacultyList(
  supabaseAdmin: SupabaseClient,
  ctx: CallerContext
): Promise<Response> {
  if (!ctx.isAdmin) {
    return errorResponse('Unauthorized: Administrator privileges required.', 403)
  }

  const [profilesRes, deptsRes, yearsRes, subjsRes, classesRes] = await Promise.all([
    supabaseAdmin.from('faculty_profiles').select('*').order('name', { ascending: true }),
    supabaseAdmin.from('faculty_department_assignments').select('*'),
    supabaseAdmin.from('faculty_year_assignments').select('*'),
    supabaseAdmin.from('faculty_subject_assignments').select('*'),
    supabaseAdmin.from('faculty_class_assignments').select('*'),
  ])

  if (profilesRes.error) {
    return errorResponse(`Failed to fetch faculty list: ${profilesRes.error.message}`, 500)
  }

  const allDepts = deptsRes.data || []
  const allYears = yearsRes.data || []
  const allSubjs = subjsRes.data || []
  const allClasses = classesRes.data || []

  const list = (profilesRes.data || []).map((row: any) => {
    const id = row.id
    const dAssocs = allDepts.filter((d: any) => d.faculty_id === id)
    const yAssocs = allYears.filter((y: any) => y.faculty_id === id)
    const sAssocs = allSubjs.filter((s: any) => s.faculty_id === id)
    const cAssocs = allClasses.filter((c: any) => c.faculty_id === id)

    const departmentIds = Array.from(new Set(dAssocs.map((d: any) => d.department_id)))
    const yearIds = Array.from(new Set(yAssocs.map((y: any) => y.year_id)))
    const subjectIds = Array.from(new Set(sAssocs.map((s: any) => s.subject_id)))
    const classIds = Array.from(new Set(cAssocs.map((c: any) => c.class_id)))

    const assignments: HydratedAssignment[] = []
    for (const deptId of departmentIds) {
      const dYears = yAssocs.filter((y: any) => y.department_id === deptId)
      for (const y of dYears) {
        const ySubs = sAssocs.filter((s: any) => s.department_id === deptId && s.year_id === y.year_id)
        const yClasses = cAssocs.filter((c: any) => c.department_id === deptId && c.year_id === y.year_id)
        for (const s of ySubs) {
          if (yClasses.length > 0) {
            for (const c of yClasses) {
              assignments.push({ departmentId: deptId, yearId: y.year_id, subjectId: s.subject_id, classId: c.class_id })
            }
          } else {
            assignments.push({ departmentId: deptId, yearId: y.year_id, subjectId: s.subject_id })
          }
        }
        if (ySubs.length === 0 && yClasses.length > 0) {
          for (const c of yClasses) {
            assignments.push({ departmentId: deptId, yearId: y.year_id, classId: c.class_id })
          }
        }
        if (ySubs.length === 0 && yClasses.length === 0) {
          assignments.push({ departmentId: deptId, yearId: y.year_id })
        }
      }
      if (dYears.length === 0) {
        assignments.push({ departmentId: deptId, yearId: '' })
      }
    }

    return {
      id: row.id,
      name: row.name,
      username: row.username,
      role: 'faculty' as const,
      isActive: row.is_active,
      mustChangePassword: row.must_change_password ?? false,
      departmentIds,
      yearIds,
      subjectIds,
      classIds,
      assignments,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    }
  })

  return jsonResponse({ success: true, data: list })
}

export async function handleGetFacultyById(
  supabaseAdmin: SupabaseClient,
  ctx: CallerContext,
  id: string
): Promise<Response> {
  if (!id) return errorResponse('Faculty ID is required.', 400)
  if (!canAccessFacultyId(ctx, id)) {
    return errorResponse('Unauthorized: Cannot access another faculty profile.', 403)
  }

  const { data: row, error } = await supabaseAdmin
    .from('faculty_profiles')
    .select('*')
    .eq('id', id)
    .maybeSingle()

  if (error) return errorResponse(error.message, 500)
  if (!row) return jsonResponse({ success: true, data: null })

  const hydrated = await hydrateFacultyByRow(supabaseAdmin, row)
  return jsonResponse({ success: true, data: hydrated })
}

export async function handleGetFacultyByUsername(
  supabaseAdmin: SupabaseClient,
  ctx: CallerContext,
  username: string
): Promise<Response> {
  const cleanUser = username.trim().toLowerCase()
  if (!cleanUser) return jsonResponse({ success: true, data: null })

  const { data: row, error } = await supabaseAdmin
    .from('faculty_profiles')
    .select('*')
    .ilike('username', cleanUser)
    .maybeSingle()

  if (error) return errorResponse(error.message, 500)
  if (!row) return jsonResponse({ success: true, data: null })

  if (!canAccessFacultyId(ctx, row.id)) {
    return errorResponse('Unauthorized: Cannot access another faculty profile.', 403)
  }

  const hydrated = await hydrateFacultyByRow(supabaseAdmin, row)
  return jsonResponse({ success: true, data: hydrated })
}

export async function handleGetFacultyByUserId(
  supabaseAdmin: SupabaseClient,
  ctx: CallerContext,
  userId: string
): Promise<Response> {
  if (!userId) return jsonResponse({ success: true, data: null })
  if (!ctx.isAdmin && ctx.userId !== userId) {
    return errorResponse('Unauthorized: Cannot access another user profile.', 403)
  }

  const { data: row, error } = await supabaseAdmin
    .from('faculty_profiles')
    .select('*')
    .eq('user_id', userId)
    .maybeSingle()

  if (error) return errorResponse(error.message, 500)
  if (!row) return jsonResponse({ success: true, data: null })

  const hydrated = await hydrateFacultyByRow(supabaseAdmin, row)
  return jsonResponse({ success: true, data: hydrated })
}

export async function handleCheckUsernameUnique(
  supabaseAdmin: SupabaseClient,
  username: string,
  excludeFacultyId?: string
): Promise<Response> {
  const cleanUser = username.trim().toLowerCase()
  if (!cleanUser) return jsonResponse({ success: true, isUnique: false })

  let facQuery = supabaseAdmin
    .from('faculty_profiles')
    .select('id')
    .ilike('username', cleanUser)

  if (excludeFacultyId) {
    facQuery = facQuery.neq('id', excludeFacultyId)
  }

  const [facRes, crRes] = await Promise.all([
    facQuery.maybeSingle(),
    supabaseAdmin.from('cr_profiles').select('id').ilike('username', cleanUser).maybeSingle(),
  ])

  const isUnique = !facRes.data && !crRes.data
  return jsonResponse({ success: true, isUnique })
}
