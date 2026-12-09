import { SupabaseClient } from "jsr:@supabase/supabase-js@2"

export interface TaskCallerContext {
  userId: string
  role: 'admin' | 'cr' | 'faculty' | 'service'
  isAdmin: boolean
  departmentId: string | null
  facultyId: string | null
  facultyName: string | null
  facultySubjectIds: string[]
  facultyClassIds: string[]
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
        facultyId: null,
        facultyName: null,
        facultySubjectIds: [],
        facultyClassIds: [],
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
        facultyId: null,
        facultyName: null,
        facultySubjectIds: [],
        facultyClassIds: [],
      },
    }
  }

  const { data: crProfile } = await supabaseAdmin
    .from('cr_profiles')
    .select('role, department_id')
    .eq('id', user.id)
    .maybeSingle()

  if (crProfile?.role === 'admin') {
    return {
      ctx: {
        userId: user.id,
        role: 'admin',
        isAdmin: true,
        departmentId: null,
        facultyId: null,
        facultyName: null,
        facultySubjectIds: [],
        facultyClassIds: [],
      },
    }
  }

  if (crProfile) {
    return {
      ctx: {
        userId: user.id,
        role: 'cr',
        isAdmin: false,
        departmentId: crProfile.department_id || null,
        facultyId: null,
        facultyName: null,
        facultySubjectIds: [],
        facultyClassIds: [],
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
    const [{ data: subjs }, { data: classes }] = await Promise.all([
      supabaseAdmin
        .from('faculty_subject_assignments')
        .select('subject_id')
        .eq('faculty_id', facultyProfile.id),
      supabaseAdmin
        .from('faculty_class_assignments')
        .select('class_id')
        .eq('faculty_id', facultyProfile.id),
    ])

    return {
      ctx: {
        userId: user.id,
        role: 'faculty',
        isAdmin: false,
        departmentId: null,
        facultyId: facultyProfile.id,
        facultyName: facultyProfile.name || null,
        facultySubjectIds: (subjs || []).map((s: any) => s.subject_id),
        facultyClassIds: (classes || []).map((c: any) => c.class_id),
      },
    }
  }

  return { error: 'Unauthorized: Valid CR, faculty, or admin account required.', status: 403 }
}

export async function canAccessTaskRow(
  supabaseAdmin: SupabaseClient,
  ctx: TaskCallerContext,
  taskRow: any
): Promise<boolean> {
  if (ctx.isAdmin) return true
  if (taskRow.cr_id === ctx.userId) return true
  if (ctx.role === 'faculty') {
    if (ctx.facultyId && taskRow.cr_id === ctx.facultyId) return true
    if (taskRow.subject_id && ctx.facultySubjectIds.includes(taskRow.subject_id)) return true
    return false
  }
  if (ctx.role === 'cr') {
    if (ctx.departmentId && taskRow.subject_id) {
      const { data: subj } = await supabaseAdmin
        .from('subjects')
        .select('department_id')
        .eq('id', taskRow.subject_id)
        .maybeSingle()
      if (subj?.department_id === ctx.departmentId) return true
    }
    return false
  }
  return false
}
