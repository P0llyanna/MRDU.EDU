import type { SupabaseClient } from "jsr:@supabase/supabase-js@2"

export interface CRProfileRow {
  id: string
  name: string | null
  class_name: string | null
  department_id: string | null
  section_id: string | null
  dept_code: string | null
  starting_roll_no: string | null
  ending_roll_no: string | null
  le_dept_code: string | null
  le_starting_roll_no: string | null
  le_ending_roll_no: string | null
  departments?: { id?: string; name?: string } | null
}

export interface RollMatchResult {
  cr: CRProfileRow
  canonicalRoll: string
  classId?: string | null
  className?: string | null
}

/**
 * Matches a complete student roll number against a list of CR profiles
 * (regular prefix+range or lateral entry prefix+range).
 * Partial, suffix-only, or pure-numeric inputs are strictly rejected.
 */
export function matchRollAgainstCRList(
  cleanRoll: string,
  crList: CRProfileRow[]
): RollMatchResult | null {
  const cleanRollUpper = cleanRoll.trim().toUpperCase()
  if (!cleanRollUpper || /^\d+$/.test(cleanRollUpper)) {
    return null
  }

  for (const cr of crList) {
    // 1. Regular prefix + exact-length numeric suffix (preserving leading zeros)
    if (cr.dept_code && cleanRollUpper.startsWith(cr.dept_code.toUpperCase())) {
      const suffixStr = cleanRollUpper.slice(cr.dept_code.length)
      const startStr = String(cr.starting_roll_no ?? '').trim()
      const endStr = String(cr.ending_roll_no ?? '').trim()
      const expectedLen = Math.max(startStr.length, endStr.length)

      if (/^\d+$/.test(suffixStr) && (expectedLen === 0 || suffixStr.length === expectedLen)) {
        const suffix = parseInt(suffixStr, 10)
        const start = parseInt(startStr, 10)
        const end = parseInt(endStr, 10)
        if (!isNaN(suffix) && !isNaN(start) && !isNaN(end) && suffix >= start && suffix <= end) {
          const canonicalRoll = `${cr.dept_code.toUpperCase()}${suffixStr}`
          return { cr, canonicalRoll }
        }
      }
    }

    // 2. Lateral entry prefix + exact-length numeric suffix (preserving leading zeros)
    if (cr.le_dept_code && cleanRollUpper.startsWith(cr.le_dept_code.toUpperCase())) {
      const suffixStr = cleanRollUpper.slice(cr.le_dept_code.length)
      const startStr = String(cr.le_starting_roll_no ?? '').trim()
      const endStr = String(cr.le_ending_roll_no ?? '').trim()
      const expectedLen = Math.max(startStr.length, endStr.length)

      if (/^\d+$/.test(suffixStr) && (expectedLen === 0 || suffixStr.length === expectedLen)) {
        const suffix = parseInt(suffixStr, 10)
        const start = parseInt(startStr, 10)
        const end = parseInt(endStr, 10)
        if (!isNaN(suffix) && !isNaN(start) && !isNaN(end) && suffix >= start && suffix <= end) {
          const canonicalRoll = `${cr.le_dept_code.toUpperCase()}${suffixStr}`
          return { cr, canonicalRoll }
        }
      }
    }
  }

  return null
}

/**
 * Computes total class size from CR regular + lateral entry roll ranges.
 */
export function calculateClassSize(cr: Partial<CRProfileRow> | null): number {
  if (!cr) return 0
  let total = 0

  if (cr.starting_roll_no && cr.ending_roll_no) {
    const start = parseInt(String(cr.starting_roll_no), 10)
    const end = parseInt(String(cr.ending_roll_no), 10)
    if (!isNaN(start) && !isNaN(end) && end >= start) {
      total += end - start + 1
    }
  }

  if (cr.le_starting_roll_no && cr.le_ending_roll_no) {
    const leStart = parseInt(String(cr.le_starting_roll_no), 10)
    const leEnd = parseInt(String(cr.le_ending_roll_no), 10)
    if (!isNaN(leStart) && !isNaN(leEnd) && leEnd >= leStart) {
      total += leEnd - leStart + 1
    }
  }

  return total
}

/**
 * Resolves a student roll number dynamically against `students` and `department_classes`
 * first (covering regular, lateral-entry, and transfer-entry allocations), falling back to
 * legacy `cr_profiles` roll ranges when needed.
 */
export async function resolveStudentAndCR(
  supabaseAdmin: SupabaseClient,
  cleanRoll: string,
  crList: CRProfileRow[]
): Promise<RollMatchResult | null> {
  const cleanRollUpper = cleanRoll.trim().toUpperCase()
  if (!cleanRollUpper || /^\d+$/.test(cleanRollUpper)) {
    return null
  }

  const [{ data: studentRow }, { data: deptClasses = [] }] = await Promise.all([
    supabaseAdmin
      .from('students')
      .select('id, roll_number, class_id, department_id')
      .ilike('roll_number', cleanRollUpper)
      .limit(1)
      .maybeSingle(),
    supabaseAdmin
      .from('department_classes')
      .select('id, department_id, name, assigned_roll_numbers'),
  ])

  let matchedClass: any = null
  let canonicalRoll = studentRow?.roll_number ? String(studentRow.roll_number).toUpperCase() : cleanRollUpper

  if (studentRow?.class_id) {
    matchedClass = (deptClasses || []).find((dc: any) => dc.id === studentRow.class_id) || null
  }

  if (!matchedClass) {
    for (const dc of deptClasses || []) {
      const assigned = Array.isArray(dc.assigned_roll_numbers) ? dc.assigned_roll_numbers : []
      const hit = assigned.find((r: string) => String(r).trim().toUpperCase() === cleanRollUpper)
      if (hit) {
        matchedClass = dc
        canonicalRoll = String(hit).trim().toUpperCase()
        break
      }
    }
  }

  // Normalized prefix + numeric suffix match (handles stale unpadded rolls like 25EU05R175 -> 25EU05R0175)
  if (!matchedClass) {
    const m = cleanRollUpper.match(/^([A-Z0-9]*[A-Z])0*(\d+)$/)
    if (m) {
      const normKey = `${m[1]}:${parseInt(m[2], 10)}`
      for (const dc of deptClasses || []) {
        const assigned = Array.isArray(dc.assigned_roll_numbers) ? dc.assigned_roll_numbers : []
        const hit = assigned.find((r: string) => {
          const rm = String(r).trim().toUpperCase().match(/^([A-Z0-9]*[A-Z])0*(\d+)$/)
          return rm ? `${rm[1]}:${parseInt(rm[2], 10)}` === normKey : false
        })
        if (hit) {
          matchedClass = dc
          canonicalRoll = String(hit).trim().toUpperCase()
          break
        }
      }
    }
  }

  if (matchedClass) {
    const classNameLower = String(matchedClass.name || '').trim().toLowerCase()
    const matchedCr = crList.find(
      (cr) =>
        cr.department_id === matchedClass.department_id &&
        ((cr.class_name && cr.class_name.trim().toLowerCase() === classNameLower) ||
          (cr.section_id && cr.section_id === matchedClass.id))
    )
    if (matchedCr) {
      return {
        cr: matchedCr,
        canonicalRoll,
        classId: matchedClass.id,
        className: matchedClass.name,
      }
    }
    return {
      cr: {
        id: '',
        name: null,
        class_name: matchedClass.name,
        department_id: matchedClass.department_id,
        section_id: matchedClass.id,
        dept_code: null,
        starting_roll_no: null,
        ending_roll_no: null,
        le_dept_code: null,
        le_starting_roll_no: null,
        le_ending_roll_no: null,
      },
      canonicalRoll,
      classId: matchedClass.id,
      className: matchedClass.name,
    }
  }

  return matchRollAgainstCRList(cleanRollUpper, crList)
}

/**
 * Resolves class size from `department_classes` first, falling back to CR roll ranges.
 */
export async function resolveClassSizeForCR(
  supabaseAdmin: SupabaseClient,
  cr: Partial<CRProfileRow> | null
): Promise<number> {
  if (!cr) return 0
  if (cr.department_id && cr.class_name) {
    const { data: dc } = await supabaseAdmin
      .from('department_classes')
      .select('student_count, assigned_roll_numbers')
      .eq('department_id', cr.department_id)
      .ilike('name', cr.class_name.trim())
      .maybeSingle()

    if (dc) {
      if (typeof dc.student_count === 'number') return dc.student_count
      if (Array.isArray(dc.assigned_roll_numbers)) return dc.assigned_roll_numbers.length
    }
  }
  return calculateClassSize(cr)
}
