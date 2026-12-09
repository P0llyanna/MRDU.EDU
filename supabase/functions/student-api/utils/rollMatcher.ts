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
