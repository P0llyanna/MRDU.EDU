import { supabase } from './supabase'
import type { CRProfile, UserProfile, CreateCRInput, AdminUpdateCRInput, UpdateCRProfileInput } from '../types/auth'
import type { Database } from '../types/database'

const INTERNAL_DOMAIN = 'seer.app'
const DEV_ADMIN_TOKEN = 'seer_admin_session_auth_dev_token'
const ADMIN_SESSION_STORAGE_KEY = 'seer_admin_session_active'

function getSupabaseUrl(): string {
  return import.meta.env.VITE_SUPABASE_URL || ''
}

/**
 * Maps a username or email to an internal Supabase Auth email identity.
 * e.g., 'cr_alice' -> 'cr_alice@seer.app'
 * Normal emails are preserved.
 */
export function resolveAuthIdentifier(identifier: string): string {
  let cleaned = identifier.trim().toLowerCase()
  cleaned = cleaned.replace(/^@+/, '')
  if (cleaned.includes('@')) {
    return cleaned
  }
  return `${cleaned}@${INTERNAL_DOMAIN}`
}

/**
 * Extracts username from email if matching the internal domain, or returns as-is.
 */
export function extractUsername(emailOrIdentifier: string): string {
  let trimmed = emailOrIdentifier.trim().replace(/^@+/, '')
  if (trimmed.endsWith(`@${INTERNAL_DOMAIN}`)) {
    return trimmed.split('@')[0]
  }
  return trimmed
}

export const authService = {
  /**
   * Resolves username to internal Supabase Auth identity and signs in.
   */
  async signIn(identifier: string, password: string) {
    if (!identifier || !password) {
      throw new Error('Please enter both username and password.')
    }

    const email = resolveAuthIdentifier(identifier)

    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    })

    if (error) {
      const errLower = error.message.toLowerCase()
      if (
        errLower.includes('invalid login credentials') ||
        errLower.includes('invalid credentials')
      ) {
        throw new Error('Invalid username or password.')
      }
      if (errLower.includes('email not confirmed')) {
        throw new Error('Account email is not confirmed. Please contact an administrator.')
      }
      throw new Error(error.message || 'Unable to sign in. Please try again.')
    }

    return data
  },

  /**
   * Retrieves profile information for an authenticated user ID from cr_profiles.
   */
  async getUserProfile(userId: string): Promise<UserProfile | null> {
    try {
      // Check cr_profiles
      const { data: crProfile, error: crError } = await supabase
        .from('cr_profiles')
        .select('*, departments(name)')
        .eq('id', userId)
        .maybeSingle()

      if (!crError && crProfile) {
        const p = crProfile as any
        const deptName = p.departments?.name || null
        return {
          id: p.id,
          name: p.name,
          username: p.username,
          role: p.role === 'admin' ? 'admin' : 'cr',
          class_name: p.class_name,
          department_id: p.department_id,
          section_id: p.section_id,
          department_name: deptName,
          dept_code: p.dept_code || null,
          starting_roll_no: p.starting_roll_no ?? '091',
          ending_roll_no: p.ending_roll_no ?? '180',
          le_dept_code: p.le_dept_code || null,
          le_starting_roll_no: p.le_starting_roll_no ?? null,
          le_ending_roll_no: p.le_ending_roll_no ?? null,
          must_change_password: p.must_change_password,
          created_at: p.created_at,
        }
      }

      // Fallback to auth metadata if present
      const { data: { user } } = await supabase.auth.getUser()
      if (user && user.id === userId) {
        const metadata = user.user_metadata || {}
        return {
          id: user.id,
          name: metadata.name || user.email?.split('@')[0] || 'CR User',
          username: metadata.username || user.email?.split('@')[0] || 'user',
          role: (metadata.role as 'admin' | 'cr') || 'cr',
          class_name: metadata.class_name || null,
          department_id: metadata.department_id || null,
          section_id: metadata.section_id || null,
          department_name: metadata.department_name || null,
          dept_code: metadata.dept_code || null,
          starting_roll_no: metadata.starting_roll_no || '091',
          ending_roll_no: metadata.ending_roll_no || '180',
          le_dept_code: metadata.le_dept_code || null,
          le_starting_roll_no: metadata.le_starting_roll_no || null,
          le_ending_roll_no: metadata.le_ending_roll_no || null,
          must_change_password: false,
        }
      }

      return null
    } catch (err) {
      console.error('Error fetching user profile:', err)
      return null
    }
  },

  /**
   * Updates CR profile details: name, class_name, starting_roll_no, ending_roll_no.
   * Validates values and persists directly to Supabase cr_profiles under CR's authenticated id.
   */
  async updateCRProfile(userId: string, input: UpdateCRProfileInput): Promise<UserProfile> {
    if (!input.name?.trim()) {
      throw new Error('Name cannot be empty.')
    }
    if (!input.class_name?.trim()) {
      throw new Error('Class name cannot be empty.')
    }

    const payload: Partial<Database['public']['Tables']['cr_profiles']['Update']> = {
      name: input.name.trim(),
      class_name: input.class_name.trim(),
      dept_code: input.dept_code?.trim() || null,
      starting_roll_no: String(input.starting_roll_no).trim(),
      ending_roll_no: String(input.ending_roll_no).trim(),
      le_dept_code: input.le_dept_code?.trim() || null,
      le_starting_roll_no: input.le_starting_roll_no != null ? String(input.le_starting_roll_no).trim() : null,
      le_ending_roll_no: input.le_ending_roll_no != null ? String(input.le_ending_roll_no).trim() : null,
      updated_at: new Date().toISOString(),
    }

    const { data, error } = await supabase
      .from('cr_profiles')
      .update(payload)
      .eq('id', userId)
      .select()
      .single()

    if (error || !data) {
      console.error('Error updating CR profile:', error)
      throw new Error(`Failed to update profile: ${error?.message || 'Database error'}`)
    }

    return {
      id: data.id,
      name: data.name,
      username: data.username,
      role: data.role === 'admin' ? 'admin' : 'cr',
      class_name: data.class_name,
      dept_code: data.dept_code,
      starting_roll_no: data.starting_roll_no,
      ending_roll_no: data.ending_roll_no,
      le_dept_code: data.le_dept_code,
      le_starting_roll_no: data.le_starting_roll_no,
      le_ending_roll_no: data.le_ending_roll_no,
      must_change_password: data.must_change_password,
      created_at: data.created_at,
    }
  },

  /**
   * Updates user password using Supabase Auth.
   * Supabase Auth securely hashes and manages the password.
   * Never stored in application DB, localStorage, or logs.
   */
  async updatePassword(newPassword: string): Promise<void> {
    if (!newPassword || newPassword.length < 6) {
      throw new Error('Password must be at least 6 characters long.')
    }

    const { error } = await supabase.auth.updateUser({
      password: newPassword,
    })

    if (error) {
      throw new Error(`Failed to change password: ${error.message}`)
    }
  },

  /**
   * Updates must_change_password to false for a CR in cr_profiles.
   */
  async clearMustChangePassword(userId: string): Promise<void> {
    const { error } = await supabase
      .from('cr_profiles')
      .update({
        must_change_password: false,
        updated_at: new Date().toISOString(),
      })
      .eq('id', userId)

    if (error) {
      console.error('Error clearing must_change_password flag:', error)
      throw new Error(`Could not update profile status: ${error.message}`)
    }
  },

  /**
   * Sign out current Supabase Auth user.
   */
  async signOut(): Promise<void> {
    const { error } = await supabase.auth.signOut()
    if (error) {
      console.warn('SignOut error:', error)
    }
  },

  /**
   * Lists all CR profiles for the Admin Dashboard.
   */
  async getCRProfiles(): Promise<CRProfile[]> {
    try {
      const { data, error } = await supabase
        .from('cr_profiles')
        .select('*, departments(name)')
        .order('created_at', { ascending: false })

      if (error) {
        console.warn('cr_profiles table not available or error:', error.message)
        return []
      }

      return (data || []).map((row: any) => ({
      id: row.id,
      name: row.name,
      username: row.username,
      role: row.role,
      class_name: row.class_name,
      department_id: row.department_id,
      section_id: row.section_id,
      department_name: row.departments?.name || null,
      dept_code: row.dept_code || null,
      starting_roll_no: row.starting_roll_no,
      ending_roll_no: row.ending_roll_no,
      le_dept_code: row.le_dept_code || null,
      le_starting_roll_no: row.le_starting_roll_no,
      le_ending_roll_no: row.le_ending_roll_no,
      must_change_password: row.must_change_password,
      created_at: row.created_at,
      updated_at: row.updated_at,
    }))
  } catch {
    return []
  }
},

  /**
   * Resets all submission records for all tasks owned by a CR.
   * Tasks remain intact; only their submission records are deleted.
   */
  async resetClassRollSubmissions(crId: string): Promise<void> {
    const { data: crTasks, error: taskError } = await supabase
      .from('tasks')
      .select('id')
      .eq('cr_id', crId)

    if (taskError) {
      console.error('Error finding tasks for CR submission reset:', taskError)
      return
    }

    if (crTasks && crTasks.length > 0) {
      const taskIds = crTasks.map((t) => t.id)
      const { error: delError } = await supabase
        .from('task_submissions')
        .delete()
        .in('task_id', taskIds)

      if (delError) {
        console.error('Error clearing task submissions:', delError)
        throw new Error(`Failed to reset old submissions: ${delError.message}`)
      }
    }
  },

  /**
   * Securely calls the Supabase Edge Function to create a CR user.
   * This uses the server-side Edge Function so the service role key is NEVER exposed to the frontend.
   */
  async createCRUserViaEdgeFunction(input: CreateCRInput, adminToken: string = DEV_ADMIN_TOKEN): Promise<CRProfile> {
    const supabaseUrl = getSupabaseUrl()
    const edgeFunctionUrl = `${supabaseUrl}/functions/v1/create-cr-user`

    const response = await fetch(edgeFunctionUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-admin-token': adminToken,
      },
      body: JSON.stringify({
        action: 'create',
        name: input.name,
        username: input.username,
        password: input.password,
        class_name: input.class_name,
        department_id: input.department_id || null,
        section_id: input.section_id || null,
        dept_code: input.dept_code || null,
        starting_roll_no: input.starting_roll_no,
        ending_roll_no: input.ending_roll_no,
        le_dept_code: input.le_dept_code || null,
        le_starting_roll_no: input.le_starting_roll_no ?? null,
        le_ending_roll_no: input.le_ending_roll_no ?? null,
        role: input.role || 'cr',
      }),
    })

    const result = await response.json()

    if (!response.ok || !result.success) {
      throw new Error(result.error || `Server returned ${response.status}: Failed to create CR user.`)
    }

    // Ensure dept_code and le_dept_code are persisted directly in cr_profiles
    if (result.user?.id) {
      await supabase
        .from('cr_profiles')
        .update({
          dept_code: input.dept_code || null,
          le_dept_code: input.le_dept_code || null,
          starting_roll_no: String(input.starting_roll_no),
          ending_roll_no: String(input.ending_roll_no),
          le_starting_roll_no: input.le_starting_roll_no != null ? String(input.le_starting_roll_no) : null,
          le_ending_roll_no: input.le_ending_roll_no != null ? String(input.le_ending_roll_no) : null,
        })
        .eq('id', result.user.id)
    }

    return result.user as CRProfile
  },

  /**
   * Securely calls the Supabase Edge Function to update a CR user's admin-controlled settings.
   */
  async updateCRUserViaEdgeFunction(input: AdminUpdateCRInput, adminToken: string = DEV_ADMIN_TOKEN): Promise<CRProfile> {
    const supabaseUrl = getSupabaseUrl()
    const edgeFunctionUrl = `${supabaseUrl}/functions/v1/create-cr-user`

    const response = await fetch(edgeFunctionUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-admin-token': adminToken,
      },
      body: JSON.stringify({
        action: 'update',
        userId: input.userId,
        name: input.name,
        username: input.username,
        class_name: input.class_name,
        department_id: input.department_id || null,
        section_id: input.section_id || null,
        dept_code: input.dept_code || null,
        starting_roll_no: input.starting_roll_no,
        ending_roll_no: input.ending_roll_no,
        le_dept_code: input.le_dept_code || null,
        le_starting_roll_no: input.le_starting_roll_no ?? null,
        le_ending_roll_no: input.le_ending_roll_no ?? null,
        resetSubmissions: input.resetSubmissions,
      }),
    })

    const result = await response.json()

    if (!response.ok || !result.success) {
      throw new Error(result.error || `Server returned ${response.status}: Failed to update CR user.`)
    }

    // Direct update to cr_profiles to ensure all columns match
    await supabase
      .from('cr_profiles')
      .update({
        name: input.name.trim(),
        username: input.username.trim(),
        class_name: input.class_name?.trim() || null,
        department_id: input.department_id || null,
        section_id: input.section_id || null,
        dept_code: input.dept_code || null,
        starting_roll_no: String(input.starting_roll_no),
        ending_roll_no: String(input.ending_roll_no),
        le_dept_code: input.le_dept_code || null,
        le_starting_roll_no: input.le_starting_roll_no != null ? String(input.le_starting_roll_no) : null,
        le_ending_roll_no: input.le_ending_roll_no != null ? String(input.le_ending_roll_no) : null,
      })
      .eq('id', input.userId)

    // Reset submissions if requested / roll config changed
    if (input.resetSubmissions) {
      await this.resetClassRollSubmissions(input.userId)
    }

    return result.user as CRProfile
  },

  /**
   * Securely resets a CR's temporary password via the Edge Function.
   */
  async resetCRPasswordViaEdgeFunction(
    userId: string,
    newTempPassword: string,
    adminToken: string = DEV_ADMIN_TOKEN
  ): Promise<void> {
    const supabaseUrl = getSupabaseUrl()
    const edgeFunctionUrl = `${supabaseUrl}/functions/v1/create-cr-user`

    const response = await fetch(edgeFunctionUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-admin-token': adminToken,
      },
      body: JSON.stringify({
        action: 'reset-password',
        userId,
        password: newTempPassword,
      }),
    })

    const result = await response.json()

    if (!response.ok || !result.success) {
      throw new Error(result.error || `Server error: Failed to reset temporary password.`)
    }
  },

  /**
   * Securely calls the Supabase Edge Function to permanently delete a CR user.
   * Handles deletion of both the auth user and cr_profile record.
   */
  async deleteCRUserViaEdgeFunction(
    userId: string,
    adminToken: string = DEV_ADMIN_TOKEN
  ): Promise<void> {
    const supabaseUrl = getSupabaseUrl()
    const edgeFunctionUrl = `${supabaseUrl}/functions/v1/create-cr-user`

    const response = await fetch(edgeFunctionUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-admin-token': adminToken,
      },
      body: JSON.stringify({
        action: 'delete',
        userId,
      }),
    })

    const result = await response.json()

    if (!response.ok || !result.success) {
      throw new Error(result.error || `Server returned ${response.status}: Failed to delete CR account.`)
    }
  },

  /**
   * Temporary Admin Login for development and testing:
   * Username: admin
   * Password: admin123
   */
  devAdminLogin(username: string, password: string): boolean {
    if (username.trim() === 'admin' && password === 'admin123') {
      try {
        sessionStorage.setItem(ADMIN_SESSION_STORAGE_KEY, JSON.stringify({
          username: 'admin',
          token: DEV_ADMIN_TOKEN,
          role: 'admin',
          timestamp: Date.now(),
        }))
      } catch {
        // Ignore storage errors
      }
      return true
    }
    return false
  },

  isDevAdminLoggedIn(): boolean {
    try {
      const data = sessionStorage.getItem(ADMIN_SESSION_STORAGE_KEY)
      if (!data) return false
      const parsed = JSON.parse(data)
      return parsed && parsed.token === DEV_ADMIN_TOKEN
    } catch {
      return false
    }
  },

  devAdminLogout(): void {
    try {
      sessionStorage.removeItem(ADMIN_SESSION_STORAGE_KEY)
    } catch {
      // Ignore
    }
  },
}
