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
import { taskService, mapRowToTask } from './taskService'
import { departmentClassService } from './departmentClassService'
import { departmentStudentService } from './departmentStudentService'

const STUDENT_SESSION_KEY = 'seer_student_session'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const FULL_MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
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
 * Formats a date string (YYYY-MM-DD or ISO timestamp) to full month format: "DD MMMM YYYY" (e.g. "18 October 2026")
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

  // Full timestamp or time specified
  if (dueDate.includes('T') || dueDate.includes(':')) {
    const dueTime = new Date(dueDate).getTime()
    if (!isNaN(dueTime)) {
      return now.getTime() > dueTime
    }
  }

  // Date-only string YYYY-MM-DD: Due until end of that day (23:59:59.999 local)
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
 * Returns null if dueDate is invalid or null.
 * Negative number if past due.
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

    let res: any = null

    // Try RPC first
    try {
      const { data, error } = await supabase.rpc('get_student_dashboard_data' as any, {
        p_roll_number: cleanRoll,
      } as any)

      if (!error && data && data.found) {
        res = data
      }
    } catch {
      // Fall through to direct database queries
    }

    // Direct Database Query fallback (Single source of truth)
    if (!res) {
      const cleanRollUpper = cleanRoll.toUpperCase()
      const { data: crList, error: crError } = await supabase
        .from('cr_profiles')
        .select('*, departments(id, name)')

      if (crError) {
        console.error('Error querying cr_profiles for student matching:', crError)
        throw new Error('Unable to connect to academic database. Please try again.')
      }

      const matchedCr = (crList || []).find((cr: any) => {
        // 1. Regular match
        if (cr.dept_code && cleanRollUpper.startsWith(cr.dept_code.toUpperCase())) {
          const suffix = parseInt(cleanRollUpper.slice(cr.dept_code.length), 10)
          const start = parseInt(cr.starting_roll_no, 10)
          const end = parseInt(cr.ending_roll_no, 10)
          if (!isNaN(suffix) && !isNaN(start) && !isNaN(end) && suffix >= start && suffix <= end) {
            return true
          }
        }
        // 2. Lateral match
        if (cr.le_dept_code && cleanRollUpper.startsWith(cr.le_dept_code.toUpperCase())) {
          const suffix = parseInt(cleanRollUpper.slice(cr.le_dept_code.length), 10)
          const start = parseInt(cr.le_starting_roll_no, 10)
          const end = parseInt(cr.le_ending_roll_no, 10)
          if (!isNaN(suffix) && !isNaN(start) && !isNaN(end) && suffix >= start && suffix <= end) {
            return true
          }
        }
        // 3. Numeric match
        if (/^\d+$'/.test(cleanRoll) || /^\d+$/.test(cleanRoll)) {
          const num = parseInt(cleanRoll, 10)
          const start = parseInt(cr.starting_roll_no, 10)
          const end = parseInt(cr.ending_roll_no, 10)
          if (!isNaN(num) && !isNaN(start) && !isNaN(end) && num >= start && num <= end) {
            return true
          }
        }
        return false
      })

      if (!matchedCr) {
        throw new Error('Student not found. Please check your roll number and try again.')
      }

      const departmentId = matchedCr.department_id
      const crId = matchedCr.id

      // Resolve student's class ID
      let studentClassId: string | null = matchedCr.section_id || null
      if (departmentId && matchedCr.class_name) {
        try {
          const cls = await departmentClassService.getClassByName(departmentId, matchedCr.class_name)
          if (cls) {
            studentClassId = cls.id
          }
        } catch {
          // ignore
        }
      }
      if (!studentClassId && departmentId) {
        try {
          const allDeptStudents = await departmentStudentService.getStudentsByDepartment(departmentId)
          const found = allDeptStudents.find((s) => s.rollNumber.toUpperCase() === cleanRollUpper)
          if (found?.classId) {
            studentClassId = found.classId
          }
        } catch {
          // ignore
        }
      }

      const [subjectsRes, subsRes] = await Promise.all([
        departmentId
          ? supabase.from('subjects').select('*').eq('department_id', departmentId).order('name', { ascending: true })
          : Promise.resolve({ data: [], error: null }),
        supabase.from('task_submissions').select('*').eq('roll_number', cleanRollUpper),
      ])

      const rawSubjects = (subjectsRes.data || []).map((s: any) => ({
        id: s.id,
        departmentId: s.department_id,
        name: s.name,
        code: s.code || null,
      }))
      const subjectIds = rawSubjects.map((s: any) => s.id)

      // Fetch tasks for this student's subjects and CR, scoped strictly to their class
      const loadedTasks = await taskService.getTasksForSubjects(subjectIds, crId, studentClassId)

      const rawTasks = loadedTasks.map((t) => ({
        id: t.id,
        crId: t.crId,
        name: t.name,
        description: t.description,
        dueDate: t.dueDate,
        assignedTo: t.assignedTo,
        subjectId: t.subjectId,
        subjectName: t.subjectName,
        classId: t.classId,
        classIds: t.classIds,
      }))

      // Merge database submissions and local shared store submissions
      const dbSubs = (subsRes.data || []).map((sub: any) => ({
        id: sub.id,
        taskId: sub.task_id,
        rollNumber: sub.roll_number,
        submitted: sub.submitted,
        submissionDate: sub.submission_date,
        status: sub.status,
      }))
      const subTaskIds = new Set(dbSubs.map((s: any) => s.taskId))
      const allSubmissions = await taskService.getAllSubmissionsForTasks(rawTasks.map((t) => t.id))
      const matchingLocalSubs = allSubmissions
        .filter((s) => String(s.rollNumber).toUpperCase() === cleanRollUpper && !subTaskIds.has(s.taskId))
        .map((s) => ({
          id: s.id,
          taskId: s.taskId,
          rollNumber: s.rollNumber,
          submitted: s.submitted,
          submissionDate: s.submissionDate,
          status: s.status,
        }))

      const rawSubmissions = [...dbSubs, ...matchingLocalSubs]

      res = {
        found: true,
        student: {
          rollNumber: cleanRollUpper,
          name: `Student ${cleanRollUpper}`,
          departmentId,
          departmentName: matchedCr.departments?.name || '',
          sectionId: matchedCr.section_id || null,
          sectionName: matchedCr.class_name || matchedCr.name || '',
          className: matchedCr.class_name || matchedCr.name || '',
          semester: null,
          batch: null,
          academicYear: null,
        },
        subjects: rawSubjects,
        tasks: rawTasks,
        submissions: rawSubmissions,
      }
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

    // Process Other (General) tasks created by the CR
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
      other,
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

  /**
   * Fetches isolated data and class statistics for a dedicated individual task dashboard.
   */
  async getTaskDashboardData(taskId: string, rollNumber?: string | null): Promise<TaskDashboardData> {
    const cleanTaskId = taskId.trim()
    if (!cleanTaskId) {
      throw new Error('Task ID is required.')
    }

    let res: any = null

    try {
      const { data, error } = await supabase.rpc('get_student_task_details' as any, {
        p_task_id: cleanTaskId,
        p_roll_number: rollNumber ? rollNumber.trim() : null,
      } as any)

      if (!error && data) {
        res = data
      }
    } catch {
      // Fall through to direct query
    }

    if (!res) {
      const { data: task, error: taskErr } = await supabase
        .from('tasks')
        .select('*, subjects(name, code)')
        .eq('id', cleanTaskId)
        .maybeSingle()

      if (taskErr) {
        console.error('[TaskDetails] Failed to fetch task from database', taskErr)
        const dbErr = new Error('Unable to connect to academic database. Please try again.')
        ;(dbErr as any).type = 'database_error'
        throw dbErr
      }

      let taskObj = task ? mapRowToTask(task) : await taskService.getTaskById(cleanTaskId)

      if (!taskObj) {
        const notFoundErr = new Error('Task not found.')
        ;(notFoundErr as any).type = 'not_found'
        throw notFoundErr
      }

      const { data: cr } = await supabase
        .from('cr_profiles')
        .select('*')
        .eq('id', taskObj.crId)
        .maybeSingle()

      const { data: submissions = [] } = await supabase
        .from('task_submissions')
        .select('*')
        .eq('task_id', cleanTaskId)

      const cleanRoll = rollNumber ? rollNumber.trim().toUpperCase() : null
      const studentSub = cleanRoll
        ? (submissions || []).find((s: any) => s.roll_number?.toUpperCase() === cleanRoll)
        : null

      // Compute class size
      let classSize = 0
      if (cr) {
        if (cr.starting_roll_no && cr.ending_roll_no) {
          const start = parseInt(String(cr.starting_roll_no), 10)
          const end = parseInt(String(cr.ending_roll_no), 10)
          if (!isNaN(start) && !isNaN(end) && end >= start) {
            classSize += end - start + 1
          }
        }
        if (cr.le_starting_roll_no && cr.le_ending_roll_no) {
          const leStart = parseInt(String(cr.le_starting_roll_no), 10)
          const leEnd = parseInt(String(cr.le_ending_roll_no), 10)
          if (!isNaN(leStart) && !isNaN(leEnd) && leEnd >= leStart) {
            classSize += leEnd - leStart + 1
          }
        }
      }

      const submittedCount = (submissions || []).filter((s: any) => s.submitted).length

      res = {
        found: true,
        task: {
          id: taskObj.id,
          crId: taskObj.crId,
          name: taskObj.name,
          description: taskObj.description,
          dueDate: taskObj.dueDate,
          assignedTo: taskObj.assignedTo,
          subjectId: taskObj.subjectId,
          subjectName: taskObj.subjectName || (task as any)?.subjects?.name || null,
          subjectCode: (task as any)?.subjects?.code || null,
          className: cr?.class_name || null,
          createdAt: taskObj.createdAt,
          updatedAt: taskObj.updatedAt,
        },
        studentStatus: {
          isSubmitted: !!studentSub?.submitted,
          submissionDate: studentSub?.submission_date || null,
        },
        stats: {
          totalStudents: classSize,
          submittedCount,
          pendingCount: Math.max(0, classSize - submittedCount),
        },
      }
    }

    if (!res || !res.found) {
      const notFoundErr = new Error(res?.error || 'Task not found.')
      ;(notFoundErr as any).type = 'not_found'
      throw notFoundErr
    }

    const rawTask = res.task
    const rawStudentStatus = res.studentStatus
    const rawStats = res.stats

    const isSubmitted = !!rawStudentStatus?.isSubmitted
    const isOverdue = !isSubmitted && isAssignmentOverdue(rawTask.dueDate)

    // Priority: Submitted (Green) > Overdue (Red) > Pending (Grey)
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
        createdAt: rawTask.createdAt,
        updatedAt: rawTask.updatedAt,
      },
      studentStatus: {
        isSubmitted,
        submissionDate: rawStudentStatus?.submissionDate || null,
        status,
      },
      stats: {
        totalStudents: Number(rawStats?.totalStudents) || 0,
        submittedCount: Number(rawStats?.submittedCount) || 0,
        pendingCount: Number(rawStats?.pendingCount) || 0,
      },
    }
  },
}
