import { supabase } from './supabase'
import type { Subject } from '../types'

const DEV_ADMIN_TOKEN = 'seer_admin_session_auth_dev_token'

function getSupabaseUrl(): string {
  return import.meta.env.VITE_SUPABASE_URL || ''
}

export const subjectService = {
  /**
   * Fetches subjects, optionally filtered by department.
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

    let query = supabase
      .from('subjects')
      .select('*')
      .order('name', { ascending: true })

    if (targetDeptId && targetDeptId !== 'all') {
      query = query.eq('department_id', targetDeptId)
    }

    const { data, error } = await query

    if (error) {
      console.error('[Subjects] Error fetching subjects from Supabase for department:', targetDeptId, error)
      throw new Error(`Failed to load subjects: ${error.message}`)
    }

    return (data || []).map((row: any) => ({
      id: row.id,
      departmentId: row.department_id,
      name: row.name,
      code: row.code,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    }))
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
