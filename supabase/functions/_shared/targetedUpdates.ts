import type { SupabaseClient } from "jsr:@supabase/supabase-js@2"
import { getRedisClient } from "./redis.ts"
import {
  CACHE_TTLS,
  cacheDel,
  cacheGet,
  cacheKeys,
  cacheSet,
  cacheSetAdd,
  cacheSetMembers,
  getOrInitActiveCycle,
  getRemainingCycleTtlSeconds,
  recordCacheFailure,
} from "./cache.ts"

const BATCH_SIZE = 100

function mapSubmissionRow(row: any) {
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

function mapTaskRow(row: any) {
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
    classId,
    classIds,
    responseType: row.response_type === 'form' ? 'form' : 'grid',
    formInstructions: row.form_instructions ?? null,
    formSchema: row.form_schema ?? null,
    integrationType: row.integration_type,
    integrationUrl: row.integration_url,
    externalSheetId: row.external_sheet_id,
    externalFormId: row.external_form_id,
    lastSyncedAt: row.last_synced_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

function calculateClassSizeFromCR(cr: any): number {
  if (!cr) return 0
  let total = 0
  if (cr.starting_roll_no && cr.ending_roll_no) {
    const start = parseInt(String(cr.starting_roll_no), 10)
    const end = parseInt(String(cr.ending_roll_no), 10)
    if (!isNaN(start) && !isNaN(end) && end >= start) total += end - start + 1
  }
  if (cr.le_starting_roll_no && cr.le_ending_roll_no) {
    const leStart = parseInt(String(cr.le_starting_roll_no), 10)
    const leEnd = parseInt(String(cr.le_ending_roll_no), 10)
    if (!isNaN(leStart) && !isNaN(leEnd) && leEnd >= leStart) total += leEnd - leStart + 1
  }
  return total
}

async function execWithFallbackDel(
  operationName: string,
  keysToDeleteOnFail: string[],
  fn: () => Promise<void>
): Promise<{ ok: boolean; error?: string }> {
  try {
    await fn()
    return { ok: true }
  } catch (firstErr) {
    try {
      await fn()
      return { ok: true }
    } catch (secondErr) {
      const msg =
        secondErr instanceof Error
          ? secondErr.message
          : firstErr instanceof Error
            ? firstErr.message
            : "Unknown Redis update error"
      await cacheDel(...keysToDeleteOnFail)
      await recordCacheFailure(operationName, keysToDeleteOnFail.join(","), msg)
      return { ok: false, error: msg }
    }
  }
}

/**
 * Targeted update when a submission is recorded, unmarked, or its date is updated.
 * Updates:
 *  1. v1:task:submissions:{taskId}
 *  2. Only the affected student's v1:student:dashboard:{canonicalRoll}
 *  3. All cached v1:student:task-details:{taskId}:* (so shared class stats stay fresh)
 * Retains the active 12-hour cycle expiration boundary.
 */
export async function refreshSubmissionCaches(
  supabaseAdmin: SupabaseClient,
  taskId: string,
  rawRollNumber: string
): Promise<{ ok: boolean; updatedKeys: string[] }> {
  const redis = getRedisClient()
  if (!redis) return { ok: false, updatedKeys: [] }

  const cycle = await getOrInitActiveCycle()
  const ttl = getRemainingCycleTtlSeconds(cycle)
  const cleanRoll = rawRollNumber.trim().toUpperCase()
  const alias = await cacheGet<{ canonicalRoll: string }>(cacheKeys.rollAlias(cleanRoll))
  const canonicalRoll = (alias?.canonicalRoll || cleanRoll).toUpperCase()

  const detailRolls = await cacheSetMembers(cacheKeys.taskDetailRolls(taskId))
  const targetDetailRolls = Array.from(new Set([...detailRolls, canonicalRoll, "ANON"]))

  const affectedKeys = [
    cacheKeys.taskSubmissions(taskId),
    cacheKeys.studentDashboard(canonicalRoll),
    ...targetDetailRolls.map((r) =>
      cacheKeys.studentTaskDetails(taskId, r === "ANON" ? null : r)
    ),
  ]

  const res = await execWithFallbackDel("refreshSubmissionCaches", affectedKeys, async () => {
    const [subsRes, taskRes] = await Promise.all([
      supabaseAdmin.from("task_submissions").select("*").eq("task_id", taskId),
      supabaseAdmin
        .from("tasks")
        .select("*, subjects(name, code)")
        .eq("id", taskId)
        .maybeSingle(),
    ])

    if (subsRes.error) throw new Error(subsRes.error.message)

    const allTaskSubs = (subsRes.data || []).map(mapSubmissionRow)
    const pipe = redis.pipeline()
    const nowMs = Date.now()

    // 1. Update task submissions list
    pipe.set(cacheKeys.taskSubmissions(taskId), allTaskSubs, { ex: ttl })

    // 2. Update ONLY this student's dashboard if currently cached
    const dashKey = cacheKeys.studentDashboard(canonicalRoll)
    const existingDash = await redis.get<{
      payload: any
      _meta: Record<string, unknown>
    }>(dashKey)

    if (existingDash?.payload) {
      const payload = existingDash.payload
      const existingSubs: any[] = Array.isArray(payload.submissions)
        ? payload.submissions
        : []
      const studentSubForTask = allTaskSubs.find(
        (s) =>
          s.submitted &&
          s.status === "completed" &&
          (s.rollNumber.toUpperCase() === canonicalRoll ||
            s.rollNumber.toUpperCase() === cleanRoll)
      )
      const nextSubs = existingSubs.filter((s) => s.taskId !== taskId)
      if (studentSubForTask) {
        nextSubs.push({
          id: studentSubForTask.id,
          taskId: studentSubForTask.taskId,
          rollNumber: studentSubForTask.rollNumber,
          classId: studentSubForTask.classId ?? '',
          status: studentSubForTask.status,
          submitted: studentSubForTask.submitted,
          submissionDate: studentSubForTask.submissionDate,
          responseText: studentSubForTask.responseText ?? null,
          formAnswers: studentSubForTask.formAnswers ?? null,
          formEvaluation: studentSubForTask.formEvaluation ?? null,
          respondedAt: studentSubForTask.respondedAt ?? null,
          createdAt: studentSubForTask.createdAt,
          updatedAt: studentSubForTask.updatedAt,
        })
      }
      pipe.set(
        dashKey,
        {
          payload: { ...payload, submissions: nextSubs },
          _meta: {
            ...(existingDash._meta || {}),
            cycleId: cycle.cycleId,
            updatedAtMs: nowMs,
          },
        },
        { ex: ttl }
      )
    }

    // 3. Update all cached task-details for this task (shared stats + per-student status)
    if (taskRes.data) {
      const taskRow = taskRes.data
      const { data: cr } = taskRow.cr_id
        ? await supabaseAdmin
            .from("cr_profiles")
            .select("department_id, class_name, starting_roll_no, ending_roll_no, le_starting_roll_no, le_ending_roll_no")
            .eq("id", taskRow.cr_id)
            .maybeSingle()
        : { data: null }

      let classSize = calculateClassSizeFromCR(cr)
      if (cr?.department_id && cr?.class_name) {
        const { data: dc } = await supabaseAdmin
          .from("department_classes")
          .select("student_count, assigned_roll_numbers")
          .eq("department_id", cr.department_id)
          .ilike("name", String(cr.class_name).trim())
          .maybeSingle()
        if (dc) {
          classSize = typeof dc.student_count === "number"
            ? dc.student_count
            : Array.isArray(dc.assigned_roll_numbers)
              ? dc.assigned_roll_numbers.length
              : 0
        }
      }
      const submittedCount = allTaskSubs.filter((s) => s.submitted).length
      const stats = {
        totalStudents: classSize,
        submittedCount,
        pendingCount: Math.max(0, classSize - submittedCount),
      }
      const taskPayload = {
        id: taskRow.id,
        crId: taskRow.cr_id,
        name: taskRow.name,
        description: taskRow.description,
        dueDate: taskRow.due_date,
        assignedTo:
          taskRow.assigned_to && String(taskRow.assigned_to).trim()
            ? taskRow.assigned_to
            : "Class CR",
        subjectId: taskRow.subject_id,
        subjectName: taskRow.subjects?.name || "Other",
        subjectCode: taskRow.subjects?.code || null,
        className: cr?.class_name || null,
        departmentId: taskRow.department_id ?? null,
        yearId: taskRow.year_id ?? null,
        createdByRole: taskRow.created_by_role || "cr",
        responseType: taskRow.response_type === "form" ? "form" : "grid",
        formInstructions: taskRow.form_instructions ?? null,
        formSchema: taskRow.form_schema ?? null,
        createdAt: taskRow.created_at,
        updatedAt: taskRow.updated_at,
      }

      for (const roll of targetDetailRolls) {
        const dKey = cacheKeys.studentTaskDetails(taskId, roll === "ANON" ? null : roll)
        const studentSub =
          roll !== "ANON"
            ? allTaskSubs.find((s) => s.submitted && s.rollNumber.toUpperCase() === roll)
            : null
        const isSubmitted = !!studentSub?.submitted
        pipe.set(
          dKey,
          {
            payload: {
              success: true,
              found: true,
              task: taskPayload,
              studentStatus: {
                rollNumber: roll === "ANON" ? null : roll,
                isSubmitted,
                submissionDate: studentSub?.submissionDate || null,
                responseText: studentSub?.responseText ?? null,
                formAnswers: studentSub?.formAnswers ?? null,
                formEvaluation: studentSub?.formEvaluation ?? null,
                respondedAt: studentSub?.respondedAt ?? null,
                status: isSubmitted ? "submitted" : "pending",
              },
              stats,
            },
            _meta: {
              cycleId: cycle.cycleId,
              taskEpoch: 0,
              globalEpoch: 0,
              updatedAtMs: nowMs,
            },
          },
          { ex: ttl }
        )
      }
    }

    await pipe.exec()
  })

  return { ok: res.ok, updatedKeys: affectedKeys }
}

/**
 * Targeted update when a task is created, updated, or deleted.
 * Updates ONLY:
 *  - v1:task:by-id:{taskId}
 *  - v1:student:task-details:{taskId}:*
 *  - v1:student:dashboard:{roll} for students whose dashboard includes this task
 * Leaves all unrelated tasks and unrelated students untouched.
 */
export async function refreshTaskCaches(
  supabaseAdmin: SupabaseClient,
  taskId: string,
  operation: "create" | "update" | "delete",
  meta?: { departmentId?: string | null; subjectId?: string | null; crId?: string | null }
): Promise<{ ok: boolean; affectedStudentCount: number }> {
  const redis = getRedisClient()
  if (!redis) return { ok: false, affectedStudentCount: 0 }

  const cycle = await getOrInitActiveCycle()
  const ttl = getRemainingCycleTtlSeconds(cycle)
  const nowMs = Date.now()

  // Resolve affected student rolls from reverse index (or department index on create)
  let targetRolls = await cacheSetMembers(cacheKeys.taskStudents(taskId))

  if (operation === "create" || targetRolls.length === 0) {
    let deptId = meta?.departmentId || null
    if (!deptId && meta?.subjectId) {
      const { data: subj } = await supabaseAdmin
        .from("subjects")
        .select("department_id")
        .eq("id", meta.subjectId)
        .maybeSingle()
      deptId = subj?.department_id || null
    }
    if (!deptId && meta?.crId) {
      const { data: cr } = await supabaseAdmin
        .from("cr_profiles")
        .select("department_id")
        .eq("id", meta.crId)
        .maybeSingle()
      deptId = cr?.department_id || null
    }
    if (deptId) {
      const deptRolls = await cacheSetMembers(cacheKeys.deptStudents(deptId))
      targetRolls = Array.from(new Set([...targetRolls, ...deptRolls]))
    }
  }

  const detailRolls = await cacheSetMembers(cacheKeys.taskDetailRolls(taskId))
  const fallbackKeys = [
    cacheKeys.taskById(taskId),
    ...(operation === "delete" ? [cacheKeys.taskSubmissions(taskId)] : []),
    ...detailRolls.map((r) =>
      cacheKeys.studentTaskDetails(taskId, r === "ANON" ? null : r)
    ),
    ...targetRolls.map((r) => cacheKeys.studentDashboard(r)),
  ]

  const res = await execWithFallbackDel(`refreshTaskCaches:${operation}`, fallbackKeys, async () => {
    if (operation === "delete") {
      const delKeys = [
        cacheKeys.taskById(taskId),
        cacheKeys.taskSubmissions(taskId),
        ...detailRolls.map((r) =>
          cacheKeys.studentTaskDetails(taskId, r === "ANON" ? null : r)
        ),
      ]
      if (delKeys.length > 0) await redis.del(...delKeys)

      for (let i = 0; i < targetRolls.length; i += BATCH_SIZE) {
        const slice = targetRolls.slice(i, i + BATCH_SIZE)
        const dashKeys = slice.map((r) => cacheKeys.studentDashboard(r))
        const existingList = await redis.mget<any[]>(...dashKeys)
        const pipe = redis.pipeline()
        let ops = 0
        existingList.forEach((entry, idx) => {
          if (!entry?.payload) return
          const nextTasks = (entry.payload.tasks || []).filter((t: any) => t.id !== taskId)
          const nextSubs = (entry.payload.submissions || []).filter((s: any) => s.taskId !== taskId)
          pipe.set(
            dashKeys[idx],
            {
              payload: { ...entry.payload, tasks: nextTasks, submissions: nextSubs },
              _meta: { ...(entry._meta || {}), cycleId: cycle.cycleId, updatedAtMs: nowMs },
            },
            { ex: ttl }
          )
          ops++
        })
        if (ops > 0) await pipe.exec()
      }
      return
    }

    // Create or Update: fetch fresh task from PostgreSQL
    const { data: taskRow, error: taskErr } = await supabaseAdmin
      .from("tasks")
      .select("*, subjects(name, code)")
      .eq("id", taskId)
      .maybeSingle()

    if (taskErr) throw new Error(taskErr.message)
    if (!taskRow) return

    const mappedTask = mapTaskRow(taskRow)
    await redis.set(cacheKeys.taskById(taskId), mappedTask, { ex: ttl })

    const studentTaskItem = {
      id: taskRow.id,
      crId: taskRow.cr_id,
      name: taskRow.name,
      description: taskRow.description,
      dueDate: taskRow.due_date,
      assignedTo:
        taskRow.assigned_to && String(taskRow.assigned_to).trim()
          ? taskRow.assigned_to
          : "Class CR",
      subjectId: taskRow.subject_id,
      subjectName: taskRow.subjects?.name || null,
      classId: mappedTask.classId,
      classIds: mappedTask.classIds,
      responseType: mappedTask.responseType,
      formInstructions: mappedTask.formInstructions,
      integrationType: taskRow.integration_type,
      integrationUrl: taskRow.integration_url,
      createdAt: taskRow.created_at,
      updatedAt: taskRow.updated_at,
    }

    // If task is scoped to specific class(es), resolve eligible student roll numbers
    const hasClassScope = Boolean(mappedTask.classId) || mappedTask.classIds.length > 0
    let eligibleRollSet: Set<string> | null = null
    if ((operation === "create" || operation === "update") && hasClassScope) {
      const targetClassIdSet = Array.from(
        new Set([mappedTask.classId, ...mappedTask.classIds].filter(Boolean).map(String))
      )
      if (targetClassIdSet.length > 0) {
        const { data: classStudents } = await supabaseAdmin
          .from("students")
          .select("roll_number")
          .in("class_id", targetClassIdSet)
        eligibleRollSet = new Set(
          (classStudents || []).map((s: any) => String(s.roll_number || "").trim().toUpperCase()).filter(Boolean)
        )
      }
    }

    // Update cached student dashboards in bounded batches
    for (let i = 0; i < targetRolls.length; i += BATCH_SIZE) {
      const slice = targetRolls.slice(i, i + BATCH_SIZE)
      const dashKeys = slice.map((r) => cacheKeys.studentDashboard(r))
      const existingList = await redis.mget<any[]>(...dashKeys)
      const pipe = redis.pipeline()
      let ops = 0
      const includedRolls: string[] = []

      existingList.forEach((entry, idx) => {
        if (!entry?.payload) return
        const rollKey = slice[idx].trim().toUpperCase()
        const currentTasks: any[] = Array.isArray(entry.payload.tasks) ? entry.payload.tasks : []
        const existsIdx = currentTasks.findIndex((t) => t.id === taskId)
        let nextTasks: any[]
        if (existsIdx >= 0) {
          if (operation === "update" && eligibleRollSet && !eligibleRollSet.has(rollKey)) {
            nextTasks = currentTasks.filter((t) => t.id !== taskId)
          } else {
            nextTasks = [...currentTasks]
            nextTasks[existsIdx] = studentTaskItem
            includedRolls.push(slice[idx])
          }
        } else if (operation === "create") {
          if (eligibleRollSet && !eligibleRollSet.has(rollKey)) {
            return
          }
          nextTasks = [...currentTasks, studentTaskItem]
          includedRolls.push(slice[idx])
        } else {
          return
        }

        pipe.set(
          dashKeys[idx],
          {
            payload: { ...entry.payload, tasks: nextTasks },
            _meta: { ...(entry._meta || {}), cycleId: cycle.cycleId, updatedAtMs: nowMs },
          },
          { ex: ttl }
        )
        ops++
      })

      if (ops > 0) await pipe.exec()
      if (includedRolls.length > 0) {
        await cacheSetAdd(cacheKeys.taskStudents(taskId), includedRolls, ttl)
      }
    }

    // Update any cached task-details entries for this task
    if (detailRolls.length > 0) {
      const detailKeys = detailRolls.map((r) =>
        cacheKeys.studentTaskDetails(taskId, r === "ANON" ? null : r)
      )
      const existingDetails = await redis.mget<any[]>(...detailKeys)
      const pipe = redis.pipeline()
      let ops = 0
      existingDetails.forEach((entry, idx) => {
        if (!entry?.payload?.task) return
        pipe.set(
          detailKeys[idx],
          {
            payload: {
              ...entry.payload,
              task: {
                ...entry.payload.task,
                name: studentTaskItem.name,
                description: studentTaskItem.description,
                dueDate: studentTaskItem.dueDate,
                assignedTo: studentTaskItem.assignedTo,
                subjectId: studentTaskItem.subjectId,
                subjectName: studentTaskItem.subjectName || "Other",
                responseType: studentTaskItem.responseType,
                formInstructions: studentTaskItem.formInstructions,
                updatedAt: studentTaskItem.updatedAt,
              },
            },
            _meta: { ...(entry._meta || {}), cycleId: cycle.cycleId, updatedAtMs: nowMs },
          },
          { ex: ttl }
        )
        ops++
      })
      if (ops > 0) await pipe.exec()
    }
  })

  return { ok: res.ok, affectedStudentCount: targetRolls.length }
}

/**
 * Targeted update when a single student profile is updated.
 * Refreshes only that student's roster entries and cached dashboard (if present).
 */
export async function refreshSingleStudentCache(
  supabaseAdmin: SupabaseClient,
  departmentId: string,
  studentRow: {
    roll_number: string
    name?: string | null
    year_id?: string | null
    class_id?: string | null
  }
): Promise<void> {
  const redis = getRedisClient()
  if (!redis) return

  const cycle = await getOrInitActiveCycle()
  const ttl = getRemainingCycleTtlSeconds(cycle)
  const cleanRoll = studentRow.roll_number.trim().toUpperCase()
  const keysToDeleteOnFail = [
    cacheKeys.studentsByDept(departmentId),
    cacheKeys.studentDashboard(cleanRoll),
  ]
  if (studentRow.year_id) {
    keysToDeleteOnFail.push(cacheKeys.studentsByDeptYear(departmentId, studentRow.year_id))
  }
  if (studentRow.class_id) {
    keysToDeleteOnFail.push(cacheKeys.studentsForClass(departmentId, studentRow.class_id))
  }

  await execWithFallbackDel("refreshSingleStudentCache", keysToDeleteOnFail, async () => {
    const { data: deptStudents } = await supabaseAdmin
      .from("students")
      .select("*")
      .eq("department_id", departmentId)
      .order("roll_number", { ascending: true })

    const mapped = (deptStudents || []).map((row: any) => ({
      id: row.id,
      departmentId: row.department_id,
      yearId: row.year_id || "",
      rollNumber: row.roll_number,
      entryType: row.entry_type || "regular",
      name: row.name || "",
      contact: row.contact || "",
      classId: row.class_id || null,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    }))

    const pipe = redis.pipeline()
    pipe.set(cacheKeys.studentsByDept(departmentId), mapped, { ex: ttl })
    if (studentRow.year_id) {
      pipe.set(
        cacheKeys.studentsByDeptYear(departmentId, studentRow.year_id),
        mapped.filter((s) => s.yearId === studentRow.year_id),
        { ex: ttl }
      )
    }
    if (studentRow.class_id) {
      pipe.set(
        cacheKeys.studentsForClass(departmentId, studentRow.class_id),
        mapped.filter((s) => s.classId === studentRow.class_id),
        { ex: ttl }
      )
    }

    const dashKey = cacheKeys.studentDashboard(cleanRoll)
    const existingDash = await redis.get<any>(dashKey)
    if (existingDash?.payload?.student) {
      const nextName =
        studentRow.name !== undefined
          ? (studentRow.name ? studentRow.name.trim() || null : null)
          : existingDash.payload.student.name
      pipe.set(
        dashKey,
        {
          payload: {
            ...existingDash.payload,
            student: {
              ...existingDash.payload.student,
              name: nextName,
            },
          },
          _meta: { ...(existingDash._meta || {}), cycleId: cycle.cycleId, updatedAtMs: Date.now() },
        },
        { ex: ttl }
      )
    }
    await pipe.exec()
  })
}

/**
 * Targeted update when a subject is created/updated/deleted in a department.
 */
export async function refreshSubjectCaches(
  supabaseAdmin: SupabaseClient,
  departmentId: string
): Promise<void> {
  const redis = getRedisClient()
  if (!redis) return

  const cycle = await getOrInitActiveCycle()
  const ttl = getRemainingCycleTtlSeconds(cycle)
  const deptRolls = await cacheSetMembers(cacheKeys.deptStudents(departmentId))

  await execWithFallbackDel(
    "refreshSubjectCaches",
    [cacheKeys.subjectsByDept(departmentId)],
    async () => {
      const { data: subjects } = await supabaseAdmin
        .from("subjects")
        .select("*")
        .eq("department_id", departmentId)
        .order("name", { ascending: true })

      const mapped = (subjects || []).map((r: any) => ({
        id: r.id,
        departmentId: r.department_id,
        name: r.name,
        code: r.code ?? null,
        createdAt: r.created_at,
        updatedAt: r.updated_at,
      }))

      await cacheSet(cacheKeys.subjectsByDept(departmentId), mapped, ttl)

      const dashboardSubjects = mapped.map((s: any) => ({
        id: s.id,
        departmentId: s.departmentId,
        name: s.name,
        code: s.code,
      }))

      for (let i = 0; i < deptRolls.length; i += BATCH_SIZE) {
        const slice = deptRolls.slice(i, i + BATCH_SIZE)
        const dashKeys = slice.map((r) => cacheKeys.studentDashboard(r))
        const existingList = await redis.mget<any[]>(...dashKeys)
        const pipe = redis.pipeline()
        let ops = 0
        existingList.forEach((entry, idx) => {
          if (!entry?.payload) return
          pipe.set(
            dashKeys[idx],
            {
              payload: { ...entry.payload, subjects: dashboardSubjects },
              _meta: { ...(entry._meta || {}), cycleId: cycle.cycleId, updatedAtMs: Date.now() },
            },
            { ex: ttl }
          )
          ops++
        })
        if (ops > 0) await pipe.exec()
      }
    }
  )
}
