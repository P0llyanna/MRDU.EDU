import { SupabaseClient } from "jsr:@supabase/supabase-js@2"
import { TaskCallerContext, canAccessTaskRow } from "../middleware/authorization.ts"
import { errorResponse, jsonResponse } from "../utils/response.ts"
import {
  CACHE_TTLS,
  cacheGet,
  cacheKeys,
  cacheSet,
  invalidateCache,
} from "../../_shared/cache.ts"

async function resolveTaskDeptEpoch(
  supabaseAdmin: SupabaseClient,
  ctx: TaskCallerContext,
  subjectId?: string | null
): Promise<string> {
  if (subjectId) {
    const { data: subj } = await supabaseAdmin
      .from('subjects')
      .select('department_id')
      .eq('id', subjectId)
      .maybeSingle()
    if (subj?.department_id) {
      return cacheKeys.deptEpoch(subj.department_id)
    }
  }
  if (ctx.departmentId) {
    return cacheKeys.deptEpoch(ctx.departmentId)
  }
  return cacheKeys.globalEpoch()
}

export function mapRowToTask(row: any) {
  const classId =
    row.class_id ||
    (Array.isArray(row.class_ids) && row.class_ids.length > 0 ? row.class_ids[0] : null) ||
    null
  const classIds =
    (Array.isArray(row.class_ids) && row.class_ids.length > 0 ? row.class_ids : null) ||
    (classId ? [classId] : [])

  return {
    id: row.id,
    crId: row.cr_id,
    name: row.name,
    description: row.description,
    dueDate: row.due_date,
    assignedTo: row.assigned_to || null,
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

function doesTaskMatchClass(task: any, classId?: string | null, classAliases?: string[]): boolean {
  if (!classId && (!classAliases || classAliases.length === 0)) return true
  const hasNoClass = !task.classId && (!task.classIds || task.classIds.length === 0)
  if (hasNoClass) return true

  const targets = [classId, ...(classAliases || [])]
    .filter(Boolean)
    .map((c) => String(c).trim().toLowerCase())

  if (targets.length === 0) return true
  if (task.classId && targets.includes(String(task.classId).trim().toLowerCase())) return true
  if (task.classIds && task.classIds.some((cid: string) => targets.includes(String(cid).trim().toLowerCase()))) {
    return true
  }
  return false
}

export async function handleGetTaskById(
  supabaseAdmin: SupabaseClient,
  ctx: TaskCallerContext,
  taskId: string
): Promise<Response> {
  if (!taskId) return jsonResponse({ success: true, data: null })

  const cacheKey = cacheKeys.taskById(taskId)
  const cached = await cacheGet<any>(cacheKey)
  if (cached) {
    const allowed = await canAccessTaskRow(supabaseAdmin, ctx, {
      cr_id: cached.crId,
      subject_id: cached.subjectId,
    })
    if (!allowed) return errorResponse('Unauthorized: Cannot access this task.', 403)
    return jsonResponse({ success: true, data: cached }, 200, { 'X-Cache': 'HIT' })
  }

  const { data, error } = await supabaseAdmin
    .from('tasks')
    .select('*, subjects(name)')
    .eq('id', taskId)
    .maybeSingle()

  if (error) return errorResponse(`Failed to fetch task: ${error.message}`, 500)
  if (!data) return jsonResponse({ success: true, data: null })

  const allowed = await canAccessTaskRow(supabaseAdmin, ctx, data)
  if (!allowed) return errorResponse('Unauthorized: Cannot access this task.', 403)

  const mapped = mapRowToTask(data)
  await cacheSet(cacheKey, mapped, CACHE_TTLS.TASK_ITEM)
  return jsonResponse({ success: true, data: mapped }, 200, { 'X-Cache': 'MISS' })
}

export async function handleGetTasks(
  supabaseAdmin: SupabaseClient,
  ctx: TaskCallerContext,
  crId?: string
): Promise<Response> {
  let query = supabaseAdmin
    .from('tasks')
    .select('*, subjects(name)')
    .order('created_at', { ascending: false })

  if (crId) {
    if (!ctx.isAdmin && crId !== ctx.userId && crId !== ctx.facultyId) {
      return errorResponse('Unauthorized: Cannot query tasks for another user.', 403)
    }
    query = query.eq('cr_id', crId)
  } else if (!ctx.isAdmin) {
    query = query.eq('cr_id', ctx.facultyId || ctx.userId)
  }

  const { data, error } = await query
  if (error) return errorResponse(`Failed to load tasks: ${error.message}`, 500)

  return jsonResponse({ success: true, data: (data || []).map(mapRowToTask) })
}

export async function handleGetTasksBySubject(
  supabaseAdmin: SupabaseClient,
  ctx: TaskCallerContext,
  subjectId: string,
  classId?: string | null,
  classAliases?: string[]
): Promise<Response> {
  if (!subjectId) return jsonResponse({ success: true, data: [] })

  if (ctx.role === 'faculty' && !ctx.facultySubjectIds.includes(subjectId)) {
    return errorResponse('Unauthorized: Faculty is not assigned to this subject.', 403)
  }

  const { data, error } = await supabaseAdmin
    .from('tasks')
    .select('*, subjects(name)')
    .eq('subject_id', subjectId)
    .order('created_at', { ascending: false })

  if (error) return errorResponse(`Failed to load tasks for subject: ${error.message}`, 500)

  let mapped = (data || []).map(mapRowToTask)
  if (classId || (classAliases && classAliases.length > 0)) {
    mapped = mapped.filter((t) => doesTaskMatchClass(t, classId, classAliases))
  }

  return jsonResponse({ success: true, data: mapped })
}

export async function handleGetTasksForSubjects(
  supabaseAdmin: SupabaseClient,
  ctx: TaskCallerContext,
  subjectIds: string[],
  crId?: string,
  classId?: string | null,
  classAliases?: string[]
): Promise<Response> {
  if ((!subjectIds || subjectIds.length === 0) && !crId) {
    return await handleGetTasks(supabaseAdmin, ctx)
  }

  let query = supabaseAdmin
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
  if (error) return errorResponse(`Failed to load tasks: ${error.message}`, 500)

  let mapped = (data || []).map(mapRowToTask)
  if (classId || (classAliases && classAliases.length > 0)) {
    mapped = mapped.filter((t) => {
      if (crId && t.crId === crId) return true
      return doesTaskMatchClass(t, classId, classAliases)
    })
  }

  return jsonResponse({ success: true, data: mapped })
}

export async function handleCreateTask(
  supabaseAdmin: SupabaseClient,
  ctx: TaskCallerContext,
  input: {
    name: string
    description?: string | null
    dueDate?: string | null
    subjectId?: string | null
    assignedTo?: string | null
    classId?: string | null
    classIds?: string[]
  },
  crId?: string
): Promise<Response> {
  const cleanName = (input.name || '').trim()
  if (!cleanName) return errorResponse('Task name is required.', 400)

  if (ctx.role === 'faculty' && input.subjectId && !ctx.facultySubjectIds.includes(input.subjectId)) {
    return errorResponse('Unauthorized: Faculty is not assigned to this subject.', 403)
  }

  const effectiveOwnerId = crId && (ctx.isAdmin || crId === ctx.userId || crId === ctx.facultyId)
    ? crId
    : (ctx.facultyId || ctx.userId)

  const submitToClean = input.assignedTo?.trim()
  const dbSubmitTo = submitToClean && submitToClean.toLowerCase() !== 'class cr' ? submitToClean : null

  const targetClassId = input.classId || (input.classIds && input.classIds.length > 0 ? input.classIds[0] : null)
  const targetClassIds =
    input.classIds && input.classIds.length > 0 ? input.classIds : targetClassId ? [targetClassId] : []

  const insertPayload: Record<string, any> = {
    cr_id: effectiveOwnerId,
    name: cleanName,
    description: input.description && input.description.trim() ? input.description : null,
    due_date: input.dueDate || null,
    subject_id: input.subjectId || null,
    assigned_to: dbSubmitTo,
  }
  if (targetClassId) insertPayload.class_id = targetClassId
  if (targetClassIds.length > 0) insertPayload.class_ids = targetClassIds

  let insertRes = await supabaseAdmin
    .from('tasks')
    .insert(insertPayload)
    .select('*, subjects(name)')
    .single()

  if (insertRes.error && insertRes.error.code === 'PGRST204') {
    const fallbackPayload = {
      cr_id: effectiveOwnerId,
      name: cleanName,
      description: input.description && input.description.trim() ? input.description : null,
      due_date: input.dueDate || null,
      subject_id: input.subjectId || null,
      assigned_to: dbSubmitTo,
    }
    insertRes = await supabaseAdmin
      .from('tasks')
      .insert(fallbackPayload)
      .select('*, subjects(name)')
      .single()
  }

  if (insertRes.error || !insertRes.data) {
    return errorResponse(`Failed to create task: ${insertRes.error?.message || 'Database error'}`, 500)
  }

  const created = mapRowToTask(insertRes.data)
  created.classId = targetClassId || created.classId
  created.classIds = targetClassIds.length > 0 ? targetClassIds : created.classIds

  const epochKey = await resolveTaskDeptEpoch(supabaseAdmin, ctx, created.subjectId)
  await invalidateCache({ epochs: [epochKey] })

  return jsonResponse({ success: true, data: created }, 201)
}

export async function handleUpdateTask(
  supabaseAdmin: SupabaseClient,
  ctx: TaskCallerContext,
  taskId: string,
  updates: {
    name?: string
    description?: string | null
    dueDate?: string | null
    assignedTo?: string | null
  }
): Promise<Response> {
  if (!taskId) return errorResponse('Task ID is required.', 400)

  const { data: existing, error: fetchErr } = await supabaseAdmin
    .from('tasks')
    .select('*')
    .eq('id', taskId)
    .maybeSingle()

  if (fetchErr) return errorResponse(fetchErr.message, 500)
  if (!existing) return errorResponse(`Task with id ${taskId} could not be found.`, 404)

  const allowed = await canAccessTaskRow(supabaseAdmin, ctx, existing)
  if (!allowed) return errorResponse('Unauthorized: Cannot update this task.', 403)

  const payload: Record<string, any> = {
    updated_at: new Date().toISOString(),
  }
  if (updates.name !== undefined) {
    if (!updates.name.trim()) return errorResponse('Task name cannot be empty.', 400)
    payload.name = updates.name.trim()
  }
  if (updates.description !== undefined) {
    payload.description = updates.description && updates.description.trim() ? updates.description : null
  }
  if (updates.dueDate !== undefined) {
    payload.due_date = updates.dueDate || null
  }
  if (updates.assignedTo !== undefined) {
    const submitToClean = updates.assignedTo?.trim()
    payload.assigned_to = submitToClean && submitToClean.toLowerCase() !== 'class cr' ? submitToClean : null
  }

  const { data, error } = await supabaseAdmin
    .from('tasks')
    .update(payload)
    .eq('id', taskId)
    .select('*, subjects(name)')
    .single()

  if (error || !data) {
    return errorResponse(`Failed to update task: ${error?.message || 'Database error'}`, 500)
  }

  const epochKey = await resolveTaskDeptEpoch(supabaseAdmin, ctx, data.subject_id)
  await invalidateCache({
    keys: [cacheKeys.taskById(taskId)],
    epochs: [cacheKeys.taskEpoch(taskId), epochKey],
  })

  return jsonResponse({ success: true, data: mapRowToTask(data) })
}

export async function handleDeleteTask(
  supabaseAdmin: SupabaseClient,
  ctx: TaskCallerContext,
  taskId: string
): Promise<Response> {
  if (!taskId) return errorResponse('Task ID is required.', 400)

  const { data: existing, error: fetchErr } = await supabaseAdmin
    .from('tasks')
    .select('*')
    .eq('id', taskId)
    .maybeSingle()

  if (fetchErr) return errorResponse(fetchErr.message, 500)
  if (!existing) return jsonResponse({ success: true })

  const allowed = await canAccessTaskRow(supabaseAdmin, ctx, existing)
  if (!allowed) return errorResponse('Unauthorized: Cannot delete this task.', 403)

  const { error } = await supabaseAdmin.from('tasks').delete().eq('id', taskId)
  if (error) return errorResponse(`Failed to delete task: ${error.message}`, 500)

  const epochKey = await resolveTaskDeptEpoch(supabaseAdmin, ctx, existing.subject_id)
  await invalidateCache({
    keys: [cacheKeys.taskById(taskId), cacheKeys.taskSubmissions(taskId)],
    epochs: [cacheKeys.taskEpoch(taskId), epochKey],
  })

  return jsonResponse({ success: true })
}
