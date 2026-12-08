import { SupabaseClient } from "jsr:@supabase/supabase-js@2"
import { CallerContext, canAccessFacultyId } from "../middleware/authorization.ts"
import { errorResponse, jsonResponse } from "../utils/response.ts"
import { hydrateFacultyByRow } from "./profile.ts"

export async function handleGetAuthorizedDashboardData(
  supabaseAdmin: SupabaseClient,
  ctx: CallerContext,
  facultyId: string
): Promise<Response> {
  if (!facultyId) return errorResponse('Faculty ID is required.', 400)
  if (!canAccessFacultyId(ctx, facultyId)) {
    return errorResponse('Unauthorized: Cannot access another faculty dashboard.', 403)
  }

  const { data: row, error: facErr } = await supabaseAdmin
    .from('faculty_profiles')
    .select('*')
    .eq('id', facultyId)
    .maybeSingle()

  if (facErr) return errorResponse(facErr.message, 500)
  if (!row) return errorResponse('Faculty profile not found.', 404)
  if (!row.is_active) {
    return errorResponse('This faculty account has been deactivated. Please contact an administrator.', 403)
  }

  const faculty = await hydrateFacultyByRow(supabaseAdmin, row)

  // 1. Authorized departments
  let authorizedDepartments: { id: string; name: string }[] = []
  if (faculty.departmentIds.length > 0) {
    const { data: depts } = await supabaseAdmin
      .from('departments')
      .select('id, name')
      .in('id', faculty.departmentIds)
      .order('name', { ascending: true })
    authorizedDepartments = (depts || []).map((d: any) => ({ id: d.id, name: d.name }))
  }

  // 2. Authorized years
  let authorizedYears: { id: string; departmentId: string; name: string }[] = []
  if (faculty.yearIds.length > 0 && faculty.departmentIds.length > 0) {
    const { data: years } = await supabaseAdmin
      .from('academic_years')
      .select('id, department_id, name, order, created_at')
      .in('department_id', faculty.departmentIds)
      .in('id', faculty.yearIds)
      .order('order', { ascending: true })
      .order('created_at', { ascending: true })

    authorizedYears = (years || []).map((y: any) => ({
      id: y.id,
      departmentId: y.department_id,
      name: y.name,
    }))
  }

  // 3. Authorized subjects (scoped by year via department_year_subjects when present)
  const authorizedSubjects: {
    id: string
    departmentId: string
    yearId: string
    name: string
    code: string | null
  }[] = []

  if (faculty.subjectIds.length > 0 && authorizedYears.length > 0) {
    const deptIds = Array.from(new Set(authorizedYears.map((y) => y.departmentId)))
    const [subjectsRes, yearAssocRes] = await Promise.all([
      supabaseAdmin
        .from('subjects')
        .select('id, department_id, name, code')
        .in('department_id', deptIds)
        .in('id', faculty.subjectIds)
        .order('name', { ascending: true }),
      supabaseAdmin
        .from('department_year_subjects')
        .select('department_id, year_id, subject_id')
        .in('department_id', deptIds)
        .in('year_id', authorizedYears.map((y) => y.id)),
    ])

    const subjectsList = subjectsRes.data || []
    const yearAssocs = yearAssocRes.data || []

    for (const yr of authorizedYears) {
      const mappedForYear = yearAssocs
        .filter((a: any) => a.department_id === yr.departmentId && a.year_id === yr.id)
        .map((a: any) => a.subject_id)

      const deptSubjects = subjectsList.filter((s: any) => s.department_id === yr.departmentId)
      const matching = mappedForYear.length > 0
        ? deptSubjects.filter((s: any) => mappedForYear.includes(s.id))
        : deptSubjects

      for (const sub of matching) {
        authorizedSubjects.push({
          id: sub.id,
          departmentId: yr.departmentId,
          yearId: yr.id,
          name: sub.name,
          code: sub.code || null,
        })
      }
    }
  }

  // 4. Authorized classes (all classes belonging to the faculty's assigned departments and academic years)
  const authorizedClasses: {
    id: string
    departmentId: string
    yearId: string
    name: string
    studentCount?: number
  }[] = []

  if (faculty.departmentIds.length > 0 && authorizedYears.length > 0) {
    const authorizedYearPairs = new Set(
      authorizedYears.map((y) => `${y.departmentId}::${y.id}`)
    )
    const { data: classes } = await supabaseAdmin
      .from('department_classes')
      .select('id, department_id, year_id, name, student_count')
      .in('department_id', faculty.departmentIds)
      .in('year_id', authorizedYears.map((y) => y.id))

    const matching = (classes || []).filter((cls: any) =>
      authorizedYearPairs.has(`${cls.department_id}::${cls.year_id}`)
    )

    const sorted = matching.sort((a: any, b: any) =>
      String(a.name).localeCompare(String(b.name), undefined, { numeric: true, sensitivity: 'base' })
    )

    for (const cls of sorted) {
      authorizedClasses.push({
        id: cls.id,
        departmentId: cls.department_id,
        yearId: cls.year_id,
        name: cls.name,
        studentCount: cls.student_count || 0,
      })
    }
  }

  return jsonResponse({
    success: true,
    data: {
      faculty,
      departments: authorizedDepartments,
      years: authorizedYears,
      subjects: authorizedSubjects,
      classes: authorizedClasses,
    },
  })
}

export async function handleVerifyAccess(
  supabaseAdmin: SupabaseClient,
  ctx: CallerContext,
  facultyId: string,
  scope: 'department' | 'subject' | 'class',
  targetId: string
): Promise<Response> {
  if (!facultyId || !targetId) {
    return jsonResponse({ success: true, authorized: false })
  }
  if (!canAccessFacultyId(ctx, facultyId)) {
    return errorResponse('Unauthorized: Cannot verify access for another faculty account.', 403)
  }

  const { data: profile } = await supabaseAdmin
    .from('faculty_profiles')
    .select('id, is_active')
    .eq('id', facultyId)
    .maybeSingle()

  if (!profile || !profile.is_active) {
    return jsonResponse({ success: true, authorized: false })
  }

  if (scope === 'class') {
    const { data: cls } = await supabaseAdmin
      .from('department_classes')
      .select('id, department_id, year_id')
      .eq('id', targetId)
      .maybeSingle()

    if (!cls) {
      return jsonResponse({ success: true, authorized: false })
    }

    const [yearMatchRes, classMatchRes] = await Promise.all([
      supabaseAdmin
        .from('faculty_year_assignments')
        .select('id')
        .eq('faculty_id', facultyId)
        .eq('department_id', cls.department_id)
        .eq('year_id', cls.year_id)
        .maybeSingle(),
      supabaseAdmin
        .from('faculty_class_assignments')
        .select('id')
        .eq('faculty_id', facultyId)
        .eq('class_id', targetId)
        .maybeSingle(),
    ])

    return jsonResponse({
      success: true,
      authorized: !!(yearMatchRes.data || classMatchRes.data),
    })
  }

  const tableMap = {
    department: { table: 'faculty_department_assignments', col: 'department_id' },
    subject: { table: 'faculty_subject_assignments', col: 'subject_id' },
  } as const

  const target = tableMap[scope]
  const { data: match } = await supabaseAdmin
    .from(target.table)
    .select('id')
    .eq('faculty_id', facultyId)
    .eq(target.col, targetId)
    .maybeSingle()

  return jsonResponse({ success: true, authorized: !!match })
}
