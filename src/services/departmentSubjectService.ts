import type { Subject } from '../types'
import { academicApiService } from './api/academicApiService'

export const DEPARTMENT_YEAR_SUBJECT_MAP_KEY = 'seer_department_year_subject_mappings'
export const LEGACY_STORAGE_KEY = 'seer_department_year_subjects'

/**
 * Legacy storage helpers retained for adminDataMigrationService compatibility.
 */
export function getYearMappingStore(): Record<string, string[]> {
  try {
    if (typeof localStorage === 'undefined') return {}
    const raw = localStorage.getItem(DEPARTMENT_YEAR_SUBJECT_MAP_KEY)
    if (!raw) return {}
    return JSON.parse(raw)
  } catch (err) {
    console.error('Failed to parse department year subject mappings:', err)
    return {}
  }
}

export function saveYearMappingStore(store: Record<string, string[]>): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(DEPARTMENT_YEAR_SUBJECT_MAP_KEY, JSON.stringify(store))
    }
  } catch (err) {
    console.error('Failed to save department year subject mappings:', err)
  }
}

function getCompositeKey(departmentId: string, yearId: string): string {
  return `${departmentId}:${yearId}`
}

export function cleanLegacyStorage(): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(LEGACY_STORAGE_KEY)
    }
  } catch {
    // Ignore storage clear errors
  }
}

export const departmentSubjectService = {
  /**
   * Fetches all subjects saved in the database for the given department and year via `academic-api`.
   */
  async getSubjects(departmentId: string, yearId: string): Promise<Subject[]> {
    if (!departmentId || !yearId) return []
    cleanLegacyStorage()
    return academicApiService.getYearSubjects(departmentId, yearId)
  },

  /**
   * Fetches all database-backed subjects for a department across all academic years via `academic-api`.
   */
  async getSubjectsByDepartment(departmentId: string): Promise<Subject[]> {
    if (!departmentId) return []
    return academicApiService.getSubjects(departmentId)
  },

  /**
   * Adds a new subject scoped to the specified department and year via `academic-api`.
   */
  async addSubject(
    departmentId: string,
    yearId: string,
    name: string,
    code?: string | null
  ): Promise<Subject> {
    const cleanName = name.trim()
    const cleanCode = code && code.trim() ? code.trim().toUpperCase() : null

    if (!departmentId || !yearId) {
      throw new Error('Department ID and Year ID are required to add a subject.')
    }
    if (!cleanName) {
      throw new Error('Subject name cannot be empty.')
    }

    const existingYearSubjects = await this.getSubjects(departmentId, yearId)
    const duplicateName = existingYearSubjects.some(
      (s) => s.name.trim().toLowerCase() === cleanName.toLowerCase()
    )
    if (duplicateName) {
      throw new Error(`A subject named "${cleanName}" already exists for this year.`)
    }

    if (cleanCode) {
      const duplicateCode = existingYearSubjects.some(
        (s) => s.code && s.code.trim().toUpperCase() === cleanCode
      )
      if (duplicateCode) {
        throw new Error(`A subject with code "${cleanCode}" already exists for this year.`)
      }
    }

    return academicApiService.addYearSubject(departmentId, yearId, cleanName, cleanCode)
  },

  /**
   * Deletes a subject from the backend database and purges its associations via `academic-api`.
   */
  async deleteSubject(departmentId: string, yearId: string, subjectId: string): Promise<void> {
    if (!departmentId || !subjectId) {
      throw new Error('Department ID and Subject ID are required.')
    }

    await academicApiService.deleteSubject(subjectId, departmentId)

    const mappingStore = getYearMappingStore()
    const specificKey = getCompositeKey(departmentId, yearId)
    if (mappingStore[specificKey]) {
      mappingStore[specificKey] = mappingStore[specificKey].filter((id) => id !== subjectId)
    }
    for (const [key, ids] of Object.entries(mappingStore)) {
      if (key.startsWith(`${departmentId}:`) && Array.isArray(ids)) {
        mappingStore[key] = ids.filter((id) => id !== subjectId)
      }
    }
    saveYearMappingStore(mappingStore)
    cleanLegacyStorage()
  },

  /**
   * Removes subject associations when an academic year is removed via `academic-api`.
   */
  async deleteSubjectsForYear(departmentId: string, yearId: string): Promise<void> {
    await academicApiService.deleteSubjectsForYear(departmentId, yearId)

    const mappingStore = getYearMappingStore()
    const key = getCompositeKey(departmentId, yearId)
    if (mappingStore[key]) {
      delete mappingStore[key]
      saveYearMappingStore(mappingStore)
    }
    cleanLegacyStorage()
  },
}
