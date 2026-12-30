import type { Task, TaskSubmission, CreateTaskInput } from '../types'
import type { Database } from '../types/database'
import { getCurrentDateFormatted } from '../utils/date'
import { formatRollNumber, parseRollNumberToDb } from '../utils/rollNumber'
import { getSubmitTo } from '../utils/submitTo'
import { taskApiService } from './api/taskApiService'

type TaskSubmissionRow = Database['public']['Tables']['task_submissions']['Row']

const TASK_CLASS_STORE_KEY = 'seer_task_class_associations'

interface TaskClassAssociation {
  classId?: string | null
  classIds?: string[]
}

function getTaskClassStore(): Record<string, TaskClassAssociation> {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(TASK_CLASS_STORE_KEY) : null
    return raw ? JSON.parse(raw) : {}
  } catch {
    return {}
  }
}

function saveTaskClassStore(store: Record<string, TaskClassAssociation>): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(TASK_CLASS_STORE_KEY, JSON.stringify(store))
    }
  } catch (err) {
    console.warn('Failed to save task class store:', err)
  }
}

export function recordTaskClassAssociation(
  taskId: string,
  classId?: string | null,
  classIds?: string[]
): void {
  if (!taskId) return
  const normalizedClassIds = classIds && classIds.length > 0 ? classIds : classId ? [classId] : []
  const store = getTaskClassStore()
  store[taskId] = {
    classId: classId || (normalizedClassIds.length > 0 ? normalizedClassIds[0] : null),
    classIds: normalizedClassIds,
  }
  saveTaskClassStore(store)
}

export function mapRowToTask(row: any): Task {
  const store = getTaskClassStore()
  const assoc = store[row.id]
  const classId =
    row.class_id ||
    (Array.isArray(row.class_ids) && row.class_ids.length > 0 ? row.class_ids[0] : null) ||
    assoc?.classId ||
    null
  const classIds =
    (Array.isArray(row.class_ids) && row.class_ids.length > 0 ? row.class_ids : null) ||
    assoc?.classIds ||
    (classId ? [classId] : [])

  return {
    id: row.id,
    crId: row.cr_id,
    name: row.name,
    description: row.description,
    dueDate: row.due_date,
    assignedTo: getSubmitTo(row.assigned_to),
    subjectId: row.subject_id || null,
    subjectName: row.subjects?.name || null,
    departmentId: row.department_id || null,
    yearId: row.year_id || null,
    createdByRole: row.created_by_role || 'cr',
    createdByAdminId: row.created_by_admin_id || null,
    classId,
    classIds,
    taskGroupId: row.task_group_id || null,
    responseType: row.response_type === 'form' ? 'form' : 'grid',
    formInstructions: row.form_instructions ?? null,
    formSchema: Array.isArray(row.form_schema) ? row.form_schema : null,
    integrationType: row.integration_type,
    integrationUrl: row.integration_url,
    externalSheetId: row.external_sheet_id,
    externalFormId: row.external_form_id,
    lastSyncedAt: row.last_synced_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

export function doesTaskMatchClass(
  task: Task,
  classId?: string | null,
  classAliases?: string[]
): boolean {
  if (!classId && (!classAliases || classAliases.length === 0)) return true
  const hasNoClass = !task.classId && (!task.classIds || task.classIds.length === 0)
  if (hasNoClass) return true

  const targets = [classId, ...(classAliases || [])]
    .filter(Boolean)
    .map((c) => String(c).trim().toLowerCase())

  if (targets.length === 0) return true
  if (task.classId && targets.includes(String(task.classId).trim().toLowerCase())) return true
  if (
    task.classIds &&
    task.classIds.some((cid) => targets.includes(String(cid).trim().toLowerCase()))
  ) {
    return true
  }
  return false
}

export function mapRowToSubmission(row: TaskSubmissionRow & Record<string, any>): TaskSubmission {
  return {
    id: row.id,
    taskId: row.task_id,
    rollNumber: formatRollNumber(row.roll_number),
    classId: row.class_id ?? '',
    status: row.status,
    submitted: row.submitted,
    submissionDate: row.submission_date,
    responseText: row.response_text ?? null,
    formAnswers: row.form_answers ?? null,
    formEvaluation: row.form_evaluation ?? null,
    respondedAt: row.responded_at ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

export const taskService = {
  async getTaskById(taskId: string): Promise<Task | null> {
    if (!taskId) return null
    const task = await taskApiService.getTaskById(taskId)
    if (!task) return null
    return { ...task, assignedTo: getSubmitTo(task.assignedTo) }
  },

  async getTasks(crId?: string): Promise<Task[]> {
    const tasks = await taskApiService.getTasks(crId)
    return tasks.map((t) => ({ ...t, assignedTo: getSubmitTo(t.assignedTo) }))
  },

  async getTasksBySubject(
    subjectId: string,
    classId?: string | null,
    classAliases?: string[]
  ): Promise<Task[]> {
    if (!subjectId) return []
    const tasks = await taskApiService.getTasksBySubject(subjectId, classId, classAliases)
    return tasks.map((t) => ({ ...t, assignedTo: getSubmitTo(t.assignedTo) }))
  },

  async getTasksForSubjects(
    subjectIds: string[],
    crId?: string,
    classId?: string | null,
    classAliases?: string[]
  ): Promise<Task[]> {
    const tasks = await taskApiService.getTasksForSubjects(subjectIds, crId, classId, classAliases)
    return tasks.map((t) => ({ ...t, assignedTo: getSubmitTo(t.assignedTo) }))
  },

  async createTask(input: CreateTaskInput, crId: string): Promise<Task> {
    const created = await taskApiService.createTask(input, crId)
    recordTaskClassAssociation(created.id, created.classId, created.classIds)
    return { ...created, assignedTo: getSubmitTo(created.assignedTo) }
  },

  async getTaskClassAssignments(taskId: string): Promise<
    Array<{
      classId: string
      className: string
      taskId: string
      studentCount: number
      submittedCount: number
    }>
  > {
    return taskApiService.getTaskClassAssignments(taskId)
  },

  async deleteTask(
    taskId: string,
    classIds?: string[]
  ): Promise<{
    deletedTaskIds: string[]
    updatedTaskIds: string[]
    deletedClassIds: string[]
  }> {
    const res = await taskApiService.deleteTask(taskId, classIds)
    const classStore = getTaskClassStore()
    let storeChanged = false
    for (const delId of res.deletedTaskIds) {
      if (classStore[delId]) {
        delete classStore[delId]
        storeChanged = true
      }
    }
    if (res.deletedTaskIds.length === 0 && !classIds && classStore[taskId]) {
      delete classStore[taskId]
      storeChanged = true
    }
    if (storeChanged) {
      saveTaskClassStore(classStore)
    }
    return res
  },

  async getTaskSubmissions(taskId: string): Promise<TaskSubmission[]> {
    const subs = await taskApiService.getTaskSubmissions(taskId)
    return subs.map((s) => ({ ...s, rollNumber: formatRollNumber(s.rollNumber) }))
  },

  async getAllSubmissionsForCR(crId?: string): Promise<TaskSubmission[]> {
    const subs = await taskApiService.getAllSubmissionsForCR(crId)
    return subs.map((s) => ({ ...s, rollNumber: formatRollNumber(s.rollNumber) }))
  },

  async getAllSubmissionsForTasks(taskIds: string[]): Promise<TaskSubmission[]> {
    if (!taskIds || taskIds.length === 0) return []
    const subs = await taskApiService.getAllSubmissionsForTasks(taskIds)
    return subs.map((s) => ({ ...s, rollNumber: formatRollNumber(s.rollNumber) }))
  },

  async updateTask(
    taskId: string,
    updates: {
      name?: string
      description?: string | null
      dueDate?: string | null
      assignedTo?: string | null
      responseType?: 'grid' | 'form'
      formInstructions?: string | null
      formQuestions?: import('../types').FormQuestion[] | null
    }
  ): Promise<Task> {
    const updated = await taskApiService.updateTask(taskId, updates)
    return { ...updated, assignedTo: getSubmitTo(updated.assignedTo) }
  },

  async recordSubmission(
    taskId: string,
    rollNumber: number | string,
    submissionDate?: string
  ): Promise<{ submitted: boolean; submissionDate: string; alreadySubmitted?: boolean }> {
    const dbRollNumber = parseRollNumberToDb(rollNumber)
    const dateToUse =
      submissionDate && /^\d{4}-\d{2}-\d{2}$/.test(submissionDate)
        ? submissionDate
        : submissionDate || getCurrentDateFormatted()

    return taskApiService.recordSubmission(taskId, dbRollNumber, dateToUse)
  },

  async unmarkSubmission(
    taskId: string,
    rollNumber: number | string
  ): Promise<{ submitted: boolean; submissionDate: null }> {
    const dbRollNumber = parseRollNumberToDb(rollNumber)
    return taskApiService.unmarkSubmission(taskId, dbRollNumber)
  },

  async toggleTaskSubmission(
    taskId: string,
    rollNumber: number | string,
    currentSubmitted: boolean
  ): Promise<{ submitted: boolean; submissionDate: string | null }> {
    if (currentSubmitted) {
      return this.unmarkSubmission(taskId, rollNumber)
    } else {
      return this.recordSubmission(taskId, rollNumber)
    }
  },

  async updateSubmissionDate(
    taskId: string,
    rollNumber: number | string,
    submissionDate: string | null
  ): Promise<{ submitted: boolean; submissionDate: string | null }> {
    const dbRollNumber = parseRollNumberToDb(rollNumber)
    return taskApiService.updateSubmissionDate(taskId, dbRollNumber, submissionDate)
  },
}
