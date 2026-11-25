import { SupabaseClient } from "jsr:@supabase/supabase-js@2"

export interface AcademicCallerContext {
  userId: string
  role: 'admin' | 'cr' | 'faculty' | 'service'
  isAdmin: boolean
  departmentId: string | null
  facultyDepartmentIds: string[]
}

export async function authorizeAcademicCaller(
  req: Request,
  supabaseAdmin: SupabaseClient,
  serviceRoleKey: string
): Promise<{ ctx?: AcademicCallerContext; error?: string; status?: number }> {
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
        facultyDepartmentIds: [],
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
        facultyDepartmentIds: [],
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
        facultyDepartmentIds: [],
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
        facultyDepartmentIds: [],
      },
    }
  }

  const { data: facultyProfile } = await supabaseAdmin
    .from('faculty_profiles')
    .select('id, is_active')
    .eq('user_id', user.id)
    .maybeSingle()

  if (facultyProfile) {
    if (!facultyProfile.is_active) {
      return { error: 'Faculty account is deactivated.', status: 403 }
    }
    const { data: depts } = await supabaseAdmin
      .from('faculty_department_assignments')
      .select('department_id')
      .eq('faculty_id', facultyProfile.id)

    return {
      ctx: {
        userId: user.id,
        role: 'faculty',
        isAdmin: false,
        departmentId: null,
        facultyDepartmentIds: (depts || []).map((d: any) => d.department_id),
      },
    }
  }

  return { error: 'Unauthorized: Valid authenticated account required.', status: 403 }
}

export function canAccessDepartment(ctx: AcademicCallerContext, departmentId: string): boolean {
  if (ctx.isAdmin) return true
  if (ctx.role === 'cr') return ctx.departmentId === departmentId
  if (ctx.role === 'faculty') return ctx.facultyDepartmentIds.includes(departmentId)
  return false
}
