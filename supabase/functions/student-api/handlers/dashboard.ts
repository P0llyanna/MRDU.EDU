import type { SupabaseClient } from "jsr:@supabase/supabase-js@2"
import { jsonResponse, errorResponse } from "../utils/response.ts"
import { resolveStudentAndCR, type CRProfileRow } from "../utils/rollMatcher.ts"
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
  type ActiveCacheCycle,
} from "../../_shared/cache.ts"

interface RollAliasEntry {
  canonicalRoll: string
  departmentId: string | null
}

interface CachedDashboardEntry {
  payload: Record<string, unknown>
  _meta: {
    cycleId?: string
    deptEpoch: number
    globalEpoch: number
    rollPaddingV2?: boolean
    updatedAtMs?: number
    cachedAt?: number
  }
}

const delay = (ms: number) => new Promise((r) => setTimeout(r, ms))

export async function handleGetDashboard(
  supabaseAdmin: SupabaseClient,
  rawRollNumber: string
): Promise<Response> {
  const cleanRoll = (rawRollNumber || '').trim()
  if (!cleanRoll) {
    return errorResponse('Please enter your complete roll number.', 400)
  }
  if (cleanRoll.length > 64 || !/^[a-zA-Z0-9_-]+$/.test(cleanRoll)) {
    return errorResponse('Invalid roll number format.', 400)
  }
  if (/^\d+$/.test(cleanRoll) || !/^[A-Z0-9]*[A-Z]\d+$/i.test(cleanRoll)) {
    return errorResponse('Please enter your complete roll number (e.g. 25EU05R0001). Partial or digit-only roll numbers are not accepted.', 400)
  }

  // 0. Shared Redis cache lookup (via canonical roll alias)
  const alias = await cacheGet<RollAliasEntry>(cacheKeys.rollAlias(cleanRoll))
  const cleanRollUpper = cleanRoll.toUpperCase()
  const candidateRoll =
    alias?.canonicalRoll && alias.canonicalRoll.length >= cleanRollUpper.length
      ? alias.canonicalRoll
      : cleanRollUpper
  const activeCycle = await getOrInitActiveCycle()

  const readCachedDashboard = async (): Promise<CachedDashboardEntry | null> => {
    const epochKeys = alias?.departmentId
      ? [cacheKeys.studentDashboard(candidateRoll), cacheKeys.deptEpoch(alias.departmentId), cacheKeys.globalEpoch()]
      : [cacheKeys.studentDashboard(candidateRoll), cacheKeys.globalEpoch()]

    const cacheRes = await cacheMGet<[CachedDashboardEntry, number, number]>(...epochKeys)
    const cachedEntry = cacheRes[0] as CachedDashboardEntry | null
    const currentDeptEpoch = alias?.departmentId ? Number(cacheRes[1] ?? 0) : null
    const currentGlobalEpoch = Number((alias?.departmentId ? cacheRes[2] : cacheRes[1]) ?? 0)

    if (cachedEntry && cachedEntry.payload) {
      const cachedRoll = String((cachedEntry.payload.student as { rollNumber?: string } | undefined)?.rollNumber || '').toUpperCase()
      const meta = cachedEntry._meta || { deptEpoch: 0, globalEpoch: 0 }
      if (!meta.rollPaddingV2 || cachedRoll.length < cleanRollUpper.length) {
        return null
      }
      const cycleMatches = !meta.cycleId || meta.cycleId === activeCycle.cycleId
      const deptMatches = currentDeptEpoch === null || meta.deptEpoch === currentDeptEpoch
      const globalMatches = meta.globalEpoch === currentGlobalEpoch
      if (cycleMatches && deptMatches && globalMatches) {
        return cachedEntry
      }
    }
    return null
  }

  const initialHit = await readCachedDashboard()
  if (initialHit) {
    return jsonResponse(initialHit.payload, 200, { 'X-Cache': 'HIT' })
  }

  // Stampede protection: acquire single-flight lock for this roll
  const lockKey = cacheKeys.fillLock(`dash:${candidateRoll}`)
  const lockToken = await acquireLock(lockKey, 5)
  if (!lockToken) {
    for (const waitMs of [80, 140]) {
      await delay(waitMs)
      const awaitedHit = await readCachedDashboard()
      if (awaitedHit) {
        return jsonResponse(awaitedHit.payload, 200, { 'X-Cache': 'HIT' })
      }
    }
  }

  const persistDashboardCache = async (payload: Record<string, unknown>, cycle: ActiveCacheCycle) => {
    const ttl = getRemainingCycleTtlSeconds(cycle)
    const studentObj = payload.student as { rollNumber?: string; departmentId?: string | null } | undefined
    const canonicalRoll = (studentObj?.rollNumber || cleanRoll).trim().toUpperCase()
    const departmentId = studentObj?.departmentId ?? null
    const tasksList = Array.isArray(payload.tasks) ? (payload.tasks as { id?: string }[]) : []

    const [deptEp, globalEp] = await cacheMGet<[number, number]>(
      departmentId ? cacheKeys.deptEpoch(departmentId) : cacheKeys.globalEpoch(),
      cacheKeys.globalEpoch()
    )

    const ops: Promise<unknown>[] = [
      cacheSet(
        cacheKeys.rollAlias(cleanRoll),
        { canonicalRoll, departmentId } satisfies RollAliasEntry,
        ttl
      ),
      cacheSet(
        cacheKeys.studentDashboard(canonicalRoll),
        {
          payload,
          _meta: {
            cycleId: cycle.cycleId,
            deptEpoch: departmentId ? Number(deptEp ?? 0) : 0,
            globalEpoch: Number(globalEp ?? 0),
            rollPaddingV2: true,
            updatedAtMs: Date.now(),
          },
        } satisfies CachedDashboardEntry,
        ttl
      ),
    ]
    if (canonicalRoll !== cleanRoll.toUpperCase()) {
      ops.push(
        cacheSet(
          cacheKeys.rollAlias(canonicalRoll),
          { canonicalRoll, departmentId } satisfies RollAliasEntry,
          ttl
        )
      )
    }
    if (departmentId) {
      ops.push(cacheSetAdd(cacheKeys.deptStudents(departmentId), [canonicalRoll], ttl))
    }
    for (const t of tasksList) {
      if (t?.id) {
        ops.push(cacheSetAdd(cacheKeys.taskStudents(t.id), [canonicalRoll], ttl))
      }
    }
    await Promise.all(ops)
  }

  try {
  // 1. Primary path: authoritative RPC
  try {
    const { data, error } = await supabaseAdmin.rpc('get_student_dashboard_data', {
      p_roll_number: cleanRoll,
    })

    if (!error && data && data.found) {
      const payload = { success: true, ...data }
      await persistDashboardCache(payload, activeCycle)
      return jsonResponse(payload, 200, { 'X-Cache': 'MISS' })
    }
  } catch {
    // Fall through to scoped server-side query fallback
  }

  // 2. Scoped server-side fallback (never exposes full CR roster or other students)
  const cleanRollUpper = cleanRoll.toUpperCase()
  const { data: crList, error: crError } = await supabaseAdmin
    .from('cr_profiles')
    .select('id, name, class_name, department_id, section_id, dept_code, starting_roll_no, ending_roll_no, le_dept_code, le_starting_roll_no, le_ending_roll_no, departments(id, name)')

  if (crError) {
    return errorResponse('Unable to connect to academic database. Please try again.', 500, 'database_error')
  }

  const matched = await resolveStudentAndCR(supabaseAdmin, cleanRoll, (crList || []) as CRProfileRow[])
  if (!matched) {
    return errorResponse('Student not found. Please check your roll number and try again.', 404, 'not_found')
  }

  const { cr: matchedCr, canonicalRoll } = matched
  const departmentId = matchedCr.department_id
  const crId = matchedCr.id

  // Resolve section name if section_id is present
  let sectionName = matchedCr.class_name || matchedCr.name || ''
  if (matchedCr.section_id) {
    const { data: secRow } = await supabaseAdmin
      .from('department_sections')
      .select('section_name')
      .eq('id', matchedCr.section_id)
      .maybeSingle()
    if (secRow?.section_name) {
      sectionName = secRow.section_name
    }
  }

  // Fetch subjects for department, student's class_id, & student's own completed submissions in parallel
  const [subjectsRes, studentRowRes, subsRes] = await Promise.all([
    departmentId
      ? supabaseAdmin
          .from('subjects')
          .select('id, department_id, name, code')
          .eq('department_id', departmentId)
          .order('name', { ascending: true })
      : Promise.resolve({ data: [], error: null }),
    supabaseAdmin
      .from('students')
      .select('class_id, name')
      .in('roll_number', Array.from(new Set([canonicalRoll, cleanRollUpper])))
      .limit(1)
      .maybeSingle(),
    supabaseAdmin
      .from('task_submissions')
      .select('id, task_id, roll_number, class_id, submitted, submission_date, status, response_text, form_answers, form_evaluation, responded_at')
      .eq('submitted', true)
      .in('roll_number', Array.from(new Set([canonicalRoll, cleanRollUpper])))
  ])

  const studentClassId: string | null = studentRowRes.data?.class_id ? String(studentRowRes.data.class_id) : null
  const studentName: string | null = studentRowRes.data?.name ? String(studentRowRes.data.name).trim() || null : null
  const studentSectionId: string | null = matchedCr.section_id ? String(matchedCr.section_id) : null

  const rawSubjects = (subjectsRes.data || []).map((s: any) => ({
    id: s.id,
    departmentId: s.department_id,
    name: s.name,
    code: s.code || null,
  }))
  const subjectIds = rawSubjects.map((s: any) => s.id)

  // Fetch tasks scoped to student's CR, department, and department subjects
  let taskQuery = supabaseAdmin
    .from('tasks')
    .select('id, cr_id, name, description, due_date, assigned_to, subject_id, department_id, year_id, created_by_role, class_id, class_ids, response_type, form_instructions, form_schema, subjects(name)')
    .order('due_date', { ascending: true, nullsFirst: false })

  const orParts: string[] = []
  if (subjectIds.length > 0) orParts.push(`subject_id.in.(${subjectIds.join(',')})`)
  if (crId) orParts.push(`cr_id.eq.${crId}`)
  if (departmentId) orParts.push(`department_id.eq.${departmentId}`)
  if (orParts.length > 0) {
    taskQuery = taskQuery.or(orParts.join(','))
  }

  const { data: loadedTasks = [] } = await taskQuery

  const rawTasks = (loadedTasks || [])
    .filter((t: any) => {
      if (crId && t.cr_id === crId) return true
      const hasClassScope = Boolean(t.class_id) || (Array.isArray(t.class_ids) && t.class_ids.length > 0)
      if (!hasClassScope) return true
      const targetIds = new Set<string>(
        [t.class_id, ...(Array.isArray(t.class_ids) ? t.class_ids : [])].filter(Boolean).map(String)
      )
      if (studentClassId && targetIds.has(studentClassId)) return true
      if (studentSectionId && targetIds.has(studentSectionId)) return true
      return false
    })
    .map((t: any) => ({
      id: t.id,
      crId: t.cr_id,
      name: t.name,
      description: t.description,
      dueDate: t.due_date,
      assignedTo: t.assigned_to || (t.created_by_role === 'admin' ? 'Admin' : 'Class CR'),
      subjectId: t.subject_id,
      subjectName: t.subjects?.name || null,
      classId: t.class_id,
      classIds: t.class_ids,
      departmentId: t.department_id,
      yearId: t.year_id,
      createdByRole: t.created_by_role || 'cr',
      responseType: t.response_type === 'form' ? 'form' : 'grid',
      formInstructions: t.form_instructions ?? null,
      formSchema: t.form_schema ?? null,
    }))

  const taskIdSet = new Set(rawTasks.map((t: any) => t.id))
  const rawSubmissions = (subsRes.data || [])
    .filter((sub: any) => taskIdSet.has(sub.task_id))
    .map((sub: any) => ({
      id: sub.id,
      taskId: sub.task_id,
      rollNumber: sub.roll_number,
      classId: sub.class_id ?? '',
      submitted: sub.submitted,
      submissionDate: sub.submission_date,
      status: sub.status,
      responseText: sub.response_text ?? null,
      formAnswers: sub.form_answers ?? null,
      formEvaluation: sub.form_evaluation ?? null,
      respondedAt: sub.responded_at ?? null,
    }))

  const payload = {
    success: true,
    found: true,
    student: {
      rollNumber: canonicalRoll,
      name: studentName,
      departmentId,
      departmentName: matchedCr.departments?.name || '',
      sectionId: matchedCr.section_id || null,
      sectionName,
      className: matchedCr.class_name || sectionName,
      semester: null,
      batch: null,
      academicYear: null,
    },
    subjects: rawSubjects,
    tasks: rawTasks,
    submissions: rawSubmissions,
  }
  await persistDashboardCache(payload, activeCycle)
  return jsonResponse(payload, 200, { 'X-Cache': 'MISS' })
  } finally {
    await releaseLock(lockKey, lockToken)
  }
}
