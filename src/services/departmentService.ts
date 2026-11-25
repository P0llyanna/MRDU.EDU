import type { Department, DepartmentSection } from '../types'
import { academicApiService } from './api/academicApiService'
import { invokeEdgeApi } from './api/edgeClient'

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
   * Fetches all departments ordered alphabetically via `academic-api`.
   */
  async getDepartments(): Promise<Department[]> {
    return academicApiService.getDepartments()
  },

  /**
   * Fetches department sections, optionally filtered by department, via `academic-api`.
   */
  async getSections(departmentId?: string): Promise<DepartmentSection[]> {
    return academicApiService.getSections(departmentId)
  },

  /**
   * Admin creates a Department via `admin-api`.
   */
  async createDepartment(
    name: string,
    code?: string | null,
    sectionCount: number = 0,
    adminToken?: string
  ): Promise<{ department: Department; sections: DepartmentSection[] }> {
    const cleanName = name.trim()
    const cleanCode = code && code.trim() ? code.trim().toUpperCase() : null

    const result = await invokeEdgeApi<{ success: boolean; department: any; sections: any[] }>(
      'admin-api',
      'create-department',
      {
        name: cleanName,
        code: cleanCode,
        section_count: sectionCount,
      },
      adminToken
    )

    const deptId = result.department.id
    saveDepartmentMeta(deptId, {
      name: cleanName,
      code: cleanCode,
      noAutoSections: sectionCount === 0,
    })

    return {
      department: {
        id: deptId,
        name: cleanName,
        code: cleanCode,
        sectionCount: result.department.section_count ?? sectionCount,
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
   * Admin updates Department name and short code via `admin-api`.
   */
  async updateDepartment(
    id: string,
    updates: {
      name?: string
      code?: string | null
      sectionCount?: number
    },
    adminToken?: string
  ): Promise<{ department: Department; sections: DepartmentSection[] }> {
    const cleanName = updates.name !== undefined ? updates.name.trim() : undefined
    const cleanCode = updates.code !== undefined ? (updates.code ? updates.code.trim().toUpperCase() : null) : undefined

    const payload: Record<string, any> = { id }
    if (cleanName) payload.name = cleanName
    if (cleanCode !== undefined) payload.code = cleanCode
    if (updates.sectionCount !== undefined) {
      payload.section_count = updates.sectionCount
    }

    const result = await invokeEdgeApi<{ success: boolean; department: any; sections?: any[] }>(
      'admin-api',
      'update-department',
      payload,
      adminToken
    )

    return {
      department: {
        id: result.department.id,
        name: result.department.name,
        code: result.department.code ?? cleanCode ?? null,
        sectionCount: result.department.section_count ?? 0,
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
   * Admin deletes a Department via `admin-api`.
   */
  async deleteDepartment(id: string, adminToken?: string): Promise<void> {
    await invokeEdgeApi('admin-api', 'delete-department', { id }, adminToken)
    deleteDepartmentMeta(id)
  },
}
