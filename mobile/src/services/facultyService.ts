import AsyncStorage from '@react-native-async-storage/async-storage';

import { invokeEdgeApi } from '@/services/api/edgeClient';
import { supabase } from '@/services/supabase';
import type { FacultyDashboardData, FacultyProfile } from '@/types/faculty';

const FACULTY_SESSION_KEY = 'seer_faculty_session';

export const facultyService = {
  async getFacultyByUserId(userId: string): Promise<FacultyProfile | null> {
    if (!userId) return null;
    try {
      const res = await invokeEdgeApi<{ success: boolean; data: FacultyProfile | null }>(
        'faculty-api',
        'get-faculty-by-user-id',
        { userId }
      );
      return res.data || null;
    } catch {
      return null;
    }
  },

  async getFacultyByUsername(username: string): Promise<FacultyProfile | null> {
    if (!username) return null;
    try {
      const res = await invokeEdgeApi<{ success: boolean; data: FacultyProfile | null }>(
        'faculty-api',
        'get-faculty-by-username',
        { username }
      );
      return res.data || null;
    } catch {
      return null;
    }
  },

  async signIn(username: string, password: string): Promise<FacultyProfile> {
    const cleanUser = username.trim().toLowerCase().replace(/^@+/, '');
    if (!cleanUser || !password) {
      throw new Error('Please enter both username and password.');
    }

    const internalEmail = cleanUser.includes('@') ? cleanUser : `${cleanUser}@faculty.seer.app`;

    const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
      email: internalEmail,
      password,
    });

    if (authError || !authData.user) {
      const errLower = (authError?.message || '').toLowerCase();
      if (
        errLower.includes('invalid login credentials') ||
        errLower.includes('invalid credentials')
      ) {
        throw new Error('Invalid username or password.');
      }
      throw new Error(authError?.message || 'Invalid username or password.');
    }

    const faculty =
      (await this.getFacultyByUserId(authData.user.id)) ||
      (await this.getFacultyByUsername(cleanUser));

    if (!faculty) {
      await supabase.auth.signOut();
      throw new Error('Faculty profile not found.');
    }

    if (!faculty.isActive) {
      await supabase.auth.signOut();
      throw new Error(
        'This faculty account has been deactivated. Please contact an administrator.'
      );
    }

    await this.setFacultySession(faculty);
    return faculty;
  },

  async getCurrentFacultySession(): Promise<FacultyProfile | null> {
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const user = sessionData.session?.user;
      if (user) {
        const fresh = await this.getFacultyByUserId(user.id);
        if (fresh && fresh.isActive) {
          await this.setFacultySession(fresh);
          return fresh;
        }
      }
      const raw = await AsyncStorage.getItem(FACULTY_SESSION_KEY);
      if (!raw) return null;
      return JSON.parse(raw) as FacultyProfile;
    } catch {
      return null;
    }
  },

  async setFacultySession(faculty: FacultyProfile): Promise<void> {
    try {
      await AsyncStorage.setItem(FACULTY_SESSION_KEY, JSON.stringify(faculty));
    } catch {
      // Ignore storage errors
    }
  },

  async clearFacultySession(): Promise<void> {
    try {
      await AsyncStorage.removeItem(FACULTY_SESSION_KEY);
    } catch {
      // Ignore
    }
  },

  async signOut(): Promise<void> {
    await this.clearFacultySession();
    await supabase.auth.signOut();
  },

  async getAuthorizedDashboardData(facultyId: string): Promise<FacultyDashboardData> {
    const res = await invokeEdgeApi<{ success: boolean; data: FacultyDashboardData }>(
      'faculty-api',
      'get-authorized-dashboard',
      { facultyId }
    );
    return res.data;
  },
};
