import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useFocusEffect } from 'expo-router';

import { AlertCircleIcon } from '@/components/AuthPortalShell';
import { AttendanceGrid } from '@/components/attendance/AttendanceGrid';
import {
  AttendancePickerModal,
  type PickerOption,
} from '@/components/attendance/AttendancePickerModal';
import {
  CalendarIcon,
  CheckCircleIcon,
  ChevronRightIcon,
  ClipboardIcon,
  RefreshIcon,
} from '@/components/student/StudentIcons';
import { attendanceApiService } from '@/services/api/attendanceApiService';
import { EdgeApiError } from '@/services/api/edgeClient';
import { supabase } from '@/services/supabase';
import type {
  AttendanceClassOption,
  AttendanceSessionInfo,
  AttendanceSessionType,
  AttendanceStatus,
  AttendanceStudent,
} from '@/types/attendance';
import {
  buildAttendanceStatusMap,
  buildUniformStatusMap,
  formatReadableAttendanceDate,
  getKolkataDateString,
  isSessionLockedByOther,
  makeAttendanceSessionKey,
  toggleStudentAttendanceStatus,
} from '@/utils/attendanceState';

interface FacultyAttendanceManagerProps {
  facultyId: string;
  facultyName: string;
  defaultClassId?: string | null;
  initialTab?: 'take' | 'fetch';
}

interface ActiveLockState {
  sessionId: string;
  lockToken: string;
  lockVersion: number;
  classId: string;
  className: string;
  attendanceDate: string;
  sessionType: AttendanceSessionType;
  isEditingSubmitted: boolean;
  expiresAt: string | null;
}

const SESSION_OPTIONS: PickerOption[] = [
  { value: 'Forenoon', label: 'Forenoon' },
  { value: 'Afternoon', label: 'Afternoon' },
];

function shiftDateString(dateStr: string, deltaDays: number): string {
  const parts = dateStr.split('-').map((n) => parseInt(n, 10));
  if (parts.length !== 3 || parts.some(isNaN)) return getKolkataDateString();
  const dt = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2] + deltaDays));
  return dt.toISOString().slice(0, 10);
}

export const FacultyAttendanceManager: React.FC<FacultyAttendanceManagerProps> = ({
  facultyId,
  defaultClassId,
  initialTab = 'take',
}) => {
  const [activeTab, setActiveTab] = useState<'take' | 'fetch'>(initialTab);

  const [classes, setClasses] = useState<AttendanceClassOption[]>([]);
  const [isLoadingClasses, setIsLoadingClasses] = useState(true);
  const [classesError, setClassesError] = useState<string | null>(null);

  const [liveSessions, setLiveSessions] = useState<Record<string, AttendanceSessionInfo>>({});

  // ==========================================
  // TAKE ATTENDANCE STATE
  // ==========================================
  const [takeClassId, setTakeClassId] = useState<string>('');
  const [takeSession, setTakeSession] = useState<AttendanceSessionType>('Forenoon');
  const [takeDate, setTakeDate] = useState<string>(() => getKolkataDateString());

  const [isAcquiringTake, setIsAcquiringTake] = useState(false);
  const [takeError, setTakeError] = useState<string | null>(null);
  const [takeSuccess, setTakeSuccess] = useState<string | null>(null);

  const [takeStudents, setTakeStudents] = useState<AttendanceStudent[]>([]);
  const [takeStatusMap, setTakeStatusMap] = useState<Record<string, AttendanceStatus>>({});
  const [markAbsenteesEnabled, setMarkAbsenteesEnabled] = useState<boolean>(false);
  const [isSubmittingTake, setIsSubmittingTake] = useState(false);
  const [submittedTakeSession, setSubmittedTakeSession] = useState<{
    session: AttendanceSessionInfo;
    students: AttendanceStudent[];
    statusMap: Record<string, AttendanceStatus>;
    className: string;
  } | null>(null);

  // ==========================================
  // FETCH ATTENDANCE STATE
  // ==========================================
  const [fetchClassId, setFetchClassId] = useState<string>('');
  const [fetchSession, setFetchSession] = useState<AttendanceSessionType>('Forenoon');
  const [fetchDate, setFetchDate] = useState<string>(() => getKolkataDateString());

  const [isFetching, setIsFetching] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [fetchEmptyMessage, setFetchEmptyMessage] = useState<string | null>(null);
  const [fetchedData, setFetchedData] = useState<{
    session: AttendanceSessionInfo;
    students: AttendanceStudent[];
    statusMap: Record<string, AttendanceStatus>;
    className: string;
    classId: string;
    attendanceDate: string;
    sessionType: AttendanceSessionType;
  } | null>(null);
  const [isAcquiringFetchEdit, setIsAcquiringFetchEdit] = useState(false);

  // ==========================================
  // PICKER & CONFIRMATION MODALS
  // ==========================================
  const [pickerState, setPickerState] = useState<{
    type: 'take-class' | 'take-session' | 'fetch-class' | 'fetch-session';
  } | null>(null);

  const [activeLock, setActiveLock] = useState<ActiveLockState | null>(null);
  const [activeLockContext, setActiveLockContext] = useState<'take' | 'fetch' | null>(null);

  const activeLockRef = useRef<ActiveLockState | null>(null);
  activeLockRef.current = activeLock;

  // Load authorized classes
  const loadAuthorizedClasses = useCallback(async () => {
    setIsLoadingClasses(true);
    setClassesError(null);
    try {
      const list = await attendanceApiService.getAuthorizedClasses();
      setClasses(list);
      const initialId =
        (defaultClassId && list.some((c) => c.id === defaultClassId)
          ? defaultClassId
          : list[0]?.id) || '';
      setTakeClassId((prev) => (prev && list.some((c) => c.id === prev) ? prev : initialId));
      setFetchClassId((prev) => (prev && list.some((c) => c.id === prev) ? prev : initialId));
    } catch (err: any) {
      setClassesError(err?.message || 'Failed to load authorized classes.');
    } finally {
      setIsLoadingClasses(false);
    }
  }, [defaultClassId]);

  useEffect(() => {
    loadAuthorizedClasses();
  }, [facultyId, loadAuthorizedClasses]);

  // Check current lock status whenever Take Attendance selection changes
  useEffect(() => {
    if (!takeClassId || !takeDate || !takeSession || !/^\d{4}-\d{2}-\d{2}$/.test(takeDate)) return;
    let mounted = true;
    attendanceApiService
      .getLockStatus({
        classId: takeClassId,
        attendanceDate: takeDate,
        sessionType: takeSession,
      })
      .then((res) => {
        if (!mounted || !res.session) return;
        const key = makeAttendanceSessionKey(
          res.session.class_id,
          res.session.attendance_date,
          res.session.session_type
        );
        setLiveSessions((prev) => ({ ...prev, [key]: res.session! }));
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, [takeClassId, takeDate, takeSession]);

  // Check current lock status whenever Fetch Attendance selection changes
  useEffect(() => {
    if (!fetchClassId || !fetchDate || !fetchSession || !/^\d{4}-\d{2}-\d{2}$/.test(fetchDate)) {
      return;
    }
    let mounted = true;
    attendanceApiService
      .getLockStatus({
        classId: fetchClassId,
        attendanceDate: fetchDate,
        sessionType: fetchSession,
      })
      .then((res) => {
        if (!mounted || !res.session) return;
        const key = makeAttendanceSessionKey(
          res.session.class_id,
          res.session.attendance_date,
          res.session.session_type
        );
        setLiveSessions((prev) => ({ ...prev, [key]: res.session! }));
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, [fetchClassId, fetchDate, fetchSession]);

  // Heartbeat renewal while holding an active editing lock
  useEffect(() => {
    if (!activeLock) return;

    const interval = setInterval(async () => {
      const current = activeLockRef.current;
      if (!current) return;
      try {
        const res = await attendanceApiService.renewLock({
          sessionId: current.sessionId,
          lockToken: current.lockToken,
          lockVersion: current.lockVersion,
          ttlSeconds: 120,
        });
        if (res.session) {
          setActiveLock((prev) =>
            prev && prev.lockToken === current.lockToken
              ? { ...prev, expiresAt: res.session.lock_expires_at }
              : prev
          );
        }
      } catch (err: any) {
        const lostContext = activeLockContext;
        setActiveLock(null);
        setActiveLockContext(null);
        const msg =
          err?.message ||
          'Your editing lock expired or was taken over. Please re-acquire the lock to continue.';
        if (lostContext === 'fetch') setFetchError(msg);
        else setTakeError(msg);
      }
    }, 35000);

    return () => {
      clearInterval(interval);
    };
  }, [activeLock?.sessionId, activeLock?.lockToken, activeLock?.lockVersion, activeLockContext]);

  // Release lock cleanly on unmount
  useEffect(() => {
    return () => {
      const current = activeLockRef.current;
      if (!current) return;
      attendanceApiService
        .releaseLock({
          sessionId: current.sessionId,
          lockToken: current.lockToken,
          lockVersion: current.lockVersion,
        })
        .catch(() => {});
    };
  }, []);

  // Refresh fetched attendance helper
  const refreshFetchedAttendance = useCallback(
    async (classId: string, attendanceDate: string, sessionType: AttendanceSessionType) => {
      try {
        const res = await attendanceApiService.fetchAttendance({
          classId,
          attendanceDate,
          sessionType,
        });
        if (res.session) {
          const key = makeAttendanceSessionKey(
            res.session.class_id,
            res.session.attendance_date,
            res.session.session_type
          );
          setLiveSessions((prev) => ({ ...prev, [key]: res.session! }));
        }
        if (res.found && res.session) {
          setFetchedData({
            session: res.session,
            students: res.students,
            statusMap: buildAttendanceStatusMap(res.students, res.records, 'absent'),
            className: res.classInfo.name,
            classId,
            attendanceDate,
            sessionType,
          });
          setFetchEmptyMessage(null);
        }
      } catch {
        // Ignore background refresh error
      }
    },
    []
  );

  // Supabase Realtime subscription on attendance_sessions for authorized classes
  // Gated by screen focus + AppState, and keyed on classIdsSignature (with ref for classes) to avoid churn.
  const MAX_REALTIME_CLASS_IDS = 25;
  const channelSeqRef = useRef(0);
  const classesRef = useRef<AttendanceClassOption[]>(classes);
  classesRef.current = classes;
  const classIdsSignature = useMemo(() => {
    const ids: string[] = [];
    for (const priorityId of [activeLock?.classId, takeClassId, fetchClassId]) {
      if (priorityId && classes.some((c) => c.id === priorityId) && !ids.includes(priorityId)) {
        ids.push(priorityId);
      }
    }
    for (const c of classes) {
      if (ids.length >= MAX_REALTIME_CLASS_IDS) break;
      if (!ids.includes(c.id)) ids.push(c.id);
    }
    return ids.sort().join(',');
  }, [classes, activeLock?.classId, takeClassId, fetchClassId]);

  const [isScreenFocused, setIsScreenFocused] = useState(true);
  const [isAppActive, setIsAppActive] = useState(() => AppState.currentState === 'active');
  const needsReconcileRef = useRef(false);

  const selectionRef = useRef({
    takeClassId,
    takeDate,
    takeSession,
    fetchClassId,
    fetchDate,
    fetchSession,
    fetchedData,
  });
  selectionRef.current = {
    takeClassId,
    takeDate,
    takeSession,
    fetchClassId,
    fetchDate,
    fetchSession,
    fetchedData,
  };

  useFocusEffect(
    useCallback(() => {
      setIsScreenFocused(true);
      return () => {
        setIsScreenFocused(false);
        needsReconcileRef.current = true;
      };
    }, [])
  );

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState) => {
      const active = nextState === 'active';
      setIsAppActive(active);
      if (!active) {
        needsReconcileRef.current = true;
      }
    });
    return () => {
      subscription.remove();
    };
  }, []);

  useEffect(() => {
    if (!facultyId || !classIdsSignature || !isScreenFocused || !isAppActive) return;

    if (needsReconcileRef.current) {
      needsReconcileRef.current = false;
      const sel = selectionRef.current;
      if (sel.takeClassId && /^\d{4}-\d{2}-\d{2}$/.test(sel.takeDate)) {
        attendanceApiService
          .getLockStatus({
            classId: sel.takeClassId,
            attendanceDate: sel.takeDate,
            sessionType: sel.takeSession,
          })
          .then((res) => {
            if (!res.session) return;
            const key = makeAttendanceSessionKey(
              res.session.class_id,
              res.session.attendance_date,
              res.session.session_type
            );
            setLiveSessions((prev) => ({ ...prev, [key]: res.session! }));
          })
          .catch(() => {});
      }
      if (sel.fetchedData) {
        refreshFetchedAttendance(
          sel.fetchedData.classId,
          sel.fetchedData.attendanceDate,
          sel.fetchedData.sessionType
        );
      }
    }
  }, [facultyId, classIdsSignature, isScreenFocused, isAppActive, refreshFetchedAttendance]);

  useEffect(() => {
    if (
      !facultyId ||
      !classIdsSignature ||
      !isScreenFocused ||
      !isAppActive ||
      typeof WebSocket === 'undefined'
    ) {
      return;
    }

    const authorizedSet = new Set(classesRef.current.map((c) => c.id));
    channelSeqRef.current += 1;
    const channel = supabase.channel(
      `mobile-faculty-attendance-sessions-${facultyId}-${channelSeqRef.current}`
    );

    channel
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'attendance_sessions',
          filter: `class_id=in.(${classIdsSignature})`,
        },
        (payload) => {
          const row = (payload.new || payload.old) as AttendanceSessionInfo | undefined;
          if (!row || !row.class_id || !authorizedSet.has(row.class_id)) return;

          const key = makeAttendanceSessionKey(
            row.class_id,
            row.attendance_date,
            row.session_type
          );
          setLiveSessions((prev) => ({ ...prev, [key]: row }));

          const currentLock = activeLockRef.current;
          if (currentLock && currentLock.sessionId === row.id) {
            const superseded =
              row.lock_owner_faculty_id !== facultyId ||
              row.lock_version !== currentLock.lockVersion;
            if (superseded && row.lock_owner_faculty_id !== null) {
              setActiveLock(null);
              setActiveLockContext(null);
              const msg = `Editing ownership for ${currentLock.className} — ${currentLock.sessionType} on ${formatReadableAttendanceDate(
                currentLock.attendanceDate
              )} was acquired by another session.`;
              setTakeError(msg);
              setFetchError(msg);
            }
          }

          if (!row.lock_owner_faculty_id && row.submission_status === 'submitted') {
            setSubmittedTakeSession((prev) => {
              if (
                prev &&
                prev.session.class_id === row.class_id &&
                prev.session.attendance_date === row.attendance_date &&
                prev.session.session_type === row.session_type
              ) {
                attendanceApiService
                  .fetchAttendance({
                    classId: row.class_id,
                    attendanceDate: row.attendance_date,
                    sessionType: row.session_type,
                  })
                  .then((fresh) => {
                    if (fresh.found && fresh.session) {
                      setSubmittedTakeSession({
                        session: fresh.session,
                        students: fresh.students,
                        statusMap: buildAttendanceStatusMap(fresh.students, fresh.records, 'absent'),
                        className: fresh.classInfo.name,
                      });
                    }
                  })
                  .catch(() => {});
              }
              return prev;
            });

            setFetchedData((prev) => {
              if (
                prev &&
                prev.classId === row.class_id &&
                prev.attendanceDate === row.attendance_date &&
                prev.sessionType === row.session_type
              ) {
                refreshFetchedAttendance(row.class_id, row.attendance_date, row.session_type);
              }
              return prev;
            });
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [facultyId, classIdsSignature, isScreenFocused, isAppActive, refreshFetchedAttendance]);

  const releaseCurrentLockIfAny = async () => {
    const current = activeLockRef.current;
    if (!current) return;
    try {
      await attendanceApiService.releaseLock({
        sessionId: current.sessionId,
        lockToken: current.lockToken,
        lockVersion: current.lockVersion,
      });
    } catch {
      // Ignore
    }
    setActiveLock(null);
    setActiveLockContext(null);
  };

  const handleMarkAttendance = async (
    targetClassId = takeClassId,
    targetDate = takeDate,
    targetSession = takeSession,
    context: 'take' | 'fetch' = 'take'
  ) => {
    if (!targetClassId || !targetDate || !targetSession) {
      if (context === 'take') setTakeError('Please select Class, Session, and Date.');
      else setFetchError('Please select Class, Session, and Date.');
      return;
    }

    if (!/^\d{4}-\d{2}-\d{2}$/.test(targetDate)) {
      if (context === 'take') setTakeError('Date must be in YYYY-MM-DD format.');
      else setFetchError('Date must be in YYYY-MM-DD format.');
      return;
    }

    if (context === 'take') {
      setIsAcquiringTake(true);
      setTakeError(null);
      setTakeSuccess(null);
    } else {
      setIsAcquiringFetchEdit(true);
      setFetchError(null);
      setTakeSuccess(null);
    }

    try {
      if (
        activeLockRef.current &&
        (activeLockRef.current.classId !== targetClassId ||
          activeLockRef.current.attendanceDate !== targetDate ||
          activeLockRef.current.sessionType !== targetSession)
      ) {
        await releaseCurrentLockIfAny();
      }

      const res = await attendanceApiService.acquireLock({
        classId: targetClassId,
        attendanceDate: targetDate,
        sessionType: targetSession,
        ttlSeconds: 120,
      });

      const session = res.session;
      const key = makeAttendanceSessionKey(
        session.class_id,
        session.attendance_date,
        session.session_type
      );
      setLiveSessions((prev) => ({ ...prev, [key]: session }));

      const isAlreadySubmitted =
        session.submission_status === 'submitted' || res.records.length > 0;
      const initialStatusMap = isAlreadySubmitted
        ? buildAttendanceStatusMap(res.students, res.records, 'absent')
        : buildUniformStatusMap(res.students, 'absent');

      setActiveLock({
        sessionId: session.id,
        lockToken: session.lock_token || '',
        lockVersion: session.lock_version,
        classId: targetClassId,
        className: res.classInfo.name,
        attendanceDate: targetDate,
        sessionType: targetSession,
        isEditingSubmitted: isAlreadySubmitted,
        expiresAt: session.lock_expires_at,
      });
      setActiveLockContext(context);
      setMarkAbsenteesEnabled(false);

      if (context === 'take') {
        setSubmittedTakeSession(null);
        setTakeStudents(res.students);
        setTakeStatusMap(initialStatusMap);
      } else {
        setFetchedData({
          session,
          students: res.students,
          statusMap: initialStatusMap,
          className: res.classInfo.name,
          classId: targetClassId,
          attendanceDate: targetDate,
          sessionType: targetSession,
        });
      }
    } catch (err: any) {
      if (err instanceof EdgeApiError && err.session) {
        const s = err.session as AttendanceSessionInfo;
        const key = makeAttendanceSessionKey(s.class_id, s.attendance_date, s.session_type);
        setLiveSessions((prev) => ({ ...prev, [key]: s }));
      }
      const msg = err?.message || 'Unable to acquire attendance editing lock.';
      if (context === 'take') setTakeError(msg);
      else setFetchError(msg);
    } finally {
      setIsAcquiringTake(false);
      setIsAcquiringFetchEdit(false);
    }
  };

  // ON -> all Present, OFF -> all Absent immediately (no confirmation popup)
  const handleToggleMarkAbsentees = (nextEnabled: boolean, context: 'take' | 'fetch') => {
    setMarkAbsenteesEnabled(nextEnabled);
    const nextStatus: AttendanceStatus = nextEnabled ? 'present' : 'absent';
    if (context === 'take') {
      setTakeStatusMap(buildUniformStatusMap(takeStudents, nextStatus));
    } else {
      setFetchedData((prev) =>
        prev ? { ...prev, statusMap: buildUniformStatusMap(prev.students, nextStatus) } : prev
      );
    }
  };

  const handleTileClick = (student: AttendanceStudent, context: 'take' | 'fetch') => {
    if (!activeLock || activeLockContext !== context) return;

    const currentStatus: AttendanceStatus =
      context === 'take'
        ? takeStatusMap[student.id] ?? 'absent'
        : fetchedData?.statusMap[student.id] ?? 'absent';

    const nextStatus = toggleStudentAttendanceStatus(currentStatus);

    if (context === 'take') {
      setTakeStatusMap((prev) => ({ ...prev, [student.id]: nextStatus }));
    } else if (context === 'fetch') {
      setFetchedData((prev) =>
        prev ? { ...prev, statusMap: { ...prev.statusMap, [student.id]: nextStatus } } : prev
      );
    }
  };

  const handleSubmitAttendance = async (context: 'take' | 'fetch') => {
    if (!activeLock || activeLockContext !== context || isSubmittingTake) return;

    const studentsList = context === 'take' ? takeStudents : fetchedData?.students || [];
    const statusMap = context === 'take' ? takeStatusMap : fetchedData?.statusMap || {};

    if (studentsList.length === 0) {
      const msg = 'No students found in this class to submit attendance.';
      if (context === 'take') setTakeError(msg);
      else setFetchError(msg);
      return;
    }

    setIsSubmittingTake(true);
    if (context === 'take') {
      setTakeError(null);
      setTakeSuccess(null);
    } else {
      setFetchError(null);
      setTakeSuccess(null);
    }

    try {
      const payloadRecords = studentsList.map((s) => ({
        studentId: s.id,
        rollNumber: s.rollNumber,
        status: (statusMap[s.id] ?? 'absent') as 'present' | 'absent',
      }));

      const res = await attendanceApiService.submitAttendance({
        sessionId: activeLock.sessionId,
        lockToken: activeLock.lockToken,
        lockVersion: activeLock.lockVersion,
        records: payloadRecords,
      });

      const key = makeAttendanceSessionKey(
        res.session.class_id,
        res.session.attendance_date,
        res.session.session_type
      );
      setLiveSessions((prev) => ({ ...prev, [key]: res.session }));

      const savedStatusMap = buildAttendanceStatusMap(studentsList, res.records, 'absent');

      if (context === 'take') {
        setSubmittedTakeSession({
          session: res.session,
          students: studentsList,
          statusMap: savedStatusMap,
          className: activeLock.className,
        });
        setTakeSuccess(
          `Attendance for ${activeLock.className} — ${activeLock.sessionType} on ${formatReadableAttendanceDate(
            activeLock.attendanceDate
          )} submitted successfully (${res.savedCount} students).`
        );
      } else if (fetchedData) {
        setFetchedData({
          ...fetchedData,
          session: res.session,
          statusMap: savedStatusMap,
        });
        setTakeSuccess(
          `Attendance changes for ${activeLock.className} — ${activeLock.sessionType} on ${formatReadableAttendanceDate(
            activeLock.attendanceDate
          )} saved successfully.`
        );
      }

      setActiveLock(null);
      setActiveLockContext(null);
    } catch (err: any) {
      // Preserve activeLock and unsaved state on failure
      const msg =
        err?.message ||
        'Failed to save attendance. Your editing lock and unsaved changes have been preserved.';
      if (context === 'take') setTakeError(msg);
      else setFetchError(msg);
    } finally {
      setIsSubmittingTake(false);
    }
  };

  const handleFetchAttendance = async () => {
    if (!fetchClassId || !fetchDate || !fetchSession) {
      setFetchError('Please select Date, Class, and Session.');
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(fetchDate)) {
      setFetchError('Date must be in YYYY-MM-DD format.');
      return;
    }

    setIsFetching(true);
    setFetchError(null);
    setFetchEmptyMessage(null);
    setTakeSuccess(null);

    try {
      const res = await attendanceApiService.fetchAttendance({
        classId: fetchClassId,
        attendanceDate: fetchDate,
        sessionType: fetchSession,
      });

      if (res.session) {
        const key = makeAttendanceSessionKey(
          res.session.class_id,
          res.session.attendance_date,
          res.session.session_type
        );
        setLiveSessions((prev) => ({ ...prev, [key]: res.session! }));
      }

      if (!res.found || !res.session) {
        setFetchedData(null);
        setFetchEmptyMessage(
          res.message || 'No submitted attendance found for the selected class, date, and session.'
        );
        return;
      }

      setFetchedData({
        session: res.session,
        students: res.students,
        statusMap: buildAttendanceStatusMap(res.students, res.records, 'absent'),
        className: res.classInfo.name,
        classId: fetchClassId,
        attendanceDate: fetchDate,
        sessionType: fetchSession,
      });
    } catch (err: any) {
      setFetchError(err?.message || 'Failed to fetch attendance.');
    } finally {
      setIsFetching(false);
    }
  };

  const classPickerOptions: PickerOption[] = useMemo(
    () =>
      classes.map((cls) => ({
        value: cls.id,
        label: cls.name,
        subtitle: [cls.departmentName, cls.yearName].filter(Boolean).join(' · ') || undefined,
      })),
    [classes]
  );

  const takeSelectionKey = makeAttendanceSessionKey(takeClassId, takeDate, takeSession);
  const takeLiveSession = liveSessions[takeSelectionKey];
  const isTakeLockedByOther = isSessionLockedByOther(takeLiveSession, facultyId);
  const takeSelectedClassObj = classes.find((c) => c.id === takeClassId);

  const fetchSelectionKey = makeAttendanceSessionKey(fetchClassId, fetchDate, fetchSession);
  const fetchLiveSession = liveSessions[fetchSelectionKey];
  const isFetchLockedByOther = isSessionLockedByOther(fetchLiveSession, facultyId);
  const fetchSelectedClassObj = classes.find((c) => c.id === fetchClassId);

  const isEditingInTake =
    activeLock !== null &&
    activeLockContext === 'take' &&
    activeLock.classId === takeClassId &&
    activeLock.attendanceDate === takeDate &&
    activeLock.sessionType === takeSession;

  const isEditingInFetch =
    activeLock !== null &&
    activeLockContext === 'fetch' &&
    fetchedData !== null &&
    activeLock.classId === fetchedData.classId &&
    activeLock.attendanceDate === fetchedData.attendanceDate &&
    activeLock.sessionType === fetchedData.sessionType;

  const renderTabBar = () => (
    <View style={styles.tabBar}>
      <Pressable
        onPress={() => setActiveTab('take')}
        accessibilityRole="button"
        style={[styles.tabBtn, activeTab === 'take' && styles.tabBtnActive]}
      >
        <Text style={[styles.tabBtnText, activeTab === 'take' && styles.tabBtnTextActive]}>
          Take Attendance
        </Text>
      </Pressable>
      <Pressable
        onPress={() => setActiveTab('fetch')}
        accessibilityRole="button"
        style={[styles.tabBtn, activeTab === 'fetch' && styles.tabBtnActive]}
      >
        <Text style={[styles.tabBtnText, activeTab === 'fetch' && styles.tabBtnTextActive]}>
          Fetch Attendance
        </Text>
      </Pressable>
    </View>
  );

  const renderDateControl = (
    dateValue: string,
    onChangeDate: (next: string) => void,
    disabled: boolean
  ) => (
    <View style={styles.fieldGroup}>
      <Text style={styles.fieldLabel}>DATE (ASIA/KOLKATA)</Text>
      <View style={styles.dateRow}>
        <Pressable
          disabled={disabled}
          onPress={() => onChangeDate(shiftDateString(dateValue, -1))}
          accessibilityRole="button"
          accessibilityLabel="Previous day"
          style={({ pressed }) => [styles.dateStepBtn, pressed && { opacity: 0.7 }]}
        >
          <Text style={styles.dateStepText}>-1d</Text>
        </Pressable>

        <View style={styles.dateInputWrap}>
          <CalendarIcon color="#64748B" size={16} />
          <TextInput
            value={dateValue}
            onChangeText={onChangeDate}
            editable={!disabled}
            placeholder="YYYY-MM-DD"
            placeholderTextColor="#94A3B8"
            keyboardType="numbers-and-punctuation"
            style={styles.dateInput}
          />
        </View>

        <Pressable
          disabled={disabled}
          onPress={() => onChangeDate(shiftDateString(dateValue, 1))}
          accessibilityRole="button"
          accessibilityLabel="Next day"
          style={({ pressed }) => [styles.dateStepBtn, pressed && { opacity: 0.7 }]}
        >
          <Text style={styles.dateStepText}>+1d</Text>
        </Pressable>

        <Pressable
          disabled={disabled}
          onPress={() => onChangeDate(getKolkataDateString())}
          accessibilityRole="button"
          accessibilityLabel="Today"
          style={({ pressed }) => [styles.todayBtn, pressed && { opacity: 0.7 }]}
        >
          <Text style={styles.todayBtnText}>Today</Text>
        </Pressable>
      </View>
    </View>
  );

  const renderTakeControlsHeader = () => (
    <View style={styles.sectionStack}>
      {renderTabBar()}

      <View style={styles.card}>
        <View style={styles.cardHeaderRow}>
          <View style={styles.badgeEmerald}>
            <ClipboardIcon color="#047857" size={14} />
            <Text style={styles.badgeEmeraldText}>Take Attendance</Text>
          </View>
          {isEditingInTake && (
            <View style={styles.badgeAmber}>
              <Text style={styles.badgeAmberText}>Lock Active</Text>
            </View>
          )}
        </View>

        <Text style={styles.cardTitle}>Mark Class Attendance</Text>
        <Text style={styles.cardSubtitle}>
          Select class, session, and date, then tap Mark Attendance to acquire exclusive editing
          ownership.
        </Text>

        {classesError && (
          <View style={styles.errorBanner}>
            <AlertCircleIcon color="#BE123C" />
            <Text style={styles.errorBannerText}>{classesError}</Text>
          </View>
        )}

        {/* Class Dropdown */}
        <View style={styles.fieldGroup}>
          <Text style={styles.fieldLabel}>CLASS</Text>
          <Pressable
            disabled={isLoadingClasses || classes.length === 0 || isSubmittingTake}
            onPress={() => setPickerState({ type: 'take-class' })}
            accessibilityRole="button"
            style={({ pressed }) => [
              styles.dropdownBtn,
              (isLoadingClasses || classes.length === 0) && styles.disabledOpacity,
              pressed && { opacity: 0.8 },
            ]}
          >
            <Text style={styles.dropdownText} numberOfLines={1}>
              {isLoadingClasses
                ? 'Loading classes...'
                : takeSelectedClassObj
                ? `${takeSelectedClassObj.name}${
                    takeSelectedClassObj.departmentName || takeSelectedClassObj.yearName
                      ? ` (${[takeSelectedClassObj.departmentName, takeSelectedClassObj.yearName]
                          .filter(Boolean)
                          .join(' · ')})`
                      : ''
                  }`
                : 'No authorized classes'}
            </Text>
            <ChevronRightIcon color="#64748B" size={16} />
          </Pressable>
        </View>

        {/* Session Dropdown */}
        <View style={styles.fieldGroup}>
          <Text style={styles.fieldLabel}>SESSION</Text>
          <Pressable
            disabled={isSubmittingTake}
            onPress={() => setPickerState({ type: 'take-session' })}
            accessibilityRole="button"
            style={({ pressed }) => [styles.dropdownBtn, pressed && { opacity: 0.8 }]}
          >
            <Text style={styles.dropdownText}>{takeSession}</Text>
            <ChevronRightIcon color="#64748B" size={16} />
          </Pressable>
        </View>

        {/* Date Picker */}
        {renderDateControl(
          takeDate,
          (val) => {
            setTakeDate(val);
            setTakeError(null);
            setTakeSuccess(null);
            setSubmittedTakeSession(null);
          },
          isSubmittingTake
        )}

        {/* Mark Attendance CTA */}
        <Pressable
          disabled={!takeClassId || !takeDate || isAcquiringTake || isTakeLockedByOther}
          onPress={() => handleMarkAttendance(takeClassId, takeDate, takeSession, 'take')}
          accessibilityRole="button"
          style={({ pressed }) => [
            styles.primaryBtn,
            (!takeClassId || !takeDate || isAcquiringTake || isTakeLockedByOther) &&
              styles.disabledOpacity,
            pressed && { opacity: 0.9 },
          ]}
        >
          {isAcquiringTake ? (
            <>
              <ActivityIndicator size="small" color="#FFFFFF" />
              <Text style={styles.primaryBtnText}>Acquiring Lock...</Text>
            </>
          ) : (
            <Text style={styles.primaryBtnText}>Mark Attendance</Text>
          )}
        </Pressable>

        {isTakeLockedByOther && takeSelectedClassObj && (
          <View style={styles.warningBanner}>
            <Text style={styles.warningTitle}>Session Currently Locked</Text>
            <Text style={styles.warningBody}>
              Attendance for {takeSelectedClassObj.name} — {takeSession} on{' '}
              {formatReadableAttendanceDate(takeDate)} is currently being marked by another faculty
              member
              {takeLiveSession?.lock_owner_name ? ` (${takeLiveSession.lock_owner_name})` : ''}.
              You can access and edit it after they submit their changes.
            </Text>
          </View>
        )}

        {takeError && (
          <View style={styles.errorBanner}>
            <AlertCircleIcon color="#BE123C" />
            <Text style={styles.errorBannerText}>{takeError}</Text>
          </View>
        )}

        {takeSuccess && (
          <View style={styles.successBanner}>
            <CheckCircleIcon color="#059669" size={18} />
            <Text style={styles.successBannerText}>{takeSuccess}</Text>
          </View>
        )}
      </View>

      {/* Mark Absentees Toggle Bar when actively editing */}
      {isEditingInTake && (
        <View style={styles.toggleCard}>
          <View
            style={[
              styles.togglePill,
              markAbsenteesEnabled ? styles.togglePillOff : styles.togglePillOn,
            ]}
          >
            <View style={styles.toggleLeft}>
              <Switch
                value={markAbsenteesEnabled}
                onValueChange={(val) => handleToggleMarkAbsentees(val, 'take')}
                trackColor={{ false: '#FDA4AF', true: '#A7F3D0' }}
                thumbColor={markAbsenteesEnabled ? '#059669' : '#E11D48'}
              />
              <Text
                style={[
                  styles.toggleLabel,
                  markAbsenteesEnabled ? styles.toggleLabelOff : styles.toggleLabelOn,
                ]}
              >
                Mark Absentees
              </Text>
              <View
                style={[
                  styles.toggleStatusBadge,
                  markAbsenteesEnabled ? styles.toggleStatusOff : styles.toggleStatusOn,
                ]}
              >
                <Text
                  style={[
                    styles.toggleStatusText,
                    markAbsenteesEnabled ? styles.toggleLabelOff : styles.toggleLabelOn,
                  ]}
                >
                  {markAbsenteesEnabled ? 'ON' : 'OFF'}
                </Text>
              </View>
            </View>

            <Pressable
              disabled={isSubmittingTake}
              onPress={releaseCurrentLockIfAny}
              accessibilityRole="button"
              style={({ pressed }) => [styles.releaseBtn, pressed && { opacity: 0.7 }]}
            >
              <Text style={styles.releaseBtnText}>Cancel</Text>
            </Pressable>
          </View>

          <Text style={styles.toggleHint}>
            {markAbsenteesEnabled
              ? 'All students default to Present (P). Tap any student to mark Absent (Ab) or restore Present (P).'
              : 'All students are marked Absent (Ab). Turn ON Mark Absentees to mark all Present and tap absentees, or tap any student to toggle.'}
          </Text>
        </View>
      )}

      {/* Read-only Summary Banner after Submission */}
      {!isEditingInTake && submittedTakeSession && (
        <View style={styles.summaryBanner}>
          <Text style={styles.summaryTitle}>
            Submitted: {submittedTakeSession.className} —{' '}
            {submittedTakeSession.session.session_type}
          </Text>
          <Text style={styles.summarySub}>
            {formatReadableAttendanceDate(submittedTakeSession.session.attendance_date)} • Read-only
            view
          </Text>
        </View>
      )}
    </View>
  );

  const renderFetchControlsHeader = () => (
    <View style={styles.sectionStack}>
      {renderTabBar()}

      <View style={styles.card}>
        <View style={styles.cardHeaderRow}>
          <View style={styles.badgeSlate}>
            <RefreshIcon color="#334155" size={14} />
            <Text style={styles.badgeSlateText}>Fetch Attendance</Text>
          </View>
          {isEditingInFetch && (
            <View style={styles.badgeAmber}>
              <Text style={styles.badgeAmberText}>Editing Lock Active</Text>
            </View>
          )}
        </View>

        <Text style={styles.cardTitle}>View &amp; Edit Saved Attendance</Text>
        <Text style={styles.cardSubtitle}>
          Retrieve the latest saved attendance for a class, date, and session.
        </Text>

        {/* Date Picker */}
        {renderDateControl(
          fetchDate,
          (val) => {
            setFetchDate(val);
            setFetchError(null);
            setFetchEmptyMessage(null);
          },
          isFetching || isSubmittingTake
        )}

        {/* Class Dropdown */}
        <View style={styles.fieldGroup}>
          <Text style={styles.fieldLabel}>CLASS</Text>
          <Pressable
            disabled={isLoadingClasses || classes.length === 0 || isFetching || isSubmittingTake}
            onPress={() => setPickerState({ type: 'fetch-class' })}
            accessibilityRole="button"
            style={({ pressed }) => [
              styles.dropdownBtn,
              (isLoadingClasses || classes.length === 0) && styles.disabledOpacity,
              pressed && { opacity: 0.8 },
            ]}
          >
            <Text style={styles.dropdownText} numberOfLines={1}>
              {isLoadingClasses
                ? 'Loading classes...'
                : fetchSelectedClassObj
                ? `${fetchSelectedClassObj.name}${
                    fetchSelectedClassObj.departmentName || fetchSelectedClassObj.yearName
                      ? ` (${[fetchSelectedClassObj.departmentName, fetchSelectedClassObj.yearName]
                          .filter(Boolean)
                          .join(' · ')})`
                      : ''
                  }`
                : 'No authorized classes'}
            </Text>
            <ChevronRightIcon color="#64748B" size={16} />
          </Pressable>
        </View>

        {/* Session Dropdown */}
        <View style={styles.fieldGroup}>
          <Text style={styles.fieldLabel}>SESSION</Text>
          <Pressable
            disabled={isFetching || isSubmittingTake}
            onPress={() => setPickerState({ type: 'fetch-session' })}
            accessibilityRole="button"
            style={({ pressed }) => [styles.dropdownBtn, pressed && { opacity: 0.8 }]}
          >
            <Text style={styles.dropdownText}>{fetchSession}</Text>
            <ChevronRightIcon color="#64748B" size={16} />
          </Pressable>
        </View>

        {/* Fetch Button */}
        <Pressable
          disabled={!fetchClassId || !fetchDate || isFetching}
          onPress={handleFetchAttendance}
          accessibilityRole="button"
          style={({ pressed }) => [
            styles.secondaryPrimaryBtn,
            (!fetchClassId || !fetchDate || isFetching) && styles.disabledOpacity,
            pressed && { opacity: 0.9 },
          ]}
        >
          {isFetching ? (
            <>
              <ActivityIndicator size="small" color="#FFFFFF" />
              <Text style={styles.primaryBtnText}>Fetching...</Text>
            </>
          ) : (
            <Text style={styles.primaryBtnText}>Fetch Attendance</Text>
          )}
        </Pressable>

        {isFetchLockedByOther && fetchSelectedClassObj && (
          <View style={styles.warningBanner}>
            <Text style={styles.warningTitle}>Session Currently Locked</Text>
            <Text style={styles.warningBody}>
              Attendance for {fetchSelectedClassObj.name} — {fetchSession} on{' '}
              {formatReadableAttendanceDate(fetchDate)} is currently being edited by another faculty
              member
              {fetchLiveSession?.lock_owner_name ? ` (${fetchLiveSession.lock_owner_name})` : ''}.
            </Text>
          </View>
        )}

        {fetchError && (
          <View style={styles.errorBanner}>
            <AlertCircleIcon color="#BE123C" />
            <Text style={styles.errorBannerText}>{fetchError}</Text>
          </View>
        )}

        {takeSuccess && (
          <View style={styles.successBanner}>
            <CheckCircleIcon color="#059669" size={18} />
            <Text style={styles.successBannerText}>{takeSuccess}</Text>
          </View>
        )}

        {fetchEmptyMessage && (
          <View style={styles.emptyInfoBanner}>
            <Text style={styles.emptyInfoText}>{fetchEmptyMessage}</Text>
          </View>
        )}
      </View>

      {/* Fetched Session Header + Edit Action */}
      {fetchedData && (
        <View style={styles.card}>
          <View style={styles.fetchedHeaderRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.summaryTitle}>
                {fetchedData.className} — {fetchedData.sessionType}
              </Text>
              <Text style={styles.summarySub}>
                {formatReadableAttendanceDate(fetchedData.attendanceDate)} •{' '}
                {isEditingInFetch ? 'Editing Mode' : 'Read-only'}
              </Text>
            </View>

            {!isEditingInFetch ? (
              <Pressable
                disabled={isAcquiringFetchEdit || isFetchLockedByOther}
                onPress={() =>
                  handleMarkAttendance(
                    fetchedData.classId,
                    fetchedData.attendanceDate,
                    fetchedData.sessionType,
                    'fetch'
                  )
                }
                accessibilityRole="button"
                style={({ pressed }) => [
                  styles.editBtn,
                  (isAcquiringFetchEdit || isFetchLockedByOther) && styles.disabledOpacity,
                  pressed && { opacity: 0.85 },
                ]}
              >
                {isAcquiringFetchEdit ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={styles.editBtnText}>Edit Attendance</Text>
                )}
              </Pressable>
            ) : (
              <Pressable
                disabled={isSubmittingTake}
                onPress={releaseCurrentLockIfAny}
                accessibilityRole="button"
                style={({ pressed }) => [styles.releaseBtn, pressed && { opacity: 0.7 }]}
              >
                <Text style={styles.releaseBtnText}>Cancel Edit</Text>
              </Pressable>
            )}
          </View>

          {isEditingInFetch && (
            <View style={[styles.toggleCard, { paddingHorizontal: 0, paddingBottom: 0 }]}>
              <View
                style={[
                  styles.togglePill,
                  markAbsenteesEnabled ? styles.togglePillOff : styles.togglePillOn,
                ]}
              >
                <View style={styles.toggleLeft}>
                  <Switch
                    value={markAbsenteesEnabled}
                    onValueChange={(val) => handleToggleMarkAbsentees(val, 'fetch')}
                    trackColor={{ false: '#FDA4AF', true: '#A7F3D0' }}
                    thumbColor={markAbsenteesEnabled ? '#059669' : '#E11D48'}
                  />
                  <Text
                    style={[
                      styles.toggleLabel,
                      markAbsenteesEnabled ? styles.toggleLabelOff : styles.toggleLabelOn,
                    ]}
                  >
                    Mark Absentees
                  </Text>
                  <View
                    style={[
                      styles.toggleStatusBadge,
                      markAbsenteesEnabled ? styles.toggleStatusOff : styles.toggleStatusOn,
                    ]}
                  >
                    <Text
                      style={[
                        styles.toggleStatusText,
                        markAbsenteesEnabled ? styles.toggleLabelOff : styles.toggleLabelOn,
                      ]}
                    >
                      {markAbsenteesEnabled ? 'ON' : 'OFF'}
                    </Text>
                  </View>
                </View>
              </View>
            </View>
          )}
        </View>
      )}
    </View>
  );

  // Determine which grid (if any) to render as the active FlatList
  const renderMainBody = () => {
    if (activeTab === 'take') {
      if (isEditingInTake) {
        return (
          <AttendanceGrid
            students={takeStudents}
            statusMap={takeStatusMap}
            isReadOnly={false}
            onTileClick={(student) => handleTileClick(student, 'take')}
            classNameLabel={activeLock?.className}
            ListHeaderComponent={renderTakeControlsHeader()}
            ListFooterComponent={
              <View style={styles.footerSubmitWrap}>
                <Pressable
                  disabled={isSubmittingTake}
                  onPress={() => handleSubmitAttendance('take')}
                  accessibilityRole="button"
                  style={({ pressed }) => [
                    styles.primaryBtn,
                    isSubmittingTake && styles.disabledOpacity,
                    pressed && { opacity: 0.9 },
                  ]}
                >
                  {isSubmittingTake ? (
                    <>
                      <ActivityIndicator size="small" color="#FFFFFF" />
                      <Text style={styles.primaryBtnText}>Submitting Attendance...</Text>
                    </>
                  ) : (
                    <Text style={styles.primaryBtnText}>Submit Attendance</Text>
                  )}
                </Pressable>
              </View>
            }
          />
        );
      }

      if (submittedTakeSession) {
        return (
          <AttendanceGrid
            students={submittedTakeSession.students}
            statusMap={submittedTakeSession.statusMap}
            isReadOnly={true}
            classNameLabel={submittedTakeSession.className}
            ListHeaderComponent={renderTakeControlsHeader()}
          />
        );
      }

      return (
        <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
          {renderTakeControlsHeader()}
        </ScrollView>
      );
    }

    // Fetch Tab
    if (fetchedData) {
      return (
        <AttendanceGrid
          students={fetchedData.students}
          statusMap={fetchedData.statusMap}
          isReadOnly={!isEditingInFetch}
          onTileClick={isEditingInFetch ? (student) => handleTileClick(student, 'fetch') : undefined}
          classNameLabel={fetchedData.className}
          ListHeaderComponent={renderFetchControlsHeader()}
          ListFooterComponent={
            isEditingInFetch ? (
              <View style={styles.footerSubmitWrap}>
                <Pressable
                  disabled={isSubmittingTake}
                  onPress={() => handleSubmitAttendance('fetch')}
                  accessibilityRole="button"
                  style={({ pressed }) => [
                    styles.primaryBtn,
                    isSubmittingTake && styles.disabledOpacity,
                    pressed && { opacity: 0.9 },
                  ]}
                >
                  {isSubmittingTake ? (
                    <>
                      <ActivityIndicator size="small" color="#FFFFFF" />
                      <Text style={styles.primaryBtnText}>Saving Changes...</Text>
                    </>
                  ) : (
                    <Text style={styles.primaryBtnText}>Save Changes</Text>
                  )}
                </Pressable>
              </View>
            ) : null
          }
        />
      );
    }

    return (
      <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
        {renderFetchControlsHeader()}
      </ScrollView>
    );
  };

  return (
    <View style={styles.root}>
      {renderMainBody()}

      {/* Picker Modal for Class & Session */}
      <AttendancePickerModal
        visible={pickerState !== null}
        title={
          pickerState?.type === 'take-class' || pickerState?.type === 'fetch-class'
            ? 'Select Class'
            : 'Select Session'
        }
        options={
          pickerState?.type === 'take-class' || pickerState?.type === 'fetch-class'
            ? classPickerOptions
            : SESSION_OPTIONS
        }
        selectedValue={
          pickerState?.type === 'take-class'
            ? takeClassId
            : pickerState?.type === 'fetch-class'
            ? fetchClassId
            : pickerState?.type === 'take-session'
            ? takeSession
            : fetchSession
        }
        onSelect={(val) => {
          if (!pickerState) return;
          if (pickerState.type === 'take-class') {
            setTakeClassId(val);
            setTakeError(null);
            setTakeSuccess(null);
            setSubmittedTakeSession(null);
          } else if (pickerState.type === 'take-session') {
            setTakeSession(val as AttendanceSessionType);
            setTakeError(null);
            setTakeSuccess(null);
            setSubmittedTakeSession(null);
          } else if (pickerState.type === 'fetch-class') {
            setFetchClassId(val);
            setFetchError(null);
            setFetchEmptyMessage(null);
          } else if (pickerState.type === 'fetch-session') {
            setFetchSession(val as AttendanceSessionType);
            setFetchError(null);
            setFetchEmptyMessage(null);
          }
        }}
        onClose={() => setPickerState(null)}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingBottom: 32,
  },
  sectionStack: {
    gap: 14,
    paddingTop: 12,
  },
  tabBar: {
    flexDirection: 'row',
    backgroundColor: '#E2E8F0',
    borderRadius: 14,
    padding: 4,
    gap: 4,
  },
  tabBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabBtnActive: {
    backgroundColor: '#FFFFFF',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 2,
    elevation: 1,
  },
  tabBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#475569',
  },
  tabBtnTextActive: {
    color: '#0F172A',
    fontWeight: '700',
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 16,
    gap: 12,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
  },
  badgeEmerald: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 9999,
    backgroundColor: '#D1FAE5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
  },
  badgeEmeraldText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#065F46',
    textTransform: 'uppercase',
  },
  badgeSlate: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 9999,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  badgeSlateText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#334155',
    textTransform: 'uppercase',
  },
  badgeAmber: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 9999,
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  badgeAmberText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#92400E',
  },
  cardTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0F172A',
  },
  cardSubtitle: {
    fontSize: 12,
    lineHeight: 17,
    color: '#64748B',
  },
  fieldGroup: {
    gap: 6,
  },
  fieldLabel: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.5,
    color: '#475569',
  },
  dropdownBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  dropdownText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    color: '#0F172A',
  },
  dateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  dateStepBtn: {
    paddingHorizontal: 10,
    paddingVertical: 11,
    borderRadius: 10,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  dateStepText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#334155',
  },
  dateInputWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    paddingHorizontal: 10,
  },
  dateInput: {
    flex: 1,
    paddingVertical: 9,
    fontSize: 13,
    fontWeight: '600',
    color: '#0F172A',
  },
  todayBtn: {
    paddingHorizontal: 10,
    paddingVertical: 11,
    borderRadius: 10,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
  },
  todayBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#047857',
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#059669',
    paddingVertical: 13,
    paddingHorizontal: 16,
    borderRadius: 12,
  },
  secondaryPrimaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#0F172A',
    paddingVertical: 13,
    paddingHorizontal: 16,
    borderRadius: 12,
  },
  primaryBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  disabledOpacity: {
    opacity: 0.5,
  },
  warningBanner: {
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: 14,
    padding: 12,
    gap: 4,
  },
  warningTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#92400E',
  },
  warningBody: {
    fontSize: 12,
    lineHeight: 17,
    color: '#78350F',
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    backgroundColor: '#FFF1F2',
    borderWidth: 1,
    borderColor: '#FECDD3',
    borderRadius: 14,
    padding: 12,
  },
  errorBannerText: {
    flex: 1,
    fontSize: 12,
    lineHeight: 17,
    color: '#BE123C',
  },
  successBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    borderRadius: 14,
    padding: 12,
  },
  successBannerText: {
    flex: 1,
    fontSize: 12,
    lineHeight: 17,
    color: '#065F46',
    fontWeight: '600',
  },
  emptyInfoBanner: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 14,
    padding: 14,
    alignItems: 'center',
  },
  emptyInfoText: {
    fontSize: 12,
    color: '#64748B',
    textAlign: 'center',
  },
  toggleCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 12,
    gap: 8,
  },
  togglePill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
  },
  togglePillOn: {
    backgroundColor: '#FFF1F2',
    borderColor: '#FECDD3',
  },
  togglePillOff: {
    backgroundColor: '#ECFDF5',
    borderColor: '#A7F3D0',
  },
  toggleLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  toggleLabel: {
    fontSize: 13,
    fontWeight: '700',
  },
  toggleLabelOn: {
    color: '#9F1239',
  },
  toggleLabelOff: {
    color: '#065F46',
  },
  toggleStatusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  toggleStatusOn: {
    backgroundColor: '#FECDD3',
  },
  toggleStatusOff: {
    backgroundColor: '#A7F3D0',
  },
  toggleStatusText: {
    fontSize: 11,
    fontWeight: '800',
  },
  toggleHint: {
    fontSize: 11,
    lineHeight: 16,
    color: '#64748B',
  },
  releaseBtn: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 9,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  releaseBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#334155',
  },
  summaryBanner: {
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    borderRadius: 14,
    padding: 12,
    gap: 2,
  },
  summaryTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  summarySub: {
    fontSize: 12,
    color: '#64748B',
  },
  fetchedHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  editBtn: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: '#059669',
  },
  editBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  footerSubmitWrap: {
    paddingTop: 16,
    paddingBottom: 12,
  },
});
