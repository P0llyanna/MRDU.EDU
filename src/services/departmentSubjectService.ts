import { supabase } from './supabase'
import type { Subject } from '../types'
import { subjectService } from './subjectService'

const DEPARTMENT_YEAR_SUBJECT_MAP_KEY = 'seer_department_year_subject_mappings'
const LEGACY_STORAGE_KEY = 'seer_department_year_subjects'

/**
 * Storage map for associating real database subject IDs with academic years:
 * Keyed by `${departmentId}:${yearId}` => string[] (Array of database subject IDs)
 */
function getYearMappingStore(): Record<string, string[]> {
  try {
    const raw = localStorage.getItem(DEPARTMENT_YEAR_SUBJECT_MAP_KEY)
    if (!raw) return {}
    return JSON.parse(raw)
  } catch (err) {
    console.error('Failed to parse department year subject mappings:', err)
    return {}
  }
}

function saveYearMappingStore(store: Record<string, string[]>): void {
  try {
    localStorage.setItem(DEPARTMENT_YEAR_SUBJECT_MAP_KEY, JSON.stringify(store))
  } catch (err) {
    console.error('Failed to save department year subject mappings:', err)
  }
}

function getCompositeKey(departmentId: string, yearId: string): string {
  return `${departmentId}:${yearId}`
}

/**
 * Helper to purge obsolete legacy cached subjects store to eliminate stale data.
 */
function cleanLegacyStorage(): void {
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
   * Fetches all subjects saved in the database for the given department and year.
   * Ensures the database is the single source of truth.
   * Only returns subjects that currently exist in the database and are associated with this department and year.
   */
  async getSubjects(departmentId: string, yearId: string): Promise<Subject[]> {
    if (!departmentId || !yearId) return []

    // Ensure legacy storage is cleaned up
    cleanLegacyStorage()

    // 1. Fetch real database subjects strictly scoped to this department
    const { data, error } = await supabase
      .from('subjects')
      .select('*')
      .eq('department_id', departmentId)
      .order('name', { ascending: true })

    if (error) {
      console.error('[DepartmentSubjectService] Database error loading subjects:', error.message)
      throw new Error(`Failed to load subjects from database: ${error.message}`)
    }

    const dbSubjects: Subject[] = (data || []).map((row: any) => ({
      id: row.id,
      departmentId: row.department_id,
      yearId,
      name: row.name,
      code: row.code,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    }))

    if (dbSubjects.length === 0) {
      return []
    }

    const dbSubjectMap = new Map<string, Subject>()
    for (const sub of dbSubjects) {
      dbSubjectMap.set(sub.id, sub)
    }

    // 2. Resolve year mapping
    const mappingStore = getYearMappingStore()
    const key = getCompositeKey(departmentId, yearId)
    const mappedIds = mappingStore[key]

    // If year has specific mapped subject IDs
    if (Array.isArray(mappedIds)) {
      // Only keep mapped IDs that CURRENTLY exist in the database
      const validSubjects: Subject[] = []
      const prunedIds: string[] = []

      for (const id of mappedIds) {
        const found = dbSubjectMap.get(id)
        if (found) {
          validSubjects.push(found)
          prunedIds.push(id)
        }
      }

      // If any deleted subject IDs were pruned, update mapping store to keep it clean
      if (prunedIds.length !== mappedIds.length) {
        mappingStore[key] = prunedIds
        saveYearMappingStore(mappingStore)
      }

      return validSubjects.sort((a, b) =>
        a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })
      )
    }

    // If no year-specific mapping has been created yet for this year, return all DB subjects for this department
    return dbSubjects.sort((a, b) =>
      a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })
    )
  },

  /**
   * Fetches all database-backed subjects for a department across all academic years.
   */
  async getSubjectsByDepartment(departmentId: string): Promise<Subject[]> {
    if (!departmentId) return []

    const { data, error } = await supabase
      .from('subjects')
      .select('*')
      .eq('department_id', departmentId)
      .order('name', { ascending: true })

    if (error) {
      console.error('[DepartmentSubjectService] Error fetching department subjects:', error.message)
      throw new Error(`Failed to fetch department subjects: ${error.message}`)
    }

    return (data || []).map((row: any) => ({
      id: row.id,
      departmentId: row.department_id,
      name: row.name,
      code: row.code,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    }))
  },

  /**
   * Adds a new subject scoped to the specified department and year.
   * Persists directly to the database via subjectService.createSubject.
   * Associates the newly created subject with the selected academic year.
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

    // Check for duplicate in currently mapped subjects for this year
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

    // Check if the subject already exists in the department database
    const { data: deptSubjects } = await supabase
      .from('subjects')
      .select('*')
      .eq('department_id', departmentId)
      .ilike('name', cleanName)
      .maybeSingle()

    let createdSubject: Subject

    if (deptSubjects) {
      // Use existing department subject
      createdSubject = {
        id: deptSubjects.id,
        departmentId: deptSubjects.department_id,
        yearId,
        name: deptSubjects.name,
        code: deptSubjects.code || cleanCode,
        createdAt: deptSubjects.created_at,
        updatedAt: deptSubjects.updated_at,
      }
    } else {
      // Create new subject in backend database (throws on error)
      const created = await subjectService.createSubject(departmentId, cleanName, cleanCode)
      createdSubject = {
        ...created,
        yearId,
      }
    }

    // Persist association to year mapping
    const mappingStore = getYearMappingStore()
    const key = getCompositeKey(departmentId, yearId)
    const currentList = Array.isArray(mappingStore[key]) ? mappingStore[key] : []

    if (!currentList.includes(createdSubject.id)) {
      mappingStore[key] = [...currentList, createdSubject.id]
      saveYearMappingStore(mappingStore)
    }

    return createdSubject
  },

  /**
   * Deletes a subject from the backend database and purges its associations.
   * Ensures deletions are persisted to the database so deleted subjects stay gone.
   */
  async deleteSubject(departmentId: string, yearId: string, subjectId: string): Promise<void> {
    if (!departmentId || !subjectId) {
      throw new Error('Department ID and Subject ID are required.')
    }

    // 1. Delete from Supabase database (throws if failed)
    await subjectService.deleteSubject(subjectId)

    // 2. Remove subject association from all year mappings in this department (especially the target year)
    const mappingStore = getYearMappingStore()
    const specificKey = getCompositeKey(departmentId, yearId)
    if (mappingStore[specificKey]) {
      mappingStore[specificKey] = mappingStore[specificKey].filter((id) => id !== subjectId)
    }

    let changed = false

    for (const [key, ids] of Object.entries(mappingStore)) {
      if (key.startsWith(`${departmentId}:`) && Array.isArray(ids)) {
        const filtered = ids.filter((id) => id !== subjectId)
        if (filtered.length !== ids.length) {
          mappingStore[key] = filtered
          changed = true
        }
      }
    }

    if (changed) {
      saveYearMappingStore(mappingStore)
    }

    // Clean up any legacy store entries
    cleanLegacyStorage()
  },

  /**
   * Removes subject associations when an academic year is removed.
   */
  async deleteSubjectsForYear(departmentId: string, yearId: string): Promise<void> {
    const mappingStore = getYearMappingStore()
    const key = getCompositeKey(departmentId, yearId)
    if (mappingStore[key]) {
      delete mappingStore[key]
      saveYearMappingStore(mappingStore)
    }
    cleanLegacyStorage()
  },
}
