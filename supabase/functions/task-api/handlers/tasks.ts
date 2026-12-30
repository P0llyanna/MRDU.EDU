import { SupabaseClient } from "jsr:@supabase/supabase-js@2"
import { TaskCallerContext, canAccessTaskRow } from "../middleware/authorization.ts"
import { errorResponse, jsonResponse } from "../utils/response.ts"
import {
  cacheGet,
  cacheKeys,
  cacheSet,
  getOrInitActiveCycle,
  getRemainingCycleTtlSeconds,
} from "../../_shared/cache.ts"
import { refreshTaskCaches } from "../../_shared/targetedUpdates.ts"
import { validateAndSplitFormBuilder } from "../../_shared/formValidation.ts"

function generateShareToken(): string {
  const bytes = new Uint8Array(18)
  crypto.getRandomValues(bytes)
  let base64 = ''
  for (let i = 0; i < bytes.length; i++) {
    base64 += String.fromCharCode(bytes[i])
  }
  return btoa(base64).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '')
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
    departmentId: row.department_id || null,
    yearId: row.year_id || null,
    createdByRole: row.created_by_role || 'cr',
    createdByAdminId: row.created_by_admin_id || null,
    classId,
    classIds,
    taskGroupId: row.task_group_id || null,
    responseType: row.response_type === 'form' ? 'form' : 'grid',
    formInstructions: row.form_instructions ?? null,
    formSchema: row.form_schema ?? null,
    formAnswerKeys: row.form_answer_keys ?? null,
    shareToken: row.share_token ?? null,
    shareTokenRevoked: Boolean(row.share_token_revoked),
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
      id: cached.id,
      cr_id: cached.crId,
      subject_id: cached.subjectId,
      department_id: cached.departmentId,
      class_id: cached.classId,
      class_ids: cached.classIds,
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
  const cycle = await getOrInitActiveCycle()
  await cacheSet(cacheKey, mapped, getRemainingCycleTtlSeconds(cycle))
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
    query = query.eq('cr_id', crId === ctx.facultyId ? ctx.userId : crId)
  } else if (!ctx.isAdmin) {
    query = query.eq('cr_id', ctx.userId)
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

  if (ctx.role === 'faculty') {
    if (!ctx.facultySubjectIds.includes(subjectId)) {
      return errorResponse('Unauthorized: Faculty is not assigned to this subject.', 403)
    }
    if (classId && UUID_REGEX.test(String(classId).trim())) {
      const targetCid = String(classId).trim()
      if (!ctx.facultyClassIds.includes(targetCid)) {
        const { data: cls } = await supabaseAdmin
          .from('department_classes')
          .select('id, department_id, year_id')
          .eq('id', targetCid)
          .maybeSingle()
        if (cls && !ctx.facultyYearKeys.includes(`${cls.department_id}:${cls.year_id}`)) {
          return errorResponse('Unauthorized: Selected class is outside your assigned department and academic year.', 403)
        }
      }
    }
  }

  if (ctx.role === 'cr' && ctx.departmentId) {
    const { data: subj } = await supabaseAdmin
      .from('subjects')
      .select('department_id')
      .eq('id', subjectId)
      .maybeSingle()
    if (!subj || subj.department_id !== ctx.departmentId) {
      return errorResponse('Unauthorized: Subject does not belong to your department.', 403)
    }
  }

  const { data, error } = await supabaseAdmin
    .from('tasks')
    .select('*, subjects(name)')
    .eq('subject_id', subjectId)
    .order('created_at', { ascending: false })

  if (error) return errorResponse(`Failed to load tasks for subject: ${error.message}`, 500)

  let mapped = (data || []).map(mapRowToTask)
  if (ctx.role === 'cr') {
    mapped = mapped.filter((t) => doesTaskMatchClass(t, ctx.crClassId, ctx.crClassAliases))
  } else if (classId || (classAliases && classAliases.length > 0)) {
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
  let effectiveSubjectIds = Array.isArray(subjectIds) ? subjectIds.filter(Boolean) : []
  let effectiveCrId = crId
  let effectiveClassId = classId
  let effectiveClassAliases = classAliases

  if (ctx.role === 'cr') {
    effectiveCrId = ctx.userId
    effectiveClassId = ctx.crClassId
    effectiveClassAliases = ctx.crClassAliases

    if (ctx.departmentId && effectiveSubjectIds.length > 0) {
      const { data: deptSubjs } = await supabaseAdmin
        .from('subjects')
        .select('id')
        .eq('department_id', ctx.departmentId)
        .in('id', effectiveSubjectIds)
      effectiveSubjectIds = (deptSubjs || []).map((s: any) => s.id)
    }
  } else if (ctx.role === 'faculty') {
    effectiveSubjectIds = effectiveSubjectIds.filter((id) => ctx.facultySubjectIds.includes(id))
    effectiveCrId = undefined
  }

  if (effectiveSubjectIds.length === 0 && !effectiveCrId) {
    if (ctx.role === 'faculty') {
      return jsonResponse({ success: true, data: [] })
    }
    return await handleGetTasks(supabaseAdmin, ctx)
  }

  let query = supabaseAdmin
    .from('tasks')
    .select('*, subjects(name)')
    .order('created_at', { ascending: false })

  if (ctx.role === 'cr') {
    const crOrParts: string[] = []
    if (effectiveSubjectIds.length > 0) crOrParts.push(`subject_id.in.(${effectiveSubjectIds.join(',')})`)
    if (effectiveCrId) crOrParts.push(`cr_id.eq.${effectiveCrId}`)
    if (ctx.departmentId) crOrParts.push(`department_id.eq.${ctx.departmentId}`)
    if (crOrParts.length > 0) {
      query = query.or(crOrParts.join(','))
    }
  } else if (effectiveSubjectIds.length > 0 && effectiveCrId) {
    query = query.or(`subject_id.in.(${effectiveSubjectIds.join(',')}),cr_id.eq.${effectiveCrId}`)
  } else if (effectiveSubjectIds.length > 0) {
    query = query.in('subject_id', effectiveSubjectIds)
  } else if (effectiveCrId) {
    query = query.eq('cr_id', effectiveCrId)
  }

  const { data, error } = await query
  if (error) return errorResponse(`Failed to load tasks: ${error.message}`, 500)

  let mapped = (data || []).map(mapRowToTask)
  if (ctx.role === 'cr') {
    mapped = mapped.filter((t) => doesTaskMatchClass(t, effectiveClassId, effectiveClassAliases))
  } else if (effectiveClassId || (effectiveClassAliases && effectiveClassAliases.length > 0)) {
    mapped = mapped.filter((t) => {
      if (effectiveCrId && t.crId === effectiveCrId) return true
      return doesTaskMatchClass(t, effectiveClassId, effectiveClassAliases)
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
    departmentId?: string | null
    yearId?: string | null
    classId?: string | null
    classIds?: string[]
    taskGroupId?: string | null
    responseType?: 'grid' | 'form'
    formInstructions?: string | null
    formQuestions?: unknown
    facultyAccessIds?: string[]
  },
  crId?: string
): Promise<Response> {
  const cleanName = (input.name || '').trim()
  if (!cleanName) return errorResponse('Task name is required.', 400)

  const responseType = input.responseType === 'form' ? 'form' : 'grid'
  const cleanFormInstructions =
    typeof input.formInstructions === 'string' && input.formInstructions.trim()
      ? input.formInstructions.trim()
      : null

  let formSchema: any = null
  let formAnswerKeys: any = null

  if (responseType === 'form') {
    const splitRes = validateAndSplitFormBuilder(input.formQuestions)
    if ('error' in splitRes) {
      return errorResponse(splitRes.error, 400)
    }
    formSchema = splitRes.formSchema
    formAnswerKeys = splitRes.formAnswerKeys

    if (!cleanFormInstructions && (!formSchema || formSchema.length === 0)) {
      return errorResponse('Please add at least one form question or form instructions for Form tasks.', 400)
    }
  }

  if (ctx.role === 'faculty' && (!input.subjectId || !ctx.facultySubjectIds.includes(input.subjectId))) {
    return errorResponse('Unauthorized: Faculty is not assigned to this subject.', 403)
  }

  const isAdminCreator = ctx.role === 'admin'
  const effectiveOwnerId = isAdminCreator
    ? null
    : ctx.role === 'faculty'
      ? ctx.userId
      : crId && (ctx.isAdmin || crId === ctx.userId)
        ? crId
        : ctx.userId

  const submitToClean = input.assignedTo?.trim()
  const dbSubmitTo =
    ctx.role === 'faculty'
      ? (ctx.facultyName?.trim() || null)
      : isAdminCreator
        ? (submitToClean || 'Admin')
        : (submitToClean && submitToClean.toLowerCase() !== 'class cr' ? submitToClean : null)

  const rawClassIds =
    input.classIds && input.classIds.length > 0
      ? input.classIds
      : input.classId
        ? [input.classId]
        : []
  const targetClassIds = Array.from(new Set(rawClassIds.filter(Boolean)))
  const targetClassId = targetClassIds.length === 1 ? targetClassIds[0] : (input.classId && targetClassIds.length === 0 ? input.classId : null)

  if (isAdminCreator) {
    if (!input.departmentId) {
      return errorResponse('Department is required when creating an Admin task.', 400)
    }
    if (targetClassIds.length === 0) {
      return errorResponse('Please select at least one class or section.', 400)
    }
  }

  if (ctx.role === 'faculty' && targetClassIds.length > 0 && ctx.facultyId) {
    const { data: targetClasses } = await supabaseAdmin
      .from('department_classes')
      .select('id, department_id, year_id')
      .in('id', targetClassIds)

    if (targetClasses && targetClasses.length > 0) {
      const [{ data: yearAssignments }, { data: classAssignments }] = await Promise.all([
        supabaseAdmin
          .from('faculty_year_assignments')
          .select('department_id, year_id')
          .eq('faculty_id', ctx.facultyId),
        supabaseAdmin
          .from('faculty_class_assignments')
          .select('class_id')
          .eq('faculty_id', ctx.facultyId),
      ])

      const allowedClassIds = new Set((classAssignments || []).map((c: any) => String(c.class_id)))
      const allowedYearKeys = new Set(
        (yearAssignments || []).map((y: any) => `${y.department_id}:${y.year_id}`)
      )

      for (const cls of targetClasses) {
        const hasClassAccess = allowedClassIds.has(String(cls.id))
        const hasYearAccess = allowedYearKeys.has(`${cls.department_id}:${cls.year_id}`)
        if (!hasClassAccess && !hasYearAccess) {
          return errorResponse('Unauthorized: Target class is outside your assigned department and academic year.', 403)
        }
      }
    }
  } else if (ctx.role === 'cr' && targetClassIds.length > 0) {
    const { data: crProfile } = await supabaseAdmin
      .from('cr_profiles')
      .select('department_id, class_name, section_id')
      .eq('id', effectiveOwnerId)
      .maybeSingle()

    if (crProfile?.department_id) {
      const { data: targetClasses } = await supabaseAdmin
        .from('department_classes')
        .select('id, department_id, name')
        .in('id', targetClassIds)

      for (const cls of targetClasses || []) {
        const sameDept = cls.department_id === crProfile.department_id
        const sameName =
          crProfile.class_name &&
          cls.name.trim().toLowerCase() === crProfile.class_name.trim().toLowerCase()
        const sameSection = crProfile.section_id && cls.id === crProfile.section_id
        if (!sameDept || (!sameName && !sameSection)) {
          return errorResponse('Unauthorized: Target class does not belong to your CR class.', 403)
        }
      }
    }
  }

  const resolvedTaskGroupId =
    input.taskGroupId && UUID_REGEX.test(String(input.taskGroupId).trim())
      ? String(input.taskGroupId).trim()
      : crypto.randomUUID()

  const insertPayload: Record<string, any> = {
    cr_id: effectiveOwnerId,
    name: cleanName,
    description: input.description && input.description.trim() ? input.description : null,
    due_date: input.dueDate || null,
    subject_id: input.subjectId || null,
    department_id: input.departmentId || ctx.departmentId || null,
    year_id: input.yearId || null,
    created_by_role: isAdminCreator ? 'admin' : ctx.role === 'faculty' ? 'faculty' : 'cr',
    created_by_admin_id: isAdminCreator ? ctx.userId : null,
    assigned_to: dbSubmitTo,
    task_group_id: resolvedTaskGroupId,
    response_type: responseType,
    form_instructions: responseType === 'form' ? cleanFormInstructions : null,
    form_schema: responseType === 'form' ? formSchema : null,
    form_answer_keys: responseType === 'form' ? formAnswerKeys : null,
    ...(responseType === 'form'
      ? { share_token: generateShareToken(), share_token_revoked: false }
      : {}),
  }
  if (ctx.facultyId) insertPayload.created_by_faculty_id = ctx.facultyId
  if (targetClassId) insertPayload.class_id = targetClassId
  if (targetClassIds.length > 0) insertPayload.class_ids = targetClassIds

  let insertRes = await supabaseAdmin
    .from('tasks')
    .insert(insertPayload)
    .select('*, subjects(name)')
    .single()

  // Only retry PGRST204 if optional metadata columns (created_by_faculty_id / task_group_id)
  // are missing in an unmigrated schema; NEVER strip class_id or class_ids.
  if (insertRes.error && insertRes.error.code === 'PGRST204') {
    const errMsg = String(insertRes.error.message || '')
    const missingOptionalCol =
      errMsg.includes('created_by_faculty_id') || errMsg.includes('task_group_id')
    if (missingOptionalCol) {
      const retryPayload: Record<string, any> = { ...insertPayload }
      if (errMsg.includes('created_by_faculty_id')) delete retryPayload.created_by_faculty_id
      if (errMsg.includes('task_group_id')) delete retryPayload.task_group_id
      insertRes = await supabaseAdmin
        .from('tasks')
        .insert(retryPayload)
        .select('*, subjects(name)')
        .single()
    }
  }

  if (insertRes.error || !insertRes.data) {
    return errorResponse(`Failed to create task: ${insertRes.error?.message || 'Database error'}`, 500)
  }

  const created = mapRowToTask(insertRes.data)
  if ((targetClassId || targetClassIds.length > 0) && !created.classId && (!created.classIds || created.classIds.length === 0)) {
    // Clean up the un-scoped row so we never leave an orphaned global task
    await supabaseAdmin.from('tasks').delete().eq('id', created.id)
    return errorResponse('Failed to persist requested class association for task.', 500)
  }

  await refreshTaskCaches(supabaseAdmin, created.id, 'create', {
    departmentId: ctx.departmentId,
    subjectId: created.subjectId,
    crId: created.crId,
  })

  if (ctx.isAdmin && Array.isArray(input.facultyAccessIds) && input.facultyAccessIds.length > 0) {
    try {
      await syncTaskFacultyAccess(supabaseAdmin, created.id, input.facultyAccessIds, ctx.userId)
    } catch (facAccessErr) {
      console.warn('Non-blocking faculty access sync error on create:', facAccessErr)
    }
  }

  try {
    await createNewTaskClassNotifications(supabaseAdmin, ctx, created, targetClassIds)
  } catch (notifErr) {
    console.warn('Non-blocking new task notification error:', notifErr)
  }

  return jsonResponse({ success: true, data: created }, 201)
}

function formatNotificationDueDate(dueDate: string | null): string {
  if (!dueDate) return 'No due date'
  const datePart = dueDate.split('T')[0].split(' ')[0]
  const parts = datePart.split('-').map(Number)
  const months = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December',
  ]
  if (parts.length === 3 && !isNaN(parts[0]) && !isNaN(parts[1]) && !isNaN(parts[2])) {
    const monthName = months[parts[1] - 1]
    if (monthName) return `${parts[2]} ${monthName} ${parts[0]}`
  }
  return dueDate
}

async function createNewTaskClassNotifications(
  supabaseAdmin: SupabaseClient,
  ctx: TaskCallerContext,
  task: ReturnType<typeof mapRowToTask>,
  targetClassIds: string[]
) {
  // 1. Resolve faculty/creator name from actual database records
  let facultyName = ctx.role === 'admin' ? 'Admin' : 'Faculty'
  if (ctx.role === 'admin') {
    facultyName = 'Admin'
  } else if (ctx.facultyId) {
    const { data: fac } = await supabaseAdmin
      .from('faculty_profiles')
      .select('name')
      .eq('id', ctx.facultyId)
      .maybeSingle()
    if (fac?.name) facultyName = fac.name
  } else if (task.crId) {
    const { data: facByUser } = await supabaseAdmin
      .from('faculty_profiles')
      .select('name')
      .eq('user_id', task.crId)
      .maybeSingle()
    if (facByUser?.name) {
      facultyName = facByUser.name
    } else {
      const { data: cr } = await supabaseAdmin
        .from('cr_profiles')
        .select('name')
        .eq('id', task.crId)
        .maybeSingle()
      if (cr?.name) facultyName = cr.name
    }
  }

  // 2. Resolve distinct department_classes for this task
  let matchedClasses: { id: string; name: string; department_id: string }[] = []
  const cleanTargets = (targetClassIds || []).map((c) => String(c).trim()).filter(Boolean)

  if (cleanTargets.length > 0) {
    const { data: byId } = await supabaseAdmin
      .from('department_classes')
      .select('id, name, department_id')
      .in('id', cleanTargets)

    if (byId && byId.length > 0) {
      matchedClasses = byId
    } else if (ctx.departmentId) {
      const { data: byName } = await supabaseAdmin
        .from('department_classes')
        .select('id, name, department_id')
        .eq('department_id', ctx.departmentId)
        .in('name', cleanTargets)

      matchedClasses = byName || []
    }
  } else if (task.crId) {
    const { data: cr } = await supabaseAdmin
      .from('cr_profiles')
      .select('department_id, class_name')
      .eq('id', task.crId)
      .maybeSingle()
    if (cr?.department_id && cr?.class_name) {
      const { data: dc } = await supabaseAdmin
        .from('department_classes')
        .select('id, name, department_id')
        .eq('department_id', cr.department_id)
        .ilike('name', cr.class_name.trim())
        .maybeSingle()
      if (dc) matchedClasses.push(dc)
    }
  }

  if (matchedClasses.length === 0) return

  const dueDateLabel = formatNotificationDueDate(task.dueDate)
  const submissionRecipient =
    task.assignedTo && task.assignedTo.trim() && task.assignedTo.trim() !== 'No assigned'
      ? task.assignedTo.trim()
      : 'Class CR'
  const cleanDescription = task.description && task.description.trim() ? task.description.trim() : null

  const rows = matchedClasses.map((cls) => {
    let message = `A new task, ${task.name}, has been created`
    if (task.subjectName) {
      message += ` for ${task.subjectName}`
    }
    if (task.dueDate) {
      message += `. Please submit it before ${dueDateLabel}.`
    } else {
      message += '.'
    }

    return {
      recipient_type: 'class',
      notification_type: 'new_task',
      task_id: task.id,
      department_id: cls.department_id,
      class_id: cls.id,
      class_name: cls.name,
      faculty_id: ctx.facultyId || null,
      title: 'New Task Available',
      message,
      metadata: {
        taskTitle: task.name,
        dueDate: task.dueDate,
        dueDateLabel,
        description: cleanDescription,
        createdBy: facultyName,
        facultyName,
        submissionRecipient,
        subjectId: task.subjectId,
        subjectName: task.subjectName,
        classId: cls.id,
        className: cls.name,
      },
      idempotency_key: `new_task:${task.id}:${cls.id}`,
    }
  })

  await supabaseAdmin
    .from('notifications')
    .upsert(rows, { onConflict: 'idempotency_key', ignoreDuplicates: true })

  // Broadcast lightweight class-level signal so open student dashboards refresh immediately
  for (const cls of matchedClasses) {
    try {
      const channel = supabaseAdmin.channel(`class-notifications:${cls.id}`)
      await channel.send({
        type: 'broadcast',
        event: 'new_notification',
        payload: { taskId: task.id, classId: cls.id },
      })
      await supabaseAdmin.removeChannel(channel)
    } catch {
      // Ignore broadcast errors; dashboard still loads via API
    }
  }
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
    responseType?: 'grid' | 'form'
    formInstructions?: string | null
    formQuestions?: unknown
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
  if (updates.responseType !== undefined) {
    payload.response_type = updates.responseType === 'form' ? 'form' : 'grid'
  }
  if (updates.formInstructions !== undefined) {
    payload.form_instructions =
      updates.formInstructions && updates.formInstructions.trim() ? updates.formInstructions.trim() : null
  }
  if (updates.formQuestions !== undefined) {
    const splitRes = validateAndSplitFormBuilder(updates.formQuestions)
    if ('error' in splitRes) {
      return errorResponse(splitRes.error, 400)
    }
    payload.form_schema = splitRes.formSchema
    payload.form_answer_keys = splitRes.formAnswerKeys
  }
  const effectiveResponseType = payload.response_type ?? existing.response_type ?? 'grid'
  const effectiveInstructions =
    payload.form_instructions !== undefined ? payload.form_instructions : existing.form_instructions
  const effectiveSchema =
    payload.form_schema !== undefined ? payload.form_schema : existing.form_schema
  if (
    effectiveResponseType === 'form' &&
    (!effectiveInstructions || !String(effectiveInstructions).trim()) &&
    (!Array.isArray(effectiveSchema) || effectiveSchema.length === 0)
  ) {
    return errorResponse('Form instructions or at least one form question are required for Form tasks.', 400)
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

  await refreshTaskCaches(supabaseAdmin, taskId, 'update', {
    departmentId: ctx.departmentId,
    subjectId: data.subject_id,
    crId: data.cr_id,
  })

  return jsonResponse({ success: true, data: mapRowToTask(data) })
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

async function findSiblingTaskRows(
  supabaseAdmin: SupabaseClient,
  existing: any
): Promise<any[]> {
  if (!existing.task_group_id) {
    return [existing]
  }

  const { data: matched = [], error } = await supabaseAdmin
    .from('tasks')
    .select('*')
    .eq('task_group_id', existing.task_group_id)

  if (error || !matched || matched.length === 0) {
    return [existing]
  }
  return matched
}

function extractTaskClassIds(row: any): string[] {
  const raw = [
    row.class_id,
    ...(Array.isArray(row.class_ids) ? row.class_ids : []),
  ]
    .filter(Boolean)
    .map((v: any) => String(v).trim())

  const uuids = raw.filter((v) => UUID_REGEX.test(v))
  return Array.from(new Set(uuids))
}

export async function handleGetTaskClassAssignments(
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
  if (!existing) return errorResponse('Task not found.', 404)

  const allowed = await canAccessTaskRow(supabaseAdmin, ctx, existing)
  if (!allowed) return errorResponse('Unauthorized: Cannot access this task.', 403)

  const siblingRows = await findSiblingTaskRows(supabaseAdmin, existing)
  const authorizedRows: any[] = []
  for (const row of siblingRows) {
    if (await canAccessTaskRow(supabaseAdmin, ctx, row)) {
      authorizedRows.push(row)
    }
  }

  const allClassIds = Array.from(
    new Set(authorizedRows.flatMap((row) => extractTaskClassIds(row)))
  )

  if (allClassIds.length === 0) {
    return jsonResponse({ success: true, data: [] })
  }

  const [{ data: deptClasses = [] }, { data: subs = [] }] = await Promise.all([
    supabaseAdmin
      .from('department_classes')
      .select('id, name, department_id, year_id, student_count')
      .in('id', allClassIds),
    supabaseAdmin
      .from('task_submissions')
      .select('task_id, class_id, roll_number, submitted')
      .in('task_id', authorizedRows.map((r) => r.id))
      .eq('submitted', true),
  ])

  const classMap = new Map<string, any>(
    (deptClasses || []).map((c: any) => [String(c.id), c])
  )

  const assignments: Array<{
    classId: string
    className: string
    taskId: string
    studentCount: number
    submittedCount: number
  }> = []

  const seenClassIds = new Set<string>()
  for (const row of authorizedRows) {
    const rowClassIds = extractTaskClassIds(row)
    for (const cid of rowClassIds) {
      if (seenClassIds.has(cid)) continue
      seenClassIds.add(cid)
      const cls = classMap.get(cid)
      const rowSubsCount = (subs || []).filter(
        (s: any) => s.task_id === row.id && (s.class_id === cid || (!s.class_id && rowClassIds.length === 1))
      ).length
      assignments.push({
        classId: cid,
        className: cls?.name || cid,
        taskId: row.id,
        studentCount: cls?.student_count ?? 0,
        submittedCount: rowSubsCount,
      })
    }
  }

  assignments.sort((a, b) =>
    a.className.localeCompare(b.className, undefined, { numeric: true, sensitivity: 'base' })
  )

  return jsonResponse({ success: true, data: assignments })
}

export async function handleDeleteTask(
  supabaseAdmin: SupabaseClient,
  ctx: TaskCallerContext,
  taskId: string,
  classIds?: string[]
): Promise<Response> {
  if (!taskId) return errorResponse('Task ID is required.', 400)

  const { data: existing, error: fetchErr } = await supabaseAdmin
    .from('tasks')
    .select('*')
    .eq('id', taskId)
    .maybeSingle()

  if (fetchErr) return errorResponse(fetchErr.message, 500)
  if (!existing) return jsonResponse({ success: true, deletedTaskIds: [], updatedTaskIds: [], deletedClassIds: [] })

  const allowed = await canAccessTaskRow(supabaseAdmin, ctx, existing)
  if (!allowed) return errorResponse('Unauthorized: Cannot delete this task.', 403)

  // Legacy full-row delete when no classIds are specified
  if (!Array.isArray(classIds)) {
    const { error } = await supabaseAdmin.from('tasks').delete().eq('id', taskId)
    if (error) return errorResponse(`Failed to delete task: ${error.message}`, 500)

    await refreshTaskCaches(supabaseAdmin, taskId, 'delete', {
      departmentId: ctx.departmentId,
      subjectId: existing.subject_id,
      crId: existing.cr_id,
    })

    return jsonResponse({
      success: true,
      deletedTaskIds: [taskId],
      updatedTaskIds: [],
      deletedClassIds: extractTaskClassIds(existing),
    })
  }

  const targetDeleteClassIds = Array.from(
    new Set(classIds.map((c) => String(c).trim()).filter(Boolean))
  )
  if (targetDeleteClassIds.length === 0) {
    return errorResponse('Please select at least one class to delete the task from.', 400)
  }
  const deleteClassSet = new Set(targetDeleteClassIds)

  const siblingRows = await findSiblingTaskRows(supabaseAdmin, existing)
  const authorizedRows: any[] = []
  for (const row of siblingRows) {
    if (await canAccessTaskRow(supabaseAdmin, ctx, row)) {
      authorizedRows.push(row)
    }
  }

  const { data: targetDeptClasses = [] } = await supabaseAdmin
    .from('department_classes')
    .select('id, name, assigned_roll_numbers')
    .in('id', targetDeleteClassIds)

  const deleteClassNameSet = new Set(
    (targetDeptClasses || []).map((c: any) => String(c.name || '').trim().toLowerCase()).filter(Boolean)
  )
  const deletedRollNumbers = Array.from(
    new Set(
      (targetDeptClasses || []).flatMap((c: any) =>
        Array.isArray(c.assigned_roll_numbers) ? c.assigned_roll_numbers.map((r: any) => String(r).trim()) : []
      )
    )
  )

  const deletedTaskIds: string[] = []
  const updatedTaskIds: string[] = []

  for (const row of authorizedRows) {
    const rowClassIds = extractTaskClassIds(row)
    const touchesRow = rowClassIds.some((cid) => deleteClassSet.has(cid))
    if (!touchesRow) continue

    const remainingClassIds = rowClassIds.filter((cid) => !deleteClassSet.has(cid))

    if (remainingClassIds.length === 0) {
      // All class associations on this task row are deleted -> delete the task row (cascades its submissions & notifications)
      const { error: delErr } = await supabaseAdmin.from('tasks').delete().eq('id', row.id)
      if (delErr) return errorResponse(`Failed to delete task: ${delErr.message}`, 500)

      deletedTaskIds.push(row.id)
      await refreshTaskCaches(supabaseAdmin, row.id, 'delete', {
        departmentId: ctx.departmentId,
        subjectId: row.subject_id,
        crId: row.cr_id,
      })
    } else {
      // Partial class deletion on a shared task row -> remove only selected classes, preserve remaining classes & their submissions/notifications
      const existingClassIdsArr: string[] = Array.isArray(row.class_ids) ? row.class_ids.map(String) : []
      const nextClassIdsArr = existingClassIdsArr.filter(
        (val) => !deleteClassSet.has(val) && !deleteClassNameSet.has(val.trim().toLowerCase())
      )
      const nextPrimaryClassId = remainingClassIds[0] || null

      const { error: updErr } = await supabaseAdmin
        .from('tasks')
        .update({
          class_id: nextPrimaryClassId,
          class_ids: nextClassIdsArr,
          updated_at: new Date().toISOString(),
        })
        .eq('id', row.id)

      if (updErr) return errorResponse(`Failed to update task classes: ${updErr.message}`, 500)

      // Remove notifications scoped to the deleted classes for this shared task
      await supabaseAdmin
        .from('notifications')
        .delete()
        .eq('task_id', row.id)
        .in('class_id', targetDeleteClassIds)

      // Remove submissions belonging to students in the deleted classes
      if (deletedRollNumbers.length > 0) {
        await supabaseAdmin
          .from('task_submissions')
          .delete()
          .eq('task_id', row.id)
          .in('roll_number', deletedRollNumbers)
      }

      updatedTaskIds.push(row.id)
      await refreshTaskCaches(supabaseAdmin, row.id, 'update', {
        departmentId: ctx.departmentId,
        subjectId: row.subject_id,
        crId: row.cr_id,
      })
    }
  }

  return jsonResponse({
    success: true,
    deletedTaskIds,
    updatedTaskIds,
    deletedClassIds: targetDeleteClassIds,
  })
}

async function syncTaskFacultyAccess(
  supabaseAdmin: SupabaseClient,
  taskId: string,
  facultyIds: string[],
  grantedByUserId: string | null
): Promise<string[]> {
  const candidateIds = Array.from(
    new Set(
      (facultyIds || [])
        .map((id) => String(id || '').trim())
        .filter((id) => UUID_REGEX.test(id))
    )
  )

  let validIds: string[] = []
  if (candidateIds.length > 0) {
    const { data: existingFac = [], error: facErr } = await supabaseAdmin
      .from('faculty_profiles')
      .select('id')
      .in('id', candidateIds)
    if (facErr) throw new Error(`Failed to verify faculty accounts: ${facErr.message}`)
    validIds = (existingFac || []).map((f: any) => String(f.id))
  }

  if (validIds.length === 0) {
    const { error: delErr } = await supabaseAdmin
      .from('task_faculty_access')
      .delete()
      .eq('task_id', taskId)
    if (delErr) throw new Error(`Failed to clear faculty access: ${delErr.message}`)
    return []
  }

  const { data: currentRows = [], error: curErr } = await supabaseAdmin
    .from('task_faculty_access')
    .select('faculty_id')
    .eq('task_id', taskId)
  if (curErr) throw new Error(`Failed to load current faculty access: ${curErr.message}`)

  const currentSet = new Set((currentRows || []).map((r: any) => String(r.faculty_id)))
  const targetSet = new Set(validIds)

  const toRemove = Array.from(currentSet).filter((id) => !targetSet.has(id))
  const toAdd = validIds.filter((id) => !currentSet.has(id))

  if (toRemove.length > 0) {
    const { error: delErr } = await supabaseAdmin
      .from('task_faculty_access')
      .delete()
      .eq('task_id', taskId)
      .in('faculty_id', toRemove)
    if (delErr) throw new Error(`Failed to revoke faculty access: ${delErr.message}`)
  }

  if (toAdd.length > 0) {
    const grantedBy = grantedByUserId && UUID_REGEX.test(grantedByUserId) ? grantedByUserId : null
    const insertRows = toAdd.map((facultyId) => ({
      task_id: taskId,
      faculty_id: facultyId,
      granted_by: grantedBy,
    }))
    const { error: insErr } = await supabaseAdmin
      .from('task_faculty_access')
      .upsert(insertRows, { onConflict: 'task_id,faculty_id', ignoreDuplicates: true })
    if (insErr) throw new Error(`Failed to grant faculty access: ${insErr.message}`)
  }

  return validIds
}

async function enrichAdminTaskList(
  supabaseAdmin: SupabaseClient,
  rows: any[],
  includeGrantedFacultyIds: boolean
): Promise<any[]> {
  const tasks = (rows || []).map(mapRowToTask)
  if (tasks.length === 0) return []

  const taskIds = tasks.map((t: any) => t.id)
  const allClassIds = Array.from(
    new Set(
      tasks.flatMap((t: any) => [t.classId, ...(t.classIds || [])].filter((id: any) => id && UUID_REGEX.test(String(id))))
    )
  )

  const [{ data: classes = [] }, { data: subs = [] }, { data: depts = [] }, { data: years = [] }, accessRes] =
    await Promise.all([
      allClassIds.length > 0
        ? supabaseAdmin.from('department_classes').select('id, name, student_count, department_id, year_id').in('id', allClassIds)
        : Promise.resolve({ data: [] }),
      supabaseAdmin.from('task_submissions').select('task_id, class_id, roll_number, submitted').in('task_id', taskIds).eq('submitted', true),
      supabaseAdmin.from('departments').select('id, name'),
      supabaseAdmin.from('academic_years').select('id, name'),
      includeGrantedFacultyIds
        ? supabaseAdmin.from('task_faculty_access').select('task_id, faculty_id').in('task_id', taskIds)
        : Promise.resolve({ data: [] }),
    ])

  const classMap = new Map<string, any>((classes || []).map((c: any) => [String(c.id), c]))
  const deptMap = new Map<string, string>((depts || []).map((d: any) => [String(d.id), d.name]))
  const yearMap = new Map<string, string>((years || []).map((y: any) => [String(y.id), y.name]))

  const grantedByTask = new Map<string, string[]>()
  if (includeGrantedFacultyIds) {
    for (const row of accessRes.data || []) {
      const tid = String(row.task_id)
      const list = grantedByTask.get(tid) || []
      list.push(String(row.faculty_id))
      grantedByTask.set(tid, list)
    }
  }

  return tasks.map((t: any) => {
    const tClassIds = Array.from(new Set([t.classId, ...(t.classIds || [])].filter((id: any) => id && UUID_REGEX.test(String(id)))))
    const assignedClasses = tClassIds
      .map((cid) => classMap.get(String(cid)))
      .filter(Boolean)
      .map((c: any) => ({ id: c.id, name: c.name, studentCount: c.student_count || 0 }))

    const totalStudents = assignedClasses.reduce((acc, c) => acc + (c.studentCount || 0), 0)
    const taskSubs = (subs || []).filter((s: any) => s.task_id === t.id)
    const submittedCount = taskSubs.length

    return {
      ...t,
      departmentName: t.departmentId ? deptMap.get(String(t.departmentId)) || null : null,
      yearName: t.yearId ? yearMap.get(String(t.yearId)) || null : null,
      assignedClasses,
      totalStudents,
      submittedCount,
      ...(includeGrantedFacultyIds ? { grantedFacultyIds: grantedByTask.get(t.id) || [] } : {}),
    }
  })
}

export async function handleGetAdminTasks(
  supabaseAdmin: SupabaseClient,
  ctx: TaskCallerContext,
  filters?: { departmentId?: string; yearId?: string; createdByRole?: string }
): Promise<Response> {
  if (!ctx.isAdmin) {
    return errorResponse('Unauthorized: Administrator privileges required.', 403)
  }

  let query = supabaseAdmin
    .from('tasks')
    .select('*, subjects(name)')
    .order('created_at', { ascending: false })

  if (filters?.createdByRole) {
    query = query.eq('created_by_role', filters.createdByRole)
  } else {
    query = query.eq('created_by_role', 'admin')
  }
  if (filters?.departmentId) {
    query = query.eq('department_id', filters.departmentId)
  }
  if (filters?.yearId) {
    query = query.eq('year_id', filters.yearId)
  }

  const { data: rows = [], error } = await query
  if (error) return errorResponse(`Failed to load admin tasks: ${error.message}`, 500)

  const enriched = await enrichAdminTaskList(supabaseAdmin, rows || [], true)
  return jsonResponse({ success: true, data: enriched })
}

export async function handleGetFacultySharedTasks(
  supabaseAdmin: SupabaseClient,
  ctx: TaskCallerContext
): Promise<Response> {
  if (ctx.role !== 'faculty' || !ctx.facultyId) {
    return errorResponse('Unauthorized: Faculty privileges required.', 403)
  }

  const { data: facProfile } = await supabaseAdmin
    .from('faculty_profiles')
    .select('id, is_active')
    .eq('id', ctx.facultyId)
    .maybeSingle()

  if (!facProfile || !facProfile.is_active) {
    return errorResponse('Unauthorized: Faculty account is inactive or not found.', 403)
  }

  const { data: accessRows = [], error: accessErr } = await supabaseAdmin
    .from('task_faculty_access')
    .select('task_id')
    .eq('faculty_id', ctx.facultyId)

  if (accessErr) {
    return errorResponse(`Failed to load shared task permissions: ${accessErr.message}`, 500)
  }

  const sharedTaskIds = Array.from(new Set((accessRows || []).map((r: any) => String(r.task_id))))
  if (sharedTaskIds.length === 0) {
    return jsonResponse({ success: true, data: [] })
  }

  const { data: rows = [], error: tasksErr } = await supabaseAdmin
    .from('tasks')
    .select('*, subjects(name)')
    .in('id', sharedTaskIds)
    .order('created_at', { ascending: false })

  if (tasksErr) {
    return errorResponse(`Failed to load shared tasks: ${tasksErr.message}`, 500)
  }

  const enriched = await enrichAdminTaskList(supabaseAdmin, rows || [], false)
  return jsonResponse({ success: true, data: enriched })
}

export async function handleGetTaskFacultyAccess(
  supabaseAdmin: SupabaseClient,
  ctx: TaskCallerContext,
  taskId: string
): Promise<Response> {
  if (!ctx.isAdmin) {
    return errorResponse('Unauthorized: Administrator privileges required.', 403)
  }
  if (!taskId || !UUID_REGEX.test(taskId)) {
    return errorResponse('Valid Task ID is required.', 400)
  }

  const { data: rows = [], error } = await supabaseAdmin
    .from('task_faculty_access')
    .select('faculty_id')
    .eq('task_id', taskId)

  if (error) {
    return errorResponse(`Failed to load task faculty access: ${error.message}`, 500)
  }

  return jsonResponse({
    success: true,
    data: {
      taskId,
      facultyIds: (rows || []).map((r: any) => String(r.faculty_id)),
    },
  })
}

export async function handleSetTaskFacultyAccess(
  supabaseAdmin: SupabaseClient,
  ctx: TaskCallerContext,
  taskId: string,
  facultyIds: string[]
): Promise<Response> {
  if (!ctx.isAdmin) {
    return errorResponse('Unauthorized: Administrator privileges required.', 403)
  }
  if (!taskId || !UUID_REGEX.test(taskId)) {
    return errorResponse('Valid Task ID is required.', 400)
  }

  const { data: taskRow, error: taskErr } = await supabaseAdmin
    .from('tasks')
    .select('id')
    .eq('id', taskId)
    .maybeSingle()

  if (taskErr) return errorResponse(`Failed to verify task: ${taskErr.message}`, 500)
  if (!taskRow) return errorResponse('Task not found.', 404)

  try {
    const savedIds = await syncTaskFacultyAccess(supabaseAdmin, taskId, facultyIds || [], ctx.userId)
    return jsonResponse({
      success: true,
      data: {
        taskId,
        facultyIds: savedIds,
      },
    })
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Failed to update faculty access.'
    return errorResponse(msg, 500)
  }
}

export async function handleGetAdminTaskReport(
  supabaseAdmin: SupabaseClient,
  ctx: TaskCallerContext,
  taskId: string
): Promise<Response> {
  if (!taskId) return errorResponse('Task ID is required.', 400)

  if (!ctx.isAdmin) {
    if (ctx.role === 'faculty' && ctx.facultyId) {
      const [{ data: facProfile }, { data: accessGrant }] = await Promise.all([
        supabaseAdmin
          .from('faculty_profiles')
          .select('id, is_active')
          .eq('id', ctx.facultyId)
          .maybeSingle(),
        supabaseAdmin
          .from('task_faculty_access')
          .select('id')
          .eq('task_id', taskId)
          .eq('faculty_id', ctx.facultyId)
          .maybeSingle(),
      ])

      if (!facProfile || !facProfile.is_active || !accessGrant) {
        return errorResponse('Unauthorized: You do not have access to this task report.', 403)
      }
    } else {
      return errorResponse('Unauthorized: Administrator or granted faculty privileges required.', 403)
    }
  }

  const { data: taskRow, error: taskErr } = await supabaseAdmin
    .from('tasks')
    .select('*, subjects(name)')
    .eq('id', taskId)
    .maybeSingle()

  if (taskErr) return errorResponse(`Failed to load task: ${taskErr.message}`, 500)
  if (!taskRow) return errorResponse('Task not found.', 404)

  const mappedTask = mapRowToTask(taskRow)
  const classIds = extractTaskClassIds(taskRow)

  let classesQuery = supabaseAdmin
    .from('department_classes')
    .select('id, name, department_id, year_id, student_count, assigned_roll_numbers')

  if (classIds.length > 0) {
    classesQuery = classesQuery.in('id', classIds)
  } else if (taskRow.department_id && taskRow.year_id) {
    classesQuery = classesQuery.eq('department_id', taskRow.department_id).eq('year_id', taskRow.year_id)
  } else if (taskRow.department_id) {
    classesQuery = classesQuery.eq('department_id', taskRow.department_id)
  }

  const [{ data: deptClasses = [] }, { data: subs = [] }, deptRes, yearRes] = await Promise.all([
    classIds.length > 0 || taskRow.department_id ? classesQuery : Promise.resolve({ data: [] }),
    supabaseAdmin.from('task_submissions').select('*').eq('task_id', taskId),
    taskRow.department_id
      ? supabaseAdmin.from('departments').select('name').eq('id', taskRow.department_id).maybeSingle()
      : Promise.resolve({ data: null }),
    taskRow.year_id
      ? supabaseAdmin.from('academic_years').select('name').eq('id', taskRow.year_id).maybeSingle()
      : Promise.resolve({ data: null }),
  ])

  const sortedClasses = [...(deptClasses || [])].sort((a: any, b: any) =>
    String(a.name).localeCompare(String(b.name), undefined, { numeric: true, sensitivity: 'base' })
  )

  const targetClassIds = sortedClasses.map((c: any) => String(c.id))
  const { data: studentsRows = [] } =
    targetClassIds.length > 0
      ? await supabaseAdmin
          .from('students')
          .select('id, class_id, roll_number, name, entry_type')
          .in('class_id', targetClassIds)
          .order('roll_number', { ascending: true })
      : { data: [] }

  const subsByClassAndRoll = new Map<string, any>()
  const legacySubsByRoll = new Map<string, any>()
  for (const s of subs || []) {
    if (!s.submitted) continue
    const rollKey = String(s.roll_number || '').trim().toUpperCase()
    const cid = String(s.class_id || '').trim()
    if (cid) {
      subsByClassAndRoll.set(`${cid}:${rollKey}`, s)
    } else {
      legacySubsByRoll.set(rollKey, s)
    }
  }

  let overallTotal = 0
  let overallSubmitted = 0

  const sections = sortedClasses.map((cls: any) => {
    const cid = String(cls.id)
    const clsStudents = (studentsRows || []).filter((st: any) => String(st.class_id) === cid)

    // Fallback to assigned_roll_numbers if students table has fewer entries
    const studentByRoll = new Map<string, any>()
    for (const st of clsStudents) {
      const rKey = String(st.roll_number || '').trim().toUpperCase()
      if (rKey) studentByRoll.set(rKey, st)
    }
    if (Array.isArray(cls.assigned_roll_numbers)) {
      for (const r of cls.assigned_roll_numbers) {
        const cleanR = String(r || '').trim()
        const rKey = cleanR.toUpperCase()
        if (rKey && !studentByRoll.has(rKey)) {
          studentByRoll.set(rKey, {
            id: `roll:${cid}:${rKey}`,
            class_id: cid,
            roll_number: cleanR,
            name: null,
          })
        }
      }
    }

    const mappedStudents = Array.from(studentByRoll.values())
      .sort((a: any, b: any) =>
        String(a.roll_number).localeCompare(String(b.roll_number), undefined, { numeric: true, sensitivity: 'base' })
      )
      .map((st: any) => {
        const rKey = String(st.roll_number).trim().toUpperCase()
        const sub = subsByClassAndRoll.get(`${cid}:${rKey}`) || legacySubsByRoll.get(rKey) || null
        const isSubmitted = Boolean(sub?.submitted)
        return {
          id: String(st.id),
          classId: cid,
          className: cls.name,
          rollNumber: st.roll_number,
          name: st.name?.trim() || null,
          submitted: isSubmitted,
          submissionDate: isSubmitted ? sub.submission_date : null,
          responseText: isSubmitted ? sub.response_text ?? null : null,
          formAnswers: isSubmitted ? sub.form_answers ?? null : null,
          formEvaluation: isSubmitted ? sub.form_evaluation ?? null : null,
          respondedAt: isSubmitted ? sub.responded_at ?? null : null,
        }
      })

    const secTotal = mappedStudents.length
    const secSubmitted = mappedStudents.filter((s) => s.submitted).length
    const secPending = Math.max(0, secTotal - secSubmitted)

    overallTotal += secTotal
    overallSubmitted += secSubmitted

    return {
      classId: cid,
      className: cls.name,
      totalStudents: secTotal,
      submittedCount: secSubmitted,
      pendingCount: secPending,
      completionPercentage: secTotal > 0 ? Math.round((secSubmitted / secTotal) * 100) : 0,
      students: mappedStudents,
    }
  })

  const overallPending = Math.max(0, overallTotal - overallSubmitted)
  const overallPct = overallTotal > 0 ? Math.round((overallSubmitted / overallTotal) * 100) : 0

  let grantedFacultyIds: string[] | undefined
  if (ctx.isAdmin) {
    const { data: grantRows = [] } = await supabaseAdmin
      .from('task_faculty_access')
      .select('faculty_id')
      .eq('task_id', taskId)
    grantedFacultyIds = (grantRows || []).map((r: any) => String(r.faculty_id))
  }

  return jsonResponse({
    success: true,
    data: {
      task: mappedTask,
      departmentName: deptRes.data?.name || null,
      yearName: yearRes.data?.name || null,
      ...(grantedFacultyIds !== undefined ? { grantedFacultyIds } : {}),
      summary: {
        totalStudents: overallTotal,
        submittedCount: overallSubmitted,
        pendingCount: overallPending,
        completionPercentage: overallPct,
        sectionCount: sections.length,
      },
      sections,
    },
  })
}

export async function handleGetOrCreateShareLink(
  supabaseAdmin: SupabaseClient,
  ctx: TaskCallerContext,
  taskId: string
): Promise<Response> {
  if (!ctx.isAdmin && ctx.role !== 'cr') {
    return errorResponse('Unauthorized: Only Admin or CR users can manage form share links.', 403)
  }
  if (!taskId || !UUID_REGEX.test(taskId)) {
    return errorResponse('Valid Task ID is required.', 400)
  }

  const { data: taskRow, error: taskErr } = await supabaseAdmin
    .from('tasks')
    .select('*')
    .eq('id', taskId)
    .maybeSingle()

  if (taskErr) return errorResponse(`Failed to load task: ${taskErr.message}`, 500)
  if (!taskRow) return errorResponse('Task not found.', 404)
  if (taskRow.response_type !== 'form') {
    return errorResponse('Shareable links are only supported for Form tasks.', 400)
  }

  if (!ctx.isAdmin) {
    const allowed = await canAccessTaskRow(supabaseAdmin, ctx, taskRow)
    if (!allowed) {
      return errorResponse('Unauthorized: You can only share Form tasks assigned to your class.', 403)
    }
  }

  if (taskRow.share_token_revoked) {
    return jsonResponse({
      success: true,
      data: {
        taskId,
        shareToken: null,
        revoked: true,
      },
    })
  }

  if (taskRow.share_token) {
    return jsonResponse({
      success: true,
      data: {
        taskId,
        shareToken: String(taskRow.share_token),
        revoked: false,
      },
    })
  }

  const newToken = generateShareToken()
  const { error: updErr } = await supabaseAdmin
    .from('tasks')
    .update({
      share_token: newToken,
      share_token_revoked: false,
      updated_at: new Date().toISOString(),
    })
    .eq('id', taskId)

  if (updErr) {
    return errorResponse(`Failed to generate share link: ${updErr.message}`, 500)
  }

  await refreshTaskCaches(supabaseAdmin, taskId, 'update', {
    departmentId: taskRow.department_id,
    subjectId: taskRow.subject_id,
    crId: taskRow.cr_id,
  })

  return jsonResponse({
    success: true,
    data: {
      taskId,
      shareToken: newToken,
      revoked: false,
    },
  })
}

export async function handleRegenerateShareLink(
  supabaseAdmin: SupabaseClient,
  ctx: TaskCallerContext,
  taskId: string
): Promise<Response> {
  if (!ctx.isAdmin) {
    return errorResponse('Unauthorized: Administrator privileges required to regenerate share links.', 403)
  }
  if (!taskId || !UUID_REGEX.test(taskId)) {
    return errorResponse('Valid Task ID is required.', 400)
  }

  const { data: taskRow, error: taskErr } = await supabaseAdmin
    .from('tasks')
    .select('id, response_type, department_id, subject_id, cr_id')
    .eq('id', taskId)
    .maybeSingle()

  if (taskErr) return errorResponse(`Failed to load task: ${taskErr.message}`, 500)
  if (!taskRow) return errorResponse('Task not found.', 404)
  if (taskRow.response_type !== 'form') {
    return errorResponse('Shareable links are only supported for Form tasks.', 400)
  }

  const newToken = generateShareToken()
  const { error: updErr } = await supabaseAdmin
    .from('tasks')
    .update({
      share_token: newToken,
      share_token_revoked: false,
      updated_at: new Date().toISOString(),
    })
    .eq('id', taskId)

  if (updErr) {
    return errorResponse(`Failed to regenerate share link: ${updErr.message}`, 500)
  }

  await refreshTaskCaches(supabaseAdmin, taskId, 'update', {
    departmentId: taskRow.department_id,
    subjectId: taskRow.subject_id,
    crId: taskRow.cr_id,
  })

  return jsonResponse({
    success: true,
    data: {
      taskId,
      shareToken: newToken,
      revoked: false,
    },
  })
}

export async function handleRevokeShareLink(
  supabaseAdmin: SupabaseClient,
  ctx: TaskCallerContext,
  taskId: string
): Promise<Response> {
  if (!ctx.isAdmin) {
    return errorResponse('Unauthorized: Administrator privileges required to revoke share links.', 403)
  }
  if (!taskId || !UUID_REGEX.test(taskId)) {
    return errorResponse('Valid Task ID is required.', 400)
  }

  const { data: taskRow, error: taskErr } = await supabaseAdmin
    .from('tasks')
    .select('id, response_type, department_id, subject_id, cr_id')
    .eq('id', taskId)
    .maybeSingle()

  if (taskErr) return errorResponse(`Failed to load task: ${taskErr.message}`, 500)
  if (!taskRow) return errorResponse('Task not found.', 404)
  if (taskRow.response_type !== 'form') {
    return errorResponse('Shareable links are only supported for Form tasks.', 400)
  }

  const { error: updErr } = await supabaseAdmin
    .from('tasks')
    .update({
      share_token_revoked: true,
      updated_at: new Date().toISOString(),
    })
    .eq('id', taskId)

  if (updErr) {
    return errorResponse(`Failed to revoke share link: ${updErr.message}`, 500)
  }

  await refreshTaskCaches(supabaseAdmin, taskId, 'update', {
    departmentId: taskRow.department_id,
    subjectId: taskRow.subject_id,
    crId: taskRow.cr_id,
  })

  return jsonResponse({
    success: true,
    data: {
      taskId,
      shareToken: null,
      revoked: true,
    },
  })
}
