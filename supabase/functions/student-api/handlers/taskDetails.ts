import type { SupabaseClient } from "jsr:@supabase/supabase-js@2"
import { jsonResponse, errorResponse } from "../utils/response.ts"
import { calculateClassSize } from "../utils/rollMatcher.ts"
import {
  CACHE_TTLS,
  cacheGet,
  cacheKeys,
  cacheMGet,
  cacheSet,
} from "../../_shared/cache.ts"

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

interface CachedTaskDetailsEntry {
  payload: Record<string, unknown>
  _meta: {
    taskEpoch: number
    globalEpoch: number
    cachedAt: number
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

  const [cachedEntry, currentTaskEpoch, currentGlobalEpoch] = await cacheMGet<
    [CachedTaskDetailsEntry, number, number]
  >(detailKey, cacheKeys.taskEpoch(cleanTaskId), cacheKeys.globalEpoch())

  if (cachedEntry && cachedEntry.payload) {
    const meta = cachedEntry._meta || { taskEpoch: 0, globalEpoch: 0 }
    if (
      meta.taskEpoch === Number(currentTaskEpoch ?? 0) &&
      meta.globalEpoch === Number(currentGlobalEpoch ?? 0)
    ) {
      return jsonResponse(cachedEntry.payload, 200, { 'X-Cache': 'HIT' })
    }
  }

  const persistTaskDetailsCache = async (payload: Record<string, unknown>) => {
    const [taskEp, globalEp] = await cacheMGet<[number, number]>(
      cacheKeys.taskEpoch(cleanTaskId),
      cacheKeys.globalEpoch()
    )
    await cacheSet(
      detailKey,
      {
        payload,
        _meta: {
          taskEpoch: Number(taskEp ?? 0),
          globalEpoch: Number(globalEp ?? 0),
          cachedAt: Date.now(),
        },
      } satisfies CachedTaskDetailsEntry,
      CACHE_TTLS.TASK_DETAILS
    )
  }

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
          .select('class_name, starting_roll_no, ending_roll_no, le_starting_roll_no, le_ending_roll_no')
          .eq('id', task.cr_id)
          .maybeSingle()
      : Promise.resolve({ data: null }),
    supabaseAdmin
      .from('task_submissions')
      .select('roll_number, submitted, submission_date')
      .eq('task_id', cleanTaskId),
  ])

  const cleanRollUpper = cleanRoll ? cleanRoll.toUpperCase() : null
  const studentSub = cleanRollUpper
    ? (submissions || []).find((s: any) => String(s.roll_number || '').toUpperCase() === cleanRollUpper)
    : null

  const classSize = calculateClassSize(cr)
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
      createdAt: task.created_at,
      updatedAt: task.updated_at,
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
  await persistTaskDetailsCache(payload)
  return jsonResponse(payload, 200, { 'X-Cache': 'MISS' })
}
