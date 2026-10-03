/**
 * Utilities for formatting and parsing student roll numbers,
 * including regular numbers (e.g. 91..180) and Lateral Entry (LE) roll numbers (e.g. LE6..LE9).
 */

const LE_OFFSET = 100000

/**
 * Formats a roll number (numeric or string) into a display string.
 * Values >= 100000 are converted to LE format: e.g. 100006 -> "LE6".
 */
export function formatRollNumber(raw: number | string | null | undefined): string | number {
  if (raw === null || raw === undefined) return ''
  
  if (typeof raw === 'string') {
    const trimmed = raw.trim()
    if (/^le\d+$/i.test(trimmed)) {
      return trimmed.toUpperCase()
    }
    const num = parseInt(trimmed, 10)
    if (!isNaN(num) && num >= LE_OFFSET) {
      return `LE${num - LE_OFFSET}`
    }
    return trimmed
  }

  if (raw >= LE_OFFSET) {
    return `LE${raw - LE_OFFSET}`
  }

  return raw
}

/**
 * Parses a roll number (e.g. 91 or "LE6") into an integer suitable for database storage.
 * Regular numbers are preserved as integers.
 * LE numbers (e.g. "LE6") are mapped to 100000 + N (e.g. 100006).
 */
export function parseRollNumberToDb(roll: number | string): number {
  if (typeof roll === 'number') {
    return roll
  }

  const str = roll.trim().toUpperCase()
  if (str.startsWith('LE')) {
    const num = parseInt(str.slice(2), 10)
    return LE_OFFSET + (isNaN(num) ? 0 : num)
  }

  const parsed = parseInt(str, 10)
  return isNaN(parsed) ? 0 : parsed
}

/**
 * Checks whether a roll number represents a Lateral Entry (LE) student.
 */
export function isLERollNumber(roll: number | string): boolean {
  if (typeof roll === 'string') {
    return /^le\d+$/i.test(roll.trim())
  }
  return roll >= LE_OFFSET
}
