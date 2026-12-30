import { invokeEdgeApi } from './edgeClient'
import type {
  AcademicYear,
  Department,
  DepartmentClass,
  DepartmentSection,
  DepartmentStudent,
  StudentEntryType,
  Subject,
} from '../../types'

export const academicApiService = {
  // Departments & Sections (reads)
  async getDepartments(): Promise<Department[]> {
    const res = await invokeEdgeApi<{ success: boolean; data: Department[] }>('academic-api', 'get-departments')
    return res.data || []
  },

  async getSections(departmentId?: string): Promise<DepartmentSection[]> {
    const res = await invokeEdgeApi<{ success: boolean; data: DepartmentSection[] }>('academic-api', 'get-sections', {
      departmentId,
    })
    return res.data || []
  },

  // Academic Years
  async getYearsByDepartment(departmentId: string): Promise<AcademicYear[]> {
    const res = await invokeEdgeApi<{ success: boolean; data: AcademicYear[] }>('academic-api', 'get-years-by-department', {
      departmentId,
    })
    return res.data || []
  },

  async addYear(departmentId: string, name: string): Promise<AcademicYear> {
    const res = await invokeEdgeApi<{ success: boolean; data: AcademicYear }>('academic-api', 'add-year', {
      departmentId,
      name,
    })
    return res.data
  },

  async updateYear(departmentId: string, yearId: string, newName: string): Promise<AcademicYear> {
    const res = await invokeEdgeApi<{ success: boolean; data: AcademicYear }>('academic-api', 'update-year', {
      departmentId,
      yearId,
      newName,
    })
    return res.data
  },

  async deleteYear(departmentId: string, yearId: string): Promise<void> {
    await invokeEdgeApi('academic-api', 'delete-year', { departmentId, yearId })
  },

  // Classes
  async getClasses(departmentId: string, yearId: string): Promise<DepartmentClass[]> {
    const res = await invokeEdgeApi<{ success: boolean; data: DepartmentClass[] }>('academic-api', 'get-classes', {
      departmentId,
      yearId,
    })
    return res.data || []
  },

  async getAllClassesForDepartment(departmentId: string): Promise<DepartmentClass[]> {
    const res = await invokeEdgeApi<{ success: boolean; data: DepartmentClass[] }>(
      'academic-api',
      'get-all-classes-for-department',
      { departmentId }
    )
    return res.data || []
  },

  async getClassByName(departmentId: string, className: string): Promise<DepartmentClass | null> {
    const res = await invokeEdgeApi<{ success: boolean; data: DepartmentClass | null }>('academic-api', 'get-class-by-name', {
      departmentId,
      className,
    })
    return res.data ?? null
  },

  async getClassById(departmentId: string, classId: string): Promise<DepartmentClass | null> {
    const res = await invokeEdgeApi<{ success: boolean; data: DepartmentClass | null }>('academic-api', 'get-class-by-id', {
      departmentId,
      classId,
    })
    return res.data ?? null
  },

  async getStudentsForClass(departmentId: string, classId: string): Promise<DepartmentStudent[]> {
    const res = await invokeEdgeApi<{ success: boolean; data: DepartmentStudent[] }>('academic-api', 'get-students-for-class', {
      departmentId,
      classId,
    })
    return res.data || []
  },

  async addClass(departmentId: string, yearId: string, name: string): Promise<DepartmentClass> {
    const res = await invokeEdgeApi<{ success: boolean; data: DepartmentClass }>('academic-api', 'add-class', {
      departmentId,
      yearId,
      name,
    })
    return res.data
  },

  async updateClass(
    departmentId: string,
    yearId: string,
    classId: string,
    newName: string
  ): Promise<DepartmentClass> {
    const res = await invokeEdgeApi<{ success: boolean; data: DepartmentClass }>('academic-api', 'update-class', {
      departmentId,
      yearId,
      classId,
      newName,
    })
    return res.data
  },

  async saveClassSettings(
    departmentId: string,
    yearId: string,
    classId: string,
    settings: Record<string, any>
  ): Promise<DepartmentClass> {
    const res = await invokeEdgeApi<{ success: boolean; data: DepartmentClass }>('academic-api', 'save-class-settings', {
      departmentId,
      yearId,
      classId,
      settings,
    })
    return res.data
  },

  async deleteClass(departmentId: string, yearId: string, classId: string): Promise<void> {
    await invokeEdgeApi('academic-api', 'delete-class', { departmentId, yearId, classId })
  },

  async deleteClassesForYear(departmentId: string, yearId: string): Promise<void> {
    await invokeEdgeApi('academic-api', 'delete-classes-for-year', { departmentId, yearId })
  },

  // Subjects
  async getSubjects(departmentId?: string): Promise<Subject[]> {
    const res = await invokeEdgeApi<{ success: boolean; data: Subject[] }>('academic-api', 'get-subjects', {
      departmentId,
    })
    return res.data || []
  },

  async getYearSubjects(departmentId: string, yearId: string): Promise<Subject[]> {
    const res = await invokeEdgeApi<{ success: boolean; data: Subject[] }>('academic-api', 'get-year-subjects', {
      departmentId,
      yearId,
    })
    return res.data || []
  },

  async createSubject(
    departmentId: string,
    name: string,
    code?: string | null,
    adminToken?: string
  ): Promise<Subject> {
    const res = await invokeEdgeApi<{ success: boolean; data: Subject }>(
      'academic-api',
      'create-subject',
      { departmentId, name, code: code || null },
      adminToken
    )
    return res.data
  },

  async addYearSubject(
    departmentId: string,
    yearId: string,
    name: string,
    code?: string | null
  ): Promise<Subject> {
    const res = await invokeEdgeApi<{ success: boolean; data: Subject }>('academic-api', 'add-year-subject', {
      departmentId,
      yearId,
      name,
      code: code || null,
    })
    return res.data
  },

  async updateSubject(
    id: string,
    name: string,
    code?: string | null,
    adminToken?: string
  ): Promise<Subject> {
    const res = await invokeEdgeApi<{ success: boolean; data: Subject }>(
      'academic-api',
      'update-subject',
      { id, name, code: code || null },
      adminToken
    )
    return res.data
  },

  async deleteSubject(id: string, departmentId?: string, adminToken?: string): Promise<void> {
    await invokeEdgeApi('academic-api', 'delete-subject', { id, departmentId }, adminToken)
  },

  async deleteSubjectsForYear(departmentId: string, yearId: string): Promise<void> {
    await invokeEdgeApi('academic-api', 'delete-subjects-for-year', { departmentId, yearId })
  },

  // Students (Department Roster)
  async getStudentsByDepartment(departmentId: string): Promise<DepartmentStudent[]> {
    const res = await invokeEdgeApi<{ success: boolean; data: DepartmentStudent[] }>(
      'academic-api',
      'get-students-by-department',
      { departmentId }
    )
    return res.data || []
  },

  async getStudentsByDepartmentAndYear(
    departmentId: string,
    yearId: string
  ): Promise<DepartmentStudent[]> {
    const res = await invokeEdgeApi<{ success: boolean; data: DepartmentStudent[] }>(
      'academic-api',
      'get-students-by-department-year',
      { departmentId, yearId }
    )
    return res.data || []
  },

  async checkConflicts(departmentId: string, rollNumbers: string[]): Promise<string[]> {
    const res = await invokeEdgeApi<{ success: boolean; conflicts: string[] }>('academic-api', 'check-conflicts', {
      departmentId,
      rollNumbers,
    })
    return res.conflicts || []
  },

  async addStudentsBatch(
    departmentId: string,
    yearId: string,
    entryType: StudentEntryType,
    rollNumbers: string[]
  ): Promise<{ success: boolean; addedCount: number; conflicts?: string[] }> {
    const res = await invokeEdgeApi<{
      success: boolean
      batchSuccess?: boolean
      addedCount: number
      conflicts?: string[]
    }>('academic-api', 'add-students-batch', {
      departmentId,
      yearId,
      entryType,
      rollNumbers,
    })
    return {
      success: res.batchSuccess ?? true,
      addedCount: res.addedCount ?? 0,
      ...(res.conflicts ? { conflicts: res.conflicts } : {}),
    }
  },

  async updateStudent(
    departmentId: string,
    studentId: string,
    updates: { name?: string; contact?: string }
  ): Promise<DepartmentStudent> {
    const res = await invokeEdgeApi<{ success: boolean; data: DepartmentStudent }>('academic-api', 'update-student', {
      departmentId,
      studentId,
      updates,
    })
    return res.data
  },

  async bulkUpdateStudentNames(
    departmentId: string,
    yearId: string,
    entries: Array<{ studentId: string; name: string }>
  ): Promise<{ updated: DepartmentStudent[]; failed: Array<{ studentId: string; error: string }> }> {
    const res = await invokeEdgeApi<{
      success: boolean
      updated: DepartmentStudent[]
      failed: Array<{ studentId: string; error: string }>
    }>('academic-api', 'bulk-update-student-names', {
      departmentId,
      yearId,
      entries,
    })
    return {
      updated: res.updated || [],
      failed: res.failed || [],
    }
  },

  async deleteStudent(departmentId: string, studentId: string): Promise<void> {
    await invokeEdgeApi('academic-api', 'delete-student', { departmentId, studentId })
  },

  async deleteStudentsForYear(departmentId: string, yearId: string): Promise<void> {
    await invokeEdgeApi('academic-api', 'delete-students-for-year', { departmentId, yearId })
  },

  async clearStudentsForYear(
    departmentId: string,
    yearId: string,
    entryType?: StudentEntryType
  ): Promise<number> {
    const res = await invokeEdgeApi<{ success: boolean; removedCount: number }>(
      'academic-api',
      'clear-students-for-year',
      { departmentId, yearId, entryType }
    )
    return res.removedCount ?? 0
  },

  async assignStudentsToClass(
    departmentId: string,
    yearId: string,
    classId: string,
    studentIds: string[]
  ): Promise<void> {
    await invokeEdgeApi('academic-api', 'assign-students-to-class', {
      departmentId,
      yearId,
      classId,
      studentIds,
    })
  },

  async unassignStudentsFromClass(classId: string): Promise<void> {
    await invokeEdgeApi('academic-api', 'unassign-students-from-class', { classId })
  },
}
