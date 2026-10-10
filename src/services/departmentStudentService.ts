import { supabase } from './supabase'
import type { DepartmentStudent, StudentEntryType } from '../types'
import { sortStudentsByRollNumberGridOrder } from '../utils/rollNumber'

const DEPARTMENT_STUDENTS_STORAGE_KEY = 'seer_department_students'

/**
 * Storage map:
 * Keyed by departmentId => DepartmentStudent[]
 */
function getStorageStore(): Record<string, DepartmentStudent[]> {
  try {
    const raw = localStorage.getItem(DEPARTMENT_STUDENTS_STORAGE_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw)
    const normalized: Record<string, DepartmentStudent[]> = {}
    for (const [deptId, students] of Object.entries(parsed)) {
      if (Array.isArray(students)) {
        normalized[deptId] = students.map((s) => ({
          ...s,
          name: typeof s.name === 'string' ? s.name : '',
          contact: typeof s.contact === 'string' ? s.contact : '',
        }))
      } else {
        normalized[deptId] = []
      }
    }
    return normalized
  } catch (err) {
    console.error('Failed to parse department students from storage:', err)
    return {}
  }
}

function saveStorageStore(store: Record<string, DepartmentStudent[]>): void {
  try {
    localStorage.setItem(DEPARTMENT_STUDENTS_STORAGE_KEY, JSON.stringify(store))
  } catch (err) {
    console.error('Failed to save department students to storage:', err)
  }
}

export interface ContactValidationResult {
  isValid: boolean
  error: string | null
}

/**
 * Validates student contact input.
 * - Blank or empty strings are valid (contact is optional).
 * - If entered, validates against standard phone format (7-15 digits, +, -, (, ), spaces, dots)
 *   or standard email format.
 */
export function validateContact(contact: string): ContactValidationResult {
  const trimmed = (contact || '').trim()
  if (!trimmed) {
    return { isValid: true, error: null }
  }

  // Allow standard international and domestic phone formats
  // Must have between 7 and 15 digits, allowed characters: digits, spaces, +, -, (, ), .
  const phonePattern = /^[\d\s+\-().]{7,25}$/
  const digitCount = (trimmed.match(/\d/g) || []).length
  const isPhone = phonePattern.test(trimmed) && digitCount >= 7 && digitCount <= 15

  // Or standard email format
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
   * Fetches all students for a department across all years.
   * Pulls authoritative student records from the shared Supabase `students` table.
   */
  async getStudentsByDepartment(departmentId: string): Promise<DepartmentStudent[]> {
    if (!departmentId) return []

    // 1. Fetch from database
    let dbStudents: any[] = []
    try {
      const { data, error } = await supabase
        .from('students')
        .select('*')
        .order('roll_number', { ascending: true })

      if (!error && data) {
        dbStudents = data
      }
    } catch (err) {
      console.warn('Could not query students table from database:', err)
    }

    // 2. Read metadata augmentation store
    const store = getStorageStore()
    const deptStore = store[departmentId] || []
    const metadataMap = new Map<string, DepartmentStudent>()
    for (const s of deptStore) {
      metadataMap.set(s.rollNumber.toUpperCase(), s)
      metadataMap.set(s.id, s)
    }

    // 3. Merge database records with department scoping
    const mergedMap = new Map<string, DepartmentStudent>()

    for (const row of dbStudents) {
      const rollUpper = (row.roll_number || '').toUpperCase()
      // If row has department_id column:
      if (row.department_id) {
        if (row.department_id === departmentId) {
          mergedMap.set(rollUpper, {
            id: row.id,
            departmentId: row.department_id,
            yearId: row.year_id || metadataMap.get(rollUpper)?.yearId || '',
            rollNumber: row.roll_number,
            entryType: (row.entry_type as StudentEntryType) || metadataMap.get(rollUpper)?.entryType || 'regular',
            name: row.name || metadataMap.get(rollUpper)?.name || '',
            contact: row.contact || metadataMap.get(rollUpper)?.contact || '',
            classId: row.class_id || metadataMap.get(rollUpper)?.classId || null,
            createdAt: row.created_at,
            updatedAt: row.updated_at,
          })
        }
      } else {
        // If department_id is not yet a database column, check metadataMap
        const meta = metadataMap.get(rollUpper)
        if (meta) {
          mergedMap.set(rollUpper, {
            id: row.id,
            departmentId: meta.departmentId || departmentId,
            yearId: meta.yearId,
            rollNumber: row.roll_number,
            entryType: meta.entryType || 'regular',
            name: meta.name || '',
            contact: meta.contact || '',
            classId: row.class_id || meta.classId || null,
            createdAt: row.created_at,
            updatedAt: row.updated_at,
          })
        }
      }
    }

    // If database returned no rows yet (or during transition), ensure records from deptStore are returned
    if (mergedMap.size === 0 && deptStore.length > 0) {
      return sortStudentsByRollNumberGridOrder(deptStore)
    }

    return sortStudentsByRollNumberGridOrder(Array.from(mergedMap.values()))
  },

  /**
   * Fetches all students for a specific department and year.
   */
  async getStudentsByDepartmentAndYear(
    departmentId: string,
    yearId: string
  ): Promise<DepartmentStudent[]> {
    if (!departmentId || !yearId) return []
    const all = await this.getStudentsByDepartment(departmentId)
    return all.filter((s) => s.yearId === yearId)
  },

  /**
   * Validates the input branch code and roll number range without side effects.
   * Preserves entered number width, including leading zeros.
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

    // Sample preview up to 4 items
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
   * Generates the array of roll numbers from branch code and range.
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
   * Checks which of the given roll numbers already exist in the database or department.
   * Returns list of conflicting roll numbers.
   */
  async checkConflicts(departmentId: string, rollNumbers: string[]): Promise<string[]> {
    const conflicts: string[] = []
    const rollSet = new Set(rollNumbers.map((r) => r.toUpperCase()))

    try {
      const { data, error } = await supabase
        .from('students')
        .select('roll_number')

      if (!error && data) {
        for (const row of data) {
          if (row.roll_number && rollSet.has(row.roll_number.toUpperCase())) {
            if (!conflicts.includes(row.roll_number)) {
              conflicts.push(row.roll_number)
            }
          }
        }
      }
    } catch (err) {
      console.warn('Error querying conflicts from database:', err)
    }

    // Also check local store
    const existingDeptStudents = await this.getStudentsByDepartment(departmentId)
    for (const s of existingDeptStudents) {
      if (rollSet.has(s.rollNumber.toUpperCase()) && !conflicts.includes(s.rollNumber)) {
        conflicts.push(s.rollNumber)
      }
    }

    return conflicts
  },

  /**
   * Batches and saves student records safely to the shared database `students` table.
   * Saves one record per roll number in the database `students` table.
   * Prevents duplicates: detects existing roll numbers in the database and aborts with conflict report.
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

    // 1. Conflict Check against Supabase students table
    const conflicts = await this.checkConflicts(departmentId, rollNumbers)
    if (conflicts.length > 0) {
      return {
        success: false,
        addedCount: 0,
        conflicts,
      }
    }

    const total = rollNumbers.length
    const chunkSize = 200 // Process in chunks to prevent thread freezing
    const savedRecords: DepartmentStudent[] = []
    let columnsSupportDept = true

    for (let i = 0; i < total; i += chunkSize) {
      const slice = rollNumbers.slice(i, i + chunkSize)

      // Try full schema insert first if supported
      if (columnsSupportDept) {
        const fullChunk = slice.map((roll) => ({
          roll_number: roll,
          department_id: departmentId,
          year_id: yearId,
          entry_type: entryType,
          name: '',
          contact: '',
          submitted: false,
          submission_date: null,
        }))

        const { data, error } = await supabase
          .from('students')
          .insert(fullChunk)
          .select()

        if (!error && data) {
          for (const row of data) {
            savedRecords.push({
              id: row.id,
              departmentId,
              yearId,
              rollNumber: row.roll_number,
              entryType,
              name: row.name || '',
              contact: row.contact || '',
              classId: row.class_id || null,
              createdAt: row.created_at,
              updatedAt: row.updated_at,
            })
          }
        } else {
          // Check if column not found in schema cache
          if (error && (error.code === 'PGRST204' || error.message?.includes('column'))) {
            columnsSupportDept = false
            // Fall back to core columns insert
            const coreChunk = slice.map((roll) => ({
              roll_number: roll,
              submitted: false,
              submission_date: null,
            }))
            const { data: coreData, error: coreError } = await supabase
              .from('students')
              .insert(coreChunk)
              .select()

            if (coreError || !coreData) {
              throw new Error(`Failed to save students to database: ${coreError?.message || error.message}`)
            }

            for (const row of coreData) {
              savedRecords.push({
                id: row.id,
                departmentId,
                yearId,
                rollNumber: row.roll_number,
                entryType,
                name: '',
                contact: '',
                classId: row.class_id || null,
                createdAt: row.created_at,
                updatedAt: row.updated_at,
              })
            }
          } else {
            throw new Error(`Failed to save students: ${error?.message || 'Database error'}`)
          }
        }
      } else {
        // Core columns insert
        const coreChunk = slice.map((roll) => ({
          roll_number: roll,
          submitted: false,
          submission_date: null,
        }))
        const { data: coreData, error: coreError } = await supabase
          .from('students')
          .insert(coreChunk)
          .select()

        if (coreError || !coreData) {
          throw new Error(`Failed to save students to database: ${coreError?.message || 'Database error'}`)
        }

        for (const row of coreData) {
          savedRecords.push({
            id: row.id,
            departmentId,
            yearId,
            rollNumber: row.roll_number,
            entryType,
            name: '',
            contact: '',
            classId: row.class_id || null,
            createdAt: row.created_at,
            updatedAt: row.updated_at,
          })
        }
      }

      if (onProgress) {
        onProgress(Math.min(i + chunkSize, total), total)
      }

      // Yield control momentarily so the UI thread can paint progress
      if (total > chunkSize) {
        await new Promise((resolve) => setTimeout(resolve, 10))
      }
    }

    // Synchronize local store for immediate UI reactivity
    const store = getStorageStore()
    const currentStudents = store[departmentId] || []
    store[departmentId] = [...currentStudents, ...savedRecords]
    saveStorageStore(store)

    return {
      success: true,
      addedCount: savedRecords.length,
    }
  },

  /**
   * Deletes a single student record from database.
   */
  async deleteStudent(departmentId: string, studentId: string): Promise<void> {
    try {
      await supabase.from('students').delete().eq('id', studentId)
    } catch (err) {
      console.warn('Failed to delete student from database:', err)
    }
    const store = getStorageStore()
    const current = store[departmentId] || []
    store[departmentId] = current.filter((s) => s.id !== studentId)
    saveStorageStore(store)
  },

  /**
   * Deletes all students for a specific year in the department from database.
   */
  async deleteStudentsForYear(departmentId: string, yearId: string): Promise<void> {
    const students = await this.getStudentsByDepartmentAndYear(departmentId, yearId)
    const ids = students.map((s) => s.id)
    if (ids.length > 0) {
      try {
        await supabase.from('students').delete().in('id', ids)
      } catch (err) {
        console.warn('Failed to delete students from database for year:', err)
      }
    }
    const store = getStorageStore()
    const current = store[departmentId] || []
    store[departmentId] = current.filter((s) => s.yearId !== yearId)
    saveStorageStore(store)
  },

  /**
   * Clears all students for a specific year and optional entry type.
   */
  async clearStudentsForYear(
    departmentId: string,
    yearId: string,
    entryType?: StudentEntryType
  ): Promise<number> {
    const students = await this.getStudentsByDepartmentAndYear(departmentId, yearId)
    const targetStudents = entryType ? students.filter((s) => s.entryType === entryType) : students
    const ids = targetStudents.map((s) => s.id)

    if (ids.length > 0) {
      try {
        await supabase.from('students').delete().in('id', ids)
      } catch (err) {
        console.warn('Failed to clear students from database:', err)
      }
    }

    const store = getStorageStore()
    const current = store[departmentId] || []
    let removedCount = 0

    const remaining = current.filter((s) => {
      if (s.yearId === yearId) {
        if (!entryType || s.entryType === entryType) {
          removedCount++
          return false
        }
      }
      return true
    })

    store[departmentId] = remaining
    saveStorageStore(store)
    return removedCount
  },

  /**
   * Assigns a list of student IDs to a class in the database and updates class_id.
   * Any students in this year previously assigned to this class but not in `studentIds`
   * are unassigned (classId set to null).
   */
  async assignStudentsToClass(
    departmentId: string,
    yearId: string,
    classId: string,
    studentIds: string[]
  ): Promise<void> {
    const targetSet = new Set(studentIds)
    const now = new Date().toISOString()

    // 1. Update in database
    try {
      // Set class_id for assigned students
      if (studentIds.length > 0) {
        await supabase
          .from('students')
          .update({ class_id: classId, updated_at: now })
          .in('id', studentIds)
      }

      // Unassign any students previously assigned to this class but not in targetSet
      const prevStudents = await this.getStudentsByDepartmentAndYear(departmentId, yearId)
      const toUnassign = prevStudents
        .filter((s) => s.classId === classId && !targetSet.has(s.id))
        .map((s) => s.id)

      if (toUnassign.length > 0) {
        await supabase
          .from('students')
          .update({ class_id: null, updated_at: now })
          .in('id', toUnassign)
      }
    } catch (err) {
      console.warn('Database error updating student class assignments:', err)
    }

    // 2. Synchronize local store
    const store = getStorageStore()
    const current = store[departmentId] || []
    const updated = current.map((student) => {
      if (student.yearId !== yearId) {
        return student
      }

      if (targetSet.has(student.id)) {
        return {
          ...student,
          classId,
          updatedAt: now,
        }
      } else if (student.classId === classId) {
        return {
          ...student,
          classId: null,
          updatedAt: now,
        }
      }

      return student
    })

    store[departmentId] = updated
    saveStorageStore(store)
  },

  /**
   * Unassigns all students from a class in database (e.g. upon class deletion).
   */
  async unassignStudentsFromClass(departmentId: string, classId: string): Promise<void> {
    const now = new Date().toISOString()
    try {
      await supabase
        .from('students')
        .update({ class_id: null, updated_at: now })
        .eq('class_id', classId)
    } catch (err) {
      console.warn('Database error unassigning students:', err)
    }

    const store = getStorageStore()
    const current = store[departmentId] || []
    const updated = current.map((student) => {
      if (student.classId === classId) {
        return {
          ...student,
          classId: null,
          updatedAt: now,
        }
      }
      return student
    })

    store[departmentId] = updated
    saveStorageStore(store)
  },

  /**
   * Validates contact string (allows blank).
   */
  validateContact(contact: string): ContactValidationResult {
    return validateContact(contact)
  },

  /**
   * Updates student editable fields (name, contact) while strictly keeping
   * roll number, entry type, and IDs unchanged.
   * Validates contact input if provided (allows empty string).
   */
  async updateStudent(
    departmentId: string,
    studentId: string,
    updates: UpdateStudentInput
  ): Promise<DepartmentStudent> {
    if (!departmentId || !studentId) {
      throw new Error('Department ID and Student ID are required.')
    }

    const students = await this.getStudentsByDepartment(departmentId)
    const student = students.find((s) => s.id === studentId)

    if (!student) {
      throw new Error('Student record not found.')
    }

    let updatedContact = student.contact ?? ''
    if (updates.contact !== undefined) {
      const trimmed = updates.contact.trim()
      const validation = validateContact(trimmed)
      if (!validation.isValid) {
        throw new Error(validation.error || 'Invalid contact format.')
      }
      updatedContact = trimmed
    }

    let updatedName = student.name ?? ''
    if (updates.name !== undefined) {
      updatedName = updates.name.trim()
    }

    const now = new Date().toISOString()

    // Update in database if supported
    try {
      await supabase
        .from('students')
        .update({ name: updatedName, contact: updatedContact, updated_at: now })
        .eq('id', studentId)
    } catch (err) {
      console.warn('Database update error for student:', err)
    }

    const updatedStudent: DepartmentStudent = {
      ...student,
      name: updatedName,
      contact: updatedContact,
      updatedAt: now,
    }

    const store = getStorageStore()
    const current = store[departmentId] || []
    const index = current.findIndex((s) => s.id === studentId)
    if (index !== -1) {
      current[index] = updatedStudent
    } else {
      current.push(updatedStudent)
    }
    store[departmentId] = current
    saveStorageStore(store)

    return updatedStudent
  },
}
