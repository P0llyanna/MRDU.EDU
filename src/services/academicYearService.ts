import type { AcademicYear } from '../types'

const ACADEMIC_YEARS_STORAGE_KEY = 'seer_department_academic_years'

export const EXAMPLE_ACADEMIC_YEARS = [
  'First Year',
  'Second Year',
  'Third Year',
  'Fourth Year',
] as const

/**
 * In-memory / localStorage store map keyed by departmentId
 * e.g. { [deptId]: AcademicYear[] }
 */
function getStorageStore(): Record<string, AcademicYear[]> {
  try {
    const raw = localStorage.getItem(ACADEMIC_YEARS_STORAGE_KEY)
    if (!raw) return {}
    return JSON.parse(raw)
  } catch (err) {
    console.error('Failed to parse academic years from storage:', err)
    return {}
  }
}

function saveStorageStore(store: Record<string, AcademicYear[]>): void {
  try {
    localStorage.setItem(ACADEMIC_YEARS_STORAGE_KEY, JSON.stringify(store))
  } catch (err) {
    console.error('Failed to save academic years to storage:', err)
  }
}

function generateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return 'year_' + Math.random().toString(36).substring(2, 9) + Date.now().toString(36)
}

export const academicYearService = {
  /**
   * Fetches all academic years configured for a specific department.
   */
  async getYearsByDepartment(departmentId: string): Promise<AcademicYear[]> {
    if (!departmentId) return []
    const store = getStorageStore()
    const deptYears = store[departmentId] || []
    // Return sorted by order, then createdAt
    return [...deptYears].sort((a, b) => {
      const orderA = a.order ?? 0
      const orderB = b.order ?? 0
      if (orderA !== orderB) return orderA - orderB
      return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
    })
  },

  /**
   * Adds a new academic year for the selected department.
   * Validates name presence and uniqueness within the department.
   */
  async addYear(departmentId: string, name: string): Promise<AcademicYear> {
    const cleanName = name.trim()
    if (!departmentId) {
      throw new Error('Department ID is required to add an academic year.')
    }
    if (!cleanName) {
      throw new Error('Academic year name cannot be empty.')
    }

    const store = getStorageStore()
    const deptYears = store[departmentId] || []

    const duplicate = deptYears.some(
      (y) => y.name.trim().toLowerCase() === cleanName.toLowerCase()
    )
    if (duplicate) {
      throw new Error(`Academic year "${cleanName}" already exists for this department.`)
    }

    const now = new Date().toISOString()
    const newYear: AcademicYear = {
      id: generateId(),
      departmentId,
      name: cleanName,
      order: deptYears.length + 1,
      createdAt: now,
      updatedAt: now,
    }

    deptYears.push(newYear)
    store[departmentId] = deptYears
    saveStorageStore(store)

    return newYear
  },

  /**
   * Renames an existing academic year in the department.
   */
  async updateYear(departmentId: string, yearId: string, newName: string): Promise<AcademicYear> {
    const cleanName = newName.trim()
    if (!cleanName) {
      throw new Error('Academic year name cannot be empty.')
    }

    const store = getStorageStore()
    const deptYears = store[departmentId] || []

    const yearIndex = deptYears.findIndex((y) => y.id === yearId)
    if (yearIndex === -1) {
      throw new Error('Academic year not found.')
    }

    // Check duplicate name excluding self
    const duplicate = deptYears.some(
      (y) => y.id !== yearId && y.name.trim().toLowerCase() === cleanName.toLowerCase()
    )
    if (duplicate) {
      throw new Error(`Another academic year with name "${cleanName}" already exists in this department.`)
    }

    const updatedYear: AcademicYear = {
      ...deptYears[yearIndex],
      name: cleanName,
      updatedAt: new Date().toISOString(),
    }

    deptYears[yearIndex] = updatedYear
    store[departmentId] = deptYears
    saveStorageStore(store)

    return updatedYear
  },

  /**
   * Deletes an academic year from the department.
   */
  async deleteYear(departmentId: string, yearId: string): Promise<void> {
    const store = getStorageStore()
    const deptYears = store[departmentId] || []

    const filtered = deptYears.filter((y) => y.id !== yearId)
    if (filtered.length === deptYears.length) {
      throw new Error('Academic year not found.')
    }

    store[departmentId] = filtered
    saveStorageStore(store)
  },
}
