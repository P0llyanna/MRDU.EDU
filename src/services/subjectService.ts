import type { Subject } from '../types'
import { academicApiService } from './api/academicApiService'

export const subjectService = {
  /**
   * Fetches subjects scoped to the class's department via `academic-api`.
   */
  async getSubjects(departmentId?: string): Promise<Subject[]> {
    return academicApiService.getSubjects(departmentId)
  },

  /**
   * Admin creates a new subject within a department via `academic-api`.
   */
  async createSubject(
    departmentId: string,
    name: string,
    code?: string | null,
    adminToken?: string
  ): Promise<Subject> {
    return academicApiService.createSubject(departmentId, name, code, adminToken)
  },

  /**
   * Admin updates a subject via `academic-api`.
   */
  async updateSubject(
    id: string,
    name: string,
    code?: string | null,
    adminToken?: string
  ): Promise<Subject> {
    return academicApiService.updateSubject(id, name, code, adminToken)
  },

  /**
   * Admin deletes a subject via `academic-api`.
   */
  async deleteSubject(id: string, adminToken?: string): Promise<void> {
    await academicApiService.deleteSubject(id, undefined, adminToken)
  },
}
