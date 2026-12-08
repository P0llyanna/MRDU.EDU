import type {
  AttendanceRecordRow,
  AttendanceSessionInfo,
  AttendanceStatus,
  AttendanceStudent,
} from '@/types/attendance';

/**
 * Toggles an individual student's attendance status immediately between Present and Absent.
 */
export function toggleStudentAttendanceStatus(currentStatus: AttendanceStatus): AttendanceStatus {
  return currentStatus === 'present' ? 'absent' : 'present';
}

/**
 * Assigns a uniform status ('present' or 'absent') to every student in the roster.
 * Used when toggling "Mark Absentees" ON (all Present) or OFF (all Absent).
 */
export function buildUniformStatusMap(
  students: Pick<AttendanceStudent, 'id'>[],
  status: AttendanceStatus
): Record<string, AttendanceStatus> {
  const map: Record<string, AttendanceStatus> = {};
  for (const s of students) {
    map[s.id] = status;
  }
  return map;
}

export function buildAttendanceStatusMap(
  students: Pick<AttendanceStudent, 'id'>[],
  records: Pick<AttendanceRecordRow, 'student_id' | 'status'>[],
  defaultStatus: AttendanceStatus = 'absent'
): Record<string, AttendanceStatus> {
  const recMap = new Map<string, 'present' | 'absent'>();
  for (const r of records) {
    recMap.set(r.student_id, r.status);
  }
  const map: Record<string, AttendanceStatus> = {};
  for (const s of students) {
    map[s.id] = recMap.get(s.id) ?? defaultStatus;
  }
  return map;
}

export function getKolkataDateString(): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
  } catch {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
}

export function formatReadableAttendanceDate(dateStr: string): string {
  try {
    const [y, m, d] = dateStr.split('-').map((n) => parseInt(n, 10));
    const dt = new Date(Date.UTC(y, m - 1, d));
    if (isNaN(dt.getTime())) return dateStr;
    return new Intl.DateTimeFormat('en-GB', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    }).format(dt);
  } catch {
    return dateStr;
  }
}

export function makeAttendanceSessionKey(
  classId: string,
  date: string,
  sessionType: string
): string {
  return `${classId}|${date}|${sessionType}`;
}

export function isSessionLockedByOther(
  session: AttendanceSessionInfo | null | undefined,
  myFacultyId: string
): boolean {
  if (!session?.lock_owner_faculty_id || !session.lock_expires_at) return false;
  if (session.lock_owner_faculty_id === myFacultyId) return false;
  return new Date(session.lock_expires_at).getTime() > Date.now();
}
