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
        .select('*')
        .eq('id', userId)
        .maybeSingle()

      if (!crError && crProfile) {
        return {
          id: crProfile.id,
          name: crProfile.name,
          username: crProfile.username,
          role: crProfile.role === 'admin' ? 'admin' : 'cr',
          class_name: crProfile.class_name,
          starting_roll_no: crProfile.starting_roll_no ?? 91,
          ending_roll_no: crProfile.ending_roll_no ?? 180,
          le_starting_roll_no: crProfile.le_starting_roll_no ?? null,
          le_ending_roll_no: crProfile.le_ending_roll_no ?? null,
          must_change_password: crProfile.must_change_password,
          created_at: crProfile.created_at,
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
          starting_roll_no: 91,
          ending_roll_no: 180,
          le_starting_roll_no: null,
          le_ending_roll_no: null,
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
    const start = Number(input.starting_roll_no)
    const end = Number(input.ending_roll_no)
    if (!Number.isInteger(start) || start <= 0) {
      throw new Error('Starting Roll No. must be a positive integer.')
    }
    if (!Number.isInteger(end) || end <= 0) {
      throw new Error('Ending Roll No. must be a positive integer.')
    }
    if (start > end) {
      throw new Error('Starting Roll No. must be less than or equal to Ending Roll No.')
    }
    if (end - start + 1 > 1000) {
      throw new Error('Class strength cannot exceed 1000 students.')
    }

    const payload: Partial<Database['public']['Tables']['cr_profiles']['Update']> = {
      name: input.name.trim(),
      class_name: input.class_name.trim(),
      starting_roll_no: start,
      ending_roll_no: end,
      updated_at: new Date().toISOString(),
    }

    if (input.le_starting_roll_no !== undefined) {
      payload.le_starting_roll_no = input.le_starting_roll_no
    }
    if (input.le_ending_roll_no !== undefined) {
      payload.le_ending_roll_no = input.le_ending_roll_no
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
      starting_roll_no: data.starting_roll_no ?? start,
      ending_roll_no: data.ending_roll_no ?? end,
      le_starting_roll_no: data.le_starting_roll_no ?? null,
      le_ending_roll_no: data.le_ending_roll_no ?? null,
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
    const { data, error } = await supabase
      .from('cr_profiles')
      .select('*')
      .order('created_at', { ascending: false })

    if (error) {
      console.error('Error fetching CR profiles:', error)
      throw new Error(`Failed to load CR accounts: ${error.message}`)
    }

    return (data || []) as CRProfile[]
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
        starting_roll_no: input.starting_roll_no,
        ending_roll_no: input.ending_roll_no,
        le_starting_roll_no: input.le_starting_roll_no ?? null,
        le_ending_roll_no: input.le_ending_roll_no ?? null,
        role: input.role || 'cr',
      }),
    })

    const result = await response.json()

    if (!response.ok || !result.success) {
      throw new Error(result.error || `Server returned ${response.status}: Failed to create CR user.`)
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
        starting_roll_no: input.starting_roll_no,
        ending_roll_no: input.ending_roll_no,
        le_starting_roll_no: input.le_starting_roll_no ?? null,
        le_ending_roll_no: input.le_ending_roll_no ?? null,
      }),
    })

    const result = await response.json()

    if (!response.ok || !result.success) {
      throw new Error(result.error || `Server returned ${response.status}: Failed to update CR user.`)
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
