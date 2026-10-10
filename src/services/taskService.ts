import { supabase } from './supabase'
import type { Task, TaskSubmission, CreateTaskInput } from '../types'
import type { Database } from '../types/database'
import { getCurrentDateFormatted } from '../utils/date'
import { formatRollNumber, parseRollNumberToDb } from '../utils/rollNumber'
import { getSubmitTo } from '../utils/submitTo'

type TaskSubmissionRow = Database['public']['Tables']['task_submissions']['Row']

const SHARED_TASKS_STORAGE_KEY = 'seer_shared_tasks_store'
const SHARED_SUBS_STORAGE_KEY = 'seer_shared_task_subs_store'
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
    classId,
    classIds,
    integrationType: row.integration_type,
    integrationUrl: row.integration_url,
    externalSheetId: row.external_sheet_id,
    externalFormId: row.external_form_id,
    lastSyncedAt: row.last_synced_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

export function doesTaskMatchClass(task: Task, classId?: string | null): boolean {
  if (!classId) return true // No class filter specified
  // If task has no class assignment at all, it is a legacy task, keep visible
  const hasNoClass = !task.classId && (!task.classIds || task.classIds.length === 0)
  if (hasNoClass) return true
  // Match by primary classId
  if (task.classId === classId) return true
  // Match by classIds array
  if (task.classIds && task.classIds.includes(classId)) return true
  return false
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

function getLocalSharedTasks(): Task[] {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(SHARED_TASKS_STORAGE_KEY) : null
    return raw ? JSON.parse(raw) : []
  } catch {
    return []
  }
}

function saveLocalSharedTasks(tasks: Task[]) {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(SHARED_TASKS_STORAGE_KEY, JSON.stringify(tasks))
    }
  } catch (err) {
    console.warn('Failed to save shared tasks to local store:', err)
  }
}

function getLocalSharedSubmissions(): TaskSubmission[] {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(SHARED_SUBS_STORAGE_KEY) : null
    return raw ? JSON.parse(raw) : []
  } catch {
    return []
  }
}

function saveLocalSharedSubmissions(subs: TaskSubmission[]) {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(SHARED_SUBS_STORAGE_KEY, JSON.stringify(subs))
    }
  } catch (err) {
    console.warn('Failed to save shared task submissions to local store:', err)
  }
}

export const taskService = {
  /**
   * Fetches a single task by ID from Supabase or local store.
   */
  async getTaskById(taskId: string): Promise<Task | null> {
    if (!taskId) return null
    try {
      const { data, error } = await supabase
        .from('tasks')
        .select('*, subjects(name)')
        .eq('id', taskId)
        .maybeSingle()

      if (!error && data) {
        return mapRowToTask(data)
      }
    } catch {
      // fallback
    }

    const local = getLocalSharedTasks().find((t) => t.id === taskId)
    return local || null
  },

  /**
   * Fetches all tasks created by the current CR, ordered chronologically.
   */
  async getTasks(crId?: string): Promise<Task[]> {
    try {
      let query = supabase
        .from('tasks')
        .select('*, subjects(name)')
        .order('created_at', { ascending: false })

      if (crId) {
        query = query.eq('cr_id', crId)
      }

      const { data, error } = await query

      if (error) {
        console.warn('tasks table is not available or query error:', error.message)
        return []
      }

      return (data || []).map(mapRowToTask)
    } catch {
      return []
    }
  },

  /**
   * Fetches all tasks for a specific subject ID, optionally filtered by classId.
   */
  async getTasksBySubject(subjectId: string, classId?: string | null): Promise<Task[]> {
    if (!subjectId) return []
    let dbTasks: Task[] = []
    try {
      const { data, error } = await supabase
        .from('tasks')
        .select('*, subjects(name)')
        .eq('subject_id', subjectId)
        .order('created_at', { ascending: false })

      if (!error && data) {
        dbTasks = data.map(mapRowToTask)
      } else if (error) {
        console.warn('tasks table query error for subject:', error.message)
      }
    } catch {
      // fallback
    }

    const localTasks = getLocalSharedTasks().filter((t) => t.subjectId === subjectId)
    const combined = [...dbTasks]
    for (const lt of localTasks) {
      if (!combined.some((t) => t.id === lt.id)) {
        combined.push(lt)
      }
    }

    const sorted = combined.sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    )

    if (classId) {
      return sorted.filter((t) => doesTaskMatchClass(t, classId))
    }
    return sorted
  },

  /**
   * Fetches all tasks for a list of subject IDs and/or created by a specific user,
   * optionally filtered to only include tasks assigned to the given classId.
   */
  async getTasksForSubjects(
    subjectIds: string[],
    crId?: string,
    classId?: string | null
  ): Promise<Task[]> {
    let dbTasks: Task[] = []
    try {
      if ((!subjectIds || subjectIds.length === 0) && !crId) {
        const all = await this.getTasks()
        return classId ? all.filter((t) => doesTaskMatchClass(t, classId)) : all
      }

      let query = supabase
        .from('tasks')
        .select('*, subjects(name)')
        .order('created_at', { ascending: false })

      if (subjectIds.length > 0 && crId) {
        query = query.or(`subject_id.in.(${subjectIds.join(',')}),cr_id.eq.${crId}`)
      } else if (subjectIds.length > 0) {
        query = query.in('subject_id', subjectIds)
      } else if (crId) {
        query = query.eq('cr_id', crId)
      }

      const { data, error } = await query
      if (!error && data) {
        dbTasks = data.map(mapRowToTask)
      } else if (error) {
        console.warn('Error fetching tasks for subjects:', error.message)
      }
    } catch {
      // fallback
    }

    const localTasks = getLocalSharedTasks().filter(
      (t) => (t.subjectId && subjectIds.includes(t.subjectId)) || (crId && t.crId === crId)
    )
    const combined = [...dbTasks]
    for (const lt of localTasks) {
      if (!combined.some((t) => t.id === lt.id)) {
        combined.push(lt)
      }
    }

    const sorted = combined.sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    )

    if (classId) {
      return sorted.filter((t) => {
        // If task was created by this specific user/CR, always show
        if (crId && t.crId === crId) return true
        // Otherwise check class matching
        return doesTaskMatchClass(t, classId)
      })
    }
    return sorted
  },

  /**
   * Creates a new task associated with the current CR or Faculty member.
   * Includes duplicate check to prevent duplicate tasks if the save is retried.
   */
  async createTask(input: CreateTaskInput, crId: string): Promise<Task> {
    const cleanName = input.name.trim()
    if (!cleanName) {
      throw new Error('Task name is required.')
    }

    const submitToClean = input.assignedTo?.trim()
    const dbSubmitTo = submitToClean && submitToClean.toLowerCase() !== 'class cr' ? submitToClean : null

    const targetClassId = input.classId || (input.classIds && input.classIds.length > 0 ? input.classIds[0] : null)
    const targetClassIds =
      input.classIds && input.classIds.length > 0 ? input.classIds : targetClassId ? [targetClassId] : []

    // 1. Retry protection: check if identical task for this class already exists
    if (targetClassId) {
      const existing = getLocalSharedTasks().find(
        (t) =>
          t.name.trim().toLowerCase() === cleanName.toLowerCase() &&
          t.subjectId === (input.subjectId || null) &&
          t.crId === crId &&
          (t.classId === targetClassId || t.classIds?.includes(targetClassId))
      )
      if (existing) {
        return existing
      }
    }

    const insertPayload: any = {
      cr_id: crId,
      name: cleanName,
      description: input.description && input.description.trim() ? input.description : null,
      due_date: input.dueDate || null,
      subject_id: input.subjectId || null,
      assigned_to: dbSubmitTo,
    }
    if (targetClassId) insertPayload.class_id = targetClassId
    if (targetClassIds.length > 0) insertPayload.class_ids = targetClassIds

    try {
      let insertRes = await supabase
        .from('tasks')
        .insert(insertPayload)
        .select('*, subjects(name)')
        .single()

      // If class_id column not yet cached/present in database, retry insert without it
      if (insertRes.error && insertRes.error.code === 'PGRST204') {
        const fallbackPayload = {
          cr_id: crId,
          name: cleanName,
          description: input.description && input.description.trim() ? input.description : null,
          due_date: input.dueDate || null,
          subject_id: input.subjectId || null,
          assigned_to: dbSubmitTo,
        }
        insertRes = await supabase
          .from('tasks')
          .insert(fallbackPayload)
          .select('*, subjects(name)')
          .single()
      }

      if (!insertRes.error && insertRes.data) {
        const created = mapRowToTask(insertRes.data)
        created.classId = targetClassId || created.classId
        created.classIds = targetClassIds.length > 0 ? targetClassIds : created.classIds
        recordTaskClassAssociation(created.id, created.classId, created.classIds)
        const local = getLocalSharedTasks()
        saveLocalSharedTasks([created, ...local.filter((t) => t.id !== created.id)])
        return created
      }

      if (insertRes.error) {
        console.warn('Supabase task insert encountered an issue, saving to shared fallback store:', insertRes.error.message)
      }
    } catch (err: unknown) {
      console.warn('Supabase task insert error:', err)
    }

    // Resilient Fallback (RLS or offline mode)
    const now = new Date().toISOString()
    const fallbackTask: Task = {
      id: typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `task-${Date.now()}`,
      crId,
      name: cleanName,
      description: input.description && input.description.trim() ? input.description : null,
      dueDate: input.dueDate || null,
      assignedTo: dbSubmitTo,
      subjectId: input.subjectId || null,
      subjectName: null,
      classId: targetClassId,
      classIds: targetClassIds,
      integrationType: null,
      integrationUrl: null,
      externalSheetId: null,
      externalFormId: null,
      lastSyncedAt: null,
      createdAt: now,
      updatedAt: now,
    }
    recordTaskClassAssociation(fallbackTask.id, targetClassId, targetClassIds)
    const local = getLocalSharedTasks()
    saveLocalSharedTasks([fallbackTask, ...local.filter((t) => t.id !== fallbackTask.id)])
    return fallbackTask
  },

  /**
   * Deletes a task by ID. Cascades to task_submissions.
   */
  async deleteTask(taskId: string): Promise<void> {
    try {
      await supabase.from('tasks').delete().eq('id', taskId)
    } catch (err) {
      console.warn('Error deleting task from database:', err)
    }

    const localTasks = getLocalSharedTasks().filter((t) => t.id !== taskId)
    saveLocalSharedTasks(localTasks)
    const localSubs = getLocalSharedSubmissions().filter((s) => s.taskId !== taskId)
    saveLocalSharedSubmissions(localSubs)
    const classStore = getTaskClassStore()
    if (classStore[taskId]) {
      delete classStore[taskId]
      saveTaskClassStore(classStore)
    }
  },

  /**
   * Fetches all submission records for a specific task.
   */
  async getTaskSubmissions(taskId: string): Promise<TaskSubmission[]> {
    let dbSubs: TaskSubmission[] = []
    try {
      const { data, error } = await supabase
        .from('task_submissions')
        .select('*')
        .eq('task_id', taskId)

      if (!error && data) {
        dbSubs = data.map(mapRowToSubmission)
      } else if (error) {
        console.warn('task_submissions table not available or error:', error.message)
      }
    } catch {
      // fallback
    }

    const localSubs = getLocalSharedSubmissions().filter((s) => s.taskId === taskId)
    const combined = [...dbSubs]
    for (const ls of localSubs) {
      if (
        !combined.some(
          (s) =>
            s.taskId === ls.taskId &&
            String(s.rollNumber).toUpperCase() === String(ls.rollNumber).toUpperCase()
        )
      ) {
        combined.push(ls)
      }
    }
    return combined
  },

  /**
   * Fetches all submissions across all tasks owned by the current CR.
   * Scoped strictly to the tasks of the current CR to prevent cross-class data leakage.
   */
  async getAllSubmissionsForCR(crId?: string): Promise<TaskSubmission[]> {
    try {
      let query = supabase.from('task_submissions').select('*')

      if (crId) {
        // Fetch only task IDs belonging to this CR
        const { data: userTasks, error: taskErr } = await supabase
          .from('tasks')
          .select('id')
          .eq('cr_id', crId)

        if (taskErr) {
          console.warn('Error fetching tasks for CR submissions:', taskErr.message)
          return []
        }

        if (!userTasks || userTasks.length === 0) {
          return []
        }

        const taskIds = userTasks.map((t) => t.id)
        query = query.in('task_id', taskIds)
      }

      const { data, error } = await query

      if (error) {
        console.warn('task_submissions table not available or error:', error.message)
        return []
      }

      return (data || []).map(mapRowToSubmission)
    } catch {
      return []
    }
  },

  /**
   * Fetches all submissions across a list of task IDs.
   */
  async getAllSubmissionsForTasks(taskIds: string[]): Promise<TaskSubmission[]> {
    if (!taskIds || taskIds.length === 0) return []
    let dbSubs: TaskSubmission[] = []
    try {
      const { data, error } = await supabase
        .from('task_submissions')
        .select('*')
        .in('task_id', taskIds)

      if (!error && data) {
        dbSubs = data.map(mapRowToSubmission)
      } else if (error) {
        console.warn('Error fetching submissions for tasks from database:', error.message)
      }
    } catch {
      // fallback
    }

    const localSubs = getLocalSharedSubmissions().filter((s) => taskIds.includes(s.taskId))
    const combined = [...dbSubs]
    for (const ls of localSubs) {
      if (
        !combined.some(
          (s) =>
            s.taskId === ls.taskId &&
            String(s.rollNumber).toUpperCase() === String(ls.rollNumber).toUpperCase()
        )
      ) {
        combined.push(ls)
      }
    }
    return combined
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

    let updatedTask: Task | null = null
    try {
      const { data, error } = await supabase
        .from('tasks')
        .update(payload)
        .eq('id', taskId)
        .select('*, subjects(name)')
        .single()

      if (!error && data) {
        updatedTask = mapRowToTask(data)
      }
    } catch (err) {
      console.warn('Supabase task update error:', err)
    }

    const localTasks = getLocalSharedTasks()
    const targetIdx = localTasks.findIndex((t) => t.id === taskId)
    if (targetIdx >= 0) {
      const existing = localTasks[targetIdx]
      const merged: Task = {
        ...existing,
        name: updates.name !== undefined ? updates.name.trim() : existing.name,
        description:
          updates.description !== undefined
            ? (updates.description && updates.description.trim() ? updates.description : null)
            : existing.description,
        dueDate: updates.dueDate !== undefined ? updates.dueDate || null : existing.dueDate,
        assignedTo:
          updates.assignedTo !== undefined ? getSubmitTo(updates.assignedTo) : existing.assignedTo,
        updatedAt: new Date().toISOString(),
      }
      localTasks[targetIdx] = merged
      saveLocalSharedTasks(localTasks)
      if (!updatedTask) updatedTask = merged
    }

    if (!updatedTask) {
      throw new Error(`Task with id ${taskId} could not be found to update.`)
    }

    return updatedTask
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
    const dateToUse =
      submissionDate && /^\d{4}-\d{2}-\d{2}$/.test(submissionDate)
        ? submissionDate
        : submissionDate || getCurrentDateFormatted()

    // Resilient local store sync
    const localSubs = getLocalSharedSubmissions()
    const matchIdx = localSubs.findIndex(
      (s) =>
        s.taskId === taskId &&
        String(s.rollNumber).toUpperCase() === String(dbRollNumber).toUpperCase()
    )
    if (matchIdx >= 0) {
      localSubs[matchIdx] = {
        ...localSubs[matchIdx],
        submitted: true,
        submissionDate: dateToUse,
        updatedAt: new Date().toISOString(),
      }
    } else {
      localSubs.push({
        id: `sub-${taskId}-${dbRollNumber}`,
        taskId,
        rollNumber: formatRollNumber(dbRollNumber),
        status: 'completed',
        submitted: true,
        submissionDate: dateToUse,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      })
    }
    saveLocalSharedSubmissions(localSubs)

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
    try {
      const { data: existing } = await supabase
        .from('task_submissions')
        .select('submission_date, submitted')
        .eq('task_id', taskId)
        .eq('roll_number', dbRollNumber)
        .maybeSingle()

      if (existing?.submitted) {
        return {
          submitted: true,
          submissionDate: existing.submission_date || dateToUse,
          alreadySubmitted: true,
        }
      }

      await supabase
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
    } catch (err) {
      console.warn('Database record submission fallback error:', err)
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

    // Resilient local store sync
    const localSubs = getLocalSharedSubmissions().filter(
      (s) =>
        !(
          s.taskId === taskId &&
          String(s.rollNumber).toUpperCase() === String(dbRollNumber).toUpperCase()
        )
    )
    saveLocalSharedSubmissions(localSubs)

    try {
      await supabase
        .from('task_submissions')
        .delete()
        .eq('task_id', taskId)
        .eq('roll_number', dbRollNumber)
    } catch (err) {
      console.warn('Database unmark submission error:', err)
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
