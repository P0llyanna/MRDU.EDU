import type { AttendanceStatus, AttendanceStudent } from '../types/attendance'

/**
 * Toggles an individual student's attendance status immediately between Present and Absent.
 */
export function toggleStudentAttendanceStatus(currentStatus: AttendanceStatus): AttendanceStatus {
  return currentStatus === 'present' ? 'absent' : 'present'
}

/**
 * Assigns a uniform status ('present' or 'absent') to every student in the roster.
 * Used when toggling "Mark Absentees" ON (all Present) or OFF (all Absent).
 */
export function buildUniformStatusMap(
  students: Pick<AttendanceStudent, 'id'>[],
  status: AttendanceStatus
): Record<string, AttendanceStatus> {
  const map: Record<string, AttendanceStatus> = {}
  for (const s of students) {
    map[s.id] = status
  }
  return map
}
