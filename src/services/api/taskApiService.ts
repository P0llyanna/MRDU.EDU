import { invokeEdgeApi } from './edgeClient'
import type {
  AdminTaskListItem,
  AdminTaskReportData,
  CreateTaskInput,
  FormQuestion,
  Task,
  TaskSubmission,
} from '../../types'

export const taskApiService = {
  async getAdminTasks(filters?: { departmentId?: string; yearId?: string }): Promise<AdminTaskListItem[]> {
    const res = await invokeEdgeApi<{ success: boolean; data: AdminTaskListItem[] }>(
      'task-api',
      'get-admin-tasks',
      filters || {}
    )
    return res.data || []
  },

  async getAdminTaskReport(taskId: string): Promise<AdminTaskReportData> {
    const res = await invokeEdgeApi<{ success: boolean; data: AdminTaskReportData }>(
      'task-api',
      'get-admin-task-report',
      { taskId }
    )
    return res.data
  },

  async getFacultySharedTasks(): Promise<AdminTaskListItem[]> {
    const res = await invokeEdgeApi<{ success: boolean; data: AdminTaskListItem[] }>(
      'task-api',
      'get-faculty-shared-tasks',
      {}
    )
    return res.data || []
  },

  async getTaskFacultyAccess(taskId: string): Promise<string[]> {
    const res = await invokeEdgeApi<{ success: boolean; data: { taskId: string; facultyIds: string[] } }>(
      'task-api',
      'get-task-faculty-access',
      { taskId }
    )
    return res.data?.facultyIds || []
  },

  async setTaskFacultyAccess(taskId: string, facultyIds: string[]): Promise<string[]> {
    const res = await invokeEdgeApi<{ success: boolean; data: { taskId: string; facultyIds: string[] } }>(
      'task-api',
      'set-task-faculty-access',
      { taskId, facultyIds }
    )
    return res.data?.facultyIds || []
  },

  async getOrCreateShareLink(taskId: string): Promise<{
    taskId: string
    shareToken: string | null
    revoked: boolean
  }> {
    const res = await invokeEdgeApi<{
      success: boolean
      data: { taskId: string; shareToken: string | null; revoked: boolean }
    }>('task-api', 'get-or-create-share-link', { taskId })
    return res.data
  },

  async regenerateShareLink(taskId: string): Promise<{
    taskId: string
    shareToken: string | null
    revoked: boolean
  }> {
    const res = await invokeEdgeApi<{
      success: boolean
      data: { taskId: string; shareToken: string | null; revoked: boolean }
    }>('task-api', 'regenerate-share-link', { taskId })
    return res.data
  },

  async revokeShareLink(taskId: string): Promise<{
    taskId: string
    shareToken: string | null
    revoked: boolean
  }> {
    const res = await invokeEdgeApi<{
      success: boolean
      data: { taskId: string; shareToken: string | null; revoked: boolean }
    }>('task-api', 'revoke-share-link', { taskId })
    return res.data
  },

  async getTaskById(taskId: string): Promise<Task | null> {
    const res = await invokeEdgeApi<{ success: boolean; data: Task | null }>('task-api', 'get-task-by-id', { taskId })
    return res.data ?? null
  },

  async getTasks(crId?: string): Promise<Task[]> {
    const res = await invokeEdgeApi<{ success: boolean; data: Task[] }>('task-api', 'get-tasks', { crId })
    return res.data || []
  },

  async getTasksBySubject(
    subjectId: string,
    classId?: string | null,
    classAliases?: string[]
  ): Promise<Task[]> {
    const res = await invokeEdgeApi<{ success: boolean; data: Task[] }>('task-api', 'get-tasks-by-subject', {
      subjectId,
      classId,
      classAliases,
    })
    return res.data || []
  },

  async getTasksForSubjects(
    subjectIds: string[],
    crId?: string,
    classId?: string | null,
    classAliases?: string[]
  ): Promise<Task[]> {
    const res = await invokeEdgeApi<{ success: boolean; data: Task[] }>('task-api', 'get-tasks-for-subjects', {
      subjectIds,
      crId,
      classId,
      classAliases,
    })
    return res.data || []
  },

  async createTask(input: CreateTaskInput, crId: string): Promise<Task> {
    const res = await invokeEdgeApi<{ success: boolean; data: Task }>('task-api', 'create-task', {
      input,
      crId,
    })
    return res.data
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
      formQuestions?: FormQuestion[] | null
    }
  ): Promise<Task> {
    const res = await invokeEdgeApi<{ success: boolean; data: Task }>('task-api', 'update-task', {
      taskId,
      updates,
    })
    return res.data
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
    const res = await invokeEdgeApi<{
      success: boolean
      data: Array<{
        classId: string
        className: string
        taskId: string
        studentCount: number
        submittedCount: number
      }>
    }>('task-api', 'get-task-class-assignments', { taskId })
    return res.data || []
  },

  async deleteTask(
    taskId: string,
    classIds?: string[]
  ): Promise<{
    deletedTaskIds: string[]
    updatedTaskIds: string[]
    deletedClassIds: string[]
  }> {
    const res = await invokeEdgeApi<{
      success: boolean
      deletedTaskIds?: string[]
      updatedTaskIds?: string[]
      deletedClassIds?: string[]
    }>('task-api', 'delete-task', classIds ? { taskId, classIds } : { taskId })
    return {
      deletedTaskIds: res.deletedTaskIds || [],
      updatedTaskIds: res.updatedTaskIds || [],
      deletedClassIds: res.deletedClassIds || [],
    }
  },

  async getTaskSubmissions(taskId: string): Promise<TaskSubmission[]> {
    const res = await invokeEdgeApi<{ success: boolean; data: TaskSubmission[] }>('task-api', 'get-task-submissions', {
      taskId,
    })
    return res.data || []
  },

  async getAllSubmissionsForCR(crId?: string): Promise<TaskSubmission[]> {
    const res = await invokeEdgeApi<{ success: boolean; data: TaskSubmission[] }>(
      'task-api',
      'get-all-submissions-for-cr',
      { crId }
    )
    return res.data || []
  },

  async getAllSubmissionsForTasks(taskIds: string[]): Promise<TaskSubmission[]> {
    const res = await invokeEdgeApi<{ success: boolean; data: TaskSubmission[] }>(
      'task-api',
      'get-all-submissions-for-tasks',
      { taskIds }
    )
    return res.data || []
  },

  async recordSubmission(
    taskId: string,
    rollNumber: string,
    submissionDate: string
  ): Promise<{ submitted: boolean; submissionDate: string; alreadySubmitted?: boolean }> {
    const res = await invokeEdgeApi<{
      success: boolean
      submitted: boolean
      submissionDate: string
      alreadySubmitted?: boolean
    }>('task-api', 'record-submission', {
      taskId,
      rollNumber,
      submissionDate,
    })
    return {
      submitted: res.submitted,
      submissionDate: res.submissionDate,
      alreadySubmitted: res.alreadySubmitted,
    }
  },

  async unmarkSubmission(
    taskId: string,
    rollNumber: string
  ): Promise<{ submitted: boolean; submissionDate: null }> {
    await invokeEdgeApi('task-api', 'unmark-submission', {
      taskId,
      rollNumber,
    })
    return { submitted: false, submissionDate: null }
  },

  async updateSubmissionDate(
    taskId: string,
    rollNumber: string,
    submissionDate: string | null
  ): Promise<{ submitted: boolean; submissionDate: string | null }> {
    const res = await invokeEdgeApi<{
      success: boolean
      submitted: boolean
      submissionDate: string | null
    }>('task-api', 'update-submission-date', {
      taskId,
      rollNumber,
      submissionDate,
    })
    return {
      submitted: res.submitted,
      submissionDate: res.submissionDate,
    }
  },
}
