import { supabase } from './supabase'
import type { Subject } from '../types'

const DEV_ADMIN_TOKEN = 'seer_admin_session_auth_dev_token'

function getSupabaseUrl(): string {
  if (typeof import.meta !== 'undefined' && (import.meta as any)?.env?.VITE_SUPABASE_URL) {
    return (import.meta as any).env.VITE_SUPABASE_URL
  }
  const proc = typeof globalThis !== 'undefined' ? (globalThis as any).process : undefined
  if (proc?.env?.VITE_SUPABASE_URL) {
    return proc.env.VITE_SUPABASE_URL
  }
  return 'https://uswfeftbeshraeguqogx.supabase.co'
}

export const subjectService = {
  /**
   * Fetches subjects strictly scoped to the class's department.
   * If departmentId is provided, returns subjects for that department.
   * If not provided and user is CR, resolves CR's department.
   * If user is Admin or no department constraint is set, returns all database subjects.
   * Never merges mock, seed, or localStorage data.
   */
  async getSubjects(departmentId?: string): Promise<Subject[]> {
    let targetDeptId = departmentId

    // If departmentId was not passed, resolve from current authenticated CR user's profile
    if (!targetDeptId) {
      const { data: authData } = await supabase.auth.getUser()
      const currentUserId = authData?.user?.id
      if (currentUserId) {
        const { data: profileData } = await supabase
          .from('cr_profiles')
          .select('department_id, role')
          .eq('id', currentUserId)
          .maybeSingle()
        if (profileData && profileData.role === 'cr' && profileData.department_id) {
          targetDeptId = profileData.department_id
        }
      }
    }

    try {
      let query = supabase
        .from('subjects')
        .select('*')
        .order('name', { ascending: true })

      if (targetDeptId && targetDeptId !== 'all') {
        query = query.eq('department_id', targetDeptId)
      }

      const { data, error } = await query

      if (error) {
        console.error('[Subjects] Database subjects error:', error.message)
        throw new Error(`Failed to load subjects from database: ${error.message}`)
      }

      return (data || []).map((row: any) => ({
        id: row.id,
        departmentId: row.department_id,
        name: row.name,
        code: row.code,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      }))
    } catch (err) {
      console.error('[Subjects] Error fetching subjects:', err)
      throw err
    }
  },

  /**
   * Admin creates a new subject within a department via Edge Function.
   */
  async createSubject(
    departmentId: string,
    name: string,
    code?: string | null,
    adminToken: string = DEV_ADMIN_TOKEN
  ): Promise<Subject> {
    const supabaseUrl = getSupabaseUrl()
    const edgeFunctionUrl = `${supabaseUrl}/functions/v1/create-cr-user`

    const response = await fetch(edgeFunctionUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-admin-token': adminToken,
      },
      body: JSON.stringify({
        action: 'create-subject',
        department_id: departmentId,
        name,
        code: code || null,
      }),
    })

    const result = await response.json()

    if (!response.ok || !result.success) {
      throw new Error(result.error || `Failed to create subject. Server status: ${response.status}`)
    }

    return {
      id: result.subject.id,
      departmentId: result.subject.department_id,
      name: result.subject.name,
      code: result.subject.code,
      createdAt: result.subject.created_at,
      updatedAt: result.subject.updated_at,
    }
  },

  /**
   * Admin updates a subject.
   */
  async updateSubject(
    id: string,
    name: string,
    code?: string | null,
    adminToken: string = DEV_ADMIN_TOKEN
  ): Promise<Subject> {
    const supabaseUrl = getSupabaseUrl()
    const edgeFunctionUrl = `${supabaseUrl}/functions/v1/create-cr-user`

    const response = await fetch(edgeFunctionUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-admin-token': adminToken,
      },
      body: JSON.stringify({
        action: 'update-subject',
        id,
        name,
        code: code || null,
      }),
    })

    const result = await response.json()

    if (!response.ok || !result.success) {
      throw new Error(result.error || `Failed to update subject. Server status: ${response.status}`)
    }

    return {
      id: result.subject.id,
      departmentId: result.subject.department_id,
      name: result.subject.name,
      code: result.subject.code,
      createdAt: result.subject.created_at,
      updatedAt: result.subject.updated_at,
    }
  },

  /**
   * Admin deletes a subject.
   */
  async deleteSubject(id: string, adminToken: string = DEV_ADMIN_TOKEN): Promise<void> {
    const supabaseUrl = getSupabaseUrl()
    const edgeFunctionUrl = `${supabaseUrl}/functions/v1/create-cr-user`

    const response = await fetch(edgeFunctionUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-admin-token': adminToken,
      },
      body: JSON.stringify({
        action: 'delete-subject',
        id,
      }),
    })

    const result = await response.json()

    if (!response.ok || !result.success) {
      throw new Error(result.error || `Failed to delete subject. Server status: ${response.status}`)
    }
  },
}
