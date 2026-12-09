import { supabase } from './supabase'
import { invokeEdgeApi } from './api/edgeClient'
import type { CRProfile, UserProfile, CreateCRInput, AdminUpdateCRInput, UpdateCRProfileInput } from '../types/auth'
import type { Database } from '../types/database'

const INTERNAL_DOMAIN = 'seer.app'
const ADMIN_SESSION_STORAGE_KEY = 'seer_admin_session_active'
const PASSWORD_RECOVERY_USER_KEY = 'seer_password_recovery_user_id'

export function getPersistedRecoveryUserId(): string | null {
  if (typeof window === 'undefined') return null
  try {
    return window.sessionStorage.getItem(PASSWORD_RECOVERY_USER_KEY)
  } catch {
    return null
  }
}

export function setPersistedRecoveryUserId(userId: string): void {
  if (typeof window === 'undefined') return
  try {
    window.sessionStorage.setItem(PASSWORD_RECOVERY_USER_KEY, userId)
  } catch {
    // Ignore storage errors in restricted environments
  }
}

export function clearPersistedRecoveryUserId(): void {
  if (typeof window === 'undefined') return
  try {
    window.sessionStorage.removeItem(PASSWORD_RECOVERY_USER_KEY)
  } catch {
    // Ignore storage errors in restricted environments
  }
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

    let email = resolveAuthIdentifier(identifier)
    const cleanInput = identifier.trim().toLowerCase().replace(/^@+/, '')
    if (cleanInput === 'admin' || cleanInput === `admin@${INTERNAL_DOMAIN}`) {
      const { data: resolvedAdminEmail, error: resolveError } = await (supabase.rpc as any)(
        'resolve_admin_login_email',
        {
          p_identifier: cleanInput,
        }
      )
      if (resolveError) {
        throw new Error('Unable to resolve administrator login right now. Please try again later.')
      }
      if (typeof resolvedAdminEmail === 'string' && resolvedAdminEmail.includes('@')) {
        email = resolvedAdminEmail
      }
    }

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

      // Check faculty_profiles
      const { data: facultyProfile, error: facultyError } = await supabase
        .from('faculty_profiles')
        .select('*')
        .eq('user_id', userId)
        .maybeSingle()

      if (!facultyError && facultyProfile) {
        return {
          id: facultyProfile.id,
          name: facultyProfile.name,
          username: facultyProfile.username,
          role: 'faculty',
          is_active: facultyProfile.is_active,
          must_change_password: facultyProfile.must_change_password ?? false,
          created_at: facultyProfile.created_at,
        }
      }

      // Only trust server-controlled app_metadata for admin if cr_profiles row is absent;
      // never infer 'cr' role from client-editable user_metadata.
      const { data: { user } } = await supabase.auth.getUser()
      if (user && user.id === userId && (user.app_metadata as any)?.role === 'admin') {
        const metadata = user.user_metadata || {}
        return {
          id: user.id,
          name: metadata.name || user.email?.split('@')[0] || 'Administrator',
          username: metadata.username || user.email?.split('@')[0] || 'admin',
          role: 'admin',
          class_name: null,
          department_id: null,
          section_id: null,
          department_name: null,
          dept_code: null,
          starting_roll_no: null,
          ending_roll_no: null,
          le_dept_code: null,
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
  async updatePassword(newPassword: string, currentPassword?: string): Promise<void> {
    if (!newPassword || newPassword.length < 6) {
      throw new Error('Password must be at least 6 characters long.')
    }

    if (currentPassword !== undefined) {
      if (!currentPassword) {
        throw new Error('Current password is required.')
      }
      const { data: { user } } = await supabase.auth.getUser()
      if (!user || !user.email) {
        throw new Error('Active session not found. Please sign in again.')
      }
      const { error: verifyError } = await supabase.auth.signInWithPassword({
        email: user.email,
        password: currentPassword,
      })
      if (verifyError) {
        throw new Error('Current password is incorrect.')
      }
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
    clearPersistedRecoveryUserId()
    const { error } = await supabase.auth.signOut()
    if (error) {
      console.warn('SignOut error:', error)
    }
  },

  /**
   * Lists all CR profiles for the Admin Dashboard via `admin-api`.
   */
  async getCRProfiles(): Promise<CRProfile[]> {
    try {
      const res = await invokeEdgeApi<{ success: boolean; data: CRProfile[] }>('admin-api', 'get-cr-profiles')
      return res.data || []
    } catch {
      return []
    }
  },

  /**
   * Resets all submission records for all tasks owned by a CR via `admin-api`.
   */
  async resetClassRollSubmissions(crId: string): Promise<void> {
    await invokeEdgeApi('admin-api', 'reset-cr-submissions', { userId: crId })
  },

  /**
   * Securely calls the `admin-api` Edge Function to create a CR user.
   */
  async createCRUserViaEdgeFunction(input: CreateCRInput, adminToken?: string): Promise<CRProfile> {
    const result = await invokeEdgeApi<{ success: boolean; user: CRProfile }>(
      'admin-api',
      'create-cr-user',
      {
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
      },
      adminToken
    )
    return result.user
  },

  /**
   * Securely calls the `admin-api` Edge Function to update a CR user's admin-controlled settings.
   */
  async updateCRUserViaEdgeFunction(input: AdminUpdateCRInput, adminToken?: string): Promise<CRProfile> {
    const result = await invokeEdgeApi<{ success: boolean; user: CRProfile }>(
      'admin-api',
      'update-cr-user',
      {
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
      },
      adminToken
    )
    return result.user
  },

  /**
   * Securely resets a CR's temporary password via `admin-api`.
   */
  async resetCRPasswordViaEdgeFunction(
    userId: string,
    newTempPassword: string,
    adminToken?: string
  ): Promise<void> {
    await invokeEdgeApi(
      'admin-api',
      'reset-cr-password',
      { userId, password: newTempPassword },
      adminToken
    )
  },

  /**
   * Securely calls `admin-api` to permanently delete a CR user.
   */
  async deleteCRUserViaEdgeFunction(
    userId: string,
    adminToken?: string
  ): Promise<void> {
    await invokeEdgeApi('admin-api', 'delete-cr-user', { userId }, adminToken)
  },

  /**
   * Requests a Supabase password recovery email for an administrator account.
   * Only triggers resetPasswordForEmail if the email belongs to an existing admin account,
   * while never revealing whether an arbitrary email is registered.
   */
  async requestAdminPasswordReset(email: string): Promise<void> {
    const cleanEmail = email.trim().toLowerCase()
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      throw new Error('Please enter a valid email address.')
    }

    const { data: isAdminEmail, error: checkError } = await (supabase.rpc as any)(
      'is_admin_recovery_email',
      { p_email: cleanEmail }
    )

    if (checkError) {
      throw new Error('Unable to process password reset request right now. Please try again later.')
    }

    // Do not send recovery emails for non-admin accounts or reveal account existence
    if (!isAdminEmail) {
      return
    }

    const redirectTo = `${window.location.origin}/admin/reset-password`
    const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
      redirectTo,
    })

    if (error) {
      const errLower = error.message.toLowerCase()
      if (errLower.includes('rate limit') || errLower.includes('too many requests')) {
        throw new Error('Too many reset requests. Please wait a few minutes before trying again.')
      }
      throw new Error('Unable to send password reset email right now. Please try again later.')
    }
  },

  /**
   * Verifies that the current Supabase session belongs to an administrator.
   */
  async verifyAdminSession(): Promise<boolean> {
    const { data: { session }, error } = await supabase.auth.getSession()
    if (error || !session?.user) {
      return false
    }
    if ((session.user.app_metadata as any)?.role === 'admin') {
      return true
    }
    const profile = await this.getUserProfile(session.user.id)
    return profile?.role === 'admin'
  },

  /**
   * Completes the administrator password reset using the active Supabase recovery session.
   * Verifies that the current session belongs to the verified recovery user and has admin role,
   * and reports whether the temporary recovery session was cleanly signed out.
   */
  async completeAdminPasswordReset(
    newPassword: string,
    expectedRecoveryUserId?: string | null
  ): Promise<{ signedOut: boolean; signOutError?: string }> {
    if (!newPassword || newPassword.length < 8) {
      throw new Error('Password must be at least 8 characters long.')
    }

    const { data: { session }, error: sessionError } = await supabase.auth.getSession()
    if (sessionError || !session?.user) {
      throw new Error('Your password recovery session is invalid or has expired. Please request a new reset link.')
    }

    const verifiedRecoveryUserId = expectedRecoveryUserId ?? getPersistedRecoveryUserId()
    if (!verifiedRecoveryUserId || session.user.id !== verifiedRecoveryUserId) {
      throw new Error('Your password recovery session could not be verified. Please open the reset link again or request a new one.')
    }

    const isAdmin = await this.verifyAdminSession()
    if (!isAdmin) {
      throw new Error('Your password recovery session is invalid or has expired. Please request a new reset link.')
    }

    const { error } = await supabase.auth.updateUser({
      password: newPassword,
    })

    if (error) {
      throw new Error(error.message || 'Failed to update password. Please request a new reset link.')
    }

    clearPersistedRecoveryUserId()

    // Sign out of the temporary recovery session so the admin signs in cleanly with the new password
    const { error: signOutError } = await supabase.auth.signOut()
    if (signOutError) {
      console.warn('SignOut error after password reset:', signOutError)
      return {
        signedOut: false,
        signOutError: signOutError.message || 'Unable to end temporary recovery session.',
      }
    }

    return { signedOut: true }
  },

  /**
   * Authenticates an Administrator using Supabase Auth.
   * Verifies that the authenticated user possesses the 'admin' role in cr_profiles or app_metadata.
   */
  async adminLogin(identifier: string, password: string): Promise<UserProfile> {
    const data = await this.signIn(identifier, password)
    if (!data?.user) {
      throw new Error('Authentication failed. No user returned.')
    }

    const profile = await this.getUserProfile(data.user.id)
    const isAdmin = profile?.role === 'admin' || (data.user.app_metadata && (data.user.app_metadata as any).role === 'admin')
    if (!profile || !isAdmin) {
      await this.signOut()
      throw new Error('Access denied: Account does not have Administrator privileges.')
    }

    return {
      ...profile,
      role: 'admin',
    }
  },

  /**
   * Deprecated dev admin helpers maintained as stubs for backward compatibility.
   */
  devAdminLogin(_username: string, _password: string): boolean {
    return false
  },

  isDevAdminLoggedIn(): boolean {
    return false
  },

  devAdminLogout(): void {
    try {
      sessionStorage.removeItem(ADMIN_SESSION_STORAGE_KEY)
    } catch {
      // Ignore
    }
  },
}
