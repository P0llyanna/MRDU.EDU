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
import { refreshSubmissionCaches } from "../../_shared/targetedUpdates.ts"

async function invalidateSubmissionCaches(
  supabaseAdmin: SupabaseClient,
  taskId: string,
  rollNumber: string
): Promise<void> {
  await refreshSubmissionCaches(supabaseAdmin, taskId, rollNumber)
}

function mapRowToSubmission(row: any) {
  return {
    id: row.id,
    taskId: row.task_id,
    rollNumber: String(row.roll_number),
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

export async function handleGetTaskSubmissions(
  supabaseAdmin: SupabaseClient,
  ctx: TaskCallerContext,
  taskId: string
): Promise<Response> {
  if (!taskId) return jsonResponse({ success: true, data: [] })

  const { data: taskRow } = await supabaseAdmin
    .from('tasks')
    .select('*')
    .eq('id', taskId)
    .maybeSingle()

  if (taskRow && !(await canAccessTaskRow(supabaseAdmin, ctx, taskRow))) {
    return errorResponse('Unauthorized: Cannot access submissions for this task.', 403)
  }

  const allowedClassSet = new Set([ctx.crClassId, ...(ctx.crClassAliases || [])].filter(Boolean))

  const cacheKey = cacheKeys.taskSubmissions(taskId)
  const cached = await cacheGet<any[]>(cacheKey)
  if (cached) {
    const filtered =
      ctx.role === 'cr' && allowedClassSet.size > 0
        ? cached.filter((s: any) => !s.classId || allowedClassSet.has(String(s.classId)))
        : cached
    return jsonResponse({ success: true, data: filtered }, 200, { 'X-Cache': 'HIT' })
  }

  const { data, error } = await supabaseAdmin
    .from('task_submissions')
    .select('*')
    .eq('task_id', taskId)

  if (error) return errorResponse(`Failed to load submissions: ${error.message}`, 500)
  const mapped = (data || []).map(mapRowToSubmission)
  const cycle = await getOrInitActiveCycle()
  await cacheSet(cacheKey, mapped, getRemainingCycleTtlSeconds(cycle))
  const filtered =
    ctx.role === 'cr' && allowedClassSet.size > 0
      ? mapped.filter((s: any) => !s.classId || allowedClassSet.has(String(s.classId)))
      : mapped
  return jsonResponse({ success: true, data: filtered }, 200, { 'X-Cache': 'MISS' })
}

export async function handleGetAllSubmissionsForCR(
  supabaseAdmin: SupabaseClient,
  ctx: TaskCallerContext,
  crId?: string
): Promise<Response> {
  const targetCrId = crId || (!ctx.isAdmin ? ctx.userId : undefined)

  if (targetCrId) {
    if (!ctx.isAdmin && targetCrId !== ctx.userId) {
      return errorResponse('Unauthorized: Cannot access submissions for another CR.', 403)
    }

    const { data: userTasks, error: taskErr } = await supabaseAdmin
      .from('tasks')
      .select('id')
      .eq('cr_id', targetCrId)

    if (taskErr) return errorResponse(`Failed to load tasks: ${taskErr.message}`, 500)
    if (!userTasks || userTasks.length === 0) return jsonResponse({ success: true, data: [] })

    const taskIds = userTasks.map((t: any) => t.id)
    const { data, error } = await supabaseAdmin
      .from('task_submissions')
      .select('*')
      .in('task_id', taskIds)

    if (error) return errorResponse(`Failed to load submissions: ${error.message}`, 500)
    return jsonResponse({ success: true, data: (data || []).map(mapRowToSubmission) })
  }

  const { data, error } = await supabaseAdmin.from('task_submissions').select('*')
  if (error) return errorResponse(`Failed to load submissions: ${error.message}`, 500)
  return jsonResponse({ success: true, data: (data || []).map(mapRowToSubmission) })
}

export async function handleGetAllSubmissionsForTasks(
  supabaseAdmin: SupabaseClient,
  ctx: TaskCallerContext,
  taskIds: string[]
): Promise<Response> {
  if (!taskIds || taskIds.length === 0) return jsonResponse({ success: true, data: [] })

  const { data, error } = await supabaseAdmin
    .from('task_submissions')
    .select('*')
    .in('task_id', taskIds)

  if (error) return errorResponse(`Failed to load submissions: ${error.message}`, 500)
  const mapped = (data || []).map(mapRowToSubmission)
  const allowedClassSet = new Set([ctx.crClassId, ...(ctx.crClassAliases || [])].filter(Boolean))
  const filtered =
    ctx.role === 'cr' && allowedClassSet.size > 0
      ? mapped.filter((s: any) => !s.classId || allowedClassSet.has(String(s.classId)))
      : mapped
  return jsonResponse({ success: true, data: filtered })
}

export async function handleRecordSubmission(
  supabaseAdmin: SupabaseClient,
  ctx: TaskCallerContext,
  taskId: string,
  rollNumber: string,
  submissionDate: string
): Promise<Response> {
  if (!taskId || !rollNumber) {
    return errorResponse('Task ID and roll number are required.', 400)
  }

  const { data: taskRow } = await supabaseAdmin
    .from('tasks')
    .select('*')
    .eq('id', taskId)
    .maybeSingle()

  if (taskRow && !(await canAccessTaskRow(supabaseAdmin, ctx, taskRow))) {
    return errorResponse('Unauthorized: Cannot modify submissions for this task.', 403)
  }

  const effectiveClassId = ctx.role === 'cr' && ctx.crClassId ? ctx.crClassId : ''

  try {
    const { data, error } = await supabaseAdmin.rpc('record_task_submission_for_class', {
      p_task_id: taskId,
      p_roll_number: rollNumber,
      p_submission_date: submissionDate,
      p_class_id: effectiveClassId,
    })

    if (!error && data) {
      const res = typeof data === 'string' ? JSON.parse(data) : data
      if (!res.alreadySubmitted) {
        await invalidateSubmissionCaches(supabaseAdmin, taskId, rollNumber)
      }
      return jsonResponse({
        success: true,
        submitted: res.submitted ?? true,
        submissionDate: res.submissionDate || submissionDate,
        alreadySubmitted: res.alreadySubmitted ?? false,
      })
    }
  } catch {
    // Fall through to direct atomic upsert
  }

  const { data: existing } = await supabaseAdmin
    .from('task_submissions')
    .select('submission_date, submitted')
    .eq('task_id', taskId)
    .eq('roll_number', rollNumber)
    .eq('class_id', effectiveClassId)
    .maybeSingle()

  if (existing?.submitted) {
    return jsonResponse({
      success: true,
      submitted: true,
      submissionDate: existing.submission_date || submissionDate,
      alreadySubmitted: true,
    })
  }

  const { error: upsertErr } = await supabaseAdmin
    .from('task_submissions')
    .upsert(
      {
        task_id: taskId,
        roll_number: rollNumber,
        class_id: effectiveClassId,
        status: 'completed',
        submitted: true,
        submission_date: submissionDate,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'task_id,roll_number,class_id' }
    )

  if (upsertErr) return errorResponse(`Failed to record submission: ${upsertErr.message}`, 500)

  await invalidateSubmissionCaches(supabaseAdmin, taskId, rollNumber)

  return jsonResponse({
    success: true,
    submitted: true,
    submissionDate,
    alreadySubmitted: false,
  })
}

export async function handleUnmarkSubmission(
  supabaseAdmin: SupabaseClient,
  ctx: TaskCallerContext,
  taskId: string,
  rollNumber: string
): Promise<Response> {
  if (!taskId || !rollNumber) {
    return errorResponse('Task ID and roll number are required.', 400)
  }

  const { data: taskRow } = await supabaseAdmin
    .from('tasks')
    .select('*')
    .eq('id', taskId)
    .maybeSingle()

  if (taskRow && !(await canAccessTaskRow(supabaseAdmin, ctx, taskRow))) {
    return errorResponse('Unauthorized: Cannot modify submissions for this task.', 403)
  }

  let delQuery = supabaseAdmin
    .from('task_submissions')
    .delete()
    .eq('task_id', taskId)
    .eq('roll_number', rollNumber)

  if (ctx.role === 'cr' && ctx.crClassId) {
    delQuery = delQuery.in('class_id', [ctx.crClassId, ''])
  }

  const { error } = await delQuery

  if (error) return errorResponse(`Failed to unmark submission: ${error.message}`, 500)
  await invalidateSubmissionCaches(supabaseAdmin, taskId, rollNumber)
  return jsonResponse({ success: true, submitted: false, submissionDate: null })
}

export async function handleUpdateSubmissionDate(
  supabaseAdmin: SupabaseClient,
  ctx: TaskCallerContext,
  taskId: string,
  rollNumber: string,
  submissionDate: string | null
): Promise<Response> {
  if (!taskId || !rollNumber) {
    return errorResponse('Task ID and roll number are required.', 400)
  }

  const { data: taskRow } = await supabaseAdmin
    .from('tasks')
    .select('*')
    .eq('id', taskId)
    .maybeSingle()

  if (taskRow && !(await canAccessTaskRow(supabaseAdmin, ctx, taskRow))) {
    return errorResponse('Unauthorized: Cannot modify submissions for this task.', 403)
  }

  const effectiveClassId = ctx.role === 'cr' && ctx.crClassId ? ctx.crClassId : ''

  if (!submissionDate || submissionDate.trim() === '' || submissionDate === '—') {
    let delQuery = supabaseAdmin
      .from('task_submissions')
      .delete()
      .eq('task_id', taskId)
      .eq('roll_number', rollNumber)
    if (effectiveClassId) {
      delQuery = delQuery.in('class_id', [effectiveClassId, ''])
    }
    const { error } = await delQuery

    if (error) return errorResponse(`Failed to remove submission: ${error.message}`, 500)
    await invalidateSubmissionCaches(supabaseAdmin, taskId, rollNumber)
    return jsonResponse({ success: true, submitted: false, submissionDate: null })
  }

  let dateToUse = submissionDate.trim()
  const ddmmyyyyMatch = dateToUse.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/)
  if (ddmmyyyyMatch) {
    const day = ddmmyyyyMatch[1].padStart(2, '0')
    const month = ddmmyyyyMatch[2].padStart(2, '0')
    const year = ddmmyyyyMatch[3]
    dateToUse = `${year}-${month}-${day}`
  }

  const { error } = await supabaseAdmin
    .from('task_submissions')
    .upsert(
      {
        task_id: taskId,
        roll_number: rollNumber,
        class_id: effectiveClassId,
        status: 'completed',
        submitted: true,
        submission_date: dateToUse,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'task_id,roll_number,class_id' }
    )

  if (error) return errorResponse(`Failed to update submission date: ${error.message}`, 500)
  await invalidateSubmissionCaches(supabaseAdmin, taskId, rollNumber)
  return jsonResponse({ success: true, submitted: true, submissionDate: dateToUse })
}
