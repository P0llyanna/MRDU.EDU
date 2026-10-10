import { supabase } from './supabase'
import type { AcademicYear } from '../types'

export const ACADEMIC_YEARS_STORAGE_KEY = 'seer_department_academic_years'

export const EXAMPLE_ACADEMIC_YEARS = [
  'First Year',
  'Second Year',
  'Third Year',
  'Fourth Year',
] as const

/**
 * Temporary local storage fallback if database table is not yet created.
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

function generateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return 'year_' + Math.random().toString(36).substring(2, 9) + Date.now().toString(36)
}

export const academicYearService = {
  /**
   * Fetches all academic years configured for a specific department.
   * Supabase database is the primary source of truth.
   */
  async getYearsByDepartment(departmentId: string): Promise<AcademicYear[]> {
    if (!departmentId) return []

    try {
      const { data, error } = await supabase
        .from('academic_years')
        .select('*')
        .eq('department_id', departmentId)
        .order('order', { ascending: true })
        .order('created_at', { ascending: true })

      if (!error && data) {
        return data.map((row: any) => ({
          id: row.id,
          departmentId: row.department_id,
          name: row.name,
          order: row.order ?? 0,
          createdAt: row.created_at,
          updatedAt: row.updated_at,
        }))
      }

      if (error && error.code !== 'PGRST205') {
        console.warn('[AcademicYearService] Database query error:', error.message)
      }
    } catch (err) {
      console.warn('[AcademicYearService] Database fetch failed:', err)
    }

    // Fallback to local storage if remote table is not yet accessible
    const store = getStorageStore()
    const deptYears = store[departmentId] || []
    return [...deptYears].sort((a, b) => {
      const orderA = a.order ?? 0
      const orderB = b.order ?? 0
      if (orderA !== orderB) return orderA - orderB
      return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
    })
  },

  /**
   * Adds a new academic year for the selected department.
   * Persists directly to Supabase public.academic_years.
   */
  async addYear(departmentId: string, name: string): Promise<AcademicYear> {
    const cleanName = name.trim()
    if (!departmentId) {
      throw new Error('Department ID is required to add an academic year.')
    }
    if (!cleanName) {
      throw new Error('Academic year name cannot be empty.')
    }

    const currentYears = await this.getYearsByDepartment(departmentId)
    const duplicate = currentYears.some(
      (y) => y.name.trim().toLowerCase() === cleanName.toLowerCase()
    )
    if (duplicate) {
      throw new Error(`Academic year "${cleanName}" already exists for this department.`)
    }

    const yearId = generateId()
    const now = new Date().toISOString()
    const newYear: AcademicYear = {
      id: yearId,
      departmentId,
      name: cleanName,
      order: currentYears.length + 1,
      createdAt: now,
      updatedAt: now,
    }

    try {
      const { data, error } = await supabase
        .from('academic_years')
        .insert({
          id: yearId,
          department_id: departmentId,
          name: cleanName,
          order: currentYears.length + 1,
          created_at: now,
          updated_at: now,
        })
        .select()
        .single()

      if (!error && data) {
        return {
          id: data.id,
          departmentId: data.department_id,
          name: data.name,
          order: data.order ?? currentYears.length + 1,
          createdAt: data.created_at,
          updatedAt: data.updated_at,
        }
      }

      if (error && error.code !== 'PGRST205') {
        throw new Error(`Failed to save academic year to database: ${error.message}`)
      }
    } catch (err: any) {
      if (err.message && !err.message.includes('PGRST205')) {
        throw err
      }
    }

    // Fallback if table not ready
    const store = getStorageStore()
    const deptYears = store[departmentId] || []
    deptYears.push(newYear)
    store[departmentId] = deptYears
    saveStorageStore(store)

    return newYear
  },

  /**
   * Renames an existing academic year in the department.
   * Persists to Supabase public.academic_years.
   */
  async updateYear(departmentId: string, yearId: string, newName: string): Promise<AcademicYear> {
    const cleanName = newName.trim()
    if (!cleanName) {
      throw new Error('Academic year name cannot be empty.')
    }

    const currentYears = await this.getYearsByDepartment(departmentId)
    const existing = currentYears.find((y) => y.id === yearId)
    if (!existing) {
      throw new Error('Academic year not found.')
    }

    const duplicate = currentYears.some(
      (y) => y.id !== yearId && y.name.trim().toLowerCase() === cleanName.toLowerCase()
    )
    if (duplicate) {
      throw new Error(`Another academic year with name "${cleanName}" already exists in this department.`)
    }

    const now = new Date().toISOString()
    try {
      const { data, error } = await supabase
        .from('academic_years')
        .update({
          name: cleanName,
          updated_at: now,
        })
        .eq('department_id', departmentId)
        .eq('id', yearId)
        .select()
        .single()

      if (!error && data) {
        return {
          id: data.id,
          departmentId: data.department_id,
          name: data.name,
          order: data.order ?? existing.order ?? 0,
          createdAt: data.created_at,
          updatedAt: data.updated_at,
        }
      }

      if (error && error.code !== 'PGRST205') {
        throw new Error(`Failed to update academic year in database: ${error.message}`)
      }
    } catch (err: any) {
      if (err.message && !err.message.includes('PGRST205')) {
        throw err
      }
    }

    // Fallback
    const store = getStorageStore()
    const deptYears = store[departmentId] || []
    const idx = deptYears.findIndex((y) => y.id === yearId)
    if (idx !== -1) {
      deptYears[idx] = {
        ...deptYears[idx],
        name: cleanName,
        updatedAt: now,
      }
      store[departmentId] = deptYears
      saveStorageStore(store)
    }

    return {
      ...existing,
      name: cleanName,
      updatedAt: now,
    }
  },

  /**
   * Deletes an academic year from the department.
   * Removes from Supabase public.academic_years.
   */
  async deleteYear(departmentId: string, yearId: string): Promise<void> {
    try {
      const { error } = await supabase
        .from('academic_years')
        .delete()
        .eq('department_id', departmentId)
        .eq('id', yearId)

      if (error && error.code !== 'PGRST205') {
        throw new Error(`Failed to delete academic year from database: ${error.message}`)
      }
    } catch (err: any) {
      if (err.message && !err.message.includes('PGRST205')) {
        throw err
      }
    }

    // Clear local storage fallback if present
    const store = getStorageStore()
    const deptYears = store[departmentId] || []
    store[departmentId] = deptYears.filter((y) => y.id !== yearId)
    saveStorageStore(store)
  },
}
