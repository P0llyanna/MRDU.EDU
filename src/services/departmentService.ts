import { supabase } from './supabase'
import type { Department, DepartmentSection } from '../types'

const DEV_ADMIN_TOKEN = 'seer_admin_session_auth_dev_token'
const DEPT_META_KEY = 'seer_departments_metadata'

export interface DepartmentMetadata {
  name?: string
  code?: string | null
  noAutoSections?: boolean
}

export function getDepartmentMetaStore(): Record<string, DepartmentMetadata> {
  try {
    const raw = localStorage.getItem(DEPT_META_KEY)
    return raw ? JSON.parse(raw) : {}
  } catch (e) {
    console.error('Failed to parse department metadata from storage:', e)
    return {}
  }
}

export function saveDepartmentMeta(deptId: string, meta: DepartmentMetadata): void {
  try {
    const store = getDepartmentMetaStore()
    store[deptId] = {
      ...(store[deptId] || {}),
      ...meta,
    }
    localStorage.setItem(DEPT_META_KEY, JSON.stringify(store))
  } catch (e) {
    console.error('Failed to save department metadata:', e)
  }
}

export function deleteDepartmentMeta(deptId: string): void {
  try {
    const store = getDepartmentMetaStore()
    delete store[deptId]
    localStorage.setItem(DEPT_META_KEY, JSON.stringify(store))
  } catch (e) {
    console.error('Failed to delete department metadata:', e)
  }
}

function getSupabaseUrl(): string {
  return import.meta.env.VITE_SUPABASE_URL || ''
}

export function getSectionLabel(index: number): string {
  let label = ''
  let num = index
  while (num >= 0) {
    label = String.fromCharCode((num % 26) + 65) + label
    num = Math.floor(num / 26) - 1
  }
  return label
}

export function generateClassNames(deptName: string, count: number): string[] {
  if (!deptName || !deptName.trim() || count <= 0) return []
  const cleanDept = deptName.trim().toUpperCase()
  const names: string[] = []
  for (let i = 0; i < count; i++) {
    names.push(`${cleanDept}-${getSectionLabel(i)}`)
  }
  return names
}

export const departmentService = {
  /**
   * Fetches all departments ordered alphabetically.
   */
  async getDepartments(): Promise<Department[]> {
    const { data, error } = await supabase
      .from('departments')
      .select('*')
      .order('name', { ascending: true })

    if (error) {
      console.error('Error fetching departments:', error)
      throw new Error(`Failed to load departments: ${error.message}`)
    }

    const store = getDepartmentMetaStore()

    return (data || []).map((row: any) => {
      const meta = store[row.id] || {}
      const isNoAutoSections = row.no_auto_sections ?? meta.noAutoSections ?? false
      return {
        id: row.id,
        name: row.name || meta.name,
        code: row.code || row.short_code || meta.code || null,
        sectionCount: isNoAutoSections ? 0 : (row.section_count ?? 0),
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      }
    })
  },

  /**
   * Fetches department sections, optionally filtered by department.
   */
  async getSections(departmentId?: string): Promise<DepartmentSection[]> {
    try {
      let query = supabase
        .from('department_sections')
        .select('*')
        .order('section_name', { ascending: true })

      if (departmentId) {
        query = query.eq('department_id', departmentId)
      }

      const { data, error } = await query

      if (error) {
        console.warn('department_sections table is not available or empty:', error.message)
        return []
      }

    const store = getDepartmentMetaStore()

    return (data || [])
      .filter((row: any) => {
        const meta = store[row.department_id]
        if (meta?.noAutoSections) {
          return false
        }
        return true
      })
      .map((row: any) => ({
        id: row.id,
        departmentId: row.department_id,
        sectionName: row.section_name,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      }))
    } catch {
      return []
    }
  },

  /**
   * Admin creates a Department. Does not automatically create classes based on the department name.
   */
  async createDepartment(
    name: string,
    code?: string | null,
    sectionCount: number = 0,
    adminToken: string = DEV_ADMIN_TOKEN
  ): Promise<{ department: Department; sections: DepartmentSection[] }> {
    const supabaseUrl = getSupabaseUrl()
    const edgeFunctionUrl = `${supabaseUrl}/functions/v1/create-cr-user`

    const cleanName = name.trim()
    const cleanCode = code && code.trim() ? code.trim().toUpperCase() : null

    // Attempt creation with requested sectionCount (default 0)
    let response = await fetch(edgeFunctionUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-admin-token': adminToken,
      },
      body: JSON.stringify({
        action: 'create-department',
        name: cleanName,
        code: cleanCode,
        section_count: sectionCount,
      }),
    })

    let result = await response.json()

    // If the remote cloud function still requires section_count > 0, fallback to 1 and remove auto-sections
    if (!response.ok && result.error && (result.error.includes('positive integer') || result.error.includes('Section count'))) {
      response = await fetch(edgeFunctionUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-admin-token': adminToken,
        },
        body: JSON.stringify({
          action: 'create-department',
          name: cleanName,
          code: cleanCode,
          section_count: 1,
        }),
      })
      result = await response.json()
    }

    if (!response.ok || !result.success) {
      throw new Error(result.error || `Failed to create department. Server status: ${response.status}`)
    }

    const deptId = result.department.id

    // Persist code and no_auto_sections directly to Supabase departments table
    try {
      await supabase
        .from('departments')
        .update({
          code: cleanCode,
          no_auto_sections: sectionCount === 0,
        })
        .eq('id', deptId)
    } catch (err) {
      console.warn('Could not update department code/no_auto_sections in DB table:', err)
    }

    // Save persistent metadata fallback
    saveDepartmentMeta(deptId, {
      name: cleanName,
      code: cleanCode,
      noAutoSections: sectionCount === 0,
    })

    // If sectionCount is 0, delete any auto-created section so no classes are generated
    if (sectionCount === 0 && result.sections && result.sections.length > 0) {
      try {
        await supabase
          .from('department_sections')
          .delete()
          .eq('department_id', deptId)
      } catch (err) {
        console.warn('Could not remove auto-created sections from remote table:', err)
      }
    }

    return {
      department: {
        id: deptId,
        name: cleanName,
        code: cleanCode,
        sectionCount: sectionCount === 0 ? 0 : result.department.section_count,
        createdAt: result.department.created_at,
        updatedAt: result.department.updated_at,
      },
      sections: sectionCount === 0 ? [] : (result.sections || []).map((s: any) => ({
        id: s.id,
        departmentId: s.department_id,
        sectionName: s.section_name,
        createdAt: s.created_at,
        updatedAt: s.updated_at,
      })),
    }
  },

  /**
   * Admin updates Department name and short code.
   */
  async updateDepartment(
    id: string,
    updates: {
      name?: string
      code?: string | null
      sectionCount?: number
    },
    adminToken: string = DEV_ADMIN_TOKEN
  ): Promise<{ department: Department; sections: DepartmentSection[] }> {
    const supabaseUrl = getSupabaseUrl()
    const edgeFunctionUrl = `${supabaseUrl}/functions/v1/create-cr-user`

    const cleanName = updates.name !== undefined ? updates.name.trim() : undefined
    const cleanCode = updates.code !== undefined ? (updates.code ? updates.code.trim().toUpperCase() : null) : undefined

    const payload: any = {
      action: 'update-department',
      id,
    }
    if (cleanName) payload.name = cleanName
    if (updates.sectionCount !== undefined) {
      payload.section_count = updates.sectionCount
    } else {
      payload.section_count = 1
    }

    const response = await fetch(edgeFunctionUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-admin-token': adminToken,
      },
      body: JSON.stringify(payload),
    })

    const result = await response.json()

    if (!response.ok || !result.success) {
      throw new Error(result.error || `Failed to update department. Server status: ${response.status}`)
    }

    // Update database columns directly if possible
    try {
      const updatePayload: any = {}
      if (cleanCode !== undefined) updatePayload.code = cleanCode
      if (cleanName !== undefined) updatePayload.name = cleanName
      if (Object.keys(updatePayload).length > 0) {
        await supabase
          .from('departments')
          .update(updatePayload)
          .eq('id', id)
      }
    } catch (err) {
      console.warn('Could not update department columns directly in DB:', err)
    }

    // Update metadata store fallback
    const currentStore = getDepartmentMetaStore()
    const existingMeta = currentStore[id] || {}
    saveDepartmentMeta(id, {
      name: cleanName !== undefined ? cleanName : (existingMeta.name || result.department.name),
      code: cleanCode !== undefined ? cleanCode : (existingMeta.code || null),
      noAutoSections: existingMeta.noAutoSections,
    })

    const updatedMeta = getDepartmentMetaStore()[id] || {}

    return {
      department: {
        id: result.department.id,
        name: updatedMeta.name || result.department.name,
        code: updatedMeta.code || null,
        sectionCount: updatedMeta.noAutoSections ? 0 : result.department.section_count,
        createdAt: result.department.created_at,
        updatedAt: result.department.updated_at,
      },
      sections: (result.sections || []).map((s: any) => ({
        id: s.id,
        departmentId: s.department_id,
        sectionName: s.section_name,
        createdAt: s.created_at,
        updatedAt: s.updated_at,
      })),
    }
  },

  /**
   * Admin deletes a Department.
   */
  async deleteDepartment(id: string, adminToken: string = DEV_ADMIN_TOKEN): Promise<void> {
    const supabaseUrl = getSupabaseUrl()
    const edgeFunctionUrl = `${supabaseUrl}/functions/v1/create-cr-user`

    const response = await fetch(edgeFunctionUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-admin-token': adminToken,
      },
      body: JSON.stringify({
        action: 'delete-department',
        id,
      }),
    })

    const result = await response.json()

    if (!response.ok || !result.success) {
      throw new Error(result.error || `Failed to delete department. Server status: ${response.status}`)
    }

    deleteDepartmentMeta(id)
  },
}
