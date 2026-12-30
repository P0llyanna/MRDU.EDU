import type { SupabaseClient } from "jsr:@supabase/supabase-js@2"
import { jsonResponse, errorResponse } from "../utils/response.ts"
import { resolveClassSizeForCR } from "../utils/rollMatcher.ts"
import {
  acquireLock,
  cacheGet,
  cacheKeys,
  cacheMGet,
  cacheSet,
  cacheSetAdd,
  getOrInitActiveCycle,
  getRemainingCycleTtlSeconds,
  releaseLock,
} from "../../_shared/cache.ts"

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const delay = (ms: number) => new Promise((r) => setTimeout(r, ms))

interface CachedTaskDetailsEntry {
  payload: Record<string, unknown>
  _meta: {
    cycleId?: string
    taskEpoch: number
    globalEpoch: number
    updatedAtMs?: number
    cachedAt?: number
  }
}

export async function handleGetTaskDetails(
  supabaseAdmin: SupabaseClient,
  rawTaskId: string,
  rawRollNumber?: string | null
): Promise<Response> {
  const cleanTaskId = (rawTaskId || '').trim()
  if (!cleanTaskId) {
    return errorResponse('Task ID is required.', 400)
  }
  if (!UUID_REGEX.test(cleanTaskId)) {
    return errorResponse('Task not found.', 404, 'not_found')
  }

  const cleanRoll = rawRollNumber ? rawRollNumber.trim() : null
  if (cleanRoll && (cleanRoll.length > 64 || !/^[a-zA-Z0-9_-]+$/.test(cleanRoll))) {
    return errorResponse('Invalid roll number format.', 400)
  }

  // Resolve canonical roll via alias cache if available
  const alias = cleanRoll
    ? await cacheGet<{ canonicalRoll: string }>(cacheKeys.rollAlias(cleanRoll))
    : null
  const cacheRoll = alias?.canonicalRoll || (cleanRoll ? cleanRoll.toUpperCase() : null)
  const detailKey = cacheKeys.studentTaskDetails(cleanTaskId, cacheRoll)
  const activeCycle = await getOrInitActiveCycle()

  const readCachedDetails = async (): Promise<CachedTaskDetailsEntry | null> => {
    const [cachedEntry, currentTaskEpoch, currentGlobalEpoch] = await cacheMGet<
      [CachedTaskDetailsEntry, number, number]
    >(detailKey, cacheKeys.taskEpoch(cleanTaskId), cacheKeys.globalEpoch())

    if (cachedEntry && cachedEntry.payload) {
      const cachedStatus = (cachedEntry.payload.studentStatus || {}) as { rollNumber?: string | null }
      if (cleanRoll && !cachedStatus.rollNumber) {
        return null
      }
      const meta = cachedEntry._meta || { taskEpoch: 0, globalEpoch: 0 }
      const cycleMatches = !meta.cycleId || meta.cycleId === activeCycle.cycleId
      if (
        cycleMatches &&
        meta.taskEpoch === Number(currentTaskEpoch ?? 0) &&
        meta.globalEpoch === Number(currentGlobalEpoch ?? 0)
      ) {
        return cachedEntry
      }
    }
    return null
  }

  const initialHit = await readCachedDetails()
  if (initialHit) {
    return jsonResponse(initialHit.payload, 200, { 'X-Cache': 'HIT' })
  }

  const lockKey = cacheKeys.fillLock(`task:${cleanTaskId}:${cacheRoll || 'ANON'}`)
  const lockToken = await acquireLock(lockKey, 5)
  if (!lockToken) {
    for (const waitMs of [80, 140]) {
      await delay(waitMs)
      const awaitedHit = await readCachedDetails()
      if (awaitedHit) {
        return jsonResponse(awaitedHit.payload, 200, { 'X-Cache': 'HIT' })
      }
    }
  }

  const persistTaskDetailsCache = async (payload: Record<string, unknown>) => {
    const ttl = getRemainingCycleTtlSeconds(activeCycle)
    const [taskEp, globalEp] = await cacheMGet<[number, number]>(
      cacheKeys.taskEpoch(cleanTaskId),
      cacheKeys.globalEpoch()
    )
    await Promise.all([
      cacheSet(
        detailKey,
        {
          payload,
          _meta: {
            cycleId: activeCycle.cycleId,
            taskEpoch: Number(taskEp ?? 0),
            globalEpoch: Number(globalEp ?? 0),
            updatedAtMs: Date.now(),
          },
        } satisfies CachedTaskDetailsEntry,
        ttl
      ),
      cacheSetAdd(cacheKeys.taskDetailRolls(cleanTaskId), [cacheRoll || "ANON"], ttl),
    ])
  }

  try {
  // 1. Primary path: authoritative RPC
  try {
    const { data, error } = await supabaseAdmin.rpc('get_student_task_details', {
      p_task_id: cleanTaskId,
      p_roll_number: cleanRoll,
    })

    if (!error && data) {
      if (!data.found) {
        return errorResponse(data.error || 'Task not found.', 404, 'not_found')
      }
      const payload = { success: true, ...data }
      await persistTaskDetailsCache(payload)
      return jsonResponse(payload, 200, { 'X-Cache': 'MISS' })
    }
  } catch {
    // Fall through to scoped server-side fallback
  }

  // 2. Scoped server-side fallback
  const { data: task, error: taskErr } = await supabaseAdmin
    .from('tasks')
    .select('*, subjects(name, code)')
    .eq('id', cleanTaskId)
    .maybeSingle()

  if (taskErr) {
    return errorResponse('Unable to connect to academic database. Please try again.', 500, 'database_error')
  }

  if (!task) {
    return errorResponse('Task not found.', 404, 'not_found')
  }

  const [{ data: cr }, { data: submissions = [] }] = await Promise.all([
    task.cr_id
      ? supabaseAdmin
          .from('cr_profiles')
          .select('department_id, class_name, starting_roll_no, ending_roll_no, le_starting_roll_no, le_ending_roll_no')
          .eq('id', task.cr_id)
          .maybeSingle()
      : Promise.resolve({ data: null }),
    supabaseAdmin
      .from('task_submissions')
      .select('roll_number, submitted, submission_date, response_text, form_answers, form_evaluation, responded_at')
      .eq('task_id', cleanTaskId),
  ])

  const cleanRollUpper = cleanRoll ? cleanRoll.toUpperCase() : null
  const studentSub = cleanRollUpper
    ? (submissions || []).find((s: any) => String(s.roll_number || '').toUpperCase() === cleanRollUpper)
    : null

  const classSize = await resolveClassSizeForCR(supabaseAdmin, cr)
  const submittedCount = (submissions || []).filter((s: any) => s.submitted).length

  const payload = {
    success: true,
    found: true,
    task: {
      id: task.id,
      crId: task.cr_id,
      name: task.name,
      description: task.description,
      dueDate: task.due_date,
      assignedTo: task.assigned_to,
      subjectId: task.subject_id,
      subjectName: task.subjects?.name || null,
      subjectCode: task.subjects?.code || null,
      className: cr?.class_name || null,
      responseType: task.response_type === 'form' ? 'form' : 'grid',
      formInstructions: task.form_instructions ?? null,
      formSchema: task.form_schema ?? null,
      departmentId: task.department_id ?? null,
      yearId: task.year_id ?? null,
      createdByRole: task.created_by_role || 'cr',
      createdAt: task.created_at,
      updatedAt: task.updated_at,
    },
    studentStatus: {
      rollNumber: cleanRollUpper,
      isSubmitted: !!studentSub?.submitted,
      submissionDate: studentSub?.submission_date || null,
      responseText: studentSub?.response_text ?? null,
      formAnswers: studentSub?.form_answers ?? null,
      formEvaluation: studentSub?.form_evaluation ?? null,
      respondedAt: studentSub?.responded_at ?? null,
    },
    stats: {
      totalStudents: classSize,
      submittedCount,
      pendingCount: Math.max(0, classSize - submittedCount),
    },
  }
  await persistTaskDetailsCache(payload)
  return jsonResponse(payload, 200, { 'X-Cache': 'MISS' })
  } finally {
    await releaseLock(lockKey, lockToken)
  }
}
