/**
 * Roll Number Generation, Formatting, Parsing, and Validation Utilities.
 * Supports structured prefixes, minimum 3-digit padding, and derived grid representations.
 */

export interface RollNumberConfig {
  deptCode: string
  startingRollNo: string | number
  endingRollNo: string | number
  leDeptCode?: string | null
  leStartingRollNo?: string | number | null
  leEndingRollNo?: string | number | null
}

export interface RollNumberValidationResult {
  isValid: boolean
  error: string | null
  regularCount: number
  leCount: number
  totalCount: number
  generatedRolls: string[]
}

/**
 * Pads a numeric value with leading zeros to maintain at least the required minimum padding (default: 3).
 * If the original string had more digits than minPadding, preserves the original width.
 */
export function padRollNumber(value: number | string, minPadding: number = 3): string {
  const num = typeof value === 'number' ? value : parseInt(value, 10)
  if (isNaN(num)) return ''
  const strVal = String(value).trim()
  const targetLength = Math.max(minPadding, strVal.length)
  return String(num).padStart(targetLength, '0')
}

/**
 * Checks whether a roll number represents a Transfer Entry student.
 */
export function isTransferRollNumber(
  roll: number | string | null | undefined,
  transferDeptCode?: string | null
): boolean {
  if (roll === null || roll === undefined) return false
  const str = String(roll).trim().toUpperCase()

  if (transferDeptCode && transferDeptCode.trim() !== '') {
    const cleanTransferDept = transferDeptCode.trim().toUpperCase()
    if (str.startsWith(cleanTransferDept)) return true
  }

  // Common Transfer representations
  if (/^T\d+$/i.test(str)) return true
  if (/^TE\d+$/i.test(str)) return true
  // Contains 'T' before the final digits, e.g. 25EU05T0001, but not regular 'R' or lateral 'L'
  if (/[A-Z0-9]*T0*\d+$/i.test(str) && !str.includes('R') && !str.includes('L')) return true

  return false
}

/**
 * Checks whether a roll number represents a Lateral Entry (LE) student.
 */
export function isLateralRollNumber(
  roll: number | string | null | undefined,
  leDeptCode?: string | null
): boolean {
  if (roll === null || roll === undefined) return false
  const str = String(roll).trim().toUpperCase()

  if (leDeptCode && leDeptCode.trim() !== '') {
    const cleanLeDept = leDeptCode.trim().toUpperCase()
    if (str.startsWith(cleanLeDept)) return true
  }

  // Common LE representations
  if (/^L\d+$/i.test(str)) return true
  if (/^LE\d+$/i.test(str)) return true
  // Contains 'L' before the final digits, e.g. 25EU05L0001
  if (/[A-Z0-9]*L0*\d+$/i.test(str) && !str.includes('R')) return true

  // Legacy numeric offset >= 100000
  const num = Number(roll)
  if (!isNaN(num) && num >= 100000) return true

  return false
}

/**
 * Derives the grid view shortened roll number from the canonical roll number.
 * Regular students: final 3 digits (e.g. 25EU05R0091 -> "091", 25EU05R0100 -> "100")
 * Lateral Entry students: "L" + final 3 digits (e.g. 25EU05L0001 -> "L001", 25EU05L0005 -> "L005")
 * Transfer Entry students: "T" + final 3 digits (e.g. 25EU05T0001 -> "T001", 25EU05T0005 -> "T005")
 */
export function getGridRollNumber(
  roll: number | string | null | undefined,
  entryTypeOrIsLateral?: 'regular' | 'lateral' | 'transfer' | boolean | string | null,
  leDeptCode?: string | null
): string {
  if (roll === null || roll === undefined) return ''

  // Legacy LE numeric support (100000 + N)
  if (typeof roll === 'number' && roll >= 100000) {
    const num = roll - 100000
    return `L${String(num).padStart(3, '0')}`
  }

  const str = String(roll).trim()
  if (!str) return ''

  // Extract the numeric portion at the end
  const match = str.match(/\d+$/)
  const digits = match ? match[0] : ''
  const last3 = digits.length >= 3 ? digits.slice(-3) : digits.padStart(3, '0')

  // Transfer Entry
  if (
    entryTypeOrIsLateral === 'transfer' ||
    (typeof entryTypeOrIsLateral === 'string' && entryTypeOrIsLateral.toLowerCase() === 'transfer') ||
    isTransferRollNumber(str)
  ) {
    return `T${last3}`
  }

  // Lateral Entry
  const isLE =
    entryTypeOrIsLateral === 'lateral' ||
    (typeof entryTypeOrIsLateral === 'string' && entryTypeOrIsLateral.toLowerCase() === 'lateral') ||
    entryTypeOrIsLateral === true ||
    isLateralRollNumber(str, leDeptCode)

  if (isLE) {
    return `L${last3}`
  }

  return last3
}

/**
 * Backward compatibility alias for formatRollNumber.
 * Ensures the canonical full roll number is preserved when given a string.
 */
export function formatRollNumber(raw: number | string | null | undefined): string {
  if (raw === null || raw === undefined) return ''
  if (typeof raw === 'number' && raw >= 100000) {
    return `LE${raw - 100000}`
  }
  return String(raw).trim()
}

/**
 * Backward compatibility helper for mapping roll number for database operations.
 * Returns the trimmed canonical roll string.
 */
export function parseRollNumberToDb(roll: number | string): string {
  if (typeof roll === 'number') {
    if (roll >= 100000) {
      return `LE${roll - 100000}`
    }
    return String(roll)
  }
  return roll.trim()
}

/**
 * Generates an array of canonical roll numbers from a given configuration.
 * Regular roll numbers come first, followed by Lateral Entry roll numbers.
 */
export function generateRollNumbersList(config: RollNumberConfig): string[] {
  const result: string[] = []
  const { deptCode, startingRollNo, endingRollNo, leDeptCode, leStartingRollNo, leEndingRollNo } = config

  const cleanDeptCode = (deptCode || '').trim().toUpperCase()
  const startStr = String(startingRollNo ?? '').trim()
  const endStr = String(endingRollNo ?? '').trim()

  if (cleanDeptCode && startStr !== '' && endStr !== '') {
    const startNum = parseInt(startStr, 10)
    const endNum = parseInt(endStr, 10)
    if (!isNaN(startNum) && !isNaN(endNum) && startNum <= endNum) {
      const padding = Math.max(3, startStr.length, endStr.length)
      for (let i = startNum; i <= endNum; i++) {
        const padded = String(i).padStart(padding, '0')
        result.push(`${cleanDeptCode}${padded}`)
      }
    }
  }

  const cleanLeDeptCode = (leDeptCode || '').trim().toUpperCase()
  const leStartStr = String(leStartingRollNo ?? '').trim()
  const leEndStr = String(leEndingRollNo ?? '').trim()

  if (cleanLeDeptCode && leStartStr !== '' && leEndStr !== '') {
    const leStartNum = parseInt(leStartStr, 10)
    const leEndNum = parseInt(leEndStr, 10)
    if (!isNaN(leStartNum) && !isNaN(leEndNum) && leStartNum <= leEndNum) {
      const lePadding = Math.max(3, leStartStr.length, leEndStr.length)
      for (let i = leStartNum; i <= leEndNum; i++) {
        const padded = String(i).padStart(lePadding, '0')
        const roll = `${cleanLeDeptCode}${padded}`
        if (!result.includes(roll)) {
          result.push(roll)
        }
      }
    }
  }

  return result
}

/**
 * Validates a roll number configuration and returns validation errors or details.
 */
export function validateRollNumberConfig(config: RollNumberConfig): RollNumberValidationResult {
  const { deptCode, startingRollNo, endingRollNo, leDeptCode, leStartingRollNo, leEndingRollNo } = config

  const cleanDeptCode = (deptCode || '').trim().toUpperCase()
  const startStr = String(startingRollNo ?? '').trim()
  const endStr = String(endingRollNo ?? '').trim()

  // 1. Department code validation
  if (!cleanDeptCode) {
    return {
      isValid: false,
      error: 'Department Code cannot be empty for regular students.',
      regularCount: 0,
      leCount: 0,
      totalCount: 0,
      generatedRolls: [],
    }
  }

  // 2. Regular roll number range validation
  if (startStr === '') {
    return {
      isValid: false,
      error: 'Starting Roll Number cannot be empty.',
      regularCount: 0,
      leCount: 0,
      totalCount: 0,
      generatedRolls: [],
    }
  }

  if (endStr === '') {
    return {
      isValid: false,
      error: 'Final Roll Number cannot be empty.',
      regularCount: 0,
      leCount: 0,
      totalCount: 0,
      generatedRolls: [],
    }
  }

  const startNum = parseInt(startStr, 10)
  const endNum = parseInt(endStr, 10)

  if (isNaN(startNum) || startNum < 0 || !/^\d+$/.test(startStr)) {
    return {
      isValid: false,
      error: 'Starting Roll Number must be a valid non-negative number.',
      regularCount: 0,
      leCount: 0,
      totalCount: 0,
      generatedRolls: [],
    }
  }

  if (isNaN(endNum) || endNum < 0 || !/^\d+$/.test(endStr)) {
    return {
      isValid: false,
      error: 'Final Roll Number must be a valid non-negative number.',
      regularCount: 0,
      leCount: 0,
      totalCount: 0,
      generatedRolls: [],
    }
  }

  if (startNum > endNum) {
    return {
      isValid: false,
      error: 'Starting roll number cannot be greater than final roll number.',
      regularCount: 0,
      leCount: 0,
      totalCount: 0,
      generatedRolls: [],
    }
  }

  const regularCount = endNum - startNum + 1
  if (regularCount > 1000) {
    return {
      isValid: false,
      error: 'Regular student count cannot exceed 1000 students.',
      regularCount: 0,
      leCount: 0,
      totalCount: 0,
      generatedRolls: [],
    }
  }

  // 3. Lateral Entry validation (optional)
  const cleanLeDeptCode = (leDeptCode || '').trim().toUpperCase()
  const leStartStr = String(leStartingRollNo ?? '').trim()
  const leEndStr = String(leEndingRollNo ?? '').trim()

  const hasAnyLe = cleanLeDeptCode !== '' || leStartStr !== '' || leEndStr !== ''
  let leCount = 0

  if (hasAnyLe) {
    if (!cleanLeDeptCode) {
      return {
        isValid: false,
        error: 'Department Lateral Entry Code is required if specifying Lateral Entry students.',
        regularCount,
        leCount: 0,
        totalCount: regularCount,
        generatedRolls: [],
      }
    }
    if (leStartStr === '') {
      return {
        isValid: false,
        error: 'Lateral Entry Starting Roll Number is required if specifying Lateral Entry students.',
        regularCount,
        leCount: 0,
        totalCount: regularCount,
        generatedRolls: [],
      }
    }
    if (leEndStr === '') {
      return {
        isValid: false,
        error: 'Lateral Entry Final Roll Number is required if specifying Lateral Entry students.',
        regularCount,
        leCount: 0,
        totalCount: regularCount,
        generatedRolls: [],
      }
    }

    const leStartNum = parseInt(leStartStr, 10)
    const leEndNum = parseInt(leEndStr, 10)

    if (isNaN(leStartNum) || leStartNum < 0 || !/^\d+$/.test(leStartStr)) {
      return {
        isValid: false,
        error: 'Lateral Entry Starting Roll Number must be a valid non-negative number.',
        regularCount,
        leCount: 0,
        totalCount: regularCount,
        generatedRolls: [],
      }
    }

    if (isNaN(leEndNum) || leEndNum < 0 || !/^\d+$/.test(leEndStr)) {
      return {
        isValid: false,
        error: 'Lateral Entry Final Roll Number must be a valid non-negative number.',
        regularCount,
        leCount: 0,
        totalCount: regularCount,
        generatedRolls: [],
      }
    }

    if (leStartNum > leEndNum) {
      return {
        isValid: false,
        error: 'Lateral Entry Starting Roll Number cannot be greater than Final Roll Number.',
        regularCount,
        leCount: 0,
        totalCount: regularCount,
        generatedRolls: [],
      }
    }

    leCount = leEndNum - leStartNum + 1
    if (leCount > 500) {
      return {
        isValid: false,
        error: 'Lateral Entry student count cannot exceed 500 students.',
        regularCount,
        leCount: 0,
        totalCount: regularCount,
        generatedRolls: [],
      }
    }
  }

  // Generate and check for duplicates or collisions
  const rolls = generateRollNumbersList(config)
  const uniqueRolls = new Set(rolls)

  if (uniqueRolls.size !== rolls.length) {
    return {
      isValid: false,
      error: 'Generated roll numbers contain duplicates or collision between regular and Lateral Entry.',
      regularCount,
      leCount,
      totalCount: rolls.length,
      generatedRolls: rolls,
    }
  }

  return {
    isValid: true,
    error: null,
    regularCount,
    leCount,
    totalCount: regularCount + leCount,
    generatedRolls: rolls,
  }
}

/**
 * Returns formatted preview slices for Admin UI display.
 * Shows first few and last few items if count is large.
 */
export function getRollNumberPreview(
  rolls: string[],
  maxVisible: number = 4
): { items: string[]; hasEllipsis: boolean } {
  if (rolls.length <= maxVisible + 2) {
    return { items: rolls, hasEllipsis: false }
  }

  const head = rolls.slice(0, maxVisible)
  const tail = rolls.slice(-2)
  return {
    items: [...head, '...', ...tail],
    hasEllipsis: true,
  }
}

/**
 * Supports searching both full canonical roll number and shortened grid representation.
 */
export function matchesRollNumberSearch(
  canonicalRoll: string | number,
  query: string,
  isLateral?: boolean,
  leDeptCode?: string | null
): boolean {
  if (!query || !query.trim()) return true
  const q = query.trim().toUpperCase()
  const canonical = String(canonicalRoll).trim().toUpperCase()
  const grid = getGridRollNumber(canonicalRoll, isLateral, leDeptCode).toUpperCase()

  // Match full roll number
  if (canonical.includes(q)) return true
  // Match grid roll number (e.g. "091" or "L001")
  if (grid.includes(q)) return true
  // Match numeric portion
  const numericMatch = canonical.match(/\d+$/)
  if (numericMatch && numericMatch[0].includes(q)) return true

  return false
}

/**
 * Canonical entry type order:
 * 1. Regular students -> rank 0
 * 2. Lateral-entry students -> rank 1
 * 3. Transfer-entry students -> rank 2
 */
export function getEntryTypeRank(
  entryType?: string | null,
  rollNumber?: string | number | null
): number {
  const normType = entryType ? entryType.toLowerCase().trim() : ''
  if (normType === 'regular') return 0
  if (normType === 'lateral') return 1
  if (normType === 'transfer') return 2

  // If entryType is not specified or unassigned, infer from roll number
  if (rollNumber != null) {
    if (isTransferRollNumber(rollNumber)) return 2
    if (isLateralRollNumber(rollNumber)) return 1
  }

  // Default to regular
  return 0
}

/**
 * Natural comparator for roll numbers within the same entry type category.
 * Predictably sorts numeric sequences like "091", "092", "100" or alphanumeric prefixes.
 */
export function compareRollNumbersNatural(a: string | number, b: string | number): number {
  return String(a).trim().localeCompare(String(b).trim(), undefined, {
    numeric: true,
    sensitivity: 'base',
  })
}

/**
 * Predictable comparator enforcing the canonical entry-type display order:
 * 1. Regular students
 * 2. Lateral-entry students
 * 3. Transfer-entry students
 * Within each group, sorts students by their full roll number in natural alphanumeric order.
 */
export function compareStudentsByEntryTypeAndRoll<
  T extends { rollNumber: string | number; entryType?: string | null }
>(a: T, b: T): number {
  const rankA = getEntryTypeRank(a.entryType, a.rollNumber)
  const rankB = getEntryTypeRank(b.entryType, b.rollNumber)

  if (rankA !== rankB) {
    return rankA - rankB
  }

  return compareRollNumbersNatural(a.rollNumber, b.rollNumber)
}

/**
 * Predictable comparator for standalone roll numbers (or tuples/strings)
 * when metadata object is not directly passed.
 */
export function compareRollNumbersByEntryType(
  rollA: string | number,
  rollB: string | number,
  metaMap?: Map<string, { entryType?: string | null }>
): number {
  const metaA = metaMap?.get(String(rollA).toUpperCase())
  const metaB = metaMap?.get(String(rollB).toUpperCase())

  const rankA = getEntryTypeRank(metaA?.entryType, rollA)
  const rankB = getEntryTypeRank(metaB?.entryType, rollB)

  if (rankA !== rankB) {
    return rankA - rankB
  }

  return compareRollNumbersNatural(rollA, rollB)
}

/**
 * Sorts an array of student objects according to:
 * 1. Regular students
 * 2. Lateral-entry students
 * 3. Transfer-entry students
 * Within each group, sorted by full roll number in natural order.
 * Returns a new sorted array without mutating input.
 */
export function sortStudentsByRollNumberGridOrder<
  T extends { rollNumber: string | number; entryType?: string | null }
>(students: T[]): T[] {
  return [...students].sort(compareStudentsByEntryTypeAndRoll)
}

/**
 * Sorts an array of roll numbers according to:
 * 1. Regular students
 * 2. Lateral-entry students
 * 3. Transfer-entry students
 * Within each group, sorted by full roll number in natural order.
 */
export function sortRollNumbersByGridOrder(
  rolls: (string | number)[],
  metaMap?: Map<string, { entryType?: string | null }>
): (string | number)[] {
  return [...rolls].sort((a, b) => compareRollNumbersByEntryType(a, b, metaMap))
}

