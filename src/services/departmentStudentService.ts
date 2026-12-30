import type { DepartmentStudent, StudentEntryType } from '../types'
import { academicApiService } from './api/academicApiService'
import { sortStudentsByRollNumberGridOrder } from '../utils/rollNumber'

export interface ContactValidationResult {
  isValid: boolean
  error: string | null
}

/**
 * Validates student contact input (client-side pure helper).
 */
export function validateContact(contact: string): ContactValidationResult {
  const trimmed = (contact || '').trim()
  if (!trimmed) {
    return { isValid: true, error: null }
  }

  const phonePattern = /^[\d\s+\-().]{7,25}$/
  const digitCount = (trimmed.match(/\d/g) || []).length
  const isPhone = phonePattern.test(trimmed) && digitCount >= 7 && digitCount <= 15

  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
  const isEmail = emailPattern.test(trimmed)

  if (isPhone || isEmail) {
    return { isValid: true, error: null }
  }

  return {
    isValid: false,
    error: 'Please enter a valid phone number (at least 7 digits) or email address, or leave it blank.',
  }
}

export interface UpdateStudentInput {
  name?: string
  contact?: string
}

export interface RangeValidationResult {
  isValid: boolean
  error: string | null
  count: number
  width: number
  firstRollGenerated: string
  lastRollGenerated: string
  samplePreview: string[]
}

export const departmentStudentService = {
  /**
   * Fetches all students for a department across all years via `academic-api`.
   */
  async getStudentsByDepartment(departmentId: string): Promise<DepartmentStudent[]> {
    if (!departmentId) return []
    const students = await academicApiService.getStudentsByDepartment(departmentId)
    return sortStudentsByRollNumberGridOrder(students)
  },

  /**
   * Fetches all students for a specific department and year via `academic-api`.
   */
  async getStudentsByDepartmentAndYear(
    departmentId: string,
    yearId: string
  ): Promise<DepartmentStudent[]> {
    if (!departmentId || !yearId) return []
    const students = await academicApiService.getStudentsByDepartmentAndYear(departmentId, yearId)
    return sortStudentsByRollNumberGridOrder(students)
  },

  /**
   * Validates the input branch code and roll number range without side effects (pure client helper).
   */
  validateRange(
    branchCode: string,
    firstRollStr: string,
    lastRollStr: string
  ): RangeValidationResult {
    const cleanBranch = branchCode.trim().toUpperCase()
    const cleanFirst = firstRollStr.trim()
    const cleanLast = lastRollStr.trim()

    if (!cleanBranch) {
      return {
        isValid: false,
        error: 'Branch code is required (e.g. 25EU05R0).',
        count: 0,
        width: 0,
        firstRollGenerated: '',
        lastRollGenerated: '',
        samplePreview: [],
      }
    }

    if (!cleanFirst) {
      return {
        isValid: false,
        error: 'First roll number is required (e.g. 001).',
        count: 0,
        width: 0,
        firstRollGenerated: '',
        lastRollGenerated: '',
        samplePreview: [],
      }
    }

    if (!cleanLast) {
      return {
        isValid: false,
        error: 'Last roll number is required (e.g. 720).',
        count: 0,
        width: 0,
        firstRollGenerated: '',
        lastRollGenerated: '',
        samplePreview: [],
      }
    }

    if (!/^\d+$/.test(cleanFirst)) {
      return {
        isValid: false,
        error: 'First roll number must be numeric (e.g. 001).',
        count: 0,
        width: 0,
        firstRollGenerated: '',
        lastRollGenerated: '',
        samplePreview: [],
      }
    }

    if (!/^\d+$/.test(cleanLast)) {
      return {
        isValid: false,
        error: 'Last roll number must be numeric (e.g. 720).',
        count: 0,
        width: 0,
        firstRollGenerated: '',
        lastRollGenerated: '',
        samplePreview: [],
      }
    }

    const firstNum = parseInt(cleanFirst, 10)
    const lastNum = parseInt(cleanLast, 10)

    if (firstNum > lastNum) {
      return {
        isValid: false,
        error: `First roll number (${firstNum}) cannot be greater than last roll number (${lastNum}).`,
        count: 0,
        width: 0,
        firstRollGenerated: '',
        lastRollGenerated: '',
        samplePreview: [],
      }
    }

    const count = lastNum - firstNum + 1
    if (count > 5000) {
      return {
        isValid: false,
        error: `Range is too large (${count} students). Please specify a range of 5000 or fewer students at a time.`,
        count,
        width: 0,
        firstRollGenerated: '',
        lastRollGenerated: '',
        samplePreview: [],
      }
    }

    const width = Math.max(cleanFirst.length, cleanLast.length)
    const firstPadded = String(firstNum).padStart(width, '0')
    const lastPadded = String(lastNum).padStart(width, '0')
    const firstRollGenerated = `${cleanBranch}${firstPadded}`
    const lastRollGenerated = `${cleanBranch}${lastPadded}`

    const samplePreview: string[] = []
    if (count <= 4) {
      for (let i = firstNum; i <= lastNum; i++) {
        samplePreview.push(`${cleanBranch}${String(i).padStart(width, '0')}`)
      }
    } else {
      samplePreview.push(`${cleanBranch}${String(firstNum).padStart(width, '0')}`)
      samplePreview.push(`${cleanBranch}${String(firstNum + 1).padStart(width, '0')}`)
      samplePreview.push('...')
      samplePreview.push(`${cleanBranch}${String(lastNum).padStart(width, '0')}`)
    }

    return {
      isValid: true,
      error: null,
      count,
      width,
      firstRollGenerated,
      lastRollGenerated,
      samplePreview,
    }
  },

  /**
   * Generates the array of roll numbers from branch code and range (pure client helper).
   */
  generateRollNumbers(
    branchCode: string,
    firstRollStr: string,
    lastRollStr: string
  ): string[] {
    const valid = this.validateRange(branchCode, firstRollStr, lastRollStr)
    if (!valid.isValid) {
      throw new Error(valid.error || 'Invalid range configuration.')
    }

    const cleanBranch = branchCode.trim().toUpperCase()
    const firstNum = parseInt(firstRollStr.trim(), 10)
    const lastNum = parseInt(lastRollStr.trim(), 10)
    const width = valid.width

    const rolls: string[] = []
    for (let i = firstNum; i <= lastNum; i++) {
      rolls.push(`${cleanBranch}${String(i).padStart(width, '0')}`)
    }
    return rolls
  },

  /**
   * Checks which roll numbers already exist in the database via `academic-api`.
   */
  async checkConflicts(departmentId: string, rollNumbers: string[]): Promise<string[]> {
    return academicApiService.checkConflicts(departmentId, rollNumbers)
  },

  /**
   * Batches and saves student records safely via `academic-api`.
   */
  async addStudentsBatch(
    departmentId: string,
    yearId: string,
    entryType: StudentEntryType,
    rollNumbers: string[],
    onProgress?: (completed: number, total: number) => void
  ): Promise<{ success: boolean; addedCount: number; conflicts?: string[] }> {
    if (!departmentId || !yearId) {
      throw new Error('Department ID and Year ID are required.')
    }
    if (!rollNumbers || rollNumbers.length === 0) {
      return { success: true, addedCount: 0 }
    }

    const res = await academicApiService.addStudentsBatch(departmentId, yearId, entryType, rollNumbers)
    if (onProgress && res.success) {
      onProgress(rollNumbers.length, rollNumbers.length)
    }
    return res
  },

  /**
   * Deletes a single student record via `academic-api`.
   */
  async deleteStudent(departmentId: string, studentId: string): Promise<void> {
    await academicApiService.deleteStudent(departmentId, studentId)
  },

  /**
   * Deletes all students for a specific year in the department via `academic-api`.
   */
  async deleteStudentsForYear(departmentId: string, yearId: string): Promise<void> {
    await academicApiService.deleteStudentsForYear(departmentId, yearId)
  },

  /**
   * Clears all students for a specific year and optional entry type via `academic-api`.
   */
  async clearStudentsForYear(
    departmentId: string,
    yearId: string,
    entryType?: StudentEntryType
  ): Promise<number> {
    return academicApiService.clearStudentsForYear(departmentId, yearId, entryType)
  },

  /**
   * Assigns a list of student IDs to a class via `academic-api`.
   */
  async assignStudentsToClass(
    departmentId: string,
    yearId: string,
    classId: string,
    studentIds: string[]
  ): Promise<void> {
    await academicApiService.assignStudentsToClass(departmentId, yearId, classId, studentIds)
  },

  /**
   * Unassigns all students from a class via `academic-api`.
   */
  async unassignStudentsFromClass(_departmentId: string, classId: string): Promise<void> {
    await academicApiService.unassignStudentsFromClass(classId)
  },

  /**
   * Validates contact string (allows blank).
   */
  validateContact(contact: string): ContactValidationResult {
    return validateContact(contact)
  },

  /**
   * Updates student editable fields (name, contact) via `academic-api`.
   */
  async updateStudent(
    departmentId: string,
    studentId: string,
    updates: UpdateStudentInput
  ): Promise<DepartmentStudent> {
    if (!departmentId || !studentId) {
      throw new Error('Department ID and Student ID are required.')
    }

    if (updates.contact !== undefined) {
      const validation = validateContact(updates.contact.trim())
      if (!validation.isValid) {
        throw new Error(validation.error || 'Invalid contact format.')
      }
    }

    return academicApiService.updateStudent(departmentId, studentId, updates)
  },

  /**
   * Bulk-updates student names for a specific department and academic year via `academic-api`.
   */
  async bulkUpdateStudentNames(
    departmentId: string,
    yearId: string,
    entries: Array<{ studentId: string; name: string }>
  ): Promise<{ updated: DepartmentStudent[]; failed: Array<{ studentId: string; error: string }> }> {
    if (!departmentId || !yearId) {
      throw new Error('Department ID and Year ID are required.')
    }
    if (!entries.length) {
      return { updated: [], failed: [] }
    }
    return academicApiService.bulkUpdateStudentNames(departmentId, yearId, entries)
  },
}
