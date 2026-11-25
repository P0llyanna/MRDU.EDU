import type { DepartmentClass, DepartmentStudent } from '../types'
import { academicApiService } from './api/academicApiService'
import { sortStudentsByRollNumberGridOrder } from '../utils/rollNumber'

export const DEPARTMENT_CLASSES_STORAGE_KEY = 'seer_department_year_classes'

export interface ClassSettingsInput {
  regularFirstRoll: string
  regularLastRoll: string
  lateralFirstRoll?: string | null
  lateralLastRoll?: string | null
  transferFirstRoll?: string | null
  transferLastRoll?: string | null
}

/**
 * Legacy storage helpers retained for adminDataMigrationService compatibility.
 */
export function getStorageStore(): Record<string, DepartmentClass[]> {
  try {
    if (typeof localStorage === 'undefined') return {}
    const raw = localStorage.getItem(DEPARTMENT_CLASSES_STORAGE_KEY)
    if (!raw) return {}
    return JSON.parse(raw)
  } catch (err) {
    console.error('Failed to parse department year classes from storage:', err)
    return {}
  }
}

export function saveStorageStore(store: Record<string, DepartmentClass[]>): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(DEPARTMENT_CLASSES_STORAGE_KEY, JSON.stringify(store))
    }
  } catch (err) {
    console.error('Failed to save department year classes to storage:', err)
  }
}

function getCompositeKey(departmentId: string, yearId: string): string {
  return `${departmentId}:${yearId}`
}

export const departmentClassService = {
  /**
   * Fetches all classes configured for the given department and year via `academic-api`.
   */
  async getClasses(departmentId: string, yearId: string): Promise<DepartmentClass[]> {
    if (!departmentId || !yearId) return []
    return academicApiService.getClasses(departmentId, yearId)
  },

  /**
   * Fetches all classes configured across all years for a department via `academic-api`.
   */
  async getAllClassesForDepartment(departmentId: string): Promise<DepartmentClass[]> {
    if (!departmentId) return []
    return academicApiService.getAllClassesForDepartment(departmentId)
  },

  /**
   * Finds a class by name within a department across any year via `academic-api`.
   */
  async getClassByName(departmentId: string, className: string): Promise<DepartmentClass | null> {
    if (!departmentId || !className) return null
    return academicApiService.getClassByName(departmentId, className)
  },

  /**
   * Finds a class by ID within a department via `academic-api`.
   */
  async getClassById(departmentId: string, classId: string): Promise<DepartmentClass | null> {
    if (!departmentId || !classId) return null
    return academicApiService.getClassById(departmentId, classId)
  },

  /**
   * Retrieves the authoritative saved students belonging to a class via `academic-api`.
   */
  async getStudentsForClass(departmentId: string, classId: string): Promise<DepartmentStudent[]> {
    if (!departmentId || !classId) return []
    const students = await academicApiService.getStudentsForClass(departmentId, classId)
    return sortStudentsByRollNumberGridOrder(students)
  },

  /**
   * Adds a new class scoped to the specified department and year via `academic-api`.
   */
  async addClass(departmentId: string, yearId: string, name: string): Promise<DepartmentClass> {
    const cleanName = name.trim()
    if (!departmentId || !yearId) {
      throw new Error('Department ID and Year ID are required to add a class.')
    }
    if (!cleanName) {
      throw new Error('Class name cannot be empty.')
    }
    return academicApiService.addClass(departmentId, yearId, cleanName)
  },

  /**
   * Renames an existing class in the specified department and year via `academic-api`.
   */
  async updateClass(
    departmentId: string,
    yearId: string,
    classId: string,
    newName: string
  ): Promise<DepartmentClass> {
    const cleanName = newName.trim()
    if (!cleanName) {
      throw new Error('Class name cannot be empty.')
    }
    return academicApiService.updateClass(departmentId, yearId, classId, cleanName)
  },

  /**
   * Configures roll number ranges and assigns existing students to the class via `academic-api`.
   */
  async saveClassSettings(
    departmentId: string,
    yearId: string,
    classId: string,
    settings: ClassSettingsInput
  ): Promise<DepartmentClass> {
    if (!departmentId || !yearId || !classId) {
      throw new Error('Department ID, Year ID, and Class ID are required.')
    }
    return academicApiService.saveClassSettings(departmentId, yearId, classId, settings)
  },

  /**
   * Deletes a class from the specified department and year via `academic-api`.
   */
  async deleteClass(departmentId: string, yearId: string, classId: string): Promise<void> {
    await academicApiService.deleteClass(departmentId, yearId, classId)

    const store = getStorageStore()
    const key = getCompositeKey(departmentId, yearId)
    if (store[key]) {
      store[key] = store[key].filter((c) => c.id !== classId)
      saveStorageStore(store)
    }
  },

  /**
   * Removes all classes when an entire academic year is removed via `academic-api`.
   */
  async deleteClassesForYear(departmentId: string, yearId: string): Promise<void> {
    await academicApiService.deleteClassesForYear(departmentId, yearId)

    const store = getStorageStore()
    const key = getCompositeKey(departmentId, yearId)
    if (store[key]) {
      delete store[key]
      saveStorageStore(store)
    }
  },
}
