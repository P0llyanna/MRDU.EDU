import { supabase } from './supabase'
import type { Task, TaskSubmission, CreateTaskInput } from '../types'
import type { Database } from '../types/database'
import { getCurrentDateFormatted } from '../utils/date'
import { formatRollNumber, parseRollNumberToDb } from '../utils/rollNumber'
import { getSubmitTo } from '../utils/submitTo'

type TaskSubmissionRow = Database['public']['Tables']['task_submissions']['Row']

export function mapRowToTask(row: any): Task {
  return {
    id: row.id,
    crId: row.cr_id,
    name: row.name,
    description: row.description,
    dueDate: row.due_date,
    assignedTo: getSubmitTo(row.assigned_to),
    subjectId: row.subject_id || null,
    subjectName: row.subjects?.name || null,
    integrationType: row.integration_type,
    integrationUrl: row.integration_url,
    externalSheetId: row.external_sheet_id,
    externalFormId: row.external_form_id,
    lastSyncedAt: row.last_synced_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

export function mapRowToSubmission(row: TaskSubmissionRow): TaskSubmission {
  return {
    id: row.id,
    taskId: row.task_id,
    rollNumber: formatRollNumber(row.roll_number),
    status: row.status,
    submitted: row.submitted,
    submissionDate: row.submission_date,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

export const taskService = {
  /**
   * Fetches all tasks created by the current CR, ordered chronologically.
   */
  async getTasks(crId?: string): Promise<Task[]> {
    let query = supabase
      .from('tasks')
      .select('*, subjects(name)')
      .order('created_at', { ascending: false })

    if (crId) {
      query = query.eq('cr_id', crId)
    }

    const { data, error } = await query

    if (error) {
      console.error('Error fetching tasks:', error)
      throw new Error(`Failed to load tasks: ${error.message}`)
    }

    return (data || []).map(mapRowToTask)
  },

  /**
   * Creates a new task associated with the current CR.
   */
  async createTask(input: CreateTaskInput, crId: string): Promise<Task> {
    if (!input.name.trim()) {
      throw new Error('Task name is required.')
    }

    const submitToClean = input.assignedTo?.trim()
    const dbSubmitTo = submitToClean && submitToClean.toLowerCase() !== 'class cr' ? submitToClean : null

    const { data, error } = await supabase
      .from('tasks')
      .insert({
        cr_id: crId,
        name: input.name.trim(),
        description: input.description && input.description.trim() ? input.description : null,
        due_date: input.dueDate || null,
        subject_id: input.subjectId || null,
        assigned_to: dbSubmitTo,
      })
      .select('*, subjects(name)')
      .single()

    if (error || !data) {
      console.error('Error creating task:', error)
      throw new Error(`Failed to create task: ${error?.message || 'Database error'}`)
    }

    return mapRowToTask(data)
  },

  /**
   * Deletes a task by ID. Cascades to task_submissions.
   */
  async deleteTask(taskId: string): Promise<void> {
    const { error } = await supabase.from('tasks').delete().eq('id', taskId)
    if (error) {
      console.error('Error deleting task:', error)
      throw new Error(`Failed to delete task: ${error.message}`)
    }
  },

  /**
   * Fetches all submission records for a specific task.
   */
  async getTaskSubmissions(taskId: string): Promise<TaskSubmission[]> {
    const { data, error } = await supabase
      .from('task_submissions')
      .select('*')
      .eq('task_id', taskId)

    if (error) {
      console.error('Error fetching task submissions:', error)
      throw new Error(`Failed to load task submissions: ${error.message}`)
    }

    return (data || []).map(mapRowToSubmission)
  },

  /**
   * Fetches all submissions across all tasks owned by the current CR.
   * Useful for batch-calculating overview statistics.
   */
  async getAllSubmissionsForCR(): Promise<TaskSubmission[]> {
    const { data, error } = await supabase
      .from('task_submissions')
      .select('*')

    if (error) {
      console.error('Error fetching all submissions:', error)
      throw new Error(`Failed to load overview data: ${error.message}`)
    }

    return (data || []).map(mapRowToSubmission)
  },

  /**
   * Updates an existing task's mutable fields: name, description, due date, assigned to.
   */
  async updateTask(
    taskId: string,
    updates: {
      name?: string
      description?: string | null
      dueDate?: string | null
      assignedTo?: string | null
    }
  ): Promise<Task> {
    const payload: Partial<Database['public']['Tables']['tasks']['Update']> = {
      updated_at: new Date().toISOString(),
    }
    if (updates.name !== undefined) {
      if (!updates.name.trim()) throw new Error('Task name cannot be empty.')
      payload.name = updates.name.trim()
    }
    if (updates.description !== undefined) {
      payload.description =
        updates.description && updates.description.trim() ? updates.description : null
    }
    if (updates.dueDate !== undefined) {
      payload.due_date = updates.dueDate || null
    }
    if (updates.assignedTo !== undefined) {
      const submitToClean = updates.assignedTo?.trim()
      payload.assigned_to =
        submitToClean && submitToClean.toLowerCase() !== 'class cr' ? submitToClean : null
    }

    const { data, error } = await supabase
      .from('tasks')
      .update(payload)
      .eq('id', taskId)
      .select('*, subjects(name)')
      .single()

    if (error || !data) {
      console.error('Error updating task:', error)
      throw new Error(`Failed to update task: ${error?.message || 'Database error'}`)
    }

    return mapRowToTask(data)
  },

  /**
   * Records a student's submission for a task with the specified or today's date.
   * If a submission already exists, leaves it unchanged (does not overwrite).
   */
  async recordSubmission(
    taskId: string,
    rollNumber: number | string,
    submissionDate?: string
  ): Promise<{ submitted: boolean; submissionDate: string; alreadySubmitted?: boolean }> {
    const dbRollNumber = parseRollNumberToDb(rollNumber)
    const dateToUse = submissionDate && /^\d{4}-\d{2}-\d{2}$/.test(submissionDate)
      ? submissionDate
      : (submissionDate || getCurrentDateFormatted())

    // 1. Try atomic PostgreSQL RPC with row-level locking & conflict handling
    try {
      const { data, error } = await supabase.rpc('record_task_submission', {
        p_task_id: taskId,
        p_roll_number: dbRollNumber,
        p_submission_date: dateToUse,
      })

      if (!error && data) {
        const res = typeof data === 'string' ? JSON.parse(data) : data
        return {
          submitted: res.submitted ?? true,
          submissionDate: res.submissionDate || dateToUse,
          alreadySubmitted: res.alreadySubmitted ?? false,
        }
      }
    } catch {
      // Fall through to direct atomic upsert
    }

    // 2. Direct atomic upsert fallback
    const { data: existing } = await supabase
      .from('task_submissions')
      .select('submission_date, submitted')
      .eq('task_id', taskId)
      .eq('roll_number', dbRollNumber)
      .maybeSingle()

    if (existing?.submitted) {
      // Leave existing submission date unchanged
      return {
        submitted: true,
        submissionDate: existing.submission_date || dateToUse,
        alreadySubmitted: true,
      }
    }

    const { error } = await supabase
      .from('task_submissions')
      .upsert(
        {
          task_id: taskId,
          roll_number: dbRollNumber,
          status: 'completed',
          submitted: true,
          submission_date: dateToUse,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'task_id,roll_number' }
      )

    if (error) {
      console.error('Error recording task submission:', error)
      throw new Error(`Failed to record submission: ${error.message}`)
    }

    return { submitted: true, submissionDate: dateToUse, alreadySubmitted: false }
  },

  /**
   * Unmarks a submission for a task.
   */
  async unmarkSubmission(
    taskId: string,
    rollNumber: number | string
  ): Promise<{ submitted: boolean; submissionDate: null }> {
    const dbRollNumber = parseRollNumberToDb(rollNumber)
    const { error } = await supabase
      .from('task_submissions')
      .delete()
      .eq('task_id', taskId)
      .eq('roll_number', dbRollNumber)

    if (error) {
      console.error('Error removing task submission:', error)
      throw new Error(`Failed to unmark submission: ${error.message}`)
    }

    return { submitted: false, submissionDate: null }
  },

  /**
   * Toggles the submission status of a student for a specific task.
   * If already submitted -> removes the submission record.
   * If not submitted -> upserts status='completed', submitted=true with current date.
   */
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

  /**
   * Updates or sets an exact submission date for a student on a specific task.
   * If submissionDate is null or empty string, removes the submission (unmarks).
   * Otherwise, upserts status='completed', submitted=true with the specified date.
   */
  async updateSubmissionDate(
    taskId: string,
    rollNumber: number | string,
    submissionDate: string | null
  ): Promise<{ submitted: boolean; submissionDate: string | null }> {
    const dbRollNumber = parseRollNumberToDb(rollNumber)

    if (!submissionDate || submissionDate.trim() === '' || submissionDate === '—') {
      const { error } = await supabase
        .from('task_submissions')
        .delete()
        .eq('task_id', taskId)
        .eq('roll_number', dbRollNumber)

      if (error) {
        console.error('Error removing task submission:', error)
        throw new Error(`Failed to remove submission: ${error.message}`)
      }

      return { submitted: false, submissionDate: null }
    }

    let dateToUse = submissionDate.trim()
    const ddmmyyyyMatch = dateToUse.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/)
    if (ddmmyyyyMatch) {
      const day = ddmmyyyyMatch[1].padStart(2, '0')
      const month = ddmmyyyyMatch[2].padStart(2, '0')
      const year = ddmmyyyyMatch[3]
      dateToUse = `${year}-${month}-${day}`
    }

    const { error } = await supabase
      .from('task_submissions')
      .upsert(
        {
          task_id: taskId,
          roll_number: dbRollNumber,
          status: 'completed',
          submitted: true,
          submission_date: dateToUse,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'task_id,roll_number' }
      )

    if (error) {
      console.error('Error updating task submission date:', error)
      throw new Error(`Failed to update submission date: ${error.message}`)
    }

    return { submitted: true, submissionDate: dateToUse }
  },
}
