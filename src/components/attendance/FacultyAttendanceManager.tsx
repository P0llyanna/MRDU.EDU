import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertCircle,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Edit3,
  Loader2,
  Lock,
  RefreshCw,
  Search,
  Send,
  ShieldAlert,
  Unlock,
  Users,
} from 'lucide-react'
import { supabase } from '../../services/supabase'
import { attendanceApiService } from '../../services/api/attendanceApiService'
import { EdgeApiError } from '../../services/api/edgeClient'
import { AttendanceGrid } from './AttendanceGrid'
import { CustomDatePicker } from '../ui/CustomDatePicker'
import { buildUniformStatusMap, toggleStudentAttendanceStatus } from '../../utils/attendanceState'
import type {
  AttendanceClassOption,
  AttendanceRecordRow,
  AttendanceSessionInfo,
  AttendanceSessionType,
  AttendanceStatus,
  AttendanceStudent,
} from '../../types/attendance'

interface FacultyAttendanceManagerProps {
  facultyId: string
  facultyName: string
  defaultClassId?: string | null
  activeTab?: 'take' | 'fetch' | 'all'
  isActive?: boolean
}

interface ActiveLockState {
  sessionId: string
  lockToken: string
  lockVersion: number
  classId: string
  className: string
  attendanceDate: string
  sessionType: AttendanceSessionType
  isEditingSubmitted: boolean
  expiresAt: string | null
}

function getKolkataDateString(): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date())
  } catch {
    const now = new Date()
    const y = now.getFullYear()
    const m = String(now.getMonth() + 1).padStart(2, '0')
    const d = String(now.getDate()).padStart(2, '0')
    return `${y}-${m}-${d}`
  }
}

function formatReadableDate(dateStr: string): string {
  try {
    const [y, m, d] = dateStr.split('-').map((n) => parseInt(n, 10))
    const dt = new Date(Date.UTC(y, m - 1, d))
    if (isNaN(dt.getTime())) return dateStr
    return new Intl.DateTimeFormat('en-GB', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    }).format(dt)
  } catch {
    return dateStr
  }
}

function makeSessionKey(classId: string, date: string, sessionType: string): string {
  return `${classId}|${date}|${sessionType}`
}

function isSessionLockedByOther(session: AttendanceSessionInfo | null | undefined, myFacultyId: string): boolean {
  if (!session?.lock_owner_faculty_id || !session.lock_expires_at) return false
  if (session.lock_owner_faculty_id === myFacultyId) return false
  return new Date(session.lock_expires_at).getTime() > Date.now()
}

function buildStatusMap(
  students: AttendanceStudent[],
  records: AttendanceRecordRow[],
  defaultStatus: AttendanceStatus = 'absent'
): Record<string, AttendanceStatus> {
  const recMap = new Map<string, 'present' | 'absent'>()
  for (const r of records) {
    recMap.set(r.student_id, r.status)
  }
  const map: Record<string, AttendanceStatus> = {}
  for (const s of students) {
    map[s.id] = recMap.get(s.id) ?? defaultStatus
  }
  return map
}

export const FacultyAttendanceManager: React.FC<FacultyAttendanceManagerProps> = ({
  facultyId,
  defaultClassId,
  activeTab = 'all',
  isActive = true,
}) => {
  const [classes, setClasses] = useState<AttendanceClassOption[]>([])
  const [isLoadingClasses, setIsLoadingClasses] = useState(true)
  const [classesError, setClassesError] = useState<string | null>(null)

  // Live session lock/status cache updated by API calls & Supabase Realtime
  const [liveSessions, setLiveSessions] = useState<Record<string, AttendanceSessionInfo>>({})

  // ==========================================
  // TAKE ATTENDANCE STATE
  // ==========================================
  const [takeClassId, setTakeClassId] = useState<string>('')
  const [takeSession, setTakeSession] = useState<AttendanceSessionType>('Forenoon')
  const [takeDate, setTakeDate] = useState<string>(() => getKolkataDateString())

  const [isAcquiringTake, setIsAcquiringTake] = useState(false)
  const [takeError, setTakeError] = useState<string | null>(null)
  const [takeSuccess, setTakeSuccess] = useState<string | null>(null)

  const [takeStudents, setTakeStudents] = useState<AttendanceStudent[]>([])
  const [takeStatusMap, setTakeStatusMap] = useState<Record<string, AttendanceStatus>>({})
  const [markAbsenteesEnabled, setMarkAbsenteesEnabled] = useState<boolean>(false)
  const [isSubmittingTake, setIsSubmittingTake] = useState(false)
  const [submittedTakeSession, setSubmittedTakeSession] = useState<{
    session: AttendanceSessionInfo
    students: AttendanceStudent[]
    statusMap: Record<string, AttendanceStatus>
    className: string
  } | null>(null)

  // ==========================================
  // FETCH ATTENDANCE STATE
  // ==========================================
  const [fetchClassId, setFetchClassId] = useState<string>('')
  const [fetchSession, setFetchSession] = useState<AttendanceSessionType>('Forenoon')
  const [fetchDate, setFetchDate] = useState<string>(() => getKolkataDateString())

  const [isFetching, setIsFetching] = useState(false)
  const [fetchError, setFetchError] = useState<string | null>(null)
  const [fetchEmptyMessage, setFetchEmptyMessage] = useState<string | null>(null)
  const [fetchedData, setFetchedData] = useState<{
    session: AttendanceSessionInfo
    students: AttendanceStudent[]
    statusMap: Record<string, AttendanceStatus>
    className: string
    classId: string
    attendanceDate: string
    sessionType: AttendanceSessionType
  } | null>(null)
  const [isAcquiringFetchEdit, setIsAcquiringFetchEdit] = useState(false)

  // ==========================================
  // ACTIVE EXCLUSIVE LOCK STATE (shared across Take & Fetch Edit)
  // ==========================================
  const [activeLock, setActiveLock] = useState<ActiveLockState | null>(null)
  const [activeLockContext, setActiveLockContext] = useState<'take' | 'fetch' | null>(null)
  const activeLockRef = useRef<ActiveLockState | null>(null)
  activeLockRef.current = activeLock

  // Load authorized classes via backend Edge Function
  useEffect(() => {
    let mounted = true
    const loadClasses = async () => {
      setIsLoadingClasses(true)
      setClassesError(null)
      try {
        const list = await attendanceApiService.getAuthorizedClasses()
        if (!mounted) return
        setClasses(list)
        const initialId =
          (defaultClassId && list.some((c) => c.id === defaultClassId) ? defaultClassId : list[0]?.id) || ''
        setTakeClassId((prev) => (prev && list.some((c) => c.id === prev) ? prev : initialId))
        setFetchClassId((prev) => (prev && list.some((c) => c.id === prev) ? prev : initialId))
      } catch (err: any) {
        if (mounted) {
          setClassesError(err?.message || 'Failed to load authorized classes.')
        }
      } finally {
        if (mounted) setIsLoadingClasses(false)
      }
    }
    loadClasses()
    return () => {
      mounted = false
    }
  }, [facultyId, defaultClassId])

  // Check current lock status whenever Take Attendance selection changes
  useEffect(() => {
    if (!takeClassId || !takeDate || !takeSession) return
    let mounted = true
    attendanceApiService
      .getLockStatus({
        classId: takeClassId,
        attendanceDate: takeDate,
        sessionType: takeSession,
      })
      .then((res) => {
        if (!mounted || !res.session) return
        const key = makeSessionKey(res.session.class_id, res.session.attendance_date, res.session.session_type)
        setLiveSessions((prev) => ({ ...prev, [key]: res.session! }))
      })
      .catch(() => {
        // Ignore silent status check errors
      })
    return () => {
      mounted = false
    }
  }, [takeClassId, takeDate, takeSession])

  // Check current lock status whenever Fetch Attendance selection changes
  useEffect(() => {
    if (!fetchClassId || !fetchDate || !fetchSession) return
    let mounted = true
    attendanceApiService
      .getLockStatus({
        classId: fetchClassId,
        attendanceDate: fetchDate,
        sessionType: fetchSession,
      })
      .then((res) => {
        if (!mounted || !res.session) return
        const key = makeSessionKey(res.session.class_id, res.session.attendance_date, res.session.session_type)
        setLiveSessions((prev) => ({ ...prev, [key]: res.session! }))
      })
      .catch(() => {
        // Ignore
      })
    return () => {
      mounted = false
    }
  }, [fetchClassId, fetchDate, fetchSession])

  // Heartbeat renewal while holding an active editing lock
  useEffect(() => {
    if (!activeLock) return

    const interval = window.setInterval(async () => {
      const current = activeLockRef.current
      if (!current) return
      try {
        const res = await attendanceApiService.renewLock({
          sessionId: current.sessionId,
          lockToken: current.lockToken,
          lockVersion: current.lockVersion,
          ttlSeconds: 120,
        })
        if (res.session) {
          setActiveLock((prev) =>
            prev && prev.lockToken === current.lockToken
              ? { ...prev, expiresAt: res.session.lock_expires_at }
              : prev
          )
        }
      } catch (err: any) {
        // Lock lost or expired
        setActiveLock(null)
        setActiveLockContext(null)
        setTakeError(
          err?.message ||
            'Your editing lock expired or was taken over. Please re-acquire the lock to continue.'
        )
      }
    }, 35000)

    return () => {
      window.clearInterval(interval)
    }
  }, [activeLock?.sessionId, activeLock?.lockToken, activeLock?.lockVersion])

  // Release lock cleanly on page unload if user closes tab without submitting
  useEffect(() => {
    const handleBeforeUnload = () => {
      const current = activeLockRef.current
      if (!current) return
      // Best-effort release; if network is interrupted, TTL expiry will recover safely
      attendanceApiService
        .releaseLock({
          sessionId: current.sessionId,
          lockToken: current.lockToken,
          lockVersion: current.lockVersion,
        })
        .catch(() => {})
    }
    window.addEventListener('beforeunload', handleBeforeUnload)
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload)
    }
  }, [])

  // Refresh fetched attendance helper
  const refreshFetchedAttendance = useCallback(
    async (classId: string, attendanceDate: string, sessionType: AttendanceSessionType) => {
      try {
        const res = await attendanceApiService.fetchAttendance({
          classId,
          attendanceDate,
          sessionType,
        })
        if (res.session) {
          const key = makeSessionKey(res.session.class_id, res.session.attendance_date, res.session.session_type)
          setLiveSessions((prev) => ({ ...prev, [key]: res.session! }))
        }
        if (res.found && res.session) {
          setFetchedData({
            session: res.session,
            students: res.students,
            statusMap: buildStatusMap(res.students, res.records, 'absent'),
            className: res.classInfo.name,
            classId,
            attendanceDate,
            sessionType,
          })
          setFetchEmptyMessage(null)
        }
      } catch {
        // Ignore background refresh error
      }
    },
    []
  )

  // Supabase Realtime subscription on attendance_sessions for authorized classes
  // Gated by isActive (or active lock), visibilitychange (when no lock held), and keyed on classIdsSignature.
  const MAX_REALTIME_CLASS_IDS = 25
  const channelSeqRef = useRef(0)
  const classesRef = useRef<AttendanceClassOption[]>(classes)
  classesRef.current = classes
  const classIdsSignature = useMemo(() => {
    const ids: string[] = []
    for (const priorityId of [activeLock?.classId, takeClassId, fetchClassId]) {
      if (priorityId && classes.some((c) => c.id === priorityId) && !ids.includes(priorityId)) {
        ids.push(priorityId)
      }
    }
    for (const c of classes) {
      if (ids.length >= MAX_REALTIME_CLASS_IDS) break
      if (!ids.includes(c.id)) ids.push(c.id)
    }
    return ids.sort().join(',')
  }, [classes, activeLock?.classId, takeClassId, fetchClassId])
  const hasActiveLock = activeLock !== null

  useEffect(() => {
    if (!facultyId || !classIdsSignature || (!isActive && !hasActiveLock)) return

    const authorizedSet = new Set(classesRef.current.map((c) => c.id))
    let channel: ReturnType<typeof supabase.channel> | null = null

    const subscribeChannel = () => {
      if (channel) return
      if (document.visibilityState === 'hidden' && !activeLockRef.current) return

      channelSeqRef.current += 1
      channel = supabase
        .channel(`faculty-attendance-sessions-${facultyId}-${channelSeqRef.current}`)
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'attendance_sessions',
            filter: `class_id=in.(${classIdsSignature})`,
          },
          (payload) => {
            const row = (payload.new || payload.old) as AttendanceSessionInfo | undefined
            if (!row || !row.class_id || !authorizedSet.has(row.class_id)) return

            const key = makeSessionKey(row.class_id, row.attendance_date, row.session_type)
            setLiveSessions((prev) => ({ ...prev, [key]: row }))

            // If we currently hold an active lock on this exact session, verify we weren't superseded
            const currentLock = activeLockRef.current
            if (currentLock && currentLock.sessionId === row.id) {
              const superseded =
                row.lock_owner_faculty_id !== facultyId ||
                row.lock_version !== currentLock.lockVersion
              if (superseded && row.lock_owner_faculty_id !== null) {
                setActiveLock(null)
                setActiveLockContext(null)
                setTakeError(
                  `Editing ownership for ${currentLock.className} — ${currentLock.sessionType} on ${formatReadableDate(
                    currentLock.attendanceDate
                  )} was acquired by another session.`
                )
              }
            }

            // If this session was just submitted & released, auto-refresh read-only views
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
                          statusMap: buildStatusMap(fresh.students, fresh.records, 'absent'),
                          className: fresh.classInfo.name,
                        })
                      }
                    })
                    .catch(() => {})
                }
                return prev
              })

              setFetchedData((prev) => {
                if (
                  prev &&
                  prev.classId === row.class_id &&
                  prev.attendanceDate === row.attendance_date &&
                  prev.sessionType === row.session_type
                ) {
                  refreshFetchedAttendance(row.class_id, row.attendance_date, row.session_type)
                }
                return prev
              })
            }
          }
        )
        .subscribe()
    }

    const unsubscribeChannel = () => {
      if (!channel) return
      supabase.removeChannel(channel)
      channel = null
    }

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        if (!activeLockRef.current) {
          unsubscribeChannel()
        }
      } else {
        subscribeChannel()
      }
    }

    subscribeChannel()
    document.addEventListener('visibilitychange', handleVisibilityChange)

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange)
      unsubscribeChannel()
    }
  }, [facultyId, classIdsSignature, isActive, hasActiveLock, refreshFetchedAttendance])

  // Helper to release previous lock before acquiring a new one
  const releaseCurrentLockIfAny = async () => {
    const current = activeLockRef.current
    if (!current) return
    try {
      await attendanceApiService.releaseLock({
        sessionId: current.sessionId,
        lockToken: current.lockToken,
        lockVersion: current.lockVersion,
      })
    } catch {
      // Ignore
    }
    setActiveLock(null)
    setActiveLockContext(null)
  }

  // Acquire lock for Take Attendance (or Edit Attendance from Take section)
  const handleMarkAttendance = async (
    targetClassId = takeClassId,
    targetDate = takeDate,
    targetSession = takeSession,
    context: 'take' | 'fetch' = 'take'
  ) => {
    if (!targetClassId || !targetDate || !targetSession) {
      setTakeError('Please select Class, Session, and Date.')
      return
    }

    if (context === 'take') {
      setIsAcquiringTake(true)
      setTakeError(null)
      setTakeSuccess(null)
    } else {
      setIsAcquiringFetchEdit(true)
      setFetchError(null)
    }

    try {
      // If switching to a different session while holding a lock, release the old one first
      if (
        activeLockRef.current &&
        (activeLockRef.current.classId !== targetClassId ||
          activeLockRef.current.attendanceDate !== targetDate ||
          activeLockRef.current.sessionType !== targetSession)
      ) {
        await releaseCurrentLockIfAny()
      }

      const res = await attendanceApiService.acquireLock({
        classId: targetClassId,
        attendanceDate: targetDate,
        sessionType: targetSession,
        ttlSeconds: 120,
      })

      const session = res.session
      const key = makeSessionKey(session.class_id, session.attendance_date, session.session_type)
      setLiveSessions((prev) => ({ ...prev, [key]: session }))

      const isAlreadySubmitted = session.submission_status === 'submitted' || res.records.length > 0
      const initialStatusMap = isAlreadySubmitted
        ? buildStatusMap(res.students, res.records, 'absent')
        : buildUniformStatusMap(res.students, 'absent')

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
      })
      setActiveLockContext(context)
      setMarkAbsenteesEnabled(false)

      if (context === 'take') {
        setSubmittedTakeSession(null)
        setTakeStudents(res.students)
        setTakeStatusMap(initialStatusMap)
      } else {
        setFetchedData({
          session,
          students: res.students,
          statusMap: initialStatusMap,
          className: res.classInfo.name,
          classId: targetClassId,
          attendanceDate: targetDate,
          sessionType: targetSession,
        })
      }
    } catch (err: any) {
      if (err instanceof EdgeApiError && err.session) {
        const s = err.session as AttendanceSessionInfo
        const key = makeSessionKey(s.class_id, s.attendance_date, s.session_type)
        setLiveSessions((prev) => ({ ...prev, [key]: s }))
      }
      const msg = err?.message || 'Unable to acquire attendance editing lock.'
      if (context === 'take') {
        setTakeError(msg)
      } else {
        setFetchError(msg)
      }
    } finally {
      setIsAcquiringTake(false)
      setIsAcquiringFetchEdit(false)
    }
  }

  // Handle Mark Absentees toggle: ON -> all Present, OFF -> all Absent (immediately, no popup)
  const handleToggleMarkAbsentees = (nextEnabled: boolean, context: 'take' | 'fetch') => {
    setMarkAbsenteesEnabled(nextEnabled)
    const nextStatus: AttendanceStatus = nextEnabled ? 'present' : 'absent'
    if (context === 'take') {
      setTakeStatusMap(buildUniformStatusMap(takeStudents, nextStatus))
    } else {
      setFetchedData((prev) =>
        prev ? { ...prev, statusMap: buildUniformStatusMap(prev.students, nextStatus) } : prev
      )
    }
  }

  // Handle clicking a student's roll tile: immediately toggle between Present and Absent
  const handleTileClick = (student: AttendanceStudent, context: 'take' | 'fetch') => {
    if (!activeLock || activeLockContext !== context) return

    const currentStatus: AttendanceStatus =
      context === 'take'
        ? takeStatusMap[student.id] ?? 'absent'
        : fetchedData?.statusMap[student.id] ?? 'absent'

    const nextStatus = toggleStudentAttendanceStatus(currentStatus)

    if (context === 'take') {
      setTakeStatusMap((prev) => ({ ...prev, [student.id]: nextStatus }))
    } else if (context === 'fetch') {
      setFetchedData((prev) =>
        prev ? { ...prev, statusMap: { ...prev.statusMap, [student.id]: nextStatus } } : prev
      )
    }
  }

  // Submit Attendance (or Submit Changes)
  const handleSubmitAttendance = async (context: 'take' | 'fetch') => {
    if (!activeLock || activeLockContext !== context || isSubmittingTake) return

    const studentsList = context === 'take' ? takeStudents : fetchedData?.students || []
    const statusMap = context === 'take' ? takeStatusMap : fetchedData?.statusMap || {}

    if (studentsList.length === 0) {
      const msg = 'No students found in this class to submit attendance.'
      if (context === 'take') setTakeError(msg)
      else setFetchError(msg)
      return
    }

    setIsSubmittingTake(true)
    if (context === 'take') {
      setTakeError(null)
      setTakeSuccess(null)
    } else {
      setFetchError(null)
    }

    try {
      const payloadRecords = studentsList.map((s) => ({
        studentId: s.id,
        rollNumber: s.rollNumber,
        status: (statusMap[s.id] ?? 'absent') as 'present' | 'absent',
      }))

      const res = await attendanceApiService.submitAttendance({
        sessionId: activeLock.sessionId,
        lockToken: activeLock.lockToken,
        lockVersion: activeLock.lockVersion,
        records: payloadRecords,
      })

      const key = makeSessionKey(
        res.session.class_id,
        res.session.attendance_date,
        res.session.session_type
      )
      setLiveSessions((prev) => ({ ...prev, [key]: res.session }))

      const savedStatusMap = buildStatusMap(studentsList, res.records, 'absent')

      if (context === 'take') {
        setSubmittedTakeSession({
          session: res.session,
          students: studentsList,
          statusMap: savedStatusMap,
          className: activeLock.className,
        })
        setTakeSuccess(
          `Attendance for ${activeLock.className} — ${activeLock.sessionType} on ${formatReadableDate(
            activeLock.attendanceDate
          )} submitted successfully (${res.savedCount} students).`
        )
      } else if (fetchedData) {
        setFetchedData({
          ...fetchedData,
          session: res.session,
          statusMap: savedStatusMap,
        })
        setTakeSuccess(
          `Attendance changes for ${activeLock.className} — ${activeLock.sessionType} on ${formatReadableDate(
            activeLock.attendanceDate
          )} saved successfully.`
        )
      }

      // Lock was released atomically by backend after successful commit
      setActiveLock(null)
      setActiveLockContext(null)
    } catch (err: any) {
      // Do NOT clear activeLock or unsaved data on failure so faculty can retry safely
      const msg = err?.message || 'Failed to save attendance. Your editing lock and unsaved changes have been preserved.'
      if (context === 'take') setTakeError(msg)
      else setFetchError(msg)
    } finally {
      setIsSubmittingTake(false)
    }
  }

  // Fetch Attendance handler
  const handleFetchAttendance = async () => {
    if (!fetchClassId || !fetchDate || !fetchSession) {
      setFetchError('Please select Date, Class, and Session.')
      return
    }

    setIsFetching(true)
    setFetchError(null)
    setFetchEmptyMessage(null)

    try {
      const res = await attendanceApiService.fetchAttendance({
        classId: fetchClassId,
        attendanceDate: fetchDate,
        sessionType: fetchSession,
      })

      if (res.session) {
        const key = makeSessionKey(res.session.class_id, res.session.attendance_date, res.session.session_type)
        setLiveSessions((prev) => ({ ...prev, [key]: res.session! }))
      }

      if (!res.found || !res.session) {
        setFetchedData(null)
        setFetchEmptyMessage(
          res.message || 'No submitted attendance found for the selected class, date, and session.'
        )
        return
      }

      setFetchedData({
        session: res.session,
        students: res.students,
        statusMap: buildStatusMap(res.students, res.records, 'absent'),
        className: res.classInfo.name,
        classId: fetchClassId,
        attendanceDate: fetchDate,
        sessionType: fetchSession,
      })
    } catch (err: any) {
      setFetchError(err?.message || 'Failed to fetch attendance.')
    } finally {
      setIsFetching(false)
    }
  }

  const takeSelectionKey = makeSessionKey(takeClassId, takeDate, takeSession)
  const takeLiveSession = liveSessions[takeSelectionKey]
  const isTakeLockedByOther = isSessionLockedByOther(takeLiveSession, facultyId)
  const takeSelectedClassObj = classes.find((c) => c.id === takeClassId)

  const fetchSelectionKey = makeSessionKey(fetchClassId, fetchDate, fetchSession)
  const fetchLiveSession = liveSessions[fetchSelectionKey]
  const isFetchLockedByOther = isSessionLockedByOther(fetchLiveSession, facultyId)
  const fetchSelectedClassObj = classes.find((c) => c.id === fetchClassId)

  const isEditingInTake =
    activeLock !== null &&
    activeLockContext === 'take' &&
    activeLock.classId === takeClassId &&
    activeLock.attendanceDate === takeDate &&
    activeLock.sessionType === takeSession

  const isEditingInFetch =
    activeLock !== null &&
    activeLockContext === 'fetch' &&
    fetchedData !== null &&
    activeLock.classId === fetchedData.classId &&
    activeLock.attendanceDate === fetchedData.attendanceDate &&
    activeLock.sessionType === fetchedData.sessionType

  const showTake = activeTab === 'all' || activeTab === 'take'
  const showFetch = activeTab === 'all' || activeTab === 'fetch'

  return (
    <div className="space-y-6">
      {/* ============================================================
          SECTION 1: TAKE ATTENDANCE
         ============================================================ */}
      {showTake && (
      <section
        id="take-attendance-section"
        className="bg-white rounded-2xl sm:rounded-3xl border border-slate-200/80 p-4 sm:p-6 shadow-xs space-y-4 sm:space-y-5"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider bg-emerald-100 text-emerald-800 border border-emerald-200">
                <ClipboardCheck className="w-3.5 h-3.5 text-emerald-700" />
                Attendance Management
              </span>
              {isEditingInTake && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                  <Lock className="w-3 h-3" />
                  Exclusive Editing Lock Active
                </span>
              )}
            </div>
            <h3 className="text-lg sm:text-xl font-black text-slate-900 tracking-tight">
              Take Attendance
            </h3>
            <p className="text-xs text-slate-500">
              Select class, session, and date, then click Mark Attendance to acquire exclusive editing ownership.
            </p>
          </div>
        </div>

        {classesError && (
          <div className="bg-rose-50 border border-rose-200 text-rose-800 rounded-2xl p-3.5 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{classesError}</span>
          </div>
        )}

        {/* Controls: Class, Session, Date, Mark Attendance button */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-end">
          <div>
            <label
              htmlFor="take-attendance-class"
              className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5"
            >
              Class
            </label>
            <select
              id="take-attendance-class"
              value={takeClassId}
              disabled={isLoadingClasses || classes.length === 0 || isSubmittingTake}
              onChange={(e) => {
                setTakeClassId(e.target.value)
                setTakeError(null)
                setTakeSuccess(null)
                setSubmittedTakeSession(null)
              }}
              className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500 disabled:opacity-50"
            >
              {classes.length === 0 ? (
                <option value="">No authorized classes</option>
              ) : (
                classes.map((cls) => (
                  <option key={cls.id} value={cls.id}>
                    {cls.name}
                    {cls.departmentName || cls.yearName
                      ? ` (${[cls.departmentName, cls.yearName].filter(Boolean).join(' · ')})`
                      : ''}
                  </option>
                ))
              )}
            </select>
          </div>

          <div>
            <label
              htmlFor="take-attendance-session"
              className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5"
            >
              Session
            </label>
            <select
              id="take-attendance-session"
              value={takeSession}
              disabled={isSubmittingTake}
              onChange={(e) => {
                setTakeSession(e.target.value as AttendanceSessionType)
                setTakeError(null)
                setTakeSuccess(null)
                setSubmittedTakeSession(null)
              }}
              className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            >
              <option value="Forenoon">Forenoon</option>
              <option value="Afternoon">Afternoon</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="take-attendance-date"
              className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5"
            >
              Date (Asia/Kolkata)
            </label>
            <CustomDatePicker
              id="take-attendance-date"
              value={takeDate}
              disabled={isSubmittingTake}
              required
              onChange={(newDate) => {
                setTakeDate(newDate)
                setTakeError(null)
                setTakeSuccess(null)
                setSubmittedTakeSession(null)
              }}
            />
          </div>

          <div>
            <button
              type="button"
              disabled={!takeClassId || !takeDate || isAcquiringTake || isTakeLockedByOther}
              onClick={() => handleMarkAttendance(takeClassId, takeDate, takeSession, 'take')}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-xs transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isAcquiringTake ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Acquiring Lock...</span>
                </>
              ) : (
                <>
                  <ClipboardCheck className="w-4 h-4" />
                  <span>Mark Attendance</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Real-time Lock Status Banner */}
        {isTakeLockedByOther && takeSelectedClassObj && (
          <div className="bg-amber-50 border border-amber-200 text-amber-900 rounded-2xl p-4 text-xs flex items-start gap-3">
            <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-bold">Session Currently Locked</p>
              <p>
                Attendance for {takeSelectedClassObj.name} — {takeSession} on {formatReadableDate(takeDate)} is
                currently being marked by another faculty member
                {takeLiveSession?.lock_owner_name ? ` (${takeLiveSession.lock_owner_name})` : ''}. You can access and
                edit it after they submit their changes.
              </p>
            </div>
          </div>
        )}

        {takeError && (
          <div className="bg-rose-50 border border-rose-200 text-rose-800 rounded-2xl p-4 text-xs flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <span>{takeError}</span>
          </div>
        )}

        {takeSuccess && (
          <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-2xl p-4 text-xs flex items-start gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            <span>{takeSuccess}</span>
          </div>
        )}

        {/* Active Editing Workspace for Take Attendance */}
        {isEditingInTake && (
          <div className="space-y-4 pt-2 border-t border-slate-100">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50 p-3.5 rounded-2xl border border-slate-200/80">
              <label
                htmlFor="take-mark-absentees-toggle"
                className={`inline-flex items-center gap-2.5 px-3.5 py-2 rounded-xl border text-xs font-bold cursor-pointer select-none transition-all ${
                  markAbsenteesEnabled
                    ? 'bg-emerald-50 border-emerald-300 text-emerald-900 ring-1 ring-emerald-300/60'
                    : 'bg-rose-50 border-rose-300 text-rose-900'
                }`}
              >
                <input
                  id="take-mark-absentees-toggle"
                  type="checkbox"
                  checked={markAbsenteesEnabled}
                  onChange={(e) => handleToggleMarkAbsentees(e.target.checked, 'take')}
                  className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500 border-slate-300 cursor-pointer"
                />
                <span>Mark Absentees</span>
                <span
                  className={`text-[10px] uppercase font-black px-1.5 py-0.5 rounded ${
                    markAbsenteesEnabled ? 'bg-emerald-200 text-emerald-900' : 'bg-rose-200 text-rose-900'
                  }`}
                >
                  {markAbsenteesEnabled ? 'ON' : 'OFF'}
                </span>
              </label>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  disabled={isSubmittingTake}
                  onClick={() => releaseCurrentLockIfAny()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700 transition-colors cursor-pointer disabled:opacity-50"
                >
                  <Unlock className="w-3.5 h-3.5" />
                  <span>Cancel</span>
                </button>
                <button
                  type="button"
                  disabled={isSubmittingTake || takeStudents.length === 0}
                  onClick={() => handleSubmitAttendance('take')}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-xs transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isSubmittingTake ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Submitting...</span>
                    </>
                  ) : (
                    <>
                      <Send className="w-3.5 h-3.5" />
                      <span>{activeLock.isEditingSubmitted ? 'Submit Changes' : 'Submit Attendance'}</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {takeStudents.length === 0 ? (
              <div className="bg-slate-50 rounded-2xl border border-slate-200 p-8 text-center space-y-2">
                <Users className="w-10 h-10 text-slate-300 mx-auto" />
                <p className="text-sm font-bold text-slate-700">No students enrolled in this class</p>
              </div>
            ) : (
              <AttendanceGrid
                students={takeStudents}
                statusMap={takeStatusMap}
                isReadOnly={false}
                onTileClick={(std) => handleTileClick(std, 'take')}
                classNameLabel={activeLock.className}
                attendanceDate={activeLock.attendanceDate}
                sessionType={activeLock.sessionType}
              />
            )}
          </div>
        )}

        {/* Submitted Read-Only State + Edit Attendance Button */}
        {!isEditingInTake &&
          submittedTakeSession &&
          submittedTakeSession.session.class_id === takeClassId &&
          submittedTakeSession.session.attendance_date === takeDate &&
          submittedTakeSession.session.session_type === takeSession && (
            <div className="space-y-4 pt-2 border-t border-slate-100">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-emerald-50/70 p-3.5 rounded-2xl border border-emerald-200/80">
                <div className="flex items-center gap-2 text-xs text-emerald-900 font-semibold">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  <span>
                    Submitted for {submittedTakeSession.className} — {takeSession} on {formatReadableDate(takeDate)}
                  </span>
                </div>
                <button
                  type="button"
                  disabled={isAcquiringTake || isTakeLockedByOther}
                  onClick={() => handleMarkAttendance(takeClassId, takeDate, takeSession, 'take')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-slate-50 border border-emerald-300 text-xs font-bold text-emerald-800 shadow-2xs transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isAcquiringTake ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Edit3 className="w-3.5 h-3.5" />
                  )}
                  <span>Edit Attendance</span>
                </button>
              </div>

              <AttendanceGrid
                students={submittedTakeSession.students}
                statusMap={submittedTakeSession.statusMap}
                isReadOnly={true}
                classNameLabel={submittedTakeSession.className}
                attendanceDate={submittedTakeSession.session.attendance_date}
                sessionType={submittedTakeSession.session.session_type}
              />
            </div>
          )}
      </section>
      )}

      {/* ============================================================
          SECTION 2: FETCH ATTENDANCE
         ============================================================ */}
      {showFetch && (
      <section
        id="fetch-attendance-section"
        className="bg-white rounded-2xl sm:rounded-3xl border border-slate-200/80 p-4 sm:p-6 shadow-xs space-y-4 sm:space-y-5"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
          <div className="space-y-1">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider bg-slate-100 text-slate-700 border border-slate-200">
              <Search className="w-3.5 h-3.5 text-slate-600" />
              Attendance Records
            </span>
            <h3 className="text-lg sm:text-xl font-black text-slate-900 tracking-tight">
              Fetch Attendance
            </h3>
            <p className="text-xs text-slate-500">
              View submitted attendance records for any authorized class, date, and session.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-end">
          <div>
            <label
              htmlFor="fetch-attendance-date"
              className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5"
            >
              Date
            </label>
            <CustomDatePicker
              id="fetch-attendance-date"
              value={fetchDate}
              required
              onChange={(newDate) => {
                setFetchDate(newDate)
                setFetchError(null)
                setFetchEmptyMessage(null)
              }}
            />
          </div>

          <div>
            <label
              htmlFor="fetch-attendance-class"
              className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5"
            >
              Class
            </label>
            <select
              id="fetch-attendance-class"
              value={fetchClassId}
              disabled={isLoadingClasses || classes.length === 0}
              onChange={(e) => {
                setFetchClassId(e.target.value)
                setFetchError(null)
                setFetchEmptyMessage(null)
              }}
              className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500 disabled:opacity-50"
            >
              {classes.length === 0 ? (
                <option value="">No authorized classes</option>
              ) : (
                classes.map((cls) => (
                  <option key={cls.id} value={cls.id}>
                    {cls.name}
                    {cls.departmentName || cls.yearName
                      ? ` (${[cls.departmentName, cls.yearName].filter(Boolean).join(' · ')})`
                      : ''}
                  </option>
                ))
              )}
            </select>
          </div>

          <div>
            <label
              htmlFor="fetch-attendance-session"
              className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5"
            >
              Session
            </label>
            <select
              id="fetch-attendance-session"
              value={fetchSession}
              onChange={(e) => {
                setFetchSession(e.target.value as AttendanceSessionType)
                setFetchError(null)
                setFetchEmptyMessage(null)
              }}
              className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            >
              <option value="Forenoon">Forenoon</option>
              <option value="Afternoon">Afternoon</option>
            </select>
          </div>

          <div>
            <button
              type="button"
              disabled={!fetchClassId || !fetchDate || isFetching}
              onClick={handleFetchAttendance}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-green-100 hover:bg-green-200 active:bg-green-300 text-green-800 border border-green-300 font-bold text-xs shadow-xs transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isFetching ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Fetching...</span>
                </>
              ) : (
                <>
                  <RefreshCw className="w-4 h-4" />
                  <span>Fetch Attendance</span>
                </>
              )}
            </button>
          </div>
        </div>

        {isFetchLockedByOther && fetchSelectedClassObj && (
          <div className="bg-amber-50 border border-amber-200 text-amber-900 rounded-2xl p-4 text-xs flex items-start gap-3">
            <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">Editing Locked</p>
              <p>
                Attendance for {fetchSelectedClassObj.name} — {fetchSession} on {formatReadableDate(fetchDate)} is
                currently being marked by another faculty member
                {fetchLiveSession?.lock_owner_name ? ` (${fetchLiveSession.lock_owner_name})` : ''}. You can access and
                edit it after they submit their changes.
              </p>
            </div>
          </div>
        )}

        {fetchError && (
          <div className="bg-rose-50 border border-rose-200 text-rose-800 rounded-2xl p-4 text-xs flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <span>{fetchError}</span>
          </div>
        )}

        {fetchEmptyMessage && (
          <div className="bg-slate-50 border border-slate-200 text-slate-600 rounded-2xl p-6 text-center text-xs space-y-1.5">
            <Clock className="w-7 h-7 text-slate-300 mx-auto" />
            <p className="font-semibold text-slate-700">{fetchEmptyMessage}</p>
          </div>
        )}

        {fetchedData && (
          <div className="space-y-4 pt-2 border-t border-slate-100">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50 p-3.5 rounded-2xl border border-slate-200/80">
              <div className="text-xs text-slate-700 space-y-0.5">
                <p className="font-bold text-slate-900">
                  {fetchedData.className} — {fetchedData.sessionType} ({formatReadableDate(fetchedData.attendanceDate)})
                </p>
                <p className="text-[11px] text-slate-500">
                  {isEditingInFetch
                    ? 'Editing mode active — exclusive lock acquired'
                    : 'Read-only view — click Edit Attendance to request editing lock'}
                </p>
              </div>

              {isEditingInFetch ? (
                <div className="flex flex-wrap items-center gap-2.5">
                  <label
                    htmlFor="fetch-mark-absentees-toggle"
                    className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-bold cursor-pointer select-none ${
                      markAbsenteesEnabled
                        ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                        : 'bg-rose-50 border-rose-300 text-rose-900'
                    }`}
                  >
                    <input
                      id="fetch-mark-absentees-toggle"
                      type="checkbox"
                      checked={markAbsenteesEnabled}
                      onChange={(e) => handleToggleMarkAbsentees(e.target.checked, 'fetch')}
                      className="w-4 h-4 rounded text-emerald-600 cursor-pointer"
                    />
                    <span>Mark Absentees</span>
                    <span
                      className={`text-[10px] uppercase font-black px-1.5 py-0.5 rounded ${
                        markAbsenteesEnabled ? 'bg-emerald-200 text-emerald-900' : 'bg-rose-200 text-rose-900'
                      }`}
                    >
                      {markAbsenteesEnabled ? 'ON' : 'OFF'}
                    </span>
                  </label>
                  <button
                    type="button"
                    disabled={isSubmittingTake}
                    onClick={() => releaseCurrentLockIfAny()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer"
                  >
                    <Unlock className="w-3.5 h-3.5" />
                    <span>Cancel</span>
                  </button>
                  <button
                    type="button"
                    disabled={isSubmittingTake}
                    onClick={() => handleSubmitAttendance('fetch')}
                    className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs cursor-pointer disabled:opacity-50"
                  >
                    {isSubmittingTake ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Saving...</span>
                      </>
                    ) : (
                      <>
                        <Send className="w-3.5 h-3.5" />
                        <span>Submit Changes</span>
                      </>
                    )}
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={
                    isAcquiringFetchEdit ||
                    isSessionLockedByOther(
                      liveSessions[
                        makeSessionKey(fetchedData.classId, fetchedData.attendanceDate, fetchedData.sessionType)
                      ],
                      facultyId
                    )
                  }
                  onClick={() =>
                    handleMarkAttendance(
                      fetchedData.classId,
                      fetchedData.attendanceDate,
                      fetchedData.sessionType,
                      'fetch'
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-slate-100 border border-slate-300 text-xs font-bold text-slate-800 shadow-2xs transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isAcquiringFetchEdit ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Edit3 className="w-3.5 h-3.5" />
                  )}
                  <span>Edit Attendance</span>
                </button>
              )}
            </div>

            <AttendanceGrid
              students={fetchedData.students}
              statusMap={fetchedData.statusMap}
              isReadOnly={!isEditingInFetch}
              onTileClick={(std) => handleTileClick(std, 'fetch')}
              classNameLabel={fetchedData.className}
              attendanceDate={fetchedData.attendanceDate}
              sessionType={fetchedData.sessionType}
            />
          </div>
        )}
      </section>
      )}
    </div>
  )
}
