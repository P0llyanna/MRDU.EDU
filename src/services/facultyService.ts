import { supabase } from './supabase'
import type {
  FacultyProfile,
  FacultyAssignment,
  CreateFacultyInput,
  UpdateFacultyInput,
  FacultyDashboardData,
} from '../types/faculty'
import { adminService } from './adminService'
import { facultyApiService } from './api/facultyApiService'

export const FACULTY_PROFILES_KEY = 'seer_faculty_profiles'
export const FACULTY_SESSION_KEY = 'seer_faculty_session'
export const FACULTY_DEPT_ASSIGNMENTS_KEY = 'seer_faculty_department_assignments'
export const FACULTY_YEAR_ASSIGNMENTS_KEY = 'seer_faculty_year_assignments'
export const FACULTY_SUBJ_ASSIGNMENTS_KEY = 'seer_faculty_subject_assignments'
export const FACULTY_CLASS_ASSIGNMENTS_KEY = 'seer_faculty_class_assignments'

export interface StoredFacultyRecord {
  id: string
  name: string
  username: string
  role: 'faculty'
  isActive: boolean
  passwordHash?: string
  salt?: string
  userId?: string | null
  mustChangePassword: boolean
  createdAt: string
  updatedAt: string
}

export interface StoredDeptAssignment {
  id: string
  facultyId: string
  departmentId: string
  createdAt: string
}

export interface StoredYearAssignment {
  id: string
  facultyId: string
  departmentId: string
  yearId: string
  createdAt: string
}

export interface StoredSubjAssignment {
  id: string
  facultyId: string
  departmentId: string
  yearId: string
  subjectId: string
  createdAt: string
}

export interface StoredClassAssignment {
  id: string
  facultyId: string
  departmentId: string
  yearId: string
  classId: string
  createdAt: string
}

export function getStoredProfiles(): StoredFacultyRecord[] {
  try {
    if (typeof localStorage === 'undefined') return []
    const raw = localStorage.getItem(FACULTY_PROFILES_KEY)
    if (!raw) return []
    return JSON.parse(raw)
  } catch (err) {
    console.error('Failed to parse faculty profiles from storage:', err)
    return []
  }
}

export function saveStoredProfiles(profiles: StoredFacultyRecord[]): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(FACULTY_PROFILES_KEY, JSON.stringify(profiles))
    }
  } catch (err) {
    console.error('Failed to save faculty profiles to storage:', err)
  }
}

export function getStoredDeptAssignments(): StoredDeptAssignment[] {
  try {
    if (typeof localStorage === 'undefined') return []
    const raw = localStorage.getItem(FACULTY_DEPT_ASSIGNMENTS_KEY)
    return raw ? JSON.parse(raw) : []
  } catch {
    return []
  }
}

export function saveStoredDeptAssignments(items: StoredDeptAssignment[]): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(FACULTY_DEPT_ASSIGNMENTS_KEY, JSON.stringify(items))
    }
  } catch {
    // Ignore
  }
}

export function getStoredYearAssignments(): StoredYearAssignment[] {
  try {
    if (typeof localStorage === 'undefined') return []
    const raw = localStorage.getItem(FACULTY_YEAR_ASSIGNMENTS_KEY)
    return raw ? JSON.parse(raw) : []
  } catch {
    return []
  }
}

export function saveStoredYearAssignments(items: StoredYearAssignment[]): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(FACULTY_YEAR_ASSIGNMENTS_KEY, JSON.stringify(items))
    }
  } catch {
    // Ignore
  }
}

export function getStoredSubjAssignments(): StoredSubjAssignment[] {
  try {
    if (typeof localStorage === 'undefined') return []
    const raw = localStorage.getItem(FACULTY_SUBJ_ASSIGNMENTS_KEY)
    return raw ? JSON.parse(raw) : []
  } catch {
    return []
  }
}

export function saveStoredSubjAssignments(items: StoredSubjAssignment[]): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(FACULTY_SUBJ_ASSIGNMENTS_KEY, JSON.stringify(items))
    }
  } catch {
    // Ignore
  }
}

export function getStoredClassAssignments(): StoredClassAssignment[] {
  try {
    if (typeof localStorage === 'undefined') return []
    const raw = localStorage.getItem(FACULTY_CLASS_ASSIGNMENTS_KEY)
    return raw ? JSON.parse(raw) : []
  } catch {
    return []
  }
}

export function saveStoredClassAssignments(items: StoredClassAssignment[]): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(FACULTY_CLASS_ASSIGNMENTS_KEY, JSON.stringify(items))
    }
  } catch {
    // Ignore
  }
}

export function hydrateFacultyProfile(
  rec: StoredFacultyRecord,
  deptAssignments: StoredDeptAssignment[] = getStoredDeptAssignments(),
  yearAssignments: StoredYearAssignment[] = getStoredYearAssignments(),
  subjAssignments: StoredSubjAssignment[] = getStoredSubjAssignments(),
  classAssignments: StoredClassAssignment[] = getStoredClassAssignments()
): FacultyProfile {
  const dAssocs = deptAssignments.filter((d) => d.facultyId === rec.id)
  const yAssocs = yearAssignments.filter((y) => y.facultyId === rec.id)
  const sAssocs = subjAssignments.filter((s) => s.facultyId === rec.id)
  const cAssocs = classAssignments.filter((c) => c.facultyId === rec.id)

  const departmentIds = Array.from(new Set(dAssocs.map((d) => d.departmentId)))
  const yearIds = Array.from(new Set(yAssocs.map((y) => y.yearId)))
  const subjectIds = Array.from(new Set(sAssocs.map((s) => s.subjectId)))
  const classIds = Array.from(new Set(cAssocs.map((c) => c.classId)))

  const assignments: FacultyAssignment[] = []

  for (const deptId of departmentIds) {
    const dYears = yAssocs.filter((y) => y.departmentId === deptId)

    for (const y of dYears) {
      const ySubs = sAssocs.filter((s) => s.departmentId === deptId && s.yearId === y.yearId)
      const yClasses = cAssocs.filter((c) => c.departmentId === deptId && c.yearId === y.yearId)

      for (const s of ySubs) {
        if (yClasses.length > 0) {
          for (const c of yClasses) {
            assignments.push({
              departmentId: deptId,
              yearId: y.yearId,
              subjectId: s.subjectId,
              classId: c.classId,
            })
          }
        } else {
          assignments.push({
            departmentId: deptId,
            yearId: y.yearId,
            subjectId: s.subjectId,
          })
        }
      }

      if (ySubs.length === 0 && yClasses.length > 0) {
        for (const c of yClasses) {
          assignments.push({
            departmentId: deptId,
            yearId: y.yearId,
            classId: c.classId,
          })
        }
      }

      if (ySubs.length === 0 && yClasses.length === 0) {
        assignments.push({
          departmentId: deptId,
          yearId: y.yearId,
        })
      }
    }

    if (dYears.length === 0) {
      assignments.push({
        departmentId: deptId,
        yearId: '',
      })
    }
  }

  return {
    id: rec.id,
    name: rec.name,
    username: rec.username,
    role: 'faculty',
    isActive: rec.isActive,
    passwordHash: rec.passwordHash,
    salt: rec.salt,
    mustChangePassword: rec.mustChangePassword,
    departmentIds,
    yearIds,
    subjectIds,
    classIds,
    assignments,
    createdAt: rec.createdAt,
    updatedAt: rec.updatedAt,
  }
}

export const facultyService = {
  /**
   * Lists all faculty profiles with their assignments via `faculty-api`.
   */
  async getFacultyList(): Promise<FacultyProfile[]> {
    return facultyApiService.getFacultyList()
  },

  /**
   * Retrieves a single faculty profile by ID via `faculty-api`.
   */
  async getFacultyById(id: string): Promise<FacultyProfile | null> {
    if (!id) return null
    return facultyApiService.getFacultyById(id)
  },

  /**
   * Retrieves a faculty profile by username via `faculty-api`.
   */
  async getFacultyByUsername(username: string): Promise<FacultyProfile | null> {
    const cleanUser = username.trim().toLowerCase()
    if (!cleanUser) return null
    return facultyApiService.getFacultyByUsername(cleanUser)
  },

  /**
   * Retrieves a faculty profile by linked Supabase Auth user ID via `faculty-api`.
   */
  async getFacultyByUserId(userId: string): Promise<FacultyProfile | null> {
    if (!userId) return null
    return facultyApiService.getFacultyByUserId(userId)
  },

  /**
   * Validates username uniqueness across faculty and CR profiles via `faculty-api`.
   */
  async checkUsernameUnique(username: string, excludeFacultyId?: string): Promise<boolean> {
    if (!username.trim()) return false
    return facultyApiService.checkUsernameUnique(username, excludeFacultyId)
  },

  /**
   * Creates a new faculty account via `adminService` (`admin-api`).
   */
  async createFaculty(input: CreateFacultyInput): Promise<FacultyProfile> {
    return adminService.createFaculty({
      name: input.name,
      username: input.username,
      password: input.password,
      departmentIds: input.departmentIds,
      assignments: input.assignments,
    })
  },

  /**
   * Updates an existing faculty member's profile and assignments via `adminService` (`admin-api`).
   */
  async updateFaculty(id: string, input: UpdateFacultyInput): Promise<FacultyProfile> {
    return adminService.updateFaculty(id, {
      name: input.name || '',
      username: input.username,
      password: input.password,
      departmentIds: input.departmentIds,
      assignments: input.assignments,
    })
  },

  /**
   * Persists relational assignments for a faculty member via `faculty-api`.
   */
  async saveAssignmentsForFaculty(
    facultyId: string,
    departmentIds: string[],
    assignments: FacultyAssignment[]
  ): Promise<void> {
    await facultyApiService.saveAssignmentsForFaculty(facultyId, departmentIds, assignments)
  },

  /**
   * Toggles active/deactivated status for a faculty account via `faculty-api`.
   */
  async toggleFacultyStatus(id: string, setActive?: boolean): Promise<FacultyProfile> {
    const updated = await facultyApiService.toggleFacultyStatus(id, setActive)
    if (!updated.isActive) {
      const activeSession = this.getCurrentFacultySession()
      if (activeSession && activeSession.id === id) {
        this.clearFacultySession()
      }
    }
    return updated
  },

  /**
   * Admin resets a faculty member's credentials via `adminService` (`admin-api`).
   */
  async resetFacultyPassword(id: string, newPassword: string): Promise<void> {
    if (!newPassword || newPassword.length < 6) {
      throw new Error('New password must be at least 6 characters long.')
    }
    await adminService.resetFacultyPassword(id, newPassword)
  },

  /**
   * Faculty member changes their own password via Supabase Auth SDK.
   */
  async changeOwnPassword(
    _facultyId: string,
    currentPassword: string,
    newPassword: string
  ): Promise<void> {
    if (!currentPassword) {
      throw new Error('Current password is required.')
    }
    if (!newPassword || newPassword.length < 6) {
      throw new Error('New password must be at least 6 characters long.')
    }

    const { data: { user } } = await supabase.auth.getUser()
    if (!user || !user.email) {
      throw new Error('Active session not found. Please log in again.')
    }

    const { error: signInErr } = await supabase.auth.signInWithPassword({
      email: user.email,
      password: currentPassword,
    })
    if (signInErr) {
      throw new Error('Current password is incorrect.')
    }

    const { error: updateErr } = await supabase.auth.updateUser({
      password: newPassword,
    })
    if (updateErr) {
      throw new Error(`Failed to update password: ${updateErr.message}`)
    }
  },

  /**
   * Deletes a faculty member and all their assignments via `adminService` (`admin-api`).
   */
  async deleteFaculty(id: string): Promise<void> {
    await adminService.deleteFaculty(id)

    const activeSession = this.getCurrentFacultySession()
    if (activeSession && activeSession.id === id) {
      this.clearFacultySession()
    }
  },

  /**
   * Authenticates a faculty member via Supabase Auth SDK and hydrates profile via `faculty-api`.
   */
  async signIn(username: string, password: string): Promise<FacultyProfile> {
    const cleanUser = username.trim().toLowerCase()
    if (!cleanUser || !password) {
      throw new Error('Please enter both username and password.')
    }

    const internalEmail = `${cleanUser}@faculty.seer.app`

    const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
      email: internalEmail,
      password,
    })

    if (authError || !authData.user) {
      throw new Error(authError?.message || 'Invalid username or password.')
    }

    const faculty =
      (await this.getFacultyByUserId(authData.user.id)) ||
      (await this.getFacultyByUsername(cleanUser))

    if (!faculty) {
      await supabase.auth.signOut()
      throw new Error('Faculty profile not found.')
    }

    if (!faculty.isActive) {
      await supabase.auth.signOut()
      throw new Error('This faculty account has been deactivated. Please contact an administrator.')
    }

    this.setFacultySession(faculty)
    return faculty
  },

  getCurrentFacultySession(): FacultyProfile | null {
    try {
      if (typeof localStorage === 'undefined') return null
      const raw = localStorage.getItem(FACULTY_SESSION_KEY)
      if (!raw) return null
      return JSON.parse(raw)
    } catch {
      return null
    }
  },

  setFacultySession(faculty: FacultyProfile): void {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(FACULTY_SESSION_KEY, JSON.stringify(faculty))
      }
    } catch (err) {
      console.error('Failed to set faculty session:', err)
    }
  },

  clearFacultySession(): void {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.removeItem(FACULTY_SESSION_KEY)
      }
    } catch {
      // Ignore
    }
  },

  async verifyDepartmentAccess(facultyId: string, departmentId: string): Promise<boolean> {
    return facultyApiService.verifyDepartmentAccess(facultyId, departmentId)
  },

  async verifySubjectAccess(facultyId: string, subjectId: string): Promise<boolean> {
    return facultyApiService.verifySubjectAccess(facultyId, subjectId)
  },

  async verifyClassAccess(facultyId: string, classId: string): Promise<boolean> {
    return facultyApiService.verifyClassAccess(facultyId, classId)
  },

  async getAuthorizedDashboardData(facultyId: string): Promise<FacultyDashboardData> {
    return facultyApiService.getAuthorizedDashboardData(facultyId)
  },
}
