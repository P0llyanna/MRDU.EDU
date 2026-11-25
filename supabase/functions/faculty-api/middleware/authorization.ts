import { SupabaseClient } from "jsr:@supabase/supabase-js@2"

export interface CallerContext {
  userId: string
  role: 'admin' | 'faculty' | 'cr' | 'service'
  isAdmin: boolean
  facultyId: string | null
  facultyActive: boolean
}

export async function authorizeCaller(
  req: Request,
  supabaseAdmin: SupabaseClient,
  serviceRoleKey: string
): Promise<{ ctx?: CallerContext; error?: string; status?: number }> {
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
        facultyId: null,
        facultyActive: true,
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
        facultyId: null,
        facultyActive: true,
      },
    }
  }

  const { data: crProfile } = await supabaseAdmin
    .from('cr_profiles')
    .select('role')
    .eq('id', user.id)
    .maybeSingle()

  if (crProfile?.role === 'admin') {
    return {
      ctx: {
        userId: user.id,
        role: 'admin',
        isAdmin: true,
        facultyId: null,
        facultyActive: true,
      },
    }
  }

  const { data: facultyProfile } = await supabaseAdmin
    .from('faculty_profiles')
    .select('id, is_active')
    .eq('user_id', user.id)
    .maybeSingle()

  if (facultyProfile) {
    return {
      ctx: {
        userId: user.id,
        role: 'faculty',
        isAdmin: false,
        facultyId: facultyProfile.id,
        facultyActive: !!facultyProfile.is_active,
      },
    }
  }

  if (crProfile) {
    return {
      ctx: {
        userId: user.id,
        role: 'cr',
        isAdmin: false,
        facultyId: null,
        facultyActive: false,
      },
    }
  }

  return { error: 'Unauthorized: Valid faculty or admin account required.', status: 403 }
}

export function canAccessFacultyId(ctx: CallerContext, targetFacultyId: string): boolean {
  if (ctx.isAdmin) return true
  return ctx.role === 'faculty' && ctx.facultyId === targetFacultyId
}
