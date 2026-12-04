import type { SupabaseClient } from "jsr:@supabase/supabase-js@2"
import { getRedisClient } from "./redis.ts"
import { CACHE_TTLS, cacheKeys, cacheMGet, cacheSet } from "./cache.ts"

export interface PrewarmOptions {
  departmentId?: string
  yearId?: string
  batchSize?: number
  includeDashboards?: boolean
}

export interface PrewarmReport {
  ok: boolean
  startedAt: string
  durationMs: number
  totalStudentsProcessed: number
  studentDashboardsCached: number
  deptRostersCached: number
  yearRostersCached: number
  classRostersCached: number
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
        const start = parseInt(String(cr.starting_roll_no ?? ""), 10)
        const end = parseInt(String(cr.ending_roll_no ?? ""), 10)
        if (!isNaN(suffix) && !isNaN(start) && !isNaN(end) && suffix >= start && suffix <= end) {
          return {
            cr,
            canonicalRoll: `${cr.dept_code.toUpperCase()}${String(suffix).padStart(3, "0")}`,
          }
        }
      }
    }
    if (cr.le_dept_code && cleanRollUpper.startsWith(cr.le_dept_code.toUpperCase())) {
      const suffixStr = cleanRollUpper.slice(cr.le_dept_code.length)
      if (/^\d+$/.test(suffixStr)) {
        const suffix = parseInt(suffixStr, 10)
        const start = parseInt(String(cr.le_starting_roll_no ?? ""), 10)
        const end = parseInt(String(cr.le_ending_roll_no ?? ""), 10)
        if (!isNaN(suffix) && !isNaN(start) && !isNaN(end) && suffix >= start && suffix <= end) {
          return {
            cr,
            canonicalRoll: `${cr.le_dept_code.toUpperCase()}${String(suffix).padStart(3, "0")}`,
          }
        }
      }
    }
  }
  return null
}

/**
 * Prewarms shared Upstash Redis caches in batches organized by department, academic year, and class.
 * Designed to run within Edge Function CPU & memory limits without N+1 queries.
 */
export async function prewarmStudentCaches(
  supabaseAdmin: SupabaseClient,
  options: PrewarmOptions = {}
): Promise<PrewarmReport> {
  const startedAt = new Date().toISOString()
  const t0 = performance.now()
  const batchSize = Math.min(Math.max(options.batchSize ?? 100, 20), 250)
  const includeDashboards = options.includeDashboards !== false
  const errors: string[] = []

  const redis = getRedisClient()
  if (!redis) {
    return {
      ok: false,
      startedAt,
      durationMs: Math.round(performance.now() - t0),
      totalStudentsProcessed: 0,
      studentDashboardsCached: 0,
      deptRostersCached: 0,
      yearRostersCached: 0,
      classRostersCached: 0,
      batchesExecuted: 0,
      errors: ["Redis client is not configured or unavailable."],
    }
  }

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
    subjectsRes,
    tasksRes,
    subsRes,
  ] = await Promise.all([
    studentQuery,
    supabaseAdmin
      .from("cr_profiles")
      .select("id, name, class_name, department_id, section_id, dept_code, starting_roll_no, ending_roll_no, le_dept_code, le_starting_roll_no, le_ending_roll_no, departments(id, name)"),
    supabaseAdmin.from("department_sections").select("id, section_name"),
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
      .select("id, cr_id, name, description, due_date, assigned_to, subject_id, class_id, class_ids, integration_type, integration_url, created_at, updated_at, subjects(name)")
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

  // Group subjects by department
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

  // Group submissions by upper-case roll_number
  const subsByRoll = new Map<string, any[]>()
  for (const sub of subsRes.data || []) {
    const r = String(sub.roll_number || "").trim().toUpperCase()
    if (!r) continue
    const list = subsByRoll.get(r) || []
    list.push({
      id: sub.id,
      taskId: sub.task_id,
      rollNumber: sub.roll_number,
      status: sub.status,
      submitted: sub.submitted,
      submissionDate: sub.submission_date,
      createdAt: sub.created_at,
      updatedAt: sub.updated_at,
    })
    subsByRoll.set(r, list)
  }

  // Map tasks
  const allTasks = (tasksRes.data || []).map((t: any) => ({
    id: t.id,
    crId: t.cr_id,
    name: t.name,
    description: t.description,
    dueDate: t.due_date,
    assignedTo: t.assigned_to && String(t.assigned_to).trim() ? t.assigned_to : "Class CR",
    subjectId: t.subject_id,
    subjectName: t.subjects?.name || null,
    integrationType: t.integration_type,
    integrationUrl: t.integration_url,
    createdAt: t.created_at,
    updatedAt: t.updated_at,
  }))

  // 1. Organize rosters by department, department+year, and department+class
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
  let batchesExecuted = 0

  try {
    const rosterPipe = redis.pipeline()
    for (const [deptId, list] of byDept.entries()) {
      rosterPipe.set(cacheKeys.studentsByDept(deptId), list, { ex: CACHE_TTLS.STUDENT_ROSTER })
      deptRostersCached++
    }
    for (const [key, list] of byDeptYear.entries()) {
      const [deptId, yearId] = key.split("::")
      rosterPipe.set(cacheKeys.studentsByDeptYear(deptId, yearId), list, {
        ex: CACHE_TTLS.STUDENT_ROSTER,
      })
      yearRostersCached++
    }
    for (const [key, list] of byDeptClass.entries()) {
      const [deptId, classId] = key.split("::")
      rosterPipe.set(cacheKeys.studentsForClass(deptId, classId), list, {
        ex: CACHE_TTLS.STUDENT_ROSTER,
      })
      classRostersCached++
    }
    for (const [deptId, subjs] of subjectsByDept.entries()) {
      rosterPipe.set(cacheKeys.subjectsByDept(deptId), subjs, { ex: CACHE_TTLS.ACADEMIC_META })
    }
    if (deptRostersCached + yearRostersCached + classRostersCached > 0) {
      await rosterPipe.exec()
      batchesExecuted++
    }
  } catch (err) {
    errors.push(`roster-pipeline: ${err instanceof Error ? err.message : "Failed"}`)
  }

  // 2. Fetch current epoch values once
  const deptIds = Array.from(new Set(crList.map((c: any) => c.department_id).filter(Boolean)))
  const epochKeys = [cacheKeys.globalEpoch(), ...deptIds.map((d: string) => cacheKeys.deptEpoch(d))]
  const epochVals = await cacheMGet<number[]>(...epochKeys)
  const globalEpoch = Number(epochVals[0] ?? 0)
  const deptEpochMap = new Map<string, number>()
  deptIds.forEach((d: string, idx: number) => {
    deptEpochMap.set(d, Number(epochVals[idx + 1] ?? 0))
  })

  // 3. Batch-populate student dashboards & roll aliases
  let studentDashboardsCached = 0
  if (includeDashboards && students.length > 0) {
    for (let i = 0; i < students.length; i += batchSize) {
      const slice = students.slice(i, i + batchSize)
      const pipe = redis.pipeline()
      let ops = 0

      for (const st of slice) {
        const matched = matchCRForStudent(st.rollNumber, crList)
        if (!matched) continue

        const { cr, canonicalRoll } = matched
        const departmentId = cr.department_id || st.departmentId || null
        const sectionName = (cr.section_id && sectionMap.get(cr.section_id)) || cr.class_name || cr.name || ""
        const deptSubjects = departmentId ? subjectsByDept.get(departmentId) || [] : []
        const deptSubjectIds = new Set(deptSubjects.map((s: any) => s.id))

        const studentTasks = allTasks.filter((t: any) => {
          if (t.crId === cr.id) return true
          if (t.subjectId && deptSubjectIds.has(t.subjectId)) return true
          return false
        })
        const taskIdSet = new Set(studentTasks.map((t: any) => t.id))

        const studentSubs = (subsByRoll.get(canonicalRoll) || []).filter((s: any) =>
          taskIdSet.has(s.taskId)
        )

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
          { ex: CACHE_TTLS.ROLL_ALIAS }
        )
        pipe.set(
          cacheKeys.studentDashboard(canonicalRoll),
          {
            payload,
            _meta: { deptEpoch, globalEpoch, cachedAt: Date.now() },
          },
          { ex: CACHE_TTLS.STUDENT_DASHBOARD }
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
  }

  const report: PrewarmReport = {
    ok: errors.length === 0,
    startedAt,
    durationMs: Math.round(performance.now() - t0),
    totalStudentsProcessed: students.length,
    studentDashboardsCached,
    deptRostersCached,
    yearRostersCached,
    classRostersCached,
    batchesExecuted,
    errors,
  }

  await cacheSet(cacheKeys.prewarmStatus(), report, CACHE_TTLS.PREWARM_STATUS)
  return report
}
