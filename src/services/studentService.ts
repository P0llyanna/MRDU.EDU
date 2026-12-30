/**
 * Student Service
 *
 * Dedicated frontend service mediating all student portal requests between the React UI
 * (StudentDashboardPage, TaskDashboardPage, SignInPage) and the Supabase Edge Function
 * backend (`student-api`).
 *
 * Architecture:
 * React Student Pages -> studentService.ts -> Supabase Edge Function (student-api) -> Supabase PostgreSQL
 */

import { supabase } from './supabase'
import type {
  StudentDashboardData,
  StudentInfo,
  StudentSubjectData,
  StudentOtherData,
  StudentTask,
  StudentDashboardStats,
  StudentSession,
  AssignmentStatusType,
  TaskDashboardData,
} from '../types/student'
import { getSubmitTo } from '../utils/submitTo'

const STUDENT_SESSION_KEY = 'seer_student_session'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const FULL_MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
]

/**
 * Formats a date string (YYYY-MM-DD or ISO timestamp) to standard format: "DD MMM YYYY"
 * (e.g. "18 Oct 2026", "08 Oct 2026")
 */
export function formatAcademicDate(dateStr: string | null): string {
  if (!dateStr) return ''
  try {
    const datePart = dateStr.split('T')[0].split(' ')[0]
    const parts = datePart.split('-').map(Number)
    if (parts.length === 3 && !isNaN(parts[0]) && !isNaN(parts[1]) && !isNaN(parts[2])) {
      const year = parts[0]
      const monthIdx = parts[1] - 1
      const day = String(parts[2]).padStart(2, '0')
      if (monthIdx >= 0 && monthIdx < 12) {
        return `${day} ${MONTHS[monthIdx]} ${year}`
      }
    }
    const d = new Date(dateStr)
    if (!isNaN(d.getTime())) {
      const day = String(d.getDate()).padStart(2, '0')
      const month = MONTHS[d.getMonth()]
      const year = d.getFullYear()
      return `${day} ${month} ${year}`
    }
  } catch {
    // fallback
  }
  return dateStr
}

/**
 * Formats a date string (YYYY-MM-DD or ISO timestamp) to full month format: "DD MMMM YYYY"
 * Includes time if specified in timestamp.
 */
export function formatFullAcademicDate(dateStr: string | null): string {
  if (!dateStr) return ''
  try {
    const d = new Date(dateStr)
    if (!isNaN(d.getTime())) {
      const day = String(d.getDate()).padStart(2, '0')
      const month = FULL_MONTHS[d.getMonth()]
      const year = d.getFullYear()

      const hasTime = dateStr.includes('T') && !dateStr.endsWith('00:00:00Z') && !dateStr.endsWith('00:00:00')
      if (hasTime) {
        const timePart = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true })
        return `${day} ${month} ${year}, ${timePart}`
      }
      return `${day} ${month} ${year}`
    }
  } catch {
    // fallback
  }
  return dateStr
}

/**
 * Checks if an assignment deadline has passed.
 * Returns true if current date/time is past assignment due date/time.
 */
export function isAssignmentOverdue(dueDate: string | null): boolean {
  if (!dueDate) return false
  const now = new Date()

  if (dueDate.includes('T') || dueDate.includes(':')) {
    const dueTime = new Date(dueDate).getTime()
    if (!isNaN(dueTime)) {
      return now.getTime() > dueTime
    }
  }

  const datePart = dueDate.split('T')[0].split(' ')[0]
  const parts = datePart.split('-').map(Number)
  if (parts.length === 3 && !isNaN(parts[0]) && !isNaN(parts[1]) && !isNaN(parts[2])) {
    const dueEndOfDay = new Date(parts[0], parts[1] - 1, parts[2], 23, 59, 59, 999).getTime()
    return now.getTime() > dueEndOfDay
  }

  return false
}

/**
 * Calculates days remaining between today and due date string (YYYY-MM-DD).
 * Returns null if dueDate is invalid or null. Negative number if past due.
 */
export function calculateDaysUntilDue(dueDate: string | null): number | null {
  if (!dueDate) return null
  const datePart = dueDate.split('T')[0].split(' ')[0]
  const parts = datePart.split('-').map(Number)
  if (parts.length !== 3 || isNaN(parts[0]) || isNaN(parts[1]) || isNaN(parts[2])) return null

  const now = new Date()
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
  const due = new Date(parts[0], parts[1] - 1, parts[2]).getTime()

  const diffMs = due - today
  return Math.round(diffMs / (1000 * 60 * 60 * 24))
}

/**
 * Invokes the dedicated `student-api` Supabase Edge Function.
 * Preserves structured error `type` (e.g. 'not_found' | 'database_error') for UI error states.
 */
async function callStudentApi<T = any>(
  action: string,
  payload: Record<string, unknown> = {}
): Promise<T> {
  const { data, error } = await supabase.functions.invoke('student-api', {
    body: {
      action,
      ...payload,
    },
  })

  if (error) {
    let errorMsg = error.message
    let errorType: string | undefined
    try {
      if ('context' in error && (error as any).context) {
        const errJson = await (error as any).context.json()
        if (errJson?.error) errorMsg = errJson.error
        if (errJson?.type) errorType = errJson.type
      }
    } catch {
      // Body may not be JSON
    }
    const err = new Error(errorMsg || 'Unable to connect to academic database. Please try again.')
    ;(err as any).type = errorType || 'database_error'
    throw err
  }

  if (data && data.success === false) {
    const err = new Error(data.error || `Student API operation "${action}" failed.`)
    if (data.type) (err as any).type = data.type
    throw err
  }

  return data as T
}

function mapRawTaskDetailsResponse(res: any): TaskDashboardData {
  const rawTask = res.task
  const rawStudentStatus = res.studentStatus
  const rawStats = res.stats

  const isSubmitted = !!rawStudentStatus?.isSubmitted
  const isOverdue = !isSubmitted && isAssignmentOverdue(rawTask.dueDate)

  let status: 'submitted' | 'overdue' | 'pending' = 'pending'
  if (isSubmitted) {
    status = 'submitted'
  } else if (isOverdue) {
    status = 'overdue'
  }

  return {
    task: {
      id: rawTask.id,
      crId: rawTask.crId,
      name: rawTask.name,
      description: rawTask.description || null,
      dueDate: rawTask.dueDate || null,
      assignedTo: getSubmitTo(rawTask.assignedTo),
      subjectId: rawTask.subjectId || null,
      subjectName: !rawTask.subjectId ? 'Other' : (rawTask.subjectName || null),
      subjectCode: rawTask.subjectCode || null,
      className: rawTask.className || null,
      responseType: rawTask.responseType === 'form' ? 'form' : 'grid',
      formInstructions: rawTask.formInstructions || null,
      formSchema: Array.isArray(rawTask.formSchema) ? rawTask.formSchema : null,
      createdByRole: rawTask.createdByRole || 'cr',
      createdAt: rawTask.createdAt,
      updatedAt: rawTask.updatedAt,
    },
    studentStatus: {
      rollNumber: rawStudentStatus?.rollNumber || null,
      isSubmitted,
      submissionDate: rawStudentStatus?.submissionDate || null,
      responseText: rawStudentStatus?.responseText ?? null,
      formAnswers: rawStudentStatus?.formAnswers ?? null,
      formEvaluation: rawStudentStatus?.formEvaluation ?? null,
      respondedAt: rawStudentStatus?.respondedAt ?? null,
      status,
    },
    stats: {
      totalStudents: Number(rawStats?.totalStudents) || 0,
      submittedCount: Number(rawStats?.submittedCount) || 0,
      pendingCount: Number(rawStats?.pendingCount) || 0,
    },
  }
}

export const studentService = {
  /**
   * Fetches complete database-driven dashboard data for a given student roll number
   * via the `student-api` Edge Function.
   */
  async getStudentDashboardData(rollNumber: string): Promise<StudentDashboardData> {
    const cleanRoll = rollNumber.trim().toUpperCase()
    if (!cleanRoll) {
      throw new Error('Please enter your complete roll number.')
    }
    if (/^\d+$/.test(cleanRoll) || !/^[A-Z0-9]*[A-Z]\d+$/.test(cleanRoll)) {
      throw new Error('Please enter your complete roll number (e.g. 25EU05R0001). Partial or digit-only roll numbers are not accepted.')
    }

    const res = await callStudentApi<any>('get-dashboard', { rollNumber: cleanRoll })

    if (!res || !res.found) {
      throw new Error(res?.error || 'Student not found. Please check your roll number and try again.')
    }

    const rawStudent = res.student
    const rawSubjects: any[] = res.subjects || []
    const rawTasks: any[] = res.tasks || []
    const rawSubmissions: any[] = res.submissions || []

    const submissionMap = new Map<string, any>()
    for (const sub of rawSubmissions) {
      if (sub && sub.taskId) {
        submissionMap.set(sub.taskId, sub)
      }
    }

    const allTasks: StudentTask[] = rawTasks.map((t) => {
      const sub = submissionMap.get(t.id)
      const isSubmitted = !!(sub && sub.submitted)
      const daysUntilDue = calculateDaysUntilDue(t.dueDate)
      const isOverdue = !isSubmitted && isAssignmentOverdue(t.dueDate)

      let status: AssignmentStatusType = 'pending'
      if (isSubmitted) {
        status = 'submitted'
      } else if (isOverdue) {
        status = 'overdue'
      } else if (daysUntilDue !== null && daysUntilDue <= 3) {
        status = 'due-soon'
      }

      const isGeneral = !t.subjectId
      const subjectName = isGeneral ? 'Other' : (t.subjectName || null)

      return {
        id: t.id,
        crId: t.crId,
        name: t.name,
        description: t.description || null,
        dueDate: t.dueDate || null,
        assignedTo: getSubmitTo(t.assignedTo),
        subjectId: t.subjectId || null,
        subjectName,
        responseType: t.responseType === 'form' ? 'form' : 'grid',
        formInstructions: t.formInstructions || null,
        formSchema: Array.isArray(t.formSchema) ? t.formSchema : null,
        createdByRole: t.createdByRole || 'cr',
        isSubmitted,
        submissionDate: sub?.submissionDate || null,
        responseText: sub?.responseText ?? null,
        formAnswers: sub?.formAnswers ?? null,
        formEvaluation: sub?.formEvaluation ?? null,
        respondedAt: sub?.respondedAt ?? null,
        status,
        daysUntilDue,
      }
    })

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

    const otherTasks = allTasks.filter((t) => !t.subjectId)
    const otherSubmittedCount = otherTasks.filter((t) => t.isSubmitted).length
    const otherTotalCount = otherTasks.length
    const otherCompletionPercentage =
      otherTotalCount > 0 ? Math.round((otherSubmittedCount / otherTotalCount) * 100) : 0

    const other: StudentOtherData = {
      id: 'other',
      name: 'Other',
      tasks: otherTasks,
      submittedCount: otherSubmittedCount,
      totalCount: otherTotalCount,
      completionPercentage: otherCompletionPercentage,
    }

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
      other,
      allTasks,
      stats,
    }
  },

  /**
   * Fetches isolated data and class statistics for a dedicated individual task dashboard
   * via the `student-api` Edge Function.
   */
  async getTaskDashboardData(taskId: string, rollNumber?: string | null): Promise<TaskDashboardData> {
    const cleanTaskId = taskId.trim()
    if (!cleanTaskId) {
      throw new Error('Task ID is required.')
    }

    const res = await callStudentApi<any>('get-task-details', {
      taskId: cleanTaskId,
      rollNumber: rollNumber ? rollNumber.trim() : null,
    })

    if (!res || !res.found) {
      const notFoundErr = new Error(res?.error || 'Task not found.')
      ;(notFoundErr as any).type = 'not_found'
      throw notFoundErr
    }

    return mapRawTaskDetailsResponse(res)
  },

  /**
   * Resolves a shareable Form link token.
   * Without rollNumber: validates token & returns { requiresAuth: true } without exposing form content.
   * With rollNumber: enforces class eligibility and returns full TaskDashboardData.
   */
  async resolveShareToken(
    shareToken: string,
    rollNumber?: string | null
  ): Promise<
    | { requiresAuth: true; valid: true }
    | { requiresAuth: false; data: TaskDashboardData }
  > {
    const cleanToken = (shareToken || '').trim()
    if (!cleanToken) {
      const err = new Error('Form link is invalid or no longer exists.')
      ;(err as any).type = 'not_found'
      throw err
    }

    const res = await callStudentApi<any>('resolve-share-token', {
      shareToken: cleanToken,
      rollNumber: rollNumber ? rollNumber.trim() : null,
    })

    if (res?.requiresAuth) {
      return { requiresAuth: true, valid: true }
    }

    if (!res || !res.found) {
      const notFoundErr = new Error(res?.error || 'Task not found.')
      ;(notFoundErr as any).type = 'not_found'
      throw notFoundErr
    }

    return {
      requiresAuth: false,
      data: mapRawTaskDetailsResponse(res),
    }
  },

  /**
   * Submits or resubmits a student's Form task response via `student-api`.
   */
  async submitFormResponse(
    taskId: string,
    rollNumber: string,
    responseText: string,
    formAnswers?: import('../types').StudentFormAnswers | null,
    shareToken?: string | null
  ): Promise<{
    isResubmission: boolean
    submission: {
      id: string
      taskId: string
      rollNumber: string
      submitted: boolean
      submissionDate: string | null
      responseText: string | null
      formAnswers?: import('../types').StudentFormAnswers | null
      formEvaluation?: import('../types').FormEvaluationSummary | null
      respondedAt: string | null
    }
  }> {
    const res = await callStudentApi<any>('submit-form-response', {
      taskId: taskId.trim(),
      rollNumber: rollNumber.trim(),
      responseText,
      ...(formAnswers ? { formAnswers } : {}),
      ...(shareToken ? { shareToken: shareToken.trim() } : {}),
    })
    return {
      isResubmission: Boolean(res.isResubmission),
      submission: res.submission,
    }
  },

  /**
   * Deletes a student's previously submitted Form task response via `student-api`
   * and reverts their status back to Pending.
   */
  async deleteFormResponse(
    taskId: string,
    rollNumber: string
  ): Promise<{
    deleted: boolean
    taskId: string
    rollNumber: string
  }> {
    const res = await callStudentApi<any>('delete-form-response', {
      taskId: taskId.trim(),
      rollNumber: rollNumber.trim(),
    })
    return {
      deleted: Boolean(res.deleted),
      taskId: String(res.taskId || taskId.trim()),
      rollNumber: String(res.rollNumber || rollNumber.trim()),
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
