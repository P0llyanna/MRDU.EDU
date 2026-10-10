import { supabase } from './supabase'
import type { DepartmentClass, DepartmentStudent } from '../types'
import { departmentStudentService } from './departmentStudentService'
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
 * Storage store fallback mapping if remote database table is not yet created:
 * Keyed by `${departmentId}:${yearId}` => DepartmentClass[]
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

function generateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return 'class_' + Math.random().toString(36).substring(2, 9) + Date.now().toString(36)
}

function mapDbRowToClass(row: any): DepartmentClass {
  return {
    id: row.id,
    departmentId: row.department_id,
    yearId: row.year_id,
    name: row.name,
    regularFirstRoll: row.regular_first_roll || null,
    regularLastRoll: row.regular_last_roll || null,
    lateralFirstRoll: row.lateral_first_roll || null,
    lateralLastRoll: row.lateral_last_roll || null,
    transferFirstRoll: row.transfer_first_roll || null,
    transferLastRoll: row.transfer_last_roll || null,
    studentCount: row.student_count ?? 0,
    assignedRollNumbers: Array.isArray(row.assigned_roll_numbers) ? row.assigned_roll_numbers : [],
    assignedStudentIds: Array.isArray(row.assigned_student_ids) ? row.assigned_student_ids : [],
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

/**
 * Helper to validate endpoints and return existing students within the range [firstRoll, lastRoll] inclusive.
 */
function getMatchingStudentsForRange(
  students: DepartmentStudent[],
  firstRoll: string,
  lastRoll: string,
  entryCategory: string
): DepartmentStudent[] {
  const firstIdx = students.findIndex((s) => s.rollNumber === firstRoll)
  const lastIdx = students.findIndex((s) => s.rollNumber === lastRoll)

  if (firstIdx === -1) {
    throw new Error(`Selected ${entryCategory} first roll number (${firstRoll}) is not in the saved student list.`)
  }
  if (lastIdx === -1) {
    throw new Error(`Selected ${entryCategory} last roll number (${lastRoll}) is not in the saved student list.`)
  }
  if (firstIdx > lastIdx) {
    throw new Error(
      `First roll number (${firstRoll}) must be at or before last roll number (${lastRoll}) for ${entryCategory}.`
    )
  }

  return students.slice(firstIdx, lastIdx + 1)
}

export const departmentClassService = {
  /**
   * Fetches all classes configured for the given department and year.
   * Primary source of truth is Supabase public.department_classes.
   */
  async getClasses(departmentId: string, yearId: string): Promise<DepartmentClass[]> {
    if (!departmentId || !yearId) return []

    try {
      const { data, error } = await supabase
        .from('department_classes')
        .select('*')
        .eq('department_id', departmentId)
        .eq('year_id', yearId)

      if (!error && data) {
        return data.map(mapDbRowToClass).sort((a, b) =>
          a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' })
        )
      }

      if (error && error.code !== 'PGRST205') {
        console.warn('[DepartmentClassService] Database query error:', error.message)
      }
    } catch (err) {
      console.warn('[DepartmentClassService] Database fetch error:', err)
    }

    // Fallback to local storage if table is not yet ready
    const store = getStorageStore()
    const key = getCompositeKey(departmentId, yearId)
    const classes = store[key] || []

    return [...classes].sort((a, b) => {
      return a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' })
    })
  },

  /**
   * Fetches all classes configured across all years for a department.
   */
  async getAllClassesForDepartment(departmentId: string): Promise<DepartmentClass[]> {
    if (!departmentId) return []

    try {
      const { data, error } = await supabase
        .from('department_classes')
        .select('*')
        .eq('department_id', departmentId)

      if (!error && data) {
        return data.map(mapDbRowToClass).sort((a, b) =>
          a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' })
        )
      }
    } catch (err) {
      console.warn('[DepartmentClassService] Database fetch error:', err)
    }

    // Fallback
    const store = getStorageStore()
    const result: DepartmentClass[] = []

    for (const [key, classes] of Object.entries(store)) {
      if (key.startsWith(`${departmentId}:`)) {
        result.push(...classes)
      }
    }

    return result.sort((a, b) => {
      return a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' })
    })
  },

  /**
   * Finds a class by name within a department across any year.
   */
  async getClassByName(departmentId: string, className: string): Promise<DepartmentClass | null> {
    if (!departmentId || !className) return null
    const classes = await this.getAllClassesForDepartment(departmentId)
    const clean = className.trim().toLowerCase()
    return classes.find((c) => c.name.trim().toLowerCase() === clean) || null
  },

  /**
   * Finds a class by ID within a department.
   */
  async getClassById(departmentId: string, classId: string): Promise<DepartmentClass | null> {
    if (!departmentId || !classId) return null
    const classes = await this.getAllClassesForDepartment(departmentId)
    return classes.find((c) => c.id === classId) || null
  },

  /**
   * Retrieves the authoritative saved students belonging to a class.
   */
  async getStudentsForClass(departmentId: string, classId: string): Promise<DepartmentStudent[]> {
    if (!departmentId || !classId) return []
    const allStudents = await departmentStudentService.getStudentsByDepartment(departmentId)
    
    // First check by direct classId match
    const byClassId = allStudents.filter((s) => s.classId === classId)
    if (byClassId.length > 0) {
      return sortStudentsByRollNumberGridOrder(byClassId)
    }

    // Secondary check by class.assignedRollNumbers or assignedStudentIds
    const cls = await this.getClassById(departmentId, classId)
    if (cls?.assignedRollNumbers && cls.assignedRollNumbers.length > 0) {
      const rollSet = new Set(cls.assignedRollNumbers.map((r) => r.toUpperCase()))
      return sortStudentsByRollNumberGridOrder(allStudents.filter((s) => rollSet.has(s.rollNumber.toUpperCase())))
    }

    return []
  },

  /**
   * Adds a new class scoped to the specified department and year.
   * Persists directly to Supabase public.department_classes.
   */
  async addClass(departmentId: string, yearId: string, name: string): Promise<DepartmentClass> {
    const cleanName = name.trim()
    if (!departmentId || !yearId) {
      throw new Error('Department ID and Year ID are required to add a class.')
    }
    if (!cleanName) {
      throw new Error('Class name cannot be empty.')
    }

    const existingClasses = await this.getClasses(departmentId, yearId)
    const duplicate = existingClasses.some(
      (c) => c.name.trim().toLowerCase() === cleanName.toLowerCase()
    )
    if (duplicate) {
      throw new Error(`A class named "${cleanName}" already exists for this year.`)
    }

    const classId = generateId()
    const now = new Date().toISOString()

    // Ensure backing row in class_configurations exists if needed for FK constraints
    try {
      await supabase.from('class_configurations').insert({
        id: classId,
        starting_roll_number: 1,
        ending_roll_number: 1,
        is_active: true,
      })
    } catch (err) {
      console.warn('Could not insert backing class_configurations row:', err)
    }

    const newClass: DepartmentClass = {
      id: classId,
      departmentId,
      yearId,
      name: cleanName,
      createdAt: now,
      updatedAt: now,
    }

    try {
      const { data, error } = await supabase
        .from('department_classes')
        .insert({
          id: classId,
          department_id: departmentId,
          year_id: yearId,
          name: cleanName,
          regular_first_roll: null,
          regular_last_roll: null,
          lateral_first_roll: null,
          lateral_last_roll: null,
          transfer_first_roll: null,
          transfer_last_roll: null,
          student_count: 0,
          assigned_roll_numbers: [],
          assigned_student_ids: [],
          created_at: now,
          updated_at: now,
        })
        .select()
        .single()

      if (!error && data) {
        return mapDbRowToClass(data)
      }

      if (error && error.code !== 'PGRST205') {
        throw new Error(`Failed to create class in database: ${error.message}`)
      }
    } catch (err: any) {
      if (err.message && !err.message.includes('PGRST205')) {
        throw err
      }
    }

    // Fallback
    const store = getStorageStore()
    const key = getCompositeKey(departmentId, yearId)
    const classes = store[key] || []
    classes.push(newClass)
    store[key] = classes
    saveStorageStore(store)

    return newClass
  },

  /**
   * Renames an existing class in the specified department and year.
   * Persists to Supabase public.department_classes.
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

    const existingClasses = await this.getClasses(departmentId, yearId)
    const targetClass = existingClasses.find((c) => c.id === classId)
    if (!targetClass) {
      throw new Error('Class not found.')
    }

    const duplicate = existingClasses.some(
      (c) => c.id !== classId && c.name.trim().toLowerCase() === cleanName.toLowerCase()
    )
    if (duplicate) {
      throw new Error(`Another class named "${cleanName}" already exists for this year.`)
    }

    const now = new Date().toISOString()

    try {
      const { data, error } = await supabase
        .from('department_classes')
        .update({
          name: cleanName,
          updated_at: now,
        })
        .eq('department_id', departmentId)
        .eq('year_id', yearId)
        .eq('id', classId)
        .select()
        .single()

      if (!error && data) {
        return mapDbRowToClass(data)
      }

      if (error && error.code !== 'PGRST205') {
        throw new Error(`Failed to update class in database: ${error.message}`)
      }
    } catch (err: any) {
      if (err.message && !err.message.includes('PGRST205')) {
        throw err
      }
    }

    // Fallback
    const store = getStorageStore()
    const key = getCompositeKey(departmentId, yearId)
    const classes = store[key] || []
    const idx = classes.findIndex((c) => c.id === classId)
    if (idx !== -1) {
      classes[idx] = {
        ...classes[idx],
        name: cleanName,
        updatedAt: now,
      }
      store[key] = classes
      saveStorageStore(store)
    }

    return {
      ...targetClass,
      name: cleanName,
      updatedAt: now,
    }
  },

  /**
   * Configures roll number ranges and assigns existing students to the class.
   * Scoped strictly to department, year, and class.
   * Validates endpoints, ensures first <= last, requires both endpoints if an optional range is used,
   * and prevents overlapping student assignments with other classes in the same department and year.
   * Persists directly to Supabase public.department_classes and updates student records.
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

    const existingClasses = await this.getClasses(departmentId, yearId)
    const targetClass = existingClasses.find((c) => c.id === classId)
    if (!targetClass) {
      throw new Error('Class not found.')
    }

    // Fetch existing saved students for this department and year
    const allDeptYearStudents = await departmentStudentService.getStudentsByDepartmentAndYear(
      departmentId,
      yearId
    )

    // Partition and naturally sort saved students by entry type
    const regularStudents = allDeptYearStudents
      .filter((s) => s.entryType === 'regular')
      .sort((a, b) => a.rollNumber.localeCompare(b.rollNumber, undefined, { numeric: true }))

    const lateralStudents = allDeptYearStudents
      .filter((s) => s.entryType === 'lateral')
      .sort((a, b) => a.rollNumber.localeCompare(b.rollNumber, undefined, { numeric: true }))

    const transferStudents = allDeptYearStudents
      .filter((s) => s.entryType === 'transfer')
      .sort((a, b) => a.rollNumber.localeCompare(b.rollNumber, undefined, { numeric: true }))

    // 1. Regular Range Validation (Required)
    const cleanRegFirst = settings.regularFirstRoll?.trim()
    const cleanRegLast = settings.regularLastRoll?.trim()
    if (!cleanRegFirst || !cleanRegLast) {
      throw new Error('Regular students first and last roll numbers are required.')
    }
    const assignedRegular = getMatchingStudentsForRange(
      regularStudents,
      cleanRegFirst,
      cleanRegLast,
      'regular students'
    )

    // 2. Lateral Entry Range Validation (Optional)
    const cleanLatFirst = settings.lateralFirstRoll?.trim() || ''
    const cleanLatLast = settings.lateralLastRoll?.trim() || ''
    let assignedLateral: DepartmentStudent[] = []
    if (cleanLatFirst && !cleanLatLast) {
      throw new Error('Please select both the lateral entry first and last roll numbers, or leave both empty.')
    }
    if (!cleanLatFirst && cleanLatLast) {
      throw new Error('Please select both the lateral entry first and last roll numbers, or leave both empty.')
    }
    if (cleanLatFirst && cleanLatLast) {
      assignedLateral = getMatchingStudentsForRange(
        lateralStudents,
        cleanLatFirst,
        cleanLatLast,
        'lateral entry students'
      )
    }

    // 3. Transfer Entry Range Validation (Optional)
    const cleanTransFirst = settings.transferFirstRoll?.trim() || ''
    const cleanTransLast = settings.transferLastRoll?.trim() || ''
    let assignedTransfer: DepartmentStudent[] = []
    if (cleanTransFirst && !cleanTransLast) {
      throw new Error('Please select both the transfer entry first and last roll numbers, or leave both empty.')
    }
    if (!cleanTransFirst && cleanTransLast) {
      throw new Error('Please select both the transfer entry first and last roll numbers, or leave both empty.')
    }
    if (cleanTransFirst && cleanTransLast) {
      assignedTransfer = getMatchingStudentsForRange(
        transferStudents,
        cleanTransFirst,
        cleanTransLast,
        'transfer entry students'
      )
    }

    // 4. Combined prospective assigned students
    const prospectiveStudents = [...assignedRegular, ...assignedLateral, ...assignedTransfer]

    // 5. Check for overlap against other classes in the same department and year
    const otherClasses = existingClasses.filter((c) => c.id !== classId)
    for (const student of prospectiveStudents) {
      for (const otherClass of otherClasses) {
        const isAssigned =
          otherClass.assignedRollNumbers?.includes(student.rollNumber) ||
          otherClass.assignedStudentIds?.includes(student.id)
        if (isAssigned) {
          throw new Error(
            `Roll number "${student.rollNumber}" is already assigned to class "${otherClass.name}". A student cannot be assigned to conflicting classes in the same department and year.`
          )
        }
      }
    }

    // Ensure backing class_configurations record exists in Supabase
    try {
      await supabase.from('class_configurations').upsert(
        {
          id: classId,
          starting_roll_number: 1,
          ending_roll_number: prospectiveStudents.length || 1,
          is_active: true,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'id' }
      )
    } catch (err) {
      console.warn('Could not upsert backing class_configurations row:', err)
    }

    const now = new Date().toISOString()
    const assignedRollNumbers = prospectiveStudents.map((s) => s.rollNumber)
    const assignedStudentIds = prospectiveStudents.map((s) => s.id)

    // 6. Persist to Supabase public.department_classes
    try {
      const { data, error } = await supabase
        .from('department_classes')
        .update({
          regular_first_roll: cleanRegFirst,
          regular_last_roll: cleanRegLast,
          lateral_first_roll: cleanLatFirst && cleanLatLast ? cleanLatFirst : null,
          lateral_last_roll: cleanLatFirst && cleanLatLast ? cleanLatLast : null,
          transfer_first_roll: cleanTransFirst && cleanTransLast ? cleanTransFirst : null,
          transfer_last_roll: cleanTransFirst && cleanTransLast ? cleanTransLast : null,
          student_count: prospectiveStudents.length,
          assigned_roll_numbers: assignedRollNumbers,
          assigned_student_ids: assignedStudentIds,
          updated_at: now,
        })
        .eq('department_id', departmentId)
        .eq('year_id', yearId)
        .eq('id', classId)
        .select()
        .single()

      if (!error && data) {
        // Also persist student class assignments
        await departmentStudentService.assignStudentsToClass(
          departmentId,
          yearId,
          classId,
          assignedStudentIds
        )
        return mapDbRowToClass(data)
      }

      if (error && error.code !== 'PGRST205') {
        throw new Error(`Failed to save class settings in database: ${error.message}`)
      }
    } catch (err: any) {
      if (err.message && !err.message.includes('PGRST205')) {
        throw err
      }
    }

    // Fallback
    const updatedClass: DepartmentClass = {
      ...targetClass,
      regularFirstRoll: cleanRegFirst,
      regularLastRoll: cleanRegLast,
      lateralFirstRoll: cleanLatFirst && cleanLatLast ? cleanLatFirst : null,
      lateralLastRoll: cleanLatFirst && cleanLatLast ? cleanLatLast : null,
      transferFirstRoll: cleanTransFirst && cleanTransLast ? cleanTransFirst : null,
      transferLastRoll: cleanTransFirst && cleanTransLast ? cleanTransLast : null,
      studentCount: prospectiveStudents.length,
      assignedRollNumbers,
      assignedStudentIds,
      updatedAt: now,
    }

    const store = getStorageStore()
    const key = getCompositeKey(departmentId, yearId)
    const classes = store[key] || []
    const idx = classes.findIndex((c) => c.id === classId)
    if (idx !== -1) {
      classes[idx] = updatedClass
      store[key] = classes
      saveStorageStore(store)
    }

    // Persist class assignments to student records in database
    await departmentStudentService.assignStudentsToClass(
      departmentId,
      yearId,
      classId,
      assignedStudentIds
    )

    return updatedClass
  },

  /**
   * Deletes a class from the specified department and year,
   * and unassigns any students that belonged to it.
   */
  async deleteClass(departmentId: string, yearId: string, classId: string): Promise<void> {
    try {
      const { error } = await supabase
        .from('department_classes')
        .delete()
        .eq('department_id', departmentId)
        .eq('year_id', yearId)
        .eq('id', classId)

      if (error && error.code !== 'PGRST205') {
        throw new Error(`Failed to delete class from database: ${error.message}`)
      }
    } catch (err: any) {
      if (err.message && !err.message.includes('PGRST205')) {
        throw err
      }
    }

    // Fallback cleanup
    const store = getStorageStore()
    const key = getCompositeKey(departmentId, yearId)
    const classes = store[key] || []
    store[key] = classes.filter((c) => c.id !== classId)
    saveStorageStore(store)

    // Unassign students previously linked to this class
    try {
      await departmentStudentService.unassignStudentsFromClass(departmentId, classId)
    } catch (err) {
      console.error('Failed to unassign students from deleted class:', err)
    }

    // Clean up class_configurations if present
    try {
      await supabase.from('class_configurations').delete().eq('id', classId)
    } catch {
      // Ignore
    }
  },

  /**
   * Removes all classes when an entire academic year is removed.
   */
  async deleteClassesForYear(departmentId: string, yearId: string): Promise<void> {
    try {
      const { error } = await supabase
        .from('department_classes')
        .delete()
        .eq('department_id', departmentId)
        .eq('year_id', yearId)

      if (error && error.code !== 'PGRST205') {
        console.warn('Could not delete classes for year from database:', error.message)
      }
    } catch (err) {
      console.warn('Database error deleting classes for year:', err)
    }

    const store = getStorageStore()
    const key = getCompositeKey(departmentId, yearId)
    if (store[key]) {
      delete store[key]
      saveStorageStore(store)
    }
  },
}
