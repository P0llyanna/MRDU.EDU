import type { AcademicYear } from '../types'
import { academicApiService } from './api/academicApiService'

export const ACADEMIC_YEARS_STORAGE_KEY = 'seer_department_academic_years'

export const EXAMPLE_ACADEMIC_YEARS = [
  'First Year',
  'Second Year',
  'Third Year',
  'Fourth Year',
] as const

/**
 * Legacy storage helpers retained for adminDataMigrationService compatibility.
 */
export function getStorageStore(): Record<string, AcademicYear[]> {
  try {
    if (typeof localStorage === 'undefined') return {}
    const raw = localStorage.getItem(ACADEMIC_YEARS_STORAGE_KEY)
    if (!raw) return {}
    return JSON.parse(raw)
  } catch (err) {
    console.error('Failed to parse academic years from storage:', err)
    return {}
  }
}

export function saveStorageStore(store: Record<string, AcademicYear[]>): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(ACADEMIC_YEARS_STORAGE_KEY, JSON.stringify(store))
    }
  } catch (err) {
    console.error('Failed to save academic years to storage:', err)
  }
}

export const academicYearService = {
  /**
   * Fetches all academic years configured for a specific department via `academic-api`.
   */
  async getYearsByDepartment(departmentId: string): Promise<AcademicYear[]> {
    if (!departmentId) return []
    return academicApiService.getYearsByDepartment(departmentId)
  },

  /**
   * Adds a new academic year for the selected department via `academic-api`.
   */
  async addYear(departmentId: string, name: string): Promise<AcademicYear> {
    const cleanName = name.trim()
    if (!departmentId) {
      throw new Error('Department ID is required to add an academic year.')
    }
    if (!cleanName) {
      throw new Error('Academic year name cannot be empty.')
    }
    return academicApiService.addYear(departmentId, cleanName)
  },

  /**
   * Renames an existing academic year in the department via `academic-api`.
   */
  async updateYear(departmentId: string, yearId: string, newName: string): Promise<AcademicYear> {
    const cleanName = newName.trim()
    if (!cleanName) {
      throw new Error('Academic year name cannot be empty.')
    }
    return academicApiService.updateYear(departmentId, yearId, cleanName)
  },

  /**
   * Deletes an academic year from the department via `academic-api`.
   */
  async deleteYear(departmentId: string, yearId: string): Promise<void> {
    await academicApiService.deleteYear(departmentId, yearId)

    const store = getStorageStore()
    if (store[departmentId]) {
      store[departmentId] = store[departmentId].filter((y) => y.id !== yearId)
      saveStorageStore(store)
    }
  },
}
