import { SupabaseClient } from "jsr:@supabase/supabase-js@2"

export interface TaskCallerContext {
  userId: string
  role: 'admin' | 'cr' | 'faculty' | 'service'
  isAdmin: boolean
  departmentId: string | null
  crClassId: string | null
  crClassAliases: string[]
  facultyId: string | null
  facultyName: string | null
  facultySubjectIds: string[]
  facultyClassIds: string[]
  facultyYearKeys: string[]
}

export async function authorizeTaskCaller(
  req: Request,
  supabaseAdmin: SupabaseClient,
  serviceRoleKey: string
): Promise<{ ctx?: TaskCallerContext; error?: string; status?: number }> {
  const authHeader = req.headers.get('authorization')
  if (!authHeader) {
    return { error: 'Missing Authorization header.', status: 401 }
  }

  const token = authHeader.replace(/^Bearer\s+/i, '').trim()
  if (!token) {
    return { error: 'Invalid Authorization header.', status: 401 }
  }

  if (token === serviceRoleKey) {
    return {
      ctx: {
        userId: 'service-role',
        role: 'service',
        isAdmin: true,
        departmentId: null,
        crClassId: null,
        crClassAliases: [],
        facultyId: null,
        facultyName: null,
        facultySubjectIds: [],
        facultyClassIds: [],
        facultyYearKeys: [],
      },
    }
  }

  const { data: { user }, error: userError } = await supabaseAdmin.auth.getUser(token)
  if (userError || !user) {
    return { error: 'Invalid or expired authentication session.', status: 401 }
  }

  if (user.app_metadata?.role === 'admin') {
    return {
      ctx: {
        userId: user.id,
        role: 'admin',
        isAdmin: true,
        departmentId: null,
        crClassId: null,
        crClassAliases: [],
        facultyId: null,
        facultyName: null,
        facultySubjectIds: [],
        facultyClassIds: [],
        facultyYearKeys: [],
      },
    }
  }

  const { data: crProfile } = await supabaseAdmin
    .from('cr_profiles')
    .select('role, department_id, section_id, class_name, dept_code, starting_roll_no, ending_roll_no')
    .eq('id', user.id)
    .maybeSingle()

  if (crProfile?.role === 'admin') {
    return {
      ctx: {
        userId: user.id,
        role: 'admin',
        isAdmin: true,
        departmentId: null,
        crClassId: null,
        crClassAliases: [],
        facultyId: null,
        facultyName: null,
        facultySubjectIds: [],
        facultyClassIds: [],
        facultyYearKeys: [],
      },
    }
  }

  if (crProfile) {
    let crClassId: string | null = crProfile.section_id ? String(crProfile.section_id) : null
    const canonicalAliasSet = new Set<string>()
    if (crProfile.section_id) canonicalAliasSet.add(String(crProfile.section_id))

    if (crProfile.department_id && crProfile.class_name) {
      const { data: deptClasses = [] } = await supabaseAdmin
        .from('department_classes')
        .select('id, name, year_id, regular_first_roll, regular_last_roll, assigned_roll_numbers')
        .eq('department_id', crProfile.department_id)
        .ilike('name', crProfile.class_name.trim())

      let resolvedClass: any = null
      if (deptClasses && deptClasses.length === 1) {
        resolvedClass = deptClasses[0]
      } else if (deptClasses && deptClasses.length > 1) {
        // Disambiguate same-named classes across academic years using section_id or roll range
        resolvedClass =
          deptClasses.find((c: any) => crProfile.section_id && String(c.id) === String(crProfile.section_id)) ||
          deptClasses.find((c: any) => {
            if (!crProfile.starting_roll_no || !crProfile.ending_roll_no) return false
            const crStart = String(crProfile.starting_roll_no).trim()
            const crEnd = String(crProfile.ending_roll_no).trim()
            const clsFirst = String(c.regular_first_roll || '').trim()
            const clsLast = String(c.regular_last_roll || '').trim()
            if (clsFirst && clsLast && clsFirst.endsWith(crStart) && clsLast.endsWith(crEnd)) {
              return true
            }
            if (Array.isArray(c.assigned_roll_numbers) && crProfile.dept_code) {
              const prefix = String(crProfile.dept_code).trim().toUpperCase()
              const startInt = parseInt(crStart, 10)
              return c.assigned_roll_numbers.some((r: string) => {
                const ru = String(r).trim().toUpperCase()
                if (!ru.startsWith(prefix)) return false
                const suffix = ru.slice(prefix.length)
                return /^\d+$/.test(suffix) && !isNaN(startInt) && parseInt(suffix, 10) === startInt
              })
            }
            return false
          }) ||
          null
      }

      if (resolvedClass?.id) {
        crClassId = String(resolvedClass.id)
        canonicalAliasSet.add(String(resolvedClass.id))
      }
    }

    if (canonicalAliasSet.size === 0 && crProfile.class_name) {
      canonicalAliasSet.add(String(crProfile.class_name).trim())
    }

    return {
      ctx: {
        userId: user.id,
        role: 'cr',
        isAdmin: false,
        departmentId: crProfile.department_id || null,
        crClassId,
        crClassAliases: Array.from(canonicalAliasSet).filter(Boolean),
        facultyId: null,
        facultyName: null,
        facultySubjectIds: [],
        facultyClassIds: [],
        facultyYearKeys: [],
      },
    }
  }

  const { data: facultyProfile } = await supabaseAdmin
    .from('faculty_profiles')
    .select('id, name, is_active')
    .eq('user_id', user.id)
    .maybeSingle()

  if (facultyProfile) {
    if (!facultyProfile.is_active) {
      return { error: 'Faculty account is deactivated.', status: 403 }
    }
    const [{ data: subjs }, { data: classes }, { data: years }] = await Promise.all([
      supabaseAdmin
        .from('faculty_subject_assignments')
        .select('subject_id')
        .eq('faculty_id', facultyProfile.id),
      supabaseAdmin
        .from('faculty_class_assignments')
        .select('class_id')
        .eq('faculty_id', facultyProfile.id),
      supabaseAdmin
        .from('faculty_year_assignments')
        .select('department_id, year_id')
        .eq('faculty_id', facultyProfile.id),
    ])

    return {
      ctx: {
        userId: user.id,
        role: 'faculty',
        isAdmin: false,
        departmentId: null,
        crClassId: null,
        crClassAliases: [],
        facultyId: facultyProfile.id,
        facultyName: facultyProfile.name || null,
        facultySubjectIds: (subjs || []).map((s: any) => s.subject_id),
        facultyClassIds: (classes || []).map((c: any) => c.class_id),
        facultyYearKeys: (years || []).map((y: any) => `${y.department_id}:${y.year_id}`),
      },
    }
  }

  return { error: 'Unauthorized: Valid CR, faculty, or admin account required.', status: 403 }
}

function taskMatchesClassAliases(taskRow: any, crClassId: string | null, crClassAliases: string[]): boolean {
  const rawClassIds = [
    taskRow.class_id,
    ...(Array.isArray(taskRow.class_ids) ? taskRow.class_ids : []),
  ]
    .filter(Boolean)
    .map((v: any) => String(v).trim().toLowerCase())

  if (rawClassIds.length === 0) return true

  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
  const taskUuidIds = rawClassIds.filter((id) => uuidRegex.test(id))
  const allTargets = [crClassId, ...crClassAliases]
    .filter(Boolean)
    .map((v) => String(v).trim().toLowerCase())

  if (taskUuidIds.length > 0) {
    const uuidTargets = new Set(allTargets.filter((id) => uuidRegex.test(id)))
    if (uuidTargets.size === 0) return false
    return taskUuidIds.some((cid) => uuidTargets.has(cid))
  }

  const targets = new Set(allTargets)
  if (targets.size === 0) return false
  return rawClassIds.some((cid) => targets.has(cid))
}

export async function canAccessTaskRow(
  supabaseAdmin: SupabaseClient,
  ctx: TaskCallerContext,
  taskRow: any
): Promise<boolean> {
  if (ctx.isAdmin) return true

  if (ctx.role === 'faculty') {
    // Explicit faculty access granted by an admin (e.g., for General or cross-subject Form tasks)
    if (ctx.facultyId && taskRow.id) {
      const { data: explicitAccess } = await supabaseAdmin
        .from('task_faculty_access')
        .select('id')
        .eq('task_id', taskRow.id)
        .eq('faculty_id', ctx.facultyId)
        .maybeSingle()
      if (explicitAccess) {
        return true
      }
    }

    // Faculty access is strictly governed by current subject & year/class assignments,
    // never by historical cr_id ownership.
    if (!taskRow.subject_id || !ctx.facultySubjectIds.includes(taskRow.subject_id)) {
      return false
    }

    const rawClassIds = Array.from(
      new Set(
        [taskRow.class_id, ...(Array.isArray(taskRow.class_ids) ? taskRow.class_ids : [])]
          .filter(Boolean)
          .map((v: any) => String(v).trim())
      )
    )
    if (rawClassIds.length === 0) return true

    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
    const uuidClassIds = rawClassIds.filter((id) => uuidRegex.test(id))
    if (uuidClassIds.length === 0) return true

    if (uuidClassIds.some((cid) => ctx.facultyClassIds.includes(cid))) {
      return true
    }

    const { data: targetClasses } = await supabaseAdmin
      .from('department_classes')
      .select('id, department_id, year_id')
      .in('id', uuidClassIds)

    if (!targetClasses || targetClasses.length === 0) return true
    return targetClasses.some((cls: any) =>
      ctx.facultyYearKeys.includes(`${cls.department_id}:${cls.year_id}`)
    )
  }

  if (ctx.role === 'cr') {
    if (taskRow.cr_id === ctx.userId) {
      return taskMatchesClassAliases(taskRow, ctx.crClassId, ctx.crClassAliases)
    }
    if (ctx.departmentId && taskRow.subject_id) {
      if (!taskMatchesClassAliases(taskRow, ctx.crClassId, ctx.crClassAliases)) {
        return false
      }
      const { data: subj } = await supabaseAdmin
        .from('subjects')
        .select('department_id')
        .eq('id', taskRow.subject_id)
        .maybeSingle()
      if (subj?.department_id === ctx.departmentId) return true
    }
    if (ctx.departmentId && !taskRow.subject_id && taskRow.department_id === ctx.departmentId) {
      return taskMatchesClassAliases(taskRow, ctx.crClassId, ctx.crClassAliases)
    }
    return false
  }

  return false
}
