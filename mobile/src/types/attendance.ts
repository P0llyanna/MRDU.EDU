export type AttendanceSessionType = 'Forenoon' | 'Afternoon';

export type AttendanceStatus = 'present' | 'absent';

export type AttendanceFilter = 'all' | 'present' | 'absent';

export interface AttendanceClassOption {
  id: string;
  departmentId: string;
  departmentName: string;
  yearId: string;
  yearName: string;
  name: string;
  studentCount: number;
}

export interface AttendanceStudent {
  id: string;
  departmentId: string;
  yearId: string;
  rollNumber: string;
  entryType: 'regular' | 'lateral' | 'transfer' | string;
  name: string;
  contact: string;
  classId: string | null;
}

export interface AttendanceSessionInfo {
  id: string;
  department_id: string;
  year_id: string;
  class_id: string;
  attendance_date: string;
  session_type: AttendanceSessionType;
  faculty_id: string | null;
  submission_status: 'draft' | 'submitted';
  submitted_at: string | null;
  submitted_by_faculty_id: string | null;
  lock_owner_faculty_id: string | null;
  lock_owner_name: string | null;
  lock_token?: string | null;
  lock_version: number;
  lock_acquired_at: string | null;
  lock_expires_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface AttendanceRecordRow {
  id: string;
  session_id: string;
  student_id: string;
  roll_number: string;
  status: 'present' | 'absent';
  marked_by_faculty_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface AcquireAttendanceLockResponse {
  success: boolean;
  acquired: boolean;
  session: AttendanceSessionInfo;
  classInfo: {
    id: string;
    departmentId: string;
    yearId: string;
    name: string;
  };
  students: AttendanceStudent[];
  records: AttendanceRecordRow[];
}

export interface FetchAttendanceResponse {
  success: boolean;
  found: boolean;
  message?: string;
  session: AttendanceSessionInfo | null;
  classInfo: {
    id: string;
    departmentId: string;
    yearId: string;
    name: string;
  };
  students: AttendanceStudent[];
  records: AttendanceRecordRow[];
}

export interface SubmitAttendanceResponse {
  success: boolean;
  savedCount: number;
  session: AttendanceSessionInfo;
  records: AttendanceRecordRow[];
}
