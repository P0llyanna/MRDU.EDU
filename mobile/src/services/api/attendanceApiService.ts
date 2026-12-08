import { invokeEdgeApi } from './edgeClient';
import type {
  AcquireAttendanceLockResponse,
  AttendanceClassOption,
  AttendanceSessionInfo,
  AttendanceSessionType,
  FetchAttendanceResponse,
  SubmitAttendanceResponse,
} from '@/types/attendance';

export const attendanceApiService = {
  async getAuthorizedClasses(): Promise<AttendanceClassOption[]> {
    const res = await invokeEdgeApi<{ success: boolean; data: AttendanceClassOption[] }>(
      'faculty-api',
      'get-attendance-classes'
    );
    return res.data || [];
  },

  async acquireLock(params: {
    classId: string;
    attendanceDate: string;
    sessionType: AttendanceSessionType;
    ttlSeconds?: number;
  }): Promise<AcquireAttendanceLockResponse> {
    return invokeEdgeApi<AcquireAttendanceLockResponse>(
      'faculty-api',
      'acquire-attendance-lock',
      params
    );
  },

  async renewLock(params: {
    sessionId: string;
    lockToken: string;
    lockVersion: number;
    ttlSeconds?: number;
  }): Promise<{ success: boolean; renewed: boolean; session: AttendanceSessionInfo }> {
    return invokeEdgeApi('faculty-api', 'renew-attendance-lock', params);
  },

  async releaseLock(params: {
    sessionId: string;
    lockToken: string;
    lockVersion: number;
  }): Promise<{ success: boolean; released: boolean; session: AttendanceSessionInfo | null }> {
    return invokeEdgeApi('faculty-api', 'release-attendance-lock', params);
  },

  async submitAttendance(params: {
    sessionId: string;
    lockToken: string;
    lockVersion: number;
    records: Array<{
      studentId: string;
      rollNumber: string;
      status: 'present' | 'absent';
    }>;
  }): Promise<SubmitAttendanceResponse> {
    return invokeEdgeApi<SubmitAttendanceResponse>('faculty-api', 'submit-attendance', params);
  },

  async fetchAttendance(params: {
    classId: string;
    attendanceDate: string;
    sessionType: AttendanceSessionType;
  }): Promise<FetchAttendanceResponse> {
    return invokeEdgeApi<FetchAttendanceResponse>('faculty-api', 'fetch-attendance', params);
  },

  async getLockStatus(params: {
    classId: string;
    attendanceDate: string;
    sessionType: AttendanceSessionType;
  }): Promise<{ success: boolean; session: AttendanceSessionInfo | null }> {
    return invokeEdgeApi('faculty-api', 'get-attendance-lock-status', params);
  },
};
