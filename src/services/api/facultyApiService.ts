import { invokeEdgeApi } from './edgeClient'
import type { FacultyProfile, FacultyAssignment, FacultyDashboardData } from '../../types/faculty'

export const facultyApiService = {
  async getFacultyList(): Promise<FacultyProfile[]> {
    const res = await invokeEdgeApi<{ success: boolean; data: FacultyProfile[] }>('faculty-api', 'get-faculty-list')
    return res.data || []
  },

  async getFacultyById(id: string): Promise<FacultyProfile | null> {
    const res = await invokeEdgeApi<{ success: boolean; data: FacultyProfile | null }>('faculty-api', 'get-faculty-by-id', { id })
    return res.data ?? null
  },

  async getFacultyByUsername(username: string): Promise<FacultyProfile | null> {
    const res = await invokeEdgeApi<{ success: boolean; data: FacultyProfile | null }>('faculty-api', 'get-faculty-by-username', { username })
    return res.data ?? null
  },

  async getFacultyByUserId(userId: string): Promise<FacultyProfile | null> {
    const res = await invokeEdgeApi<{ success: boolean; data: FacultyProfile | null }>('faculty-api', 'get-faculty-by-user-id', { userId })
    return res.data ?? null
  },

  async checkUsernameUnique(username: string, excludeFacultyId?: string): Promise<boolean> {
    const res = await invokeEdgeApi<{ success: boolean; isUnique: boolean }>('faculty-api', 'check-username-unique', {
      username,
      excludeFacultyId,
    })
    return !!res.isUnique
  },

  async saveAssignmentsForFaculty(
    facultyId: string,
    departmentIds: string[],
    assignments: FacultyAssignment[]
  ): Promise<void> {
    await invokeEdgeApi('faculty-api', 'save-assignments', {
      facultyId,
      departmentIds,
      assignments,
    })
  },

  async toggleFacultyStatus(id: string, setActive?: boolean): Promise<FacultyProfile> {
    const res = await invokeEdgeApi<{ success: boolean; data: FacultyProfile }>('faculty-api', 'toggle-faculty-status', {
      id,
      setActive,
    })
    return res.data
  },

  async verifyDepartmentAccess(facultyId: string, departmentId: string): Promise<boolean> {
    const res = await invokeEdgeApi<{ success: boolean; authorized: boolean }>('faculty-api', 'verify-department-access', {
      facultyId,
      departmentId,
    })
    return !!res.authorized
  },

  async verifySubjectAccess(facultyId: string, subjectId: string): Promise<boolean> {
    const res = await invokeEdgeApi<{ success: boolean; authorized: boolean }>('faculty-api', 'verify-subject-access', {
      facultyId,
      subjectId,
    })
    return !!res.authorized
  },

  async verifyClassAccess(facultyId: string, classId: string): Promise<boolean> {
    const res = await invokeEdgeApi<{ success: boolean; authorized: boolean }>('faculty-api', 'verify-class-access', {
      facultyId,
      classId,
    })
    return !!res.authorized
  },

  async getAuthorizedDashboardData(facultyId: string): Promise<FacultyDashboardData> {
    const res = await invokeEdgeApi<{ success: boolean; data: FacultyDashboardData }>('faculty-api', 'get-authorized-dashboard', {
      facultyId,
    })
    return res.data
  },
}
