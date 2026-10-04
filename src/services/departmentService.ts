import { supabase } from './supabase'
import type { Department, DepartmentSection } from '../types'

const DEV_ADMIN_TOKEN = 'seer_admin_session_auth_dev_token'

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

    return (data || []).map((row: any) => ({
      id: row.id,
      name: row.name,
      sectionCount: row.section_count,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    }))
  },

  /**
   * Fetches department sections, optionally filtered by department.
   */
  async getSections(departmentId?: string): Promise<DepartmentSection[]> {
    let query = supabase
      .from('department_sections')
      .select('*')
      .order('section_name', { ascending: true })

    if (departmentId) {
      query = query.eq('department_id', departmentId)
    }

    const { data, error } = await query

    if (error) {
      console.error('Error fetching sections:', error)
      throw new Error(`Failed to load sections: ${error.message}`)
    }

    return (data || []).map((row: any) => ({
      id: row.id,
      departmentId: row.department_id,
      sectionName: row.section_name,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    }))
  },

  /**
   * Admin creates a Department with automatic section generation via Edge Function.
   */
  async createDepartment(
    name: string,
    sectionCount: number,
    adminToken: string = DEV_ADMIN_TOKEN
  ): Promise<{ department: Department; sections: DepartmentSection[] }> {
    const supabaseUrl = getSupabaseUrl()
    const edgeFunctionUrl = `${supabaseUrl}/functions/v1/create-cr-user`

    const response = await fetch(edgeFunctionUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-admin-token': adminToken,
      },
      body: JSON.stringify({
        action: 'create-department',
        name,
        section_count: sectionCount,
      }),
    })

    const result = await response.json()

    if (!response.ok || !result.success) {
      throw new Error(result.error || `Failed to create department. Server status: ${response.status}`)
    }

    return {
      department: {
        id: result.department.id,
        name: result.department.name,
        sectionCount: result.department.section_count,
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
   * Admin updates Department section count (safe reduction and addition).
   */
  async updateDepartment(
    id: string,
    sectionCount: number,
    name?: string,
    adminToken: string = DEV_ADMIN_TOKEN
  ): Promise<{ department: Department; sections: DepartmentSection[] }> {
    const supabaseUrl = getSupabaseUrl()
    const edgeFunctionUrl = `${supabaseUrl}/functions/v1/create-cr-user`

    const response = await fetch(edgeFunctionUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-admin-token': adminToken,
      },
      body: JSON.stringify({
        action: 'update-department',
        id,
        name,
        section_count: sectionCount,
      }),
    })

    const result = await response.json()

    if (!response.ok || !result.success) {
      throw new Error(result.error || `Failed to update department. Server status: ${response.status}`)
    }

    return {
      department: {
        id: result.department.id,
        name: result.department.name,
        sectionCount: result.department.section_count,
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
  },
}
