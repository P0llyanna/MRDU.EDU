/**
 * Admin Service
 *
 * Dedicated frontend service mediating all administrative requests between the React UI
 * (AdminPage.tsx) and the Supabase Edge Function backend (`admin-api`).
 *
 * Architecture:
 * React AdminPage.tsx -> adminService.ts -> Supabase Edge Function (admin-api) -> Supabase PostgreSQL
 */

import { supabase } from './supabase'
import type { CRProfile } from '../types/auth'
import type {
  Department,
  DepartmentSection,
  AcademicYear,
  Subject,
  DepartmentClass,
  FacultyProfile,
  FacultyAssignment,
} from '../types'
import {
  adminDataMigrationService,
  type MigrationResult,
  type MigrationSummary,
} from './adminDataMigrationService'

export type { MigrationResult, MigrationSummary }

// Helper for parsing section labels (A, B, C...)
export function getSectionLabel(index: number): string {
  let label = ''
  let num = index
  while (num >= 0) {
    label = String.fromCharCode((num % 26) + 65) + label
    num = Math.floor(num / 26) - 1
  }
  return label
}

/**
 * Invokes the dedicated `admin-api` Supabase Edge Function with the caller's
 * Supabase Auth JWT attached automatically.
 */
async function callAdminApi<T = any>(
  action: string,
  payload: Record<string, any> = {}
): Promise<T> {
  const { data: sessionData } = await supabase.auth.getSession()
  const token = sessionData.session?.access_token

  const { data, error } = await supabase.functions.invoke('admin-api', {
    body: {
      action,
      ...payload,
    },
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
  })

  if (error) {
    let errorMsg = error.message
    try {
      if ('context' in error && (error as any).context) {
        const errJson = await (error as any).context.json()
        if (errJson?.error) errorMsg = errJson.error
      }
    } catch {
      // Body may not be JSON
    }
    throw new Error(errorMsg || `Admin API operation "${action}" failed.`)
  }

  if (data && data.success === false) {
    throw new Error(data.error || `Admin API operation "${action}" failed.`)
  }

  return data as T
}

export const adminService = {
  // =========================================================================
  // DOMAIN 1: CR PROFILES & CLASS REPRESENTATIVES
  // =========================================================================

  /**
   * Fetches all registered CR user profiles ordered by creation date descending,
   * excluding administrator accounts.
   */
  async getCRProfiles(): Promise<CRProfile[]> {
    const res = await callAdminApi<{ success: boolean; data: CRProfile[] }>('get-cr-profiles')
    return (res.data || []).filter((profile) => profile.role?.toLowerCase() !== 'admin')
  },

  /**
   * Creates a new Class Representative account via the admin-api Edge Function.
   */
  async createCRUser(params: {
    name: string
    username: string
    password: string
    class_name: string
    class_id?: string | null
    department_id?: string
    section_id?: string | null
    dept_code?: string | null
    starting_roll_no?: string | null
    ending_roll_no?: string | null
    le_dept_code?: string | null
    le_starting_roll_no?: string | null
    le_ending_roll_no?: string | null
    role?: string
  }): Promise<{ success: boolean; user: any }> {
    return callAdminApi('create-cr-user', params)
  },

  /**
   * Updates an existing CR user's details and configuration.
   */
  async updateCRUser(params: {
    userId: string
    name: string
    username?: string
    class_name?: string | null
    class_id?: string | null
    department_id?: string | null
    section_id?: string | null
    dept_code?: string | null
    starting_roll_no?: string | null
    ending_roll_no?: string | null
    le_dept_code?: string | null
    le_starting_roll_no?: string | null
    le_ending_roll_no?: string | null
    resetSubmissions?: boolean
  }): Promise<{ success: boolean; user: any }> {
    return callAdminApi('update-cr-user', params)
  },

  /**
   * Resets temporary password for a CR user.
   */
  async resetCRPassword(userId: string, newPassword: string): Promise<{ success: boolean; message: string }> {
    return callAdminApi('reset-cr-password', {
      userId,
      password: newPassword,
    })
  },

  /**
   * Deletes a CR user and their Supabase Auth credentials.
   */
  async deleteCRUser(userId: string): Promise<{ success: boolean; message: string }> {
    return callAdminApi('delete-cr-user', { userId })
  },

  /**
   * Resets all student task submissions belonging to this CR's assigned tasks.
   */
  async resetClassRollSubmissions(userId: string): Promise<{ success: boolean; message: string }> {
    return callAdminApi('reset-cr-submissions', { userId })
  },

  // =========================================================================
  // DOMAIN 2: DEPARTMENTS & SECTIONS
  // =========================================================================

  /**
   * Retrieves all registered departments ordered alphabetically.
   */
  async getDepartments(): Promise<Department[]> {
    const res = await callAdminApi<{ success: boolean; data: any[] }>('get-departments')
    return (res.data || []).map((row) => ({
      id: row.id,
      name: row.name,
      code: row.code ?? null,
      sectionCount: row.section_count ?? 0,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    }))
  },

  /**
   * Retrieves all department sections, optionally filtered by department ID.
   */
  async getSections(departmentId?: string): Promise<DepartmentSection[]> {
    const res = await callAdminApi<{ success: boolean; data: any[] }>('get-sections', { departmentId })
    return (res.data || []).map((row) => ({
      id: row.id,
      departmentId: row.department_id,
      sectionName: row.section_name,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    }))
  },

  /**
   * Creates a department and optionally auto-provisions its sections.
   */
  async createDepartment(
    name: string,
    code?: string | null,
    sectionCount: number = 0
  ): Promise<{ department: Department; sections: DepartmentSection[] }> {
    const res = await callAdminApi<{ success: boolean; department: any; sections: any[] }>('create-department', {
      name,
      code,
      section_count: sectionCount,
    })
    return {
      department: {
        id: res.department.id,
        name: res.department.name,
        code: res.department.code ?? null,
        sectionCount: res.department.section_count ?? 0,
        createdAt: res.department.created_at,
        updatedAt: res.department.updated_at,
      },
      sections: (res.sections || []).map((s) => ({
        id: s.id,
        departmentId: s.department_id,
        sectionName: s.section_name,
        createdAt: s.created_at,
        updatedAt: s.updated_at,
      })),
    }
  },

  /**
   * Updates department details (name, code, section count).
   */
  async updateDepartment(
    id: string,
    updates: { name: string; code?: string | null; sectionCount?: number }
  ): Promise<{ department: Department }> {
    const res = await callAdminApi<{ success: boolean; department: any }>('update-department', {
      id,
      name: updates.name,
      code: updates.code,
      section_count: updates.sectionCount,
    })
    return {
      department: {
        id: res.department.id,
        name: res.department.name,
        code: res.department.code ?? null,
        sectionCount: res.department.section_count ?? 0,
        createdAt: res.department.created_at,
        updatedAt: res.department.updated_at,
      },
    }
  },

  /**
   * Deletes a department if no CRs or Faculty are currently assigned to it.
   */
  async deleteDepartment(id: string): Promise<void> {
    await callAdminApi('delete-department', { id })
  },

  // =========================================================================
  // DOMAIN 3: FACULTY MANAGEMENT (SUPABASE AUTH DRIVEN)
  // =========================================================================

  /**
   * Retrieves all faculty profiles with their complete assignment matrices.
   */
  async getFacultyList(): Promise<FacultyProfile[]> {
    const res = await callAdminApi<{ success: boolean; data: FacultyProfile[] }>('get-faculty')
    return res.data || []
  },

  /**
   * Creates a new faculty member with Supabase Auth credentials and assignment matrices.
   */
  async createFaculty(data: {
    name: string
    username: string
    password: string
    departmentIds?: string[]
    assignments?: FacultyAssignment[]
  }): Promise<FacultyProfile> {
    const res = await callAdminApi<{ success: boolean; faculty: FacultyProfile }>('create-faculty', {
      name: data.name,
      username: data.username,
      password: data.password,
      departmentIds: data.departmentIds || [],
      assignments: data.assignments || [],
    })
    return res.faculty
  },

  /**
   * Updates a faculty profile and re-assigns department, year, subject, and class matrices.
   * Password is never modified here; use resetFacultyPassword instead.
   */
  async updateFaculty(
    id: string,
    data: {
      name: string
      username?: string
      departmentIds?: string[]
      assignments?: FacultyAssignment[]
    }
  ): Promise<FacultyProfile> {
    const res = await callAdminApi<{ success: boolean; faculty: FacultyProfile }>('update-faculty', {
      id,
      name: data.name,
      username: data.username,
      departmentIds: data.departmentIds || [],
      assignments: data.assignments || [],
    })
    return res.faculty
  },

  /**
   * Toggles active/inactive status of a faculty member.
   */
  async toggleFacultyStatus(id: string, setActive?: boolean): Promise<FacultyProfile> {
    const res = await callAdminApi<{ success: boolean; faculty: any }>('toggle-faculty-status', {
      id,
      setActive,
    })
    const row = res.faculty
    return {
      id: row.id,
      name: row.name,
      username: row.username,
      role: 'faculty',
      isActive: row.is_active,
      departmentIds: [],
      yearIds: [],
      subjectIds: [],
      classIds: [],
      assignments: [],
      mustChangePassword: row.must_change_password ?? false,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    }
  },

  /**
   * Resets password for a faculty member in Supabase Auth.
   */
  async resetFacultyPassword(id: string, newPassword: string): Promise<void> {
    await callAdminApi('reset-faculty-password', {
      id,
      newPassword,
    })
  },

  /**
   * Deletes a faculty member, their assignments, and their Supabase Auth account.
   */
  async deleteFaculty(id: string): Promise<void> {
    await callAdminApi('delete-faculty', { id })
  },

  // =========================================================================
  // DOMAIN 4: FACULTY ASSIGNMENT OPTIONS (DEPENDENT DROPDOWNS)
  // =========================================================================

  /**
   * Loads academic years for a specific department.
   */
  async getYearsByDepartment(departmentId: string): Promise<AcademicYear[]> {
    const res = await callAdminApi<{ success: boolean; data: any[] }>('get-options-years', { departmentId })
    return (res.data || []).map((row) => ({
      id: row.id,
      departmentId: row.department_id,
      name: row.name,
      order: row.order ?? 0,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    }))
  },

  /**
   * Loads subjects for a specific department and year.
   */
  async getSubjectsForYear(departmentId: string, academicYearId: string): Promise<Subject[]> {
    const res = await callAdminApi<{ success: boolean; data: any[] }>('get-options-subjects', {
      departmentId,
      academicYearId,
    })
    return (res.data || []).map((row) => ({
      id: row.id,
      departmentId: row.department_id,
      name: row.name,
      code: row.code ?? null,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    }))
  },

  /**
   * Loads classes for a specific department and year.
   */
  async getClassesForYear(departmentId: string, academicYearId: string): Promise<DepartmentClass[]> {
    const res = await callAdminApi<{ success: boolean; data: any[] }>('get-options-classes', {
      departmentId,
      yearId: academicYearId,
    })
    return (res.data || []).map((row) => ({
      id: row.id,
      departmentId: row.department_id,
      yearId: row.year_id,
      name: row.name,
      deptCode: row.dept_code ?? null,
      startingRollNo: row.starting_roll_no ?? null,
      endingRollNo: row.ending_roll_no ?? null,
      leDeptCode: row.le_dept_code ?? null,
      leStartingRollNo: row.le_starting_roll_no ?? null,
      leEndingRollNo: row.le_ending_roll_no ?? null,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    }))
  },

  // =========================================================================
  // DOMAIN 5: LOCAL DATA CHECK & BATCH MIGRATION
  // =========================================================================

  /**
   * Inspects local browser storage for unmigrated admin records.
   */
  checkLocalAdminData(): MigrationSummary {
    return adminDataMigrationService.checkLocalAdminData()
  },

  /**
   * Triggers migration of local browser admin data into Supabase PostgreSQL.
   */
  async migrateAllLocalAdminDataToSupabase(options?: {
    archiveLocalAfterSuccess?: boolean
    onProgress?: (step: string, current: number, total: number) => void
  }): Promise<MigrationResult> {
    return adminDataMigrationService.migrateAllLocalAdminDataToSupabase(options)
  },
}
