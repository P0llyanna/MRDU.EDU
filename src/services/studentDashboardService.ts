import { supabase } from './supabase'
import type {
  StudentDashboardData,
  StudentInfo,
  StudentSubjectData,
  StudentTask,
  StudentDashboardStats,
  StudentSession,
  AssignmentStatusType,
} from '../types/student'

const STUDENT_SESSION_KEY = 'seer_student_session'

/**
 * Calculates days remaining between today and due date string (YYYY-MM-DD).
 * Returns null if dueDate is invalid or null.
 * Negative number if past due.
 */
export function calculateDaysUntilDue(dueDate: string | null): number | null {
  if (!dueDate || !/^\d{4}-\d{2}-\d{2}/.test(dueDate)) return null

  const now = new Date()
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()

  const parts = dueDate.split('T')[0].split('-').map(Number)
  const due = new Date(parts[0], parts[1] - 1, parts[2]).getTime()

  const diffMs = due - today
  return Math.round(diffMs / (1000 * 60 * 60 * 24))
}

export const studentDashboardService = {
  /**
   * Fetches complete database-driven dashboard data for a given student roll number.
   * Performs validation, queries subjects, assignments, and this student's isolated submissions.
   */
  async getStudentDashboardData(rollNumber: string): Promise<StudentDashboardData> {
    const cleanRoll = rollNumber.trim()
    if (!cleanRoll) {
      throw new Error('Please enter a valid roll number.')
    }

    const { data, error } = await supabase.rpc('get_student_dashboard_data' as any, {
      p_roll_number: cleanRoll,
    } as any)

    if (error) {
      console.error('Error executing get_student_dashboard_data RPC:', error)
      throw new Error('Unable to connect to academic database. Please try again.')
    }

    const res = data as any
    if (!res || !res.found) {
      throw new Error(res?.error || 'Student not found. Please check your roll number and try again.')
    }

    const rawStudent = res.student
    const rawSubjects: any[] = res.subjects || []
    const rawTasks: any[] = res.tasks || []
    const rawSubmissions: any[] = res.submissions || []

    // Map submissions map for fast O(1) lookup
    const submissionMap = new Map<string, any>()
    for (const sub of rawSubmissions) {
      if (sub && sub.taskId) {
        submissionMap.set(sub.taskId, sub)
      }
    }

    // Process tasks
    const allTasks: StudentTask[] = rawTasks.map((t) => {
      const sub = submissionMap.get(t.id)
      const isSubmitted = !!(sub && sub.submitted)
      const daysUntilDue = calculateDaysUntilDue(t.dueDate)

      let status: AssignmentStatusType = 'pending'
      if (isSubmitted) {
        status = 'submitted'
      } else if (daysUntilDue !== null && daysUntilDue < 0) {
        status = 'overdue'
      } else if (daysUntilDue !== null && daysUntilDue <= 3) {
        status = 'due-soon'
      }

      return {
        id: t.id,
        crId: t.crId,
        name: t.name,
        description: t.description || null,
        dueDate: t.dueDate || null,
        subjectId: t.subjectId || null,
        subjectName: t.subjectName || null,
        isSubmitted,
        submissionDate: sub?.submissionDate || null,
        status,
        daysUntilDue,
      }
    })

    // Process subjects with aggregated counts
    const subjects: StudentSubjectData[] = rawSubjects.map((s) => {
      const subjectTasks = allTasks.filter((t) => t.subjectId === s.id)
      const submittedCount = subjectTasks.filter((t) => t.isSubmitted).length
      const totalCount = subjectTasks.length
      const completionPercentage =
        totalCount > 0 ? Math.round((submittedCount / totalCount) * 100) : 0

      return {
        id: s.id,
        departmentId: s.departmentId,
        name: s.name,
        code: s.code || null,
        tasks: subjectTasks,
        submittedCount,
        totalCount,
        completionPercentage,
      }
    })

    // Calculate overall stats
    const totalSubjects = subjects.length
    const totalAssignments = allTasks.length
    const submittedCount = allTasks.filter((t) => t.isSubmitted).length
    const pendingCount = Math.max(0, totalAssignments - submittedCount)
    const urgentCount = allTasks.filter((t) => !t.isSubmitted && t.status === 'due-soon').length
    const overdueCount = allTasks.filter((t) => !t.isSubmitted && t.status === 'overdue').length
    const completionPercentage =
      totalAssignments > 0
        ? Math.round((submittedCount / totalAssignments) * 1000) / 10
        : 0

    const stats: StudentDashboardStats = {
      totalSubjects,
      totalAssignments,
      submittedCount,
      pendingCount,
      urgentCount,
      overdueCount,
      completionPercentage,
    }

    const student: StudentInfo = {
      rollNumber: rawStudent.rollNumber,
      name: rawStudent.name || null,
      departmentId: rawStudent.departmentId || null,
      departmentName: rawStudent.departmentName || '',
      sectionId: rawStudent.sectionId || null,
      sectionName: rawStudent.sectionName || rawStudent.className || '',
      className: rawStudent.className || rawStudent.sectionName || '',
      semester: rawStudent.semester || null,
      batch: rawStudent.batch || null,
      academicYear: rawStudent.academicYear || null,
    }

    return {
      student,
      subjects,
      allTasks,
      stats,
    }
  },

  /**
   * Reads persistent student session from localStorage.
   */
  getStudentSession(): StudentSession | null {
    try {
      const raw = localStorage.getItem(STUDENT_SESSION_KEY)
      if (!raw) return null
      return JSON.parse(raw) as StudentSession
    } catch {
      return null
    }
  },

  /**
   * Saves student session to localStorage.
   */
  setStudentSession(session: StudentSession): void {
    try {
      localStorage.setItem(STUDENT_SESSION_KEY, JSON.stringify(session))
    } catch (err) {
      console.warn('Failed to save student session to localStorage:', err)
    }
  },

  /**
   * Clears student session from localStorage upon sign out.
   */
  clearStudentSession(): void {
    try {
      localStorage.removeItem(STUDENT_SESSION_KEY)
    } catch (err) {
      console.warn('Failed to remove student session:', err)
    }
  },
}
