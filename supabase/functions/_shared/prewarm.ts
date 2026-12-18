import type { SupabaseClient } from "jsr:@supabase/supabase-js@2"
import { getRedisClient } from "./redis.ts"
import {
  CACHE_TTLS,
  acquireLock,
  cacheKeys,
  cacheMGet,
  cacheSet,
  getOrInitActiveCycle,
  getRemainingCycleTtlSeconds,
  releaseLock,
  startNewCacheCycle,
} from "./cache.ts"

export interface PrewarmOptions {
  departmentId?: string
  yearId?: string
  batchSize?: number
  includeDashboards?: boolean
  newCycle?: boolean
}

export interface PrewarmReport {
  ok: boolean
  skipped?: boolean
  reason?: string
  cycleId: string | null
  cycleExpiresAt: string | null
  ttlSeconds: number
  startedAt: string
  durationMs: number
  totalStudentsProcessed: number
  studentDashboardsCached: number
  deptRostersCached: number
  yearRostersCached: number
  classRostersCached: number
  tasksCached: number
  batchesExecuted: number
  errors: string[]
}

function mapStudentMinimal(row: any) {
  return {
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
  }
}

function matchCRForStudent(
  rollNumber: string,
  crList: any[]
): { cr: any; canonicalRoll: string } | null {
  const cleanRollUpper = rollNumber.trim().toUpperCase()
  for (const cr of crList) {
    if (cr.dept_code && cleanRollUpper.startsWith(cr.dept_code.toUpperCase())) {
      const suffixStr = cleanRollUpper.slice(cr.dept_code.length)
      if (/^\d+$/.test(suffixStr)) {
        const suffix = parseInt(suffixStr, 10)
        const startStr = String(cr.starting_roll_no ?? "").trim()
        const endStr = String(cr.ending_roll_no ?? "").trim()
        const start = parseInt(startStr, 10)
        const end = parseInt(endStr, 10)
        const padLen = Math.max(3, startStr.length, endStr.length, suffixStr.length)
        if (!isNaN(suffix) && !isNaN(start) && !isNaN(end) && suffix >= start && suffix <= end) {
          return {
            cr,
            canonicalRoll: `${cr.dept_code.toUpperCase()}${String(suffix).padStart(padLen, "0")}`,
          }
        }
      }
    }
    if (cr.le_dept_code && cleanRollUpper.startsWith(cr.le_dept_code.toUpperCase())) {
      const suffixStr = cleanRollUpper.slice(cr.le_dept_code.length)
      if (/^\d+$/.test(suffixStr)) {
        const suffix = parseInt(suffixStr, 10)
        const startStr = String(cr.le_starting_roll_no ?? "").trim()
        const endStr = String(cr.le_ending_roll_no ?? "").trim()
        const start = parseInt(startStr, 10)
        const end = parseInt(endStr, 10)
        const padLen = Math.max(3, startStr.length, endStr.length, suffixStr.length)
        if (!isNaN(suffix) && !isNaN(start) && !isNaN(end) && suffix >= start && suffix <= end) {
          return {
            cr,
            canonicalRoll: `${cr.le_dept_code.toUpperCase()}${String(suffix).padStart(padLen, "0")}`,
          }
        }
      }
    }
  }
  return null
}

/**
 * Prewarms shared Upstash Redis caches for a 12-hour cycle in bounded batches.
 * Uses a distributed lock to prevent overlapping prewarm jobs.
 */
export async function prewarmStudentCaches(
  supabaseAdmin: SupabaseClient,
  options: PrewarmOptions = {}
): Promise<PrewarmReport> {
  const startedAt = new Date().toISOString()
  const t0 = performance.now()
  const batchSize = Math.min(Math.max(options.batchSize ?? 100, 20), 250)
  const includeDashboards = options.includeDashboards !== false
  const isFullPrewarm = !options.departmentId && !options.yearId
  const shouldStartNewCycle = options.newCycle ?? isFullPrewarm
  const errors: string[] = []

  const redis = getRedisClient()
  if (!redis) {
    return {
      ok: false,
      cycleId: null,
      cycleExpiresAt: null,
      ttlSeconds: 0,
      startedAt,
      durationMs: Math.round(performance.now() - t0),
      totalStudentsProcessed: 0,
      studentDashboardsCached: 0,
      deptRostersCached: 0,
      yearRostersCached: 0,
      classRostersCached: 0,
      tasksCached: 0,
      batchesExecuted: 0,
      errors: ["Redis client is not configured or unavailable."],
    }
  }

  const lockToken = await acquireLock(cacheKeys.prewarmLock(), 300)
  if (!lockToken) {
    return {
      ok: false,
      skipped: true,
      reason: "Another prewarm job is already running.",
      cycleId: null,
      cycleExpiresAt: null,
      ttlSeconds: 0,
      startedAt,
      durationMs: Math.round(performance.now() - t0),
      totalStudentsProcessed: 0,
      studentDashboardsCached: 0,
      deptRostersCached: 0,
      yearRostersCached: 0,
      classRostersCached: 0,
      tasksCached: 0,
      batchesExecuted: 0,
      errors: [],
    }
  }

  try {
    const cycle = shouldStartNewCycle
      ? await startNewCacheCycle()
      : await getOrInitActiveCycle()
    const ttl = getRemainingCycleTtlSeconds(cycle)

    let studentQuery = supabaseAdmin
      .from("students")
      .select("id, department_id, year_id, roll_number, entry_type, name, contact, class_id, created_at, updated_at")
      .order("roll_number", { ascending: true })

    if (options.departmentId) studentQuery = studentQuery.eq("department_id", options.departmentId)
    if (options.yearId) studentQuery = studentQuery.eq("year_id", options.yearId)

    const [
      studentsRes,
      crRes,
      sectionsRes,
      classesRes,
      subjectsRes,
      tasksRes,
      subsRes,
    ] = await Promise.all([
      studentQuery,
      supabaseAdmin
        .from("cr_profiles")
        .select("id, name, class_name, department_id, section_id, dept_code, starting_roll_no, ending_roll_no, le_dept_code, le_starting_roll_no, le_ending_roll_no, departments(id, name)"),
      supabaseAdmin.from("department_sections").select("id, section_name"),
      supabaseAdmin.from("department_classes").select("id, department_id, name"),
      options.departmentId
        ? supabaseAdmin
            .from("subjects")
            .select("id, department_id, name, code")
            .eq("department_id", options.departmentId)
            .order("name", { ascending: true })
        : supabaseAdmin
            .from("subjects")
            .select("id, department_id, name, code")
            .order("name", { ascending: true }),
      supabaseAdmin
        .from("tasks")
        .select("id, cr_id, name, description, due_date, assigned_to, subject_id, class_id, class_ids, integration_type, integration_url, external_sheet_id, external_form_id, last_synced_at, created_at, updated_at, subjects(name)")
        .order("due_date", { ascending: true, nullsFirst: false }),
      supabaseAdmin
        .from("task_submissions")
        .select("id, task_id, roll_number, status, submitted, submission_date, created_at, updated_at")
        .eq("submitted", true)
        .eq("status", "completed"),
    ])

    if (studentsRes.error) errors.push(`students: ${studentsRes.error.message}`)
    if (crRes.error) errors.push(`cr_profiles: ${crRes.error.message}`)
    if (subjectsRes.error) errors.push(`subjects: ${subjectsRes.error.message}`)
    if (tasksRes.error) errors.push(`tasks: ${tasksRes.error.message}`)
    if (subsRes.error) errors.push(`task_submissions: ${subsRes.error.message}`)

    const students = (studentsRes.data || []).map(mapStudentMinimal)
    const crList = crRes.data || []
    const sectionMap = new Map<string, string>(
      (sectionsRes.data || []).map((s: any) => [s.id, s.section_name])
    )
    const classById = new Map<string, any>(
      (classesRes.data || []).map((c: any) => [String(c.id), c])
    )

    const subjectsByDept = new Map<string, any[]>()
    for (const s of subjectsRes.data || []) {
      const mapped = {
        id: s.id,
        departmentId: s.department_id,
        name: s.name,
        code: s.code || null,
      }
      const list = subjectsByDept.get(s.department_id) || []
      list.push(mapped)
      subjectsByDept.set(s.department_id, list)
    }

    const subsByRoll = new Map<string, any[]>()
    const subsByTask = new Map<string, any[]>()
    for (const sub of subsRes.data || []) {
      const mappedSub = {
        id: sub.id,
        taskId: sub.task_id,
        rollNumber: String(sub.roll_number),
        status: sub.status,
        submitted: sub.submitted,
        submissionDate: sub.submission_date,
        createdAt: sub.created_at,
        updatedAt: sub.updated_at,
      }
      const r = String(sub.roll_number || "").trim().toUpperCase()
      if (r) {
        const rList = subsByRoll.get(r) || []
        rList.push(mappedSub)
        subsByRoll.set(r, rList)
      }
      const tList = subsByTask.get(sub.task_id) || []
      tList.push(mappedSub)
      subsByTask.set(sub.task_id, tList)
    }

    const allTasks = (tasksRes.data || []).map((t: any) => ({
      id: t.id,
      crId: t.cr_id,
      name: t.name,
      description: t.description,
      dueDate: t.due_date,
      assignedTo: t.assigned_to && String(t.assigned_to).trim() ? t.assigned_to : "Class CR",
      subjectId: t.subject_id,
      subjectName: t.subjects?.name || null,
      classId: t.class_id || (Array.isArray(t.class_ids) && t.class_ids.length > 0 ? t.class_ids[0] : null) || null,
      classIds: (Array.isArray(t.class_ids) && t.class_ids.length > 0 ? t.class_ids : null) || (t.class_id ? [t.class_id] : []),
      integrationType: t.integration_type,
      integrationUrl: t.integration_url,
      externalSheetId: t.external_sheet_id,
      externalFormId: t.external_form_id,
      lastSyncedAt: t.last_synced_at,
      createdAt: t.created_at,
      updatedAt: t.updated_at,
    }))

    // Organize rosters by department, department+year, and department+class
    const byDept = new Map<string, any[]>()
    const byDeptYear = new Map<string, any[]>()
    const byDeptClass = new Map<string, any[]>()

    for (const st of students) {
      if (!st.departmentId) continue
      const dList = byDept.get(st.departmentId) || []
      dList.push(st)
      byDept.set(st.departmentId, dList)

      if (st.yearId) {
        const yKey = `${st.departmentId}::${st.yearId}`
        const yList = byDeptYear.get(yKey) || []
        yList.push(st)
        byDeptYear.set(yKey, yList)
      }

      if (st.classId) {
        const cKey = `${st.departmentId}::${st.classId}`
        const cList = byDeptClass.get(cKey) || []
        cList.push(st)
        byDeptClass.set(cKey, cList)
      }
    }

    let deptRostersCached = 0
    let yearRostersCached = 0
    let classRostersCached = 0
    let tasksCached = 0
    let batchesExecuted = 0

    try {
      const rosterPipe = redis.pipeline()
      for (const [deptId, list] of byDept.entries()) {
        rosterPipe.set(cacheKeys.studentsByDept(deptId), list, { ex: ttl })
        deptRostersCached++
      }
      for (const [key, list] of byDeptYear.entries()) {
        const [deptId, yearId] = key.split("::")
        rosterPipe.set(cacheKeys.studentsByDeptYear(deptId, yearId), list, { ex: ttl })
        yearRostersCached++
      }
      for (const [key, list] of byDeptClass.entries()) {
        const [deptId, classId] = key.split("::")
        rosterPipe.set(cacheKeys.studentsForClass(deptId, classId), list, { ex: ttl })
        classRostersCached++
      }
      for (const [deptId, subjs] of subjectsByDept.entries()) {
        rosterPipe.set(cacheKeys.subjectsByDept(deptId), subjs, { ex: ttl })
      }
      for (const t of allTasks) {
        rosterPipe.set(cacheKeys.taskById(t.id), t, { ex: ttl })
        rosterPipe.set(cacheKeys.taskSubmissions(t.id), subsByTask.get(t.id) || [], { ex: ttl })
        tasksCached++
      }
      if (deptRostersCached + yearRostersCached + classRostersCached + tasksCached > 0) {
        await rosterPipe.exec()
        batchesExecuted++
      }
    } catch (err) {
      errors.push(`roster-pipeline: ${err instanceof Error ? err.message : "Failed"}`)
    }

    // Fetch current epoch values once
    const deptIds = Array.from(new Set(crList.map((c: any) => c.department_id).filter(Boolean)))
    const epochKeys = [cacheKeys.globalEpoch(), ...deptIds.map((d: string) => cacheKeys.deptEpoch(d))]
    const epochVals = await cacheMGet<number[]>(...epochKeys)
    const globalEpoch = Number(epochVals[0] ?? 0)
    const deptEpochMap = new Map<string, number>()
    deptIds.forEach((d: string, idx: number) => {
      deptEpochMap.set(d, Number(epochVals[idx + 1] ?? 0))
    })

    // Reverse index accumulators
    const taskStudentIndex = new Map<string, string[]>()
    const deptStudentIndex = new Map<string, string[]>()

    let studentDashboardsCached = 0
    if (includeDashboards && students.length > 0) {
      const nowMs = Date.now()
      for (let i = 0; i < students.length; i += batchSize) {
        const slice = students.slice(i, i + batchSize)
        const pipe = redis.pipeline()
        let ops = 0

        for (const st of slice) {
          let matched: { cr: any; canonicalRoll: string } | null = null
          if (st.classId) {
            const cls = classById.get(String(st.classId))
            if (cls) {
              const clsNameLower = String(cls.name || "").trim().toLowerCase()
              const crMatch = crList.find(
                (c: any) =>
                  c.department_id === cls.department_id &&
                  ((c.class_name && String(c.class_name).trim().toLowerCase() === clsNameLower) ||
                    (c.section_id && String(c.section_id) === String(cls.id)))
              )
              if (crMatch) {
                matched = { cr: crMatch, canonicalRoll: st.rollNumber.trim().toUpperCase() }
              }
            }
          }
          if (!matched) {
            matched = matchCRForStudent(st.rollNumber, crList)
          }
          if (!matched) continue

          const { cr, canonicalRoll } = matched
          const departmentId = cr.department_id || st.departmentId || null
          const sectionName = (cr.section_id && sectionMap.get(cr.section_id)) || cr.class_name || cr.name || ""
          const deptSubjects = departmentId ? subjectsByDept.get(departmentId) || [] : []
          const deptSubjectIds = new Set(deptSubjects.map((s: any) => s.id))

          const studentTasks = allTasks.filter((t: any) => {
            if (t.crId === cr.id) return true
            if (t.subjectId && deptSubjectIds.has(t.subjectId)) {
              const hasClassScope = Boolean(t.classId) || (Array.isArray(t.classIds) && t.classIds.length > 0)
              if (!hasClassScope) return true
              const targetIds = new Set<string>(
                [t.classId, ...(Array.isArray(t.classIds) ? t.classIds : [])].filter(Boolean).map(String)
              )
              if (st.classId && targetIds.has(String(st.classId))) return true
              if (cr.section_id && targetIds.has(String(cr.section_id))) return true
            }
            return false
          })
          const taskIdSet = new Set(studentTasks.map((t: any) => t.id))
          const studentSubs = (subsByRoll.get(canonicalRoll) || []).filter((s: any) =>
            taskIdSet.has(s.taskId)
          )

          if (departmentId) {
            const dIdx = deptStudentIndex.get(departmentId) || []
            dIdx.push(canonicalRoll)
            deptStudentIndex.set(departmentId, dIdx)
          }
          for (const t of studentTasks) {
            const tIdx = taskStudentIndex.get(t.id) || []
            tIdx.push(canonicalRoll)
            taskStudentIndex.set(t.id, tIdx)
          }

          const payload = {
            success: true,
            found: true,
            student: {
              rollNumber: canonicalRoll,
              departmentId,
              departmentName: cr.departments?.name || "",
              sectionId: cr.section_id || null,
              sectionName,
              className: cr.class_name || sectionName,
            },
            subjects: deptSubjects,
            tasks: studentTasks,
            submissions: studentSubs,
          }

          const deptEpoch = departmentId ? deptEpochMap.get(departmentId) ?? 0 : 0
          pipe.set(
            cacheKeys.rollAlias(canonicalRoll),
            { canonicalRoll, departmentId },
            { ex: ttl }
          )
          pipe.set(
            cacheKeys.studentDashboard(canonicalRoll),
            {
              payload,
              _meta: {
                cycleId: cycle.cycleId,
                deptEpoch,
                globalEpoch,
                updatedAtMs: nowMs,
              },
            },
            { ex: ttl }
          )
          ops += 2
          studentDashboardsCached++
        }

        if (ops > 0) {
          try {
            await pipe.exec()
            batchesExecuted++
          } catch (err) {
            errors.push(`batch-${i}: ${err instanceof Error ? err.message : "Pipeline failed"}`)
          }
        }
      }

      // Persist reverse indexes for targeted updates
      try {
        const idxPipe = redis.pipeline()
        let idxOps = 0
        for (const [deptId, rolls] of deptStudentIndex.entries()) {
          if (rolls.length === 0) continue
          const key = cacheKeys.deptStudents(deptId)
          if (shouldStartNewCycle) idxPipe.del(key)
          idxPipe.sadd(key, ...(rolls as [string, ...string[]]))
          idxPipe.expire(key, ttl)
          idxOps++
        }
        for (const [taskId, rolls] of taskStudentIndex.entries()) {
          if (rolls.length === 0) continue
          const key = cacheKeys.taskStudents(taskId)
          if (shouldStartNewCycle) idxPipe.del(key)
          idxPipe.sadd(key, ...(rolls as [string, ...string[]]))
          idxPipe.expire(key, ttl)
          idxOps++
        }
        if (idxOps > 0) {
          await idxPipe.exec()
          batchesExecuted++
        }
      } catch (err) {
        errors.push(`index-pipeline: ${err instanceof Error ? err.message : "Failed"}`)
      }
    }

    const report: PrewarmReport = {
      ok: errors.length === 0,
      cycleId: cycle.cycleId,
      cycleExpiresAt: new Date(cycle.expiresAtMs).toISOString(),
      ttlSeconds: ttl,
      startedAt,
      durationMs: Math.round(performance.now() - t0),
      totalStudentsProcessed: students.length,
      studentDashboardsCached,
      deptRostersCached,
      yearRostersCached,
      classRostersCached,
      tasksCached,
      batchesExecuted,
      errors,
    }

    await cacheSet(cacheKeys.prewarmStatus(), report, CACHE_TTLS.PREWARM_STATUS)
    return report
  } finally {
    await releaseLock(cacheKeys.prewarmLock(), lockToken)
  }
}
