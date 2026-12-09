import type { AttendanceSessionType, AttendanceStatus, AttendanceStudent } from '../types/attendance'
import { getGridRollNumber, sortStudentsByRollNumberGridOrder } from './rollNumber'

/**
 * Formats a class name so hyphens have clean spacing (e.g., "CSE-B" -> "CSE - B").
 */
export function formatAttendanceClassName(className?: string): string {
  const clean = (className || 'Class').trim()
  if (!clean) return 'Class'
  return clean.replace(/\s*-\s*/g, ' - ')
}

/**
 * Formats a YYYY-MM-DD date string into D/M/YY (e.g., "2026-12-09" -> "9/12/26").
 */
export function formatAttendanceDateShort(dateStr: string): string {
  const match = String(dateStr || '').trim().match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (!match) return dateStr
  const year = match[1].slice(-2)
  const month = String(parseInt(match[2], 10))
  const day = String(parseInt(match[3], 10))
  return `${day}/${month}/${year}`
}

/**
 * Builds the structured plain-text attendance summary for clipboard copying,
 * using only the circular grid numbers displayed for each student.
 */
export function formatAttendanceForClipboard(params: {
  className?: string
  attendanceDate: string
  sessionType: AttendanceSessionType
  students: AttendanceStudent[]
  statusMap: Record<string, AttendanceStatus>
}): string {
  const { className, attendanceDate, sessionType, students, statusMap } = params
  const sorted = sortStudentsByRollNumberGridOrder(students)

  const presentNumbers: string[] = []
  const absentNumbers: string[] = []
  const seen = new Set<string>()

  for (const student of sorted) {
    const key = student.id || student.rollNumber
    if (seen.has(key)) continue
    seen.add(key)

    const gridNum = getGridRollNumber(student.rollNumber, student.entryType)
    if (!gridNum) continue

    const status = statusMap[student.id] ?? 'absent'
    if (status === 'present') {
      presentNumbers.push(gridNum)
    } else {
      absentNumbers.push(gridNum)
    }
  }

  return [
    formatAttendanceClassName(className),
    formatAttendanceDateShort(attendanceDate),
    `${sessionType} Attendance:`,
    'Presentees:',
    presentNumbers.join(', '),
    '',
    'Absentees:',
    absentNumbers.join(', '),
  ].join('\n')
}
