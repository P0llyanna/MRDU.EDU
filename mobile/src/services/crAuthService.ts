import { supabase } from './supabase';
import type { UpdateCRProfileInput, UserProfile } from '@/types/cr';

const INTERNAL_DOMAIN = 'seer.app';

export function resolveAuthIdentifier(identifier: string): string {
  let cleaned = identifier.trim().toLowerCase();
  cleaned = cleaned.replace(/^@+/, '');
  if (cleaned.includes('@')) {
    return cleaned;
  }
  return `${cleaned}@${INTERNAL_DOMAIN}`;
}

export const crAuthService = {
  async signIn(identifier: string, password: string) {
    if (!identifier || !password) {
      throw new Error('Please enter both username and password.');
    }

    const email = resolveAuthIdentifier(identifier);

    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error) {
      const errLower = error.message.toLowerCase();
      if (
        errLower.includes('invalid login credentials') ||
        errLower.includes('invalid credentials')
      ) {
        throw new Error('Invalid username or password.');
      }
      if (errLower.includes('email not confirmed')) {
        throw new Error('Account email is not confirmed. Please contact an administrator.');
      }
      throw new Error(error.message || 'Unable to sign in. Please try again.');
    }

    return data;
  },

  async getUserProfile(userId: string): Promise<UserProfile | null> {
    try {
      const { data: crProfile, error: crError } = await supabase
        .from('cr_profiles')
        .select('*, departments(name)')
        .eq('id', userId)
        .maybeSingle();

      if (!crError && crProfile) {
        const p = crProfile as any;
        const deptName = p.departments?.name || null;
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
        };
      }

      return null;
    } catch (err) {
      console.error('Error fetching CR profile:', err);
      return null;
    }
  },

  async updateCRProfile(userId: string, input: UpdateCRProfileInput): Promise<UserProfile> {
    if (!input.name?.trim()) {
      throw new Error('Name cannot be empty.');
    }
    if (!input.class_name?.trim()) {
      throw new Error('Class name cannot be empty.');
    }

    const payload = {
      name: input.name.trim(),
      class_name: input.class_name.trim(),
      dept_code: input.dept_code?.trim() || null,
      starting_roll_no: String(input.starting_roll_no).trim(),
      ending_roll_no: String(input.ending_roll_no).trim(),
      le_dept_code: input.le_dept_code?.trim() || null,
      le_starting_roll_no:
        input.le_starting_roll_no != null ? String(input.le_starting_roll_no).trim() : null,
      le_ending_roll_no:
        input.le_ending_roll_no != null ? String(input.le_ending_roll_no).trim() : null,
      updated_at: new Date().toISOString(),
    };

    const { data, error } = await supabase
      .from('cr_profiles')
      .update(payload)
      .eq('id', userId)
      .select('*, departments(name)')
      .single();

    if (error || !data) {
      throw new Error(`Failed to update profile: ${error?.message || 'Database error'}`);
    }

    const p = data as any;
    return {
      id: p.id,
      name: p.name,
      username: p.username,
      role: p.role === 'admin' ? 'admin' : 'cr',
      class_name: p.class_name,
      department_id: p.department_id,
      section_id: p.section_id,
      department_name: p.departments?.name || null,
      dept_code: p.dept_code,
      starting_roll_no: p.starting_roll_no,
      ending_roll_no: p.ending_roll_no,
      le_dept_code: p.le_dept_code,
      le_starting_roll_no: p.le_starting_roll_no,
      le_ending_roll_no: p.le_ending_roll_no,
      must_change_password: p.must_change_password,
      created_at: p.created_at,
    };
  },

  async updatePassword(newPassword: string, currentPassword?: string): Promise<void> {
    if (!newPassword || newPassword.length < 6) {
      throw new Error('Password must be at least 6 characters long.');
    }

    if (currentPassword !== undefined) {
      if (!currentPassword) {
        throw new Error('Current password is required.');
      }
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user || !user.email) {
        throw new Error('Active session not found. Please sign in again.');
      }
      const { error: verifyError } = await supabase.auth.signInWithPassword({
        email: user.email,
        password: currentPassword,
      });
      if (verifyError) {
        throw new Error('Current password is incorrect.');
      }
    }

    const { error } = await supabase.auth.updateUser({
      password: newPassword,
    });

    if (error) {
      throw new Error(`Failed to change password: ${error.message}`);
    }
  },

  async clearMustChangePassword(userId: string): Promise<void> {
    const { error } = await supabase
      .from('cr_profiles')
      .update({
        must_change_password: false,
        updated_at: new Date().toISOString(),
      })
      .eq('id', userId);

    if (error) {
      throw new Error(`Could not update profile status: ${error.message}`);
    }
  },

  async signOut(): Promise<void> {
    const { error } = await supabase.auth.signOut();
    if (error) {
      console.warn('SignOut error:', error);
    }
  },
};
