import React, { useEffect, useState, useMemo, useCallback, useRef } from 'react'
import { useSearchParams, useNavigate } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import { supabase } from '../services/supabase'
import type { RealtimePostgresChangesPayload } from '@supabase/supabase-js'
import type { Database } from '../types/database'
import { facultyService } from '../services/facultyService'
import { notificationService } from '../services/notificationService'
import { taskService, mapRowToTask, mapRowToSubmission, doesTaskMatchClass } from '../services/taskService'
import { taskApiService } from '../services/api/taskApiService'
import { AdminTaskReportView } from '../components/admin/AdminTaskReportView'
import { departmentStudentService } from '../services/departmentStudentService'
import { departmentClassService } from '../services/departmentClassService'
import { StudentCircleButton } from '../components/StudentCircleButton'
import { StudentDetailPanel } from '../components/StudentDetailPanel'
import { ViewEditModeBar } from '../components/ViewEditModeBar'
import { StatusLegend } from '../components/StatusLegend'
import { NotificationBell } from '../components/NotificationBell'
import { CopyRollNumbersButton } from '../components/CopyRollNumbersButton'
import { AlreadySubmittedModal } from '../components/AlreadySubmittedModal'
import { FacultyAttendanceManager } from '../components/attendance/FacultyAttendanceManager'
import { CustomDatePicker } from '../components/ui/CustomDatePicker'
import { Modal } from '../components/ui/Modal'
import { useBodyScrollLock } from '../hooks/useBodyScrollLock'
import { getGridRollNumber, sortStudentsByRollNumberGridOrder, formatRollNumber } from '../utils/rollNumber'
import { getSubmitTo } from '../utils/submitTo'
import type { FacultyDashboardData } from '../types/faculty'
import type { AppNotification } from '../types/notifications'
import type { AdminTaskListItem, Task, TaskSubmission, DepartmentStudent, Student } from '../types'
import mrLogo from '../assets/MRlogo.png'

type TaskRow = Database['public']['Tables']['tasks']['Row']
type TaskSubmissionRow = Database['public']['Tables']['task_submissions']['Row']
import {
  BookOpen,
  Users,
  CheckCircle2,
  Clock,
  LogOut,
  KeyRound,
  ShieldAlert,
  Loader2,
  FileSpreadsheet,
  Search,
  Plus,
  AlertCircle,
  X,
  Edit3,
  Calendar,
  BarChart3,
  FileText,
  RotateCcw,
  UserCheck,
  Trash2,
  Check,
  ClipboardCheck,
  ClipboardList,
  Copy,
  Download,
  Menu,
  RefreshCw,
} from 'lucide-react'
import { formatDisplayDate, formatDateDDMMYYYY, getCurrentDateFormatted } from '../utils/date'
import { copyFormTaskTSV, downloadFormTaskExcel } from '../utils/excelExport'
import { FormBuilder, validateFormQuestions } from '../components/FormBuilder'
import type { FormQuestion } from '../types'
import {
  createDraftId,
  loadFormBuilderDraft,
  saveFormBuilderDraft,
} from '../utils/formBuilderDraft'

type FacultyNavSection = 'subject-tasks' | 'shared-reports' | 'take-attendance' | 'fetch-attendance'

export const FacultyDashboardPage: React.FC = () => {
  const { user, facultyProfile, signOut } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()
  const navigate = useNavigate()

  // Authorized Dashboard Data
  const [dashboardData, setDashboardData] = useState<FacultyDashboardData | null>(null)
  const [isLoading, setIsLoading] = useState<boolean>(true)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [activeSection, setActiveSection] = useState<FacultyNavSection>('subject-tasks')
  const [sharedTasks, setSharedTasks] = useState<AdminTaskListItem[]>([])
  const [isLoadingSharedTasks, setIsLoadingSharedTasks] = useState<boolean>(false)
  const [selectedSharedTaskId, setSelectedSharedTaskId] = useState<string | null>(null)
  const [sharedTaskSearch, setSharedTaskSearch] = useState<string>('')
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState<boolean>(false)
  useBodyScrollLock(isMobileSidebarOpen)

  // URL Query Parameters
  const urlDeptId = searchParams.get('department')
  const urlYearId = searchParams.get('year')
  const urlSubjectId = searchParams.get('subject')
  const urlClassId = searchParams.get('class')
  const urlSharedTaskId = searchParams.get('sharedTask')
  const urlSection = searchParams.get('section') as FacultyNavSection | null
  const pushedSharedReportRef = useRef<number>(0)

  useEffect(() => {
    const onPopState = () => {
      if (pushedSharedReportRef.current > 0) {
        pushedSharedReportRef.current -= 1
      }
    }
    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [])

  useEffect(() => {
    if (urlSharedTaskId) {
      setActiveSection('shared-reports')
      setSelectedSharedTaskId(urlSharedTaskId)
    } else {
      setSelectedSharedTaskId(null)
      if (urlSection && ['subject-tasks', 'shared-reports', 'take-attendance', 'fetch-attendance'].includes(urlSection)) {
        setActiveSection(urlSection)
      }
    }
  }, [urlSharedTaskId, urlSection])

  const openSharedTaskReport = (taskId: string) => {
    setActiveSection('shared-reports')
    setSelectedSharedTaskId(taskId)
    pushedSharedReportRef.current += 1
    setSearchParams({ section: 'shared-reports', sharedTask: taskId })
  }

  const closeSharedTaskReport = () => {
    setSelectedSharedTaskId(null)
    if (pushedSharedReportRef.current > 0) {
      navigate(-1)
    } else {
      setSearchParams({ section: 'shared-reports' }, { replace: true })
    }
    loadSharedTasks()
  }

  // Selected Scope States
  const [selectedDeptId, setSelectedDeptId] = useState<string | null>(null)
  const [selectedYearId, setSelectedYearId] = useState<string | null>(null)
  const [selectedSubjectId, setSelectedSubjectId] = useState<string | null>(null)
  const [selectedClassId, setSelectedClassId] = useState<string | null>(null)

  // Scope context refs for Realtime events without resubscription
  const selectedSubjectIdRef = useRef<string | null>(null)
  const selectedClassIdRef = useRef<string | null>(null)
  const selectedClassAliasesRef = useRef<string[]>([])

  useEffect(() => {
    selectedSubjectIdRef.current = selectedSubjectId
  }, [selectedSubjectId])

  useEffect(() => {
    selectedClassIdRef.current = selectedClassId
    if (selectedClassId) {
      const cls = dashboardData?.classes.find((c) => c.id === selectedClassId)
      selectedClassAliasesRef.current = cls ? [cls.id, cls.name] : [selectedClassId]
    } else {
      selectedClassAliasesRef.current = []
    }
  }, [selectedClassId, dashboardData?.classes])

  // Tasks & Submissions for the selected subject and class
  const [tasks, setTasks] = useState<Task[]>([])
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null)
  const [submissions, setSubmissions] = useState<TaskSubmission[]>([])
  const [students, setStudents] = useState<DepartmentStudent[]>([])
  const [isLoadingContent, setIsLoadingContent] = useState<boolean>(false)
  const [updatingRollNumber, setUpdatingRollNumber] = useState<string | null>(null)
  const [selectedStudentForDetail, setSelectedStudentForDetail] = useState<Student | null>(null)

  // Edit Task Modal State
  const [isEditTaskModalOpen, setIsEditTaskModalOpen] = useState<boolean>(false)
  useBodyScrollLock(isEditTaskModalOpen)
  const [editTaskName, setEditTaskName] = useState<string>('')
  const [editTaskDescription, setEditTaskDescription] = useState<string>('')
  const [editTaskDueDate, setEditTaskDueDate] = useState<string>('')
  const [editTaskError, setEditTaskError] = useState<string | null>(null)
  const [isUpdatingTask, setIsUpdatingTask] = useState<boolean>(false)

  // View Mode: Grid or Excel
  const [viewMode, setViewMode] = useState<'grid' | 'excel'>('grid')
  const [searchTerm, setSearchTerm] = useState<string>('')
  const [gridStatusFilter, setGridStatusFilter] = useState<'all' | 'submitted' | 'pending'>('all')
  const [excelStatusFilter, setExcelStatusFilter] = useState<'all' | 'submitted' | 'pending'>('all')
  const [isExportingExcel, setIsExportingExcel] = useState<boolean>(false)
  const [excelCopyStatus, setExcelCopyStatus] = useState<'idle' | 'copied' | 'error'>('idle')

  // View/Edit Mode control state
  const [gridMode, setGridMode] = useState<'view' | 'edit'>('view')
  const [uncheckWithoutConfirmation, setUncheckWithoutConfirmation] = useState<boolean>(false)
  const [confirmUnmarkStudent, setConfirmUnmarkStudent] = useState<Student | null>(null)
  const [selectedDate, setSelectedDate] = useState<string>(() => getCurrentDateFormatted())

  // Floating Toast Notification
  const [toastMessage, setToastMessage] = useState<{
    type: 'info' | 'warning' | 'success'
    text: string
  } | null>(null)

  useEffect(() => {
    if (!toastMessage) return
    const timer = setTimeout(() => {
      setToastMessage(null)
    }, 3500)
    return () => clearTimeout(timer)
  }, [toastMessage])

  // Close full-screen edit task modal on Escape key
  useEffect(() => {
    if (!isEditTaskModalOpen) return
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsEditTaskModalOpen(false)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isEditTaskModalOpen])

  // Delete Task Modal State (Class-Wise Deletion)
  const [taskToDelete, setTaskToDelete] = useState<Task | null>(null)
  const [deleteClassAssignments, setDeleteClassAssignments] = useState<
    Array<{
      classId: string
      className: string
      taskId: string
      studentCount: number
      submittedCount: number
    }>
  >([])
  const [selectedClassIdsToDelete, setSelectedClassIdsToDelete] = useState<string[]>([])
  const [isLoadingDeleteClasses, setIsLoadingDeleteClasses] = useState<boolean>(false)
  const [isDeletingTask, setIsDeletingTask] = useState<boolean>(false)

  // Close delete task confirmation modal on Escape key
  useEffect(() => {
    if (!taskToDelete) return
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isDeletingTask) {
        setTaskToDelete(null)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [taskToDelete, isDeletingTask])

  // Unauthorized Access Flag (if user alters URL to unassigned resource)
  const [unauthorizedAccessAttempt, setUnauthorizedAccessAttempt] = useState<string | null>(null)

  // Change Password Modal State
  const [isPasswordModalOpen, setIsPasswordModalOpen] = useState<boolean>(false)
  const [currentPassword, setCurrentPassword] = useState<string>('')
  const [newPassword, setNewPassword] = useState<string>('')
  const [confirmPassword, setConfirmPassword] = useState<string>('')
  const [passwordError, setPasswordError] = useState<string | null>(null)
  const [passwordSuccess, setPasswordSuccess] = useState<string | null>(null)
  const [isChangingPassword, setIsChangingPassword] = useState<boolean>(false)

  // Create Task Modal State
  const [isCreateTaskModalOpen, setIsCreateTaskModalOpen] = useState<boolean>(false)
  const [taskName, setTaskName] = useState<string>('')
  const [taskDescription, setTaskDescription] = useState<string>('')
  const [taskResponseType, setTaskResponseType] = useState<'grid' | 'form'>('grid')
  const [taskFormInstructions, setTaskFormInstructions] = useState<string>('')
  const [taskFormQuestions, setTaskFormQuestions] = useState<FormQuestion[]>([])
  const [taskDueDate, setTaskDueDate] = useState<string>(getCurrentDateFormatted())
  const [isAllClassesForTask, setIsAllClassesForTask] = useState<boolean>(true)
  const [selectedClassIdsForTask, setSelectedClassIdsForTask] = useState<string[]>([])
  const [createTaskError, setCreateTaskError] = useState<string | null>(null)
  const [isSubmittingTask, setIsSubmittingTask] = useState<boolean>(false)

  // Notifications state
  const [notifications, setNotifications] = useState<AppNotification[]>([])
  const [unreadCount, setUnreadCount] = useState<number>(0)
  const [isLoadingNotifications, setIsLoadingNotifications] = useState<boolean>(false)

  const loadFacultyNotifications = useCallback(async (silent = false) => {
    if (!facultyProfile?.id) return
    try {
      if (!silent) setIsLoadingNotifications(true)
      const res = await notificationService.getFacultyNotifications()
      setNotifications(res.notifications || [])
      setUnreadCount(res.unreadCount || 0)
    } catch (err) {
      console.warn('Failed to load faculty notifications:', err)
    } finally {
      if (!silent) setIsLoadingNotifications(false)
    }
  }, [facultyProfile?.id])

  const loadSharedTasks = useCallback(async () => {
    if (!facultyProfile?.id) return
    try {
      setIsLoadingSharedTasks(true)
      const list = await taskApiService.getFacultySharedTasks()
      setSharedTasks(list)
      setSelectedSharedTaskId((prev) => (prev && list.some((t) => t.id === prev) ? prev : null))
    } catch (err) {
      console.warn('Failed to load shared task reports:', err)
    } finally {
      setIsLoadingSharedTasks(false)
    }
  }, [facultyProfile?.id])

  useEffect(() => {
    if (facultyProfile?.id) {
      loadSharedTasks()
    }
  }, [facultyProfile?.id, loadSharedTasks])

  useEffect(() => {
    if (!facultyProfile?.id) return
    loadFacultyNotifications()

    let channel: ReturnType<typeof supabase.channel> | null = null

    const subscribeNotifications = () => {
      if (channel || document.visibilityState === 'hidden') return
      channel = supabase
        .channel(`faculty-notifications:${facultyProfile.id}`)
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'notifications',
            filter: `faculty_id=eq.${facultyProfile.id}`,
          },
          () => {
            loadFacultyNotifications(true)
          }
        )
        .subscribe()
    }

    const unsubscribeNotifications = () => {
      if (!channel) return
      supabase.removeChannel(channel)
      channel = null
    }

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        unsubscribeNotifications()
      } else {
        subscribeNotifications()
        loadFacultyNotifications(true)
      }
    }

    subscribeNotifications()
    document.addEventListener('visibilitychange', handleVisibilityChange)

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange)
      unsubscribeNotifications()
    }
  }, [facultyProfile?.id, loadFacultyNotifications])

  const handleMarkFacultyNotificationRead = async (notificationId: string) => {
    setNotifications((prev) =>
      prev.map((n) => (n.id === notificationId ? { ...n, isRead: true } : n))
    )
    setUnreadCount((prev) => Math.max(0, prev - 1))
    try {
      await notificationService.markFacultyNotificationRead(notificationId, false)
    } catch {
      loadFacultyNotifications(true)
    }
  }

  const handleMarkAllFacultyNotificationsRead = async () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })))
    setUnreadCount(0)
    try {
      await notificationService.markFacultyNotificationRead(undefined, true)
    } catch {
      loadFacultyNotifications(true)
    }
  }

  const handleSelectFacultyNotification = async (notif: AppNotification) => {
    if (!notif.taskId) return

    let targetSubjectId = notif.metadata?.subjectId || null
    let targetClassId = notif.classId || notif.metadata?.classId || null

    if (!targetSubjectId || !targetClassId) {
      try {
        const fetched = await taskService.getTaskById(notif.taskId)
        if (!fetched) {
          setToastMessage({ type: 'warning', text: 'This task is no longer available.' })
          return
        }
        targetSubjectId = targetSubjectId || fetched.subjectId || null
        targetClassId = targetClassId || fetched.classId || fetched.classIds?.[0] || null
      } catch {
        setToastMessage({ type: 'warning', text: 'Unable to open the selected task.' })
        return
      }
    }

    let nextDeptId = selectedDeptId
    let nextYearId = selectedYearId
    let nextClassId = selectedClassId
    if (targetClassId && dashboardData?.classes) {
      const targetClass = dashboardData.classes.find((c) => c.id === targetClassId)
      if (targetClass) {
        nextDeptId = targetClass.departmentId
        nextYearId = targetClass.yearId
        nextClassId = targetClass.id
        setSelectedDeptId(targetClass.departmentId)
        setSelectedYearId(targetClass.yearId)
        setSelectedClassId(targetClass.id)
      }
    }

    let nextSubjectId = selectedSubjectId
    if (targetSubjectId && dashboardData?.subjects.some((s) => s.id === targetSubjectId)) {
      nextSubjectId = targetSubjectId
      setSelectedSubjectId(targetSubjectId)
    }

    setSelectedTaskId(notif.taskId)
    const params: Record<string, string> = { task: notif.taskId }
    if (nextDeptId) params.dept = nextDeptId
    if (nextYearId) params.year = nextYearId
    if (nextSubjectId) params.subject = nextSubjectId
    if (nextClassId) params.class = nextClassId
    setSearchParams(params, { replace: true })
  }

  // 1. Initial Load: Fetch ONLY authorized faculty data
  const loadAuthorizedData = useCallback(async () => {
    if (!facultyProfile?.id) return
    setIsLoading(true)
    setErrorMessage(null)

    try {
      const data = await facultyService.getAuthorizedDashboardData(facultyProfile.id)
      setDashboardData(data)

      // Initialize default selections based on authorized data and URL params
      const firstDept = data.departments[0]?.id || null
      const effectiveDeptId =
        urlDeptId && data.departments.some((d) => d.id === urlDeptId) ? urlDeptId : firstDept

      const deptYears = data.years.filter((y) => y.departmentId === effectiveDeptId)
      const firstYear = deptYears[0]?.id || null
      const effectiveYearId =
        urlYearId && deptYears.some((y) => y.id === urlYearId) ? urlYearId : firstYear

      const yearSubjects = data.subjects.filter(
        (s) => s.departmentId === effectiveDeptId && s.yearId === effectiveYearId
      )
      const firstSub = yearSubjects[0]?.id || null
      const effectiveSubId =
        urlSubjectId && yearSubjects.some((s) => s.id === urlSubjectId) ? urlSubjectId : firstSub

      const yearClasses = data.classes.filter(
        (c) => c.departmentId === effectiveDeptId && c.yearId === effectiveYearId
      )
      const firstClass = yearClasses[0]?.id || null
      const effectiveClassId =
        urlClassId && yearClasses.some((c) => c.id === urlClassId) ? urlClassId : firstClass

      // Strict URL Authorization Check: Detect if user explicitly requested an unassigned entity via URL
      if (urlSubjectId && !data.subjects.some((s) => s.id === urlSubjectId)) {
        setUnauthorizedAccessAttempt(
          `Access Denied: Subject "${urlSubjectId}" is not assigned to your account.`
        )
      } else if (urlDeptId && !data.departments.some((d) => d.id === urlDeptId)) {
        setUnauthorizedAccessAttempt(
          `Access Denied: Department "${urlDeptId}" is not assigned to your account.`
        )
      } else {
        setUnauthorizedAccessAttempt(null)
      }

      setSelectedDeptId(effectiveDeptId)
      setSelectedYearId(effectiveYearId)
      setSelectedSubjectId(effectiveSubId)
      setSelectedClassId(effectiveClassId)
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to load faculty dashboard data.'
      setErrorMessage(msg)
    } finally {
      setIsLoading(false)
    }
  }, [facultyProfile?.id, urlDeptId, urlYearId, urlSubjectId, urlClassId])

  useEffect(() => {
    loadAuthorizedData()
  }, [loadAuthorizedData])

  // Sync state changes with URL query parameters
  const updateSelections = (
    deptId: string | null,
    yearId: string | null,
    subjectId: string | null,
    classId: string | null
  ) => {
    setSelectedDeptId(deptId)
    setSelectedYearId(yearId)
    setSelectedSubjectId(subjectId)
    setSelectedClassId(classId)
    setSelectedTaskId(null)
    setSelectedStudentForDetail(null)

    const params: Record<string, string> = {}
    if (deptId) params.department = deptId
    if (yearId) params.year = yearId
    if (subjectId) params.subject = subjectId
    if (classId) params.class = classId
    setSearchParams(params, { replace: true })
  }

  // 2. Load Tasks, Submissions, and Students for selected scope
  useEffect(() => {
    let isMounted = true

    const loadScopeContent = async () => {
      if (!selectedDeptId || !selectedYearId || !selectedSubjectId || unauthorizedAccessAttempt) {
        setTasks([])
        setSubmissions([])
        setStudents([])
        return
      }

      setIsLoadingContent(true)
      try {
        // Strict Authorization Verification before fetching records
        if (facultyProfile?.id) {
          const isDeptAuthorized = await facultyService.verifyDepartmentAccess(
            facultyProfile.id,
            selectedDeptId
          )
          const isSubAuthorized = await facultyService.verifySubjectAccess(
            facultyProfile.id,
            selectedSubjectId
          )
          if (!isDeptAuthorized || !isSubAuthorized) {
            if (isMounted) {
              setUnauthorizedAccessAttempt('Access Denied: You are not authorized for this assignment.')
              setIsLoadingContent(false)
            }
            return
          }
        }

        // 1. Fetch students for this class if selected, or for department and year
        let scopedStudents: DepartmentStudent[] = []
        if (selectedDeptId && selectedClassId) {
          try {
            scopedStudents = await departmentClassService.getStudentsForClass(
              selectedDeptId,
              selectedClassId
            )
          } catch (err) {
            console.warn('[Faculty Dashboard] Could not get students for class from class service:', err)
          }
        }

        if (scopedStudents.length === 0) {
          const allDeptStudents = await departmentStudentService.getStudentsByDepartmentAndYear(
            selectedDeptId,
            selectedYearId
          )
          scopedStudents = selectedClassId
            ? allDeptStudents.filter((s) => s.classId === selectedClassId)
            : allDeptStudents
        }

        // 2. Fetch tasks strictly for this subject and class (shared between CR and Faculty)
        const currentClassObj = dashboardData?.classes.find((c) => c.id === selectedClassId)
        const classAliases = currentClassObj ? [currentClassObj.id, currentClassObj.name] : []
        const subjectTasks = await taskService.getTasksBySubject(selectedSubjectId, selectedClassId, classAliases)

        // 3. Fetch submissions for these tasks
        let allTaskSubs: TaskSubmission[] = []
        if (subjectTasks.length > 0) {
          const taskIds = subjectTasks.map((t) => t.id)
          allTaskSubs = await taskService.getAllSubmissionsForTasks(taskIds)
        }

        if (isMounted) {
          setStudents(sortStudentsByRollNumberGridOrder(scopedStudents))
          setTasks(subjectTasks)
          setSubmissions(allTaskSubs)
          setSelectedTaskId((prev) => {
            if (prev && subjectTasks.some((t) => t.id === prev)) return prev
            return null
          })
        }
      } catch (err) {
        console.error('Error loading subject coursework data:', err)
      } finally {
        if (isMounted) {
          setIsLoadingContent(false)
        }
      }
    }

    loadScopeContent()

    return () => {
      isMounted = false
    }
  }, [selectedDeptId, selectedYearId, selectedSubjectId, selectedClassId, unauthorizedAccessAttempt, facultyProfile?.id])

  // ==========================================
  // REALTIME SYNCHRONIZATION FOR FACULTY
  // ==========================================
  const MAX_REALTIME_IN_IDS = 25
  const channelSeqRef = useRef(0)

  const facultyTaskIdsSignature = useMemo(() => {
    const ids: string[] = []
    if (selectedTaskId && tasks.some((t) => t.id === selectedTaskId)) {
      ids.push(selectedTaskId)
    }
    const sorted = [...tasks].sort((a, b) => {
      const aTime = new Date(a.updatedAt || a.createdAt || 0).getTime()
      const bTime = new Date(b.updatedAt || b.createdAt || 0).getTime()
      return bTime - aTime
    })
    for (const t of sorted) {
      if (ids.length >= MAX_REALTIME_IN_IDS) break
      if (!ids.includes(t.id)) ids.push(t.id)
    }
    return ids.sort().join(',')
  }, [tasks, selectedTaskId])

  useEffect(() => {
    if (!facultyProfile?.id || !selectedSubjectId) return

    let isSubscribed = true
    let channel: ReturnType<typeof supabase.channel> | null = null

    const handleSubmissionChange = (payload: RealtimePostgresChangesPayload<TaskSubmissionRow>) => {
      if (!isSubscribed) return

      if (payload.eventType === 'DELETE') {
        const oldRow = (payload.old || payload.new) as TaskSubmissionRow
        if (!oldRow) return
        const taskId = oldRow.task_id
        const rollNum =
          oldRow.roll_number !== undefined
            ? formatRollNumber(oldRow.roll_number)
            : undefined

        setSubmissions((prev) =>
          prev.filter((s) => {
            if (taskId && rollNum !== undefined) {
              return !(
                s.taskId === taskId &&
                String(s.rollNumber).toUpperCase() === String(rollNum).toUpperCase()
              )
            }
            return s.id !== oldRow.id
          })
        )
      } else {
        const newRow = payload.new as TaskSubmissionRow
        if (!newRow || !newRow.task_id) return
        const mapped = mapRowToSubmission(newRow)

        setSubmissions((prev) => {
          const existingIdx = prev.findIndex(
            (s) =>
              s.taskId === mapped.taskId &&
              String(s.rollNumber).toUpperCase() === String(mapped.rollNumber).toUpperCase()
          )
          if (existingIdx >= 0) {
            const existing = prev[existingIdx]
            if (
              existing.updatedAt &&
              mapped.updatedAt &&
              new Date(existing.updatedAt).getTime() > new Date(mapped.updatedAt).getTime()
            ) {
              return prev
            }
            const copy = [...prev]
            copy[existingIdx] = mapped
            return copy
          }
          return [...prev, mapped]
        })
      }
    }

    const handleTaskChange = (payload: RealtimePostgresChangesPayload<TaskRow>) => {
      if (!isSubscribed) return

      if (payload.eventType === 'INSERT') {
        const newTask = mapRowToTask(payload.new as TaskRow)
        const matchesCurrentScope =
          selectedSubjectIdRef.current &&
          newTask.subjectId === selectedSubjectIdRef.current &&
          doesTaskMatchClass(newTask, selectedClassIdRef.current, selectedClassAliasesRef.current)

        if (matchesCurrentScope) {
          setTasks((prev) => {
            if (prev.some((t) => t.id === newTask.id)) return prev
            return [newTask, ...prev]
          })
          setSelectedTaskId((prev) => prev || newTask.id)
        }
      } else if (payload.eventType === 'UPDATE') {
        const updated = mapRowToTask(payload.new as TaskRow)
        const matchesCurrentScope =
          selectedSubjectIdRef.current &&
          updated.subjectId === selectedSubjectIdRef.current &&
          doesTaskMatchClass(updated, selectedClassIdRef.current, selectedClassAliasesRef.current)

        if (matchesCurrentScope) {
          setTasks((prev) =>
            prev.map((t) => (t.id === updated.id ? { ...t, ...updated } : t))
          )
        } else {
          setTasks((prev) => prev.filter((t) => t.id !== updated.id))
        }
      } else if (payload.eventType === 'DELETE') {
        const deleted = (payload.old || payload.new) as TaskRow
        if (!deleted?.id) return
        setTasks((prev) => prev.filter((t) => t.id !== deleted.id))
        setSubmissions((prev) => prev.filter((s) => s.taskId !== deleted.id))
        setSelectedTaskId((prev) => (prev === deleted.id ? null : prev))
      }
    }

    const subscribeChannel = () => {
      if (channel || document.visibilityState === 'hidden') return
      channelSeqRef.current += 1
      const nextChannel = supabase.channel(`faculty-dashboard-realtime-${facultyProfile.id}-${channelSeqRef.current}`)

      if (facultyTaskIdsSignature) {
        nextChannel.on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'task_submissions',
            filter: `task_id=in.(${facultyTaskIdsSignature})`,
          },
          handleSubmissionChange
        )
      }

      nextChannel.on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'tasks',
          filter: `subject_id=eq.${selectedSubjectId}`,
        },
        handleTaskChange
      )

      nextChannel.subscribe((status, error) => {
        if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          console.error('Faculty realtime subscription error:', status, error)
        }
      })

      channel = nextChannel
    }

    const unsubscribeChannel = () => {
      if (!channel) return
      supabase.removeChannel(channel)
      channel = null
    }

    const refreshScopeOnReturn = async () => {
      if (!selectedSubjectIdRef.current) return
      try {
        const freshTasks = await taskService.getTasksBySubject(
          selectedSubjectIdRef.current,
          selectedClassIdRef.current,
          selectedClassAliasesRef.current
        )
        const taskIds = freshTasks.map((t) => t.id)
        const freshSubs = taskIds.length > 0
          ? await taskService.getAllSubmissionsForTasks(taskIds)
          : []
        if (isSubscribed) {
          setTasks(freshTasks)
          setSubmissions(freshSubs)
        }
      } catch {
        // Keep current view if background refresh fails
      }
    }

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        unsubscribeChannel()
      } else {
        subscribeChannel()
        refreshScopeOnReturn()
      }
    }

    subscribeChannel()
    document.addEventListener('visibilitychange', handleVisibilityChange)

    return () => {
      isSubscribed = false
      document.removeEventListener('visibilitychange', handleVisibilityChange)
      unsubscribeChannel()
    }
  }, [facultyProfile?.id, selectedSubjectId, facultyTaskIdsSignature])

  // Computed data for UI
  const availableYears = useMemo(() => {
    if (!dashboardData || !selectedDeptId) return []
    return dashboardData.years.filter((y) => y.departmentId === selectedDeptId)
  }, [dashboardData, selectedDeptId])

  const availableSubjects = useMemo(() => {
    if (!dashboardData || !selectedDeptId || !selectedYearId) return []
    return dashboardData.subjects.filter(
      (s) => s.departmentId === selectedDeptId && s.yearId === selectedYearId
    )
  }, [dashboardData, selectedDeptId, selectedYearId])

  const availableClasses = useMemo(() => {
    if (!dashboardData || !selectedDeptId || !selectedYearId) return []
    return dashboardData.classes.filter(
      (c) => c.departmentId === selectedDeptId && c.yearId === selectedYearId
    )
  }, [dashboardData, selectedDeptId, selectedYearId])

  // Classes belonging to the faculty member's selected department and academic year
  const eligibleClassesForTask = useMemo(() => {
    if (!availableClasses || availableClasses.length === 0) return []
    return availableClasses
  }, [availableClasses])

  const currentSubject = useMemo(() => {
    return availableSubjects.find((s) => s.id === selectedSubjectId) || null
  }, [availableSubjects, selectedSubjectId])

  const currentClass = useMemo(() => {
    return availableClasses.find((c) => c.id === selectedClassId) || null
  }, [availableClasses, selectedClassId])

  const currentDept = useMemo(() => {
    return dashboardData?.departments.find((d) => d.id === selectedDeptId) || null
  }, [dashboardData, selectedDeptId])

  // Filtered Students sorted in canonical entry-type grid order (1. Regular, 2. Lateral, 3. Transfer)
  const filteredStudents = useMemo(() => {
    const term = searchTerm.trim().toLowerCase()
    const baseList = sortStudentsByRollNumberGridOrder(students)
    if (!term) return baseList
    return baseList.filter(
      (s) =>
        s.rollNumber.toLowerCase().includes(term) ||
        (s.name && s.name.toLowerCase().includes(term))
    )
  }, [students, searchTerm])

  // Active Selected Task (only when explicitly selected by the faculty member)
  const currentActiveTask = useMemo(() => {
    if (!selectedTaskId) return null
    return tasks.find((t) => t.id === selectedTaskId) || null
  }, [tasks, selectedTaskId])

  // Request-based refetch when opening a task or switching to Excel View
  useEffect(() => {
    if (!currentActiveTask?.id) return
    let isMounted = true
    const targetTaskId = currentActiveTask.id
    taskService
      .getTaskSubmissions(targetTaskId)
      .then((freshSubs) => {
        if (!isMounted) return
        setSubmissions((prev) => [
          ...prev.filter((s) => s.taskId !== targetTaskId),
          ...freshSubs,
        ])
      })
      .catch(() => {})
    return () => {
      isMounted = false
    }
  }, [currentActiveTask?.id, viewMode])

  // Canonical roll-number lists for CopyRollNumbersButton (independent of search/filter)
  const { orderedSubmittedRolls, orderedPendingRolls } = useMemo(() => {
    const ordered = sortStudentsByRollNumberGridOrder(students)
    if (!currentActiveTask) {
      return { orderedSubmittedRolls: [] as string[], orderedPendingRolls: [] as string[] }
    }
    const submittedSet = new Set(
      submissions
        .filter((s) => s.taskId === currentActiveTask.id && s.submitted)
        .map((s) => String(s.rollNumber ?? '').toUpperCase())
    )
    const submittedRolls: string[] = []
    const pendingRolls: string[] = []
    for (const std of ordered) {
      if (submittedSet.has(String(std.rollNumber ?? '').toUpperCase())) {
        submittedRolls.push(std.rollNumber)
      } else {
        pendingRolls.push(std.rollNumber)
      }
    }
    return { orderedSubmittedRolls: submittedRolls, orderedPendingRolls: pendingRolls }
  }, [students, submissions, currentActiveTask])

  const gridFilteredStudents = useMemo(() => {
    if (gridStatusFilter === 'all' || !currentActiveTask) return filteredStudents
    const submittedSet = new Set(
      submissions
        .filter((s) => s.taskId === currentActiveTask.id && s.submitted)
        .map((s) => String(s.rollNumber ?? '').toUpperCase())
    )
    return filteredStudents.filter((std) => {
      const isSub = submittedSet.has(String(std.rollNumber ?? '').toUpperCase())
      return gridStatusFilter === 'submitted' ? isSub : !isSub
    })
  }, [filteredStudents, gridStatusFilter, currentActiveTask, submissions])

  // Stats calculation based on current active coursework task
  const stats = useMemo(() => {
    const totalStudents = students.length
    if (totalStudents === 0 || tasks.length === 0 || !currentActiveTask) {
      return {
        totalStudents,
        totalTasks: tasks.length,
        submittedCount: 0,
        pendingCount: totalStudents,
        percentage: 0,
        latestSubmissionDate: null as string | null,
      }
    }

    // Active task submissions
    const taskSubs = submissions.filter((s) => s.taskId === currentActiveTask.id && s.submitted)
    const submittedCount = taskSubs.length
    const pendingCount = Math.max(0, totalStudents - submittedCount)
    const percentage = totalStudents > 0 ? Math.round((submittedCount / totalStudents) * 100) : 0

    let latestSubmissionDate: string | null = null
    for (const s of taskSubs) {
      if (s.submissionDate) {
        if (!latestSubmissionDate || new Date(s.submissionDate).getTime() > new Date(latestSubmissionDate).getTime()) {
          latestSubmissionDate = s.submissionDate
        }
      }
    }

    return {
      totalStudents,
      totalTasks: tasks.length,
      submittedCount,
      pendingCount,
      percentage,
      latestSubmissionDate,
    }
  }, [students.length, tasks.length, currentActiveTask, submissions])

  // Handle confirming unmarking of an already submitted student
  const handleConfirmUnmark = async (student: Student) => {
    if (!currentActiveTask || updatingRollNumber) return
    const rollStr = String(student.rollNumber)

    // Authorization check
    if (!selectedSubjectId || !dashboardData?.subjects.some((s) => s.id === selectedSubjectId)) {
      setToastMessage({
        type: 'warning',
        text: 'Access Denied: Subject is not assigned to your account.',
      })
      return
    }
    if (!students.some((s) => String(s.rollNumber).toUpperCase() === rollStr.toUpperCase())) {
      setToastMessage({
        type: 'warning',
        text: 'Access Denied: Student is not in your authorized class.',
      })
      return
    }

    try {
      setUpdatingRollNumber(rollStr)
      await taskService.unmarkSubmission(currentActiveTask.id, student.rollNumber)

      // Remove from submissions state
      setSubmissions((prev) =>
        prev.filter(
          (s) =>
            !(
              s.taskId === currentActiveTask.id &&
              String(s.rollNumber).toUpperCase() === rollStr.toUpperCase()
            )
        )
      )

      // Also update selectedStudentForDetail if active
      if (
        selectedStudentForDetail &&
        String(selectedStudentForDetail.rollNumber).toUpperCase() === rollStr.toUpperCase()
      ) {
        setSelectedStudentForDetail((prev) =>
          prev ? { ...prev, submitted: false, submissionDate: null } : null
        )
      }

      setConfirmUnmarkStudent(null)
      setToastMessage({
        type: 'success',
        text: `Roll #${student.rollNumber}: Submission removed.`,
      })
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to unmark submission.'
      console.error('Submission unmark error:', err)
      setToastMessage({ type: 'warning', text: msg })
    } finally {
      setUpdatingRollNumber(null)
    }
  }

  // Handle Faculty toggling student submission
  const handleToggleStudent = async (student: Student) => {
    if (!currentActiveTask || updatingRollNumber) return
    const rollStr = String(student.rollNumber)

    // View Mode: Cannot check or uncheck any roll number
    if (gridMode === 'view') {
      return
    }

    // Strict Authorization check: Prevent changes to students or tasks outside assigned classes and subjects
    if (!selectedSubjectId || !dashboardData?.subjects.some((s) => s.id === selectedSubjectId)) {
      setToastMessage({
        type: 'warning',
        text: 'Access Denied: Subject is not assigned to your account.',
      })
      return
    }
    if (!students.some((s) => String(s.rollNumber).toUpperCase() === rollStr.toUpperCase())) {
      setToastMessage({
        type: 'warning',
        text: 'Access Denied: Student is not in your authorized class.',
      })
      return
    }

    // Edit Mode:
    // Case 1: Student is already submitted -> uncheck flow
    if (student.submitted) {
      if (uncheckWithoutConfirmation) {
        await handleConfirmUnmark(student)
      } else {
        setConfirmUnmarkStudent(student)
      }
      return
    }

    // Case 2: Student is pending / not submitted -> record submission
    try {
      setUpdatingRollNumber(rollStr)
      const res = await taskService.recordSubmission(
        currentActiveTask.id,
        student.rollNumber,
        selectedDate
      )

      if (res.alreadySubmitted) {
        setToastMessage({
          type: 'info',
          text: `Roll #${student.rollNumber}: Student has already submitted.`,
        })
        return
      }

      setSubmissions((prev) => {
        const matchIdx = prev.findIndex(
          (s) =>
            s.taskId === currentActiveTask.id &&
            String(s.rollNumber).toUpperCase() === rollStr.toUpperCase()
        )
        if (matchIdx >= 0) {
          const copy = [...prev]
          copy[matchIdx] = {
            ...copy[matchIdx],
            submitted: true,
            status: 'completed',
            submissionDate: res.submissionDate,
          }
          return copy
        } else {
          return [
            ...prev,
            {
              id: `sub-${currentActiveTask.id}-${rollStr}`,
              taskId: currentActiveTask.id,
              rollNumber: rollStr,
              submitted: true,
              submissionDate: res.submissionDate,
              status: 'completed',
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
            },
          ]
        }
      })

      // Also update selectedStudentForDetail if active
      if (
        selectedStudentForDetail &&
        String(selectedStudentForDetail.rollNumber).toUpperCase() === rollStr.toUpperCase()
      ) {
        setSelectedStudentForDetail((prev) =>
          prev
            ? {
              ...prev,
              submitted: true,
              submissionDate: res.submissionDate,
            }
            : null
        )
      }

      setToastMessage({
        type: 'success',
        text: `Roll #${student.rollNumber}: Marked as submitted.`,
      })
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to record submission.'
      console.error('Failed to record submission:', err)
      setToastMessage({ type: 'warning', text: msg })
    } finally {
      setUpdatingRollNumber(null)
    }
  }

  // Handle Opening Edit Task Modal
  const openEditTaskModal = (task: Task) => {
    setEditTaskName(task.name)
    setEditTaskDescription(task.description || '')
    setEditTaskDueDate(task.dueDate ? task.dueDate.slice(0, 10) : '')
    setEditTaskError(null)
    setIsEditTaskModalOpen(true)
  }

  // Handle Edit Task Submit
  const handleEditTaskSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!currentActiveTask) return
    if (!editTaskName.trim()) {
      setEditTaskError('Task name cannot be empty.')
      return
    }

    try {
      setIsUpdatingTask(true)
      const updated = await taskService.updateTask(currentActiveTask.id, {
        name: editTaskName.trim(),
        description: editTaskDescription && editTaskDescription.trim() ? editTaskDescription : null,
        dueDate: editTaskDueDate || null,
      })

      setTasks((prev) => prev.map((t) => (t.id === updated.id ? updated : t)))
      setIsEditTaskModalOpen(false)
      setToastMessage({
        type: 'success',
        text: `Task "${updated.name}" updated successfully.`,
      })
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to update task.'
      setEditTaskError(msg)
    } finally {
      setIsUpdatingTask(false)
    }
  }

  // Handle Opening Delete Task Modal with Authorization Check & Class Assignment Fetch
  const handleDeleteTask = async (task: Task) => {
    // Strict Authorization check: Prevent deleting tasks outside assigned subjects
    if (!task.subjectId || !dashboardData?.subjects.some((s) => s.id === task.subjectId)) {
      setToastMessage({
        type: 'warning',
        text: 'Access Denied: You are not authorized to delete tasks for this subject.',
      })
      return
    }
    setTaskToDelete(task)
    setDeleteClassAssignments([])
    setSelectedClassIdsToDelete([])
    setIsLoadingDeleteClasses(true)

    try {
      const assignments = await taskService.getTaskClassAssignments(task.id)
      const fallback =
        assignments.length > 0
          ? assignments
          : currentClass
            ? [
                {
                  classId: currentClass.id,
                  className: currentClass.name,
                  taskId: task.id,
                  studentCount: students.length,
                  submittedCount: submissions.filter((s) => s.taskId === task.id && s.submitted).length,
                },
              ]
            : []
      setDeleteClassAssignments(fallback)
      // All classes associated with the task are selected by default
      setSelectedClassIdsToDelete(fallback.map((a) => a.classId))
    } catch (err) {
      console.error('Failed to load task class assignments:', err)
      if (currentClass) {
        const fallback = [
          {
            classId: currentClass.id,
            className: currentClass.name,
            taskId: task.id,
            studentCount: students.length,
            submittedCount: submissions.filter((s) => s.taskId === task.id && s.submitted).length,
          },
        ]
        setDeleteClassAssignments(fallback)
        setSelectedClassIdsToDelete([currentClass.id])
      }
    } finally {
      setIsLoadingDeleteClasses(false)
    }
  }

  const isAllDeleteClassesSelected =
    deleteClassAssignments.length > 0 &&
    selectedClassIdsToDelete.length === deleteClassAssignments.length

  const handleToggleAllDeleteClasses = () => {
    if (isAllDeleteClassesSelected) {
      setSelectedClassIdsToDelete([])
    } else {
      setSelectedClassIdsToDelete(deleteClassAssignments.map((a) => a.classId))
    }
  }

  const handleToggleClassForDelete = (classId: string) => {
    setSelectedClassIdsToDelete((prev) =>
      prev.includes(classId) ? prev.filter((id) => id !== classId) : [...prev, classId]
    )
  }

  // Handle Confirming Class-Wise Task Deletion
  const handleConfirmDeleteTask = async () => {
    if (!taskToDelete || isDeletingTask || isLoadingDeleteClasses) return

    // Re-verify authorization
    if (!taskToDelete.subjectId || !dashboardData?.subjects.some((s) => s.id === taskToDelete.subjectId)) {
      setToastMessage({
        type: 'warning',
        text: 'Access Denied: You are not authorized to delete tasks for this subject.',
      })
      setTaskToDelete(null)
      return
    }

    if (deleteClassAssignments.length > 0 && selectedClassIdsToDelete.length === 0) {
      setToastMessage({
        type: 'warning',
        text: 'Please select at least one class to delete the task from.',
      })
      return
    }

    try {
      setIsDeletingTask(true)
      const targetClassIds =
        deleteClassAssignments.length > 0 ? selectedClassIdsToDelete : undefined
      const res = await taskService.deleteTask(taskToDelete.id, targetClassIds)

      const deletedName = taskToDelete.name
      const deletedClassNames = deleteClassAssignments
        .filter((a) => selectedClassIdsToDelete.includes(a.classId))
        .map((a) => a.className)

      // Re-fetch tasks for the currently viewed class so UI stays synchronized
      if (selectedSubjectId) {
        const currentClassObj = availableClasses.find((c) => c.id === selectedClassId)
        const classAliases = currentClassObj ? [currentClassObj.id, currentClassObj.name] : []
        const freshTasks = await taskService.getTasksBySubject(
          selectedSubjectId,
          selectedClassId,
          classAliases
        )
        setTasks(freshTasks)
        if (selectedTaskId && !freshTasks.some((t) => t.id === selectedTaskId)) {
          setSelectedTaskId(freshTasks[0]?.id || null)
        }
      } else {
        setTasks((prev) => {
          const nextTasks = prev.filter((t) => !res.deletedTaskIds.includes(t.id))
          if (selectedTaskId && !nextTasks.some((t) => t.id === selectedTaskId)) {
            setSelectedTaskId(nextTasks[0]?.id || null)
          }
          return nextTasks
        })
      }

      if (res.deletedTaskIds.length > 0) {
        const deletedSet = new Set(res.deletedTaskIds)
        setSubmissions((prev) => prev.filter((s) => !deletedSet.has(s.taskId)))
      }

      setTaskToDelete(null)
      setDeleteClassAssignments([])
      setSelectedClassIdsToDelete([])

      const classSummary =
        deletedClassNames.length > 0 ? ` from ${deletedClassNames.join(', ')}` : ''
      const remainingCount = deleteClassAssignments.length - deletedClassNames.length
      const retainedNote =
        remainingCount > 0
          ? ` Retained in ${remainingCount} ${remainingCount === 1 ? 'other class' : 'other classes'}.`
          : ''

      setToastMessage({
        type: 'success',
        text: `Task "${deletedName}" deleted${classSummary}.${retainedNote}`,
      })
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to delete task.'
      console.error('Task deletion error:', err)
      setToastMessage({ type: 'warning', text: msg })
    } finally {
      setIsDeletingTask(false)
    }
  }

  // Handle Faculty Password Change
  const handleChangePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setPasswordError(null)
    setPasswordSuccess(null)

    if (!currentPassword) {
      setPasswordError('Please enter your current password.')
      return
    }
    if (!newPassword || newPassword.length < 6) {
      setPasswordError('New password must be at least 6 characters long.')
      return
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('New passwords do not match.')
      return
    }

    if (!facultyProfile?.id) return

    try {
      setIsChangingPassword(true)
      await facultyService.changeOwnPassword(facultyProfile.id, currentPassword, newPassword)
      setPasswordSuccess('Password changed successfully!')
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
      setTimeout(() => {
        setIsPasswordModalOpen(false)
        setPasswordSuccess(null)
      }, 1500)
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to change password.'
      setPasswordError(msg)
    } finally {
      setIsChangingPassword(false)
    }
  }

  // Toggle Handlers for Create For Multi-Select
  const handleToggleAllClasses = () => {
    setCreateTaskError(null)
    if (isAllClassesForTask) {
      setIsAllClassesForTask(false)
      setSelectedClassIdsForTask([])
    } else {
      setIsAllClassesForTask(true)
      setSelectedClassIdsForTask(eligibleClassesForTask.map((c) => c.id))
    }
  }

  const handleToggleClassForTask = (classId: string) => {
    setCreateTaskError(null)
    setSelectedClassIdsForTask((prev) => {
      const base = isAllClassesForTask ? eligibleClassesForTask.map((c) => c.id) : prev
      const next = base.includes(classId)
        ? base.filter((id) => id !== classId)
        : Array.from(new Set([...base, classId]))
      setIsAllClassesForTask(
        eligibleClassesForTask.length > 0 && next.length === eligibleClassesForTask.length
      )
      return next
    })
  }

  const handleSwitchToFormBuilder = () => {
    const selectedIdSet = new Set(selectedClassIdsForTask)
    const targetClasses = isAllClassesForTask
      ? eligibleClassesForTask
      : eligibleClassesForTask.filter((c) => selectedIdSet.has(c.id))

    const deptName = dashboardData?.departments.find((d) => d.id === selectedDeptId)?.name
    const yrName = availableYears.find((y) => y.id === selectedYearId)?.name
    const subjObj = availableSubjects.find((s) => s.id === selectedSubjectId)

    const existingDraft = loadFormBuilderDraft()
    saveFormBuilderDraft({
      id: existingDraft?.role === 'faculty' ? existingDraft.id : createDraftId(),
      role: 'faculty',
      returnPath: `${window.location.pathname}${window.location.search}`,
      name: taskName,
      description: taskDescription,
      dueDate: taskDueDate,
      assignedTo: facultyProfile?.name?.trim() || '',
      subjectId: selectedSubjectId || '',
      subjectLabel: subjObj
        ? `${subjObj.name}${subjObj.code ? ` (${subjObj.code})` : ''}`
        : undefined,
      departmentId: selectedDeptId || undefined,
      departmentName: deptName,
      yearId: selectedYearId || undefined,
      yearName: yrName,
      classIds: targetClasses.map((c) => c.id),
      classTargets: targetClasses.map((c) => ({ id: c.id, name: c.name })),
      isAllClasses: isAllClassesForTask,
      userId: user?.id || facultyProfile?.userId || '',
      formInstructions: existingDraft?.role === 'faculty' ? existingDraft.formInstructions : '',
      formQuestions: existingDraft?.role === 'faculty' ? existingDraft.formQuestions : [],
      reopenModalOnReturn: false,
      updatedAt: Date.now(),
    })

    setIsCreateTaskModalOpen(false)
    navigate('/form-builder')
  }

  useEffect(() => {
    const draft = loadFormBuilderDraft()
    if (draft?.role === 'faculty' && draft.reopenModalOnReturn) {
      setTaskName(draft.name || '')
      setTaskDescription(draft.description || '')
      if (draft.dueDate) setTaskDueDate(draft.dueDate)
      setIsAllClassesForTask(Boolean(draft.isAllClasses))
      setSelectedClassIdsForTask(draft.classIds || [])
      setTaskResponseType('grid')
      setIsCreateTaskModalOpen(true)
      saveFormBuilderDraft({ ...draft, reopenModalOnReturn: false })
    }

    try {
      const rawSuccess = sessionStorage.getItem('seer_form_builder_success')
      if (rawSuccess) {
        const parsed = JSON.parse(rawSuccess) as { role?: string; message?: string }
        if (parsed.role === 'faculty' && parsed.message) {
          setToastMessage({ type: 'success', text: parsed.message })
          sessionStorage.removeItem('seer_form_builder_success')
        }
      }
    } catch {
      // ignore
    }
  }, [])

  // Handle Create Task for this subject and selected classes
  const handleCreateTaskSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setCreateTaskError(null)

    if (!taskName.trim()) {
      setCreateTaskError('Task name is required.')
      return
    }
    if (taskResponseType === 'form') {
      if (taskFormQuestions.length > 0) {
        const qErr = validateFormQuestions(taskFormQuestions)
        if (qErr) {
          setCreateTaskError(qErr)
          return
        }
      } else if (!taskFormInstructions.trim()) {
        setCreateTaskError('Please add at least one form question or enter Form Instructions.')
        return
      }
    }
    if (!selectedSubjectId) {
      setCreateTaskError('Please select a subject first.')
      return
    }
    if (eligibleClassesForTask.length === 0) {
      setCreateTaskError('No classes are available for this department and academic year.')
      return
    }

    const selectedIdSet = new Set(selectedClassIdsForTask)
    const targetClasses = isAllClassesForTask
      ? eligibleClassesForTask
      : eligibleClassesForTask.filter((c) => selectedIdSet.has(c.id))

    if (targetClasses.length === 0) {
      setCreateTaskError('Please select at least one class to receive this coursework.')
      return
    }

    try {
      setIsSubmittingTask(true)
      const assignedLabel = facultyProfile?.name?.trim() || ''
      const taskGroupId =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random().toString(16).slice(2)}`
      const createdTasks: Task[] = []

      for (const targetClass of targetClasses) {
        // Retry safety: check if identical task for this class already exists
        const existingClassTasks = await taskService.getTasksBySubject(selectedSubjectId, targetClass.id)
        const duplicate = existingClassTasks.find(
          (t) =>
            t.name.trim().toLowerCase() === taskName.trim().toLowerCase() &&
            (t.classId === targetClass.id || t.classIds?.includes(targetClass.id))
        )

        if (duplicate) {
          createdTasks.push(duplicate)
          continue
        }

        const newTask = await taskService.createTask(
          {
            name: taskName.trim(),
            description: taskDescription.trim() || null,
            dueDate: taskDueDate || null,
            subjectId: selectedSubjectId,
            assignedTo: assignedLabel,
            classId: targetClass.id,
            classIds: [targetClass.id, targetClass.name],
            taskGroupId,
            responseType: taskResponseType,
            formInstructions: taskResponseType === 'form' ? (taskFormInstructions.trim() || null) : null,
            formQuestions: taskResponseType === 'form' && taskFormQuestions.length > 0 ? taskFormQuestions : null,
          },
          user?.id || facultyProfile?.userId || ''
        )
        createdTasks.push(newTask)
      }

      // Re-fetch tasks for currently selected class scope (do not auto-select the newly created task)
      const currentClassObj = availableClasses.find((c) => c.id === selectedClassId)
      const classAliases = currentClassObj ? [currentClassObj.id, currentClassObj.name] : []
      const freshTasks = await taskService.getTasksBySubject(selectedSubjectId, selectedClassId, classAliases)
      setTasks(freshTasks)

      setIsCreateTaskModalOpen(false)
      setTaskName('')
      setTaskDescription('')
      setTaskResponseType('grid')
      setTaskFormInstructions('')
      setTaskFormQuestions([])
      setTaskDueDate(getCurrentDateFormatted())
      setIsAllClassesForTask(true)
      setSelectedClassIdsForTask([])

      const classNames = targetClasses.map((c) => c.name).join(', ')
      setToastMessage({
        type: 'success',
        text: `Coursework task "${taskName.trim()}" published successfully for ${isAllClassesForTask ? `all classes (${classNames})` : classNames
          }.`,
      })
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to create task.'
      setCreateTaskError(msg)
    } finally {
      setIsSubmittingTask(false)
    }
  }

  // Handle Export to CSV
  const handleExportCSV = () => {
    if (students.length === 0) return

    const activeTask = currentActiveTask || tasks[0]
    const taskSubs = activeTask ? submissions.filter((s) => s.taskId === activeTask.id) : []
    const subMap = new Map<string, TaskSubmission>()
    for (const sub of taskSubs) {
      subMap.set(String(sub.rollNumber).toUpperCase(), sub)
    }

    const headers = [
      'Short ID',
      'Roll Number',
      'Student Name',
      'Contact',
      'Entry Type',
      'Submission Status',
      'Submission Date',
      'Task Title',
    ]
    const rows = sortStudentsByRollNumberGridOrder(students).map((s) => {
      const sub = subMap.get(s.rollNumber.toUpperCase())
      const isSub = sub?.submitted ? 'Submitted' : 'Pending'
      const subDate = sub?.submissionDate ? formatDisplayDate(sub.submissionDate) : '—'
      const gridLabel = getGridRollNumber(s.rollNumber, s.entryType)
      return [
        `"${gridLabel}"`,
        `"${s.rollNumber}"`,
        `"${s.name || ''}"`,
        `"${s.contact || ''}"`,
        `"${s.entryType || 'regular'}"`,
        `"${isSub}"`,
        `"${subDate}"`,
        `"${activeTask?.name || ''}"`,
      ].join(',')
    })

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows].join('\n')
    const encodedUri = encodeURI(csvContent)
    const link = document.createElement('a')
    link.setAttribute('href', encodedUri)
    link.setAttribute(
      'download',
      `${currentSubject?.code || 'Subject'}_${currentClass?.name || 'Class'}_${(activeTask?.name || 'Task').replace(/[^a-zA-Z0-9_-]/g, '_')}_Submissions.csv`
    )
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
  }

  if (isLoading) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-4 font-sans">
        <Loader2 className="w-10 h-10 text-emerald-600 animate-spin mb-3" />
        <p className="text-slate-600 font-medium text-sm">Loading authorized faculty records...</p>
      </div>
    )
  }

  if (errorMessage) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4 font-sans">
        <div className="max-w-md w-full bg-white rounded-3xl border border-slate-200 p-8 text-center space-y-4 shadow-sm">
          <div className="w-14 h-14 bg-rose-50 text-rose-600 rounded-2xl flex items-center justify-center mx-auto">
            <AlertCircle className="w-8 h-8" />
          </div>
          <h2 className="text-xl font-bold text-slate-900">Access Error</h2>
          <p className="text-sm text-slate-600">{errorMessage}</p>
          <div className="pt-2">
            <button
              type="button"
              onClick={signOut}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-semibold"
            >
              Sign Out &amp; Return
            </button>
          </div>
        </div>
      </div>
    )
  }

  const navItems: Array<{
    id: FacultyNavSection
    label: string
    icon: React.ReactNode
    badge?: number
  }> = [
      {
        id: 'subject-tasks',
        label: 'Subject Tasks',
        icon: <BookOpen className="w-4 h-4 shrink-0" />,
        badge: tasks.length,
      },
      {
        id: 'shared-reports',
        label: 'Shared Reports',
        icon: <FileSpreadsheet className="w-4 h-4 shrink-0" />,
        badge: sharedTasks.length,
      },
      {
        id: 'take-attendance',
        label: 'Take Attendance',
        icon: <ClipboardCheck className="w-4 h-4 shrink-0" />,
      },
      {
        id: 'fetch-attendance',
        label: 'Fetch Attendance',
        icon: <Search className="w-4 h-4 shrink-0" />,
      },
    ]

  const renderSidebarContent = () => (
    <div className="p-4 space-y-5 flex-1 overflow-y-auto select-none">
      {/* Faculty Identity Card */}
      <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200/90 shadow-2xs space-y-2">
        <div className="text-[10px] font-bold tracking-wider text-slate-400 uppercase">
          Faculty Workspace
        </div>
        <div className="space-y-0.5">
          <div className="text-sm font-bold text-slate-900 leading-snug truncate">
            {facultyProfile?.name || 'Faculty'}
          </div>
          <div className="text-xs font-medium text-slate-500 font-mono truncate">
            @{facultyProfile?.username}
          </div>
        </div>
        <div className="pt-2 border-t border-slate-200 flex items-center justify-between text-[11px] text-slate-600">
          <span>{dashboardData?.subjects.length || 0} Subjects</span>
          <span className="text-slate-300">•</span>
          <span>{dashboardData?.classes.length || 0} Classes</span>
        </div>
      </div>

      {/* Primary Sidebar Navigation */}
      <nav className="space-y-1" aria-label="Faculty Dashboard Navigation">
        <div className="px-2 pb-1 text-[10px] font-bold tracking-wider text-slate-400 uppercase">
          Navigation
        </div>
        {navItems.map((item) => {
          const isActive = activeSection === item.id
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                if (item.id !== activeSection) {
                  setSelectedTaskId(null)
                  setSelectedStudentForDetail(null)
                  setSelectedSharedTaskId(null)
                }
                if (item.id === 'shared-reports') {
                  loadSharedTasks()
                }
                setActiveSection(item.id)
                setIsMobileSidebarOpen(false)
              }}
              aria-current={isActive ? 'page' : undefined}
              className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-semibold transition-colors cursor-pointer ${isActive
                  ? 'text-white bg-emerald-600 shadow-sm'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                {item.icon}
                <span className="truncate">{item.label}</span>
              </span>
              {item.badge !== undefined && (
                <span
                  className={`text-xs px-2 py-0.5 rounded-full font-bold ${isActive ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
                    }`}
                >
                  {item.badge}
                </span>
              )}
            </button>
          )
        })}
      </nav>
    </div>
  )

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col font-sans text-slate-800 overflow-x-clip">
      {/* Top Header */}
      <header className="border-b border-slate-200 bg-white sticky top-0 z-30 shadow-xs">
        <div className="w-full px-3 sm:px-6 lg:px-8 min-h-16 py-2 sm:py-0 sm:h-16 flex items-center justify-between gap-2 sm:gap-4">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
            <button
              type="button"
              onClick={() => setIsMobileSidebarOpen((prev) => !prev)}
              aria-label="Toggle navigation sidebar"
              className="lg:hidden p-2 -ml-1 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors cursor-pointer shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>
            <img
              src={mrLogo}
              alt="Malla Reddy University Logo"
              className="w-8 h-8 sm:w-10 sm:h-10 object-contain rounded-xl shadow-xs shrink-0"
            />
            <div className="min-w-0">
              <span className="block font-extrabold text-sm sm:text-base tracking-tight text-slate-900 leading-tight truncate">
                Faculty Portal
              </span>
              <p className="text-[11px] sm:text-xs text-slate-500 leading-tight truncate mt-0.5">
                Welcome, <strong className="text-slate-800">{facultyProfile?.name || 'Faculty'}</strong>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
            <NotificationBell
              notifications={notifications}
              unreadCount={unreadCount}
              isLoading={isLoadingNotifications}
              onMarkAsRead={handleMarkFacultyNotificationRead}
              onMarkAllRead={handleMarkAllFacultyNotificationsRead}
              onSelectNotification={handleSelectFacultyNotification}
              onRefresh={() => loadFacultyNotifications(true)}
            />

            <button
              type="button"
              onClick={() => {
                setIsPasswordModalOpen(true)
                setPasswordError(null)
                setPasswordSuccess(null)
              }}
              className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2 sm:px-3 sm:py-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-700 transition-colors cursor-pointer"
              title="Change Password"
              aria-label="Change Password"
            >
              <KeyRound className="w-4 h-4 sm:w-3.5 sm:h-3.5 text-slate-500" />
              <span className="hidden sm:inline">Change Password</span>
            </button>

            <button
              type="button"
              onClick={signOut}
              className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2 sm:px-3 sm:py-1.5 rounded-xl border border-rose-200 text-rose-600 hover:bg-rose-50 text-xs font-medium transition-colors cursor-pointer"
              title="Sign Out"
              aria-label="Sign Out"
            >
              <LogOut className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          </div>
        </div>
      </header>

      {/* Dashboard Shell: Persistent Left Sidebar + Main Content Area */}
      <div className="flex-1 flex relative">
        {/* Desktop Persistent Left Sidebar */}
        <aside
          className="hidden lg:flex w-64 xl:w-72 shrink-0 flex-col bg-white border-r border-slate-200 sticky top-16 h-[calc(100vh-4rem)]"
          data-purpose="faculty-navigation-sidebar"
        >
          {renderSidebarContent()}
        </aside>

        {/* Mobile Collapsible Drawer Sidebar */}
        {isMobileSidebarOpen && (
          <div className="fixed inset-0 z-40 lg:hidden flex h-dvh">
            <div
              className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs"
              onClick={() => setIsMobileSidebarOpen(false)}
            />
            <aside className="relative z-50 w-72 max-w-[82vw] bg-white border-r border-slate-200 flex flex-col h-full shadow-xl overflow-hidden">
              <div className="flex items-center justify-between px-4 h-16 border-b border-slate-100 shrink-0">
                <span className="font-extrabold text-sm text-slate-900">Faculty Menu</span>
                <button
                  type="button"
                  onClick={() => setIsMobileSidebarOpen(false)}
                  aria-label="Close navigation sidebar"
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              {renderSidebarContent()}
            </aside>
          </div>
        )}

        {/* Main Content Area */}
        <main className="flex-1 min-w-0 px-3 sm:px-6 lg:px-8 py-4 sm:py-6 space-y-4 sm:space-y-6">
          {/* Security Warning if user tried unauthorized access */}
          {unauthorizedAccessAttempt && (
            <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 flex items-start gap-3 text-xs leading-relaxed shadow-xs">
              <ShieldAlert className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <strong className="block font-bold">Access Restricted</strong>
                <span>{unauthorizedAccessAttempt} You may only view coursework and students for your explicitly assigned subjects and classes.</span>
              </div>
            </div>
          )}

          {/* Take Attendance / Fetch Attendance (kept mounted so locks & realtime sync persist across tab switches) */}
          {facultyProfile?.id && (
            <div className={activeSection === 'take-attendance' || activeSection === 'fetch-attendance' ? undefined : 'hidden'}>
              <FacultyAttendanceManager
                facultyId={facultyProfile.id}
                facultyName={facultyProfile.name}
                defaultClassId={selectedClassId}
                activeTab={activeSection === 'fetch-attendance' ? 'fetch' : 'take'}
                isActive={activeSection === 'take-attendance' || activeSection === 'fetch-attendance'}
              />
            </div>
          )}

          {/* Shared Combined Task Reports Section (Admin-granted access) */}
          {activeSection === 'shared-reports' && (
            selectedSharedTaskId ? (
              <AdminTaskReportView
                taskId={selectedSharedTaskId}
                isAdmin={false}
                backLabel="Back to Shared Reports"
                onBack={closeSharedTaskReport}
              />
            ) : (
              <section className="bg-white rounded-2xl sm:rounded-3xl border border-slate-200/80 shadow-xs overflow-hidden">
                <div className="p-4 sm:p-6 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-base font-bold text-slate-900">Shared Combined Task Reports</h2>
                      <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800">
                        {sharedTasks.length} Shared
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Tasks explicitly shared with your account by Admin. View submission statuses across all assigned sections and download multi-sheet Excel workbooks.
                    </p>
                  </div>

                  <div className="flex items-center gap-2.5">
                    <div className="relative min-w-[200px]">
                      <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                      <input
                        type="text"
                        value={sharedTaskSearch}
                        onChange={(e) => setSharedTaskSearch(e.target.value)}
                        placeholder="Search shared tasks..."
                        className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={loadSharedTasks}
                      className="p-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
                      title="Refresh shared reports"
                    >
                      <RefreshCw className={`w-4 h-4 ${isLoadingSharedTasks ? 'animate-spin' : ''}`} />
                    </button>
                  </div>
                </div>

                {isLoadingSharedTasks && sharedTasks.length === 0 ? (
                  <div className="p-12 flex items-center justify-center gap-2 text-sm text-slate-500">
                    <Loader2 className="w-5 h-5 animate-spin text-emerald-600" />
                    <span>Loading shared reports...</span>
                  </div>
                ) : sharedTasks.length === 0 ? (
                  <div className="p-12 text-center space-y-2.5">
                    <FileSpreadsheet className="w-10 h-10 text-slate-300 mx-auto" />
                    <p className="text-sm font-semibold text-slate-700">No shared task reports</p>
                    <p className="text-xs text-slate-500 max-w-md mx-auto">
                      When an Admin grants your faculty account access to a task&apos;s combined Excel report, it will appear here.
                    </p>
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {sharedTasks
                      .filter((t) => {
                        const q = sharedTaskSearch.trim().toLowerCase()
                        if (!q) return true
                        return (
                          t.name.toLowerCase().includes(q) ||
                          (t.departmentName || '').toLowerCase().includes(q) ||
                          (t.yearName || '').toLowerCase().includes(q) ||
                          t.assignedClasses.some((c) => c.name.toLowerCase().includes(q))
                        )
                      })
                      .map((task) => {
                        const isForm = task.responseType === 'form'
                        const pct =
                          task.totalStudents > 0
                            ? Math.round((task.submittedCount / task.totalStudents) * 100)
                            : 0
                        return (
                          <div
                            key={task.id}
                            className="p-4 sm:p-5 hover:bg-slate-50/70 transition-colors flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                          >
                            <div className="space-y-1.5 min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => openSharedTaskReport(task.id)}
                                  className="text-sm font-bold text-slate-900 hover:text-emerald-700 text-left cursor-pointer"
                                >
                                  {task.name}
                                </button>
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                                    isForm
                                      ? 'bg-purple-50 text-purple-700 border-purple-200'
                                      : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  }`}
                                >
                                  {isForm ? 'Form' : 'Grid'}
                                </span>
                              </div>

                              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                                {task.departmentName && (
                                  <span className="font-semibold text-slate-700">{task.departmentName}</span>
                                )}
                                {task.yearName && <span>• {task.yearName}</span>}
                                {task.dueDate && (
                                  <span>• Due {formatDateDDMMYYYY(task.dueDate, '—')}</span>
                                )}
                              </div>

                              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                                {task.assignedClasses.map((cls) => (
                                  <span
                                    key={cls.id}
                                    className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[11px] font-semibold"
                                  >
                                    {cls.name}
                                  </span>
                                ))}
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-3 shrink-0">
                              <div className="text-right">
                                <p className="text-xs font-bold text-slate-900">
                                  {task.submittedCount} / {task.totalStudents} Submitted
                                </p>
                                <p className="text-[11px] text-slate-500">{pct}% completed</p>
                              </div>

                              <button
                                type="button"
                                onClick={() => openSharedTaskReport(task.id)}
                                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-xs cursor-pointer"
                              >
                                <FileSpreadsheet className="w-3.5 h-3.5" />
                                <span>View Report &amp; Excel</span>
                              </button>
                            </div>
                          </div>
                        )
                      })}
                  </div>
                )}
              </section>
            )
          )}

          {/* Subject Tasks Section */}
          {activeSection === 'subject-tasks' && (
            <>
              {/* Scope Selection Card */}
              <section className="bg-white rounded-2xl sm:rounded-3xl border border-slate-200/80 p-4 sm:p-6 shadow-xs space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
                  <div>
                    <h2 className="text-xs sm:text-sm font-bold uppercase tracking-wider text-slate-500">
                      Assigned Teaching Scope
                    </h2>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Switch between your authorized departments, academic years, and classes.
                    </p>
                  </div>

                  {/* Quick stats pills */}
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-slate-100 text-slate-700 font-medium">
                      <BookOpen className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      {dashboardData?.subjects.length || 0} Assigned Subjects
                    </span>
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-slate-100 text-slate-700 font-medium">
                      <Users className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      {dashboardData?.classes.length || 0} Classes
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                  {/* Department Selector */}
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                      Department
                    </label>
                    <select
                      value={selectedDeptId || ''}
                      onChange={(e) => {
                        const newDept = e.target.value
                        const deptYears = (dashboardData?.years || []).filter((y) => y.departmentId === newDept)
                        const newYr = deptYears[0]?.id || null
                        const deptSubs = (dashboardData?.subjects || []).filter(
                          (s) => s.departmentId === newDept && s.yearId === newYr
                        )
                        const newSub = deptSubs[0]?.id || null
                        const deptClasses = (dashboardData?.classes || []).filter(
                          (c) => c.departmentId === newDept && c.yearId === newYr
                        )
                        const newCls = deptClasses[0]?.id || null
                        updateSelections(newDept, newYr, newSub, newCls)
                      }}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    >
                      {(dashboardData?.departments || []).map((dept) => (
                        <option key={dept.id} value={dept.id}>
                          {dept.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Academic Year Selector */}
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                      Academic Year
                    </label>
                    <select
                      value={selectedYearId || ''}
                      onChange={(e) => {
                        const newYr = e.target.value
                        const yrSubs = (dashboardData?.subjects || []).filter(
                          (s) => s.departmentId === selectedDeptId && s.yearId === newYr
                        )
                        const newSub = yrSubs[0]?.id || null
                        const yrClasses = (dashboardData?.classes || []).filter(
                          (c) => c.departmentId === selectedDeptId && c.yearId === newYr
                        )
                        const newCls = yrClasses[0]?.id || null
                        updateSelections(selectedDeptId, newYr, newSub, newCls)
                      }}
                      disabled={availableYears.length === 0}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500 disabled:opacity-50"
                    >
                      {availableYears.map((yr) => (
                        <option key={yr.id} value={yr.id}>
                          {yr.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Subject Selector */}
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                      Subject
                    </label>
                    <select
                      value={selectedSubjectId || ''}
                      onChange={(e) => {
                        updateSelections(selectedDeptId, selectedYearId, e.target.value, selectedClassId)
                      }}
                      disabled={availableSubjects.length === 0}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500 disabled:opacity-50"
                    >
                      {availableSubjects.map((sub) => (
                        <option key={sub.id} value={sub.id}>
                          {sub.name} {sub.code ? `(${sub.code})` : ''}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Class / Section Selector */}
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                      Section / Class
                    </label>
                    <select
                      value={selectedClassId || ''}
                      onChange={(e) => {
                        updateSelections(selectedDeptId, selectedYearId, selectedSubjectId, e.target.value)
                      }}
                      disabled={availableClasses.length === 0}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500 disabled:opacity-50"
                    >
                      {availableClasses.map((cls) => (
                        <option key={cls.id} value={cls.id}>
                          {cls.name} ({cls.studentCount || 0} students)
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </section>

              {/* Content Display: Subject Details & Student Submission Grid */}
              {currentSubject ? (
                <section className="space-y-4 sm:space-y-6">
                  {/* Subject & Class Banner Card */}
                  <div className="bg-gradient-to-br from-emerald-800 to-teal-900 text-white rounded-2xl sm:rounded-3xl p-4 sm:p-6 lg:p-8 shadow-sm">
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 sm:gap-6">
                      <div className="space-y-2 min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                          <span className="px-2.5 py-1 rounded-xl bg-white/20 backdrop-blur-xs text-[11px] sm:text-xs font-bold uppercase tracking-wider text-emerald-100">
                            {currentDept?.name || 'Department'}
                          </span>
                          {currentSubject.code && (
                            <span className="px-2.5 py-1 rounded-xl bg-emerald-500/30 text-[11px] sm:text-xs font-mono font-bold text-white">
                              {currentSubject.code}
                            </span>
                          )}
                          {currentClass && (
                            <span className="px-2.5 py-1 rounded-xl bg-white/10 text-[11px] sm:text-xs font-medium text-emerald-100">
                              Class: {currentClass.name}
                            </span>
                          )}
                        </div>
                        <h1 className="text-xl sm:text-2xl lg:text-3xl font-extrabold tracking-tight break-words">
                          {currentSubject.name}
                        </h1>
                        <p className="text-xs text-emerald-100/80 max-w-xl leading-relaxed">
                          Viewing coursework assignments and student submission compliance for your assigned section.
                        </p>
                      </div>

                      <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2.5 sm:gap-3 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setIsAllClassesForTask(true)
                            setSelectedClassIdsForTask(eligibleClassesForTask.map((c) => c.id))
                            setCreateTaskError(null)
                            setTaskName('')
                            setTaskDescription('')
                            setTaskDueDate(getCurrentDateFormatted())
                            setIsCreateTaskModalOpen(true)
                          }}
                          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white hover:bg-emerald-50 text-emerald-900 font-bold text-xs shadow-sm transition-all cursor-pointer"
                        >
                          <Plus className="w-4 h-4 text-emerald-700 shrink-0" />
                          <span>Create Coursework Task</span>
                        </button>
                        <button
                          type="button"
                          onClick={handleExportCSV}
                          disabled={students.length === 0}
                          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-700/60 hover:bg-emerald-700 text-white font-semibold text-xs border border-emerald-500/40 transition-colors cursor-pointer disabled:opacity-50"
                        >
                          <FileSpreadsheet className="w-4 h-4 shrink-0" />
                          <span>Export Excel / CSV</span>
                        </button>
                      </div>
                    </div>

                    {/* Statistics Overview */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-4 mt-5 sm:mt-6 pt-5 sm:pt-6 border-t border-emerald-700/50">
                      <div className="bg-white/10 rounded-xl sm:rounded-2xl p-3 sm:p-4 backdrop-blur-xs">
                        <span className="text-[10px] sm:text-xs text-emerald-200 uppercase font-semibold block truncate">Total Students</span>
                        <p className="text-xl sm:text-2xl font-extrabold mt-1">{stats.totalStudents}</p>
                      </div>
                      <div className="bg-white/10 rounded-xl sm:rounded-2xl p-3 sm:p-4 backdrop-blur-xs">
                        <span className="text-[10px] sm:text-xs text-emerald-200 uppercase font-semibold block truncate">Coursework Tasks</span>
                        <p className="text-xl sm:text-2xl font-extrabold mt-1">{stats.totalTasks}</p>
                      </div>
                      <div className="bg-white/10 rounded-xl sm:rounded-2xl p-3 sm:p-4 backdrop-blur-xs">
                        <span className="text-[10px] sm:text-xs text-emerald-200 uppercase font-semibold block truncate">Submitted</span>
                        <p className="text-xl sm:text-2xl font-extrabold mt-1 text-emerald-300">{stats.submittedCount}</p>
                      </div>
                      <div className="bg-white/10 rounded-xl sm:rounded-2xl p-3 sm:p-4 backdrop-blur-xs">
                        <span className="text-[10px] sm:text-xs text-emerald-200 uppercase font-semibold block truncate">Completion Rate</span>
                        <div className="flex items-center gap-2 mt-1">
                          <p className="text-xl sm:text-2xl font-extrabold">{stats.percentage}%</p>
                          <div className="flex-1 bg-white/20 rounded-full h-2 overflow-hidden min-w-[32px]">
                            <div
                              className="bg-emerald-400 h-full rounded-full transition-all duration-500"
                              style={{ width: `${stats.percentage}%` }}
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Coursework Tasks Bar */}
                  <div className="bg-white rounded-2xl sm:rounded-3xl border border-slate-200/80 p-4 sm:p-5 shadow-xs space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2 border-b border-slate-100">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <BookOpen className="w-4 h-4 text-emerald-600 shrink-0" />
                        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                          Subject Tasks ({tasks.length})
                        </h3>
                        <span className="text-[11px] text-slate-400">
                          Shared between CR &amp; Faculty
                        </span>
                      </div>

                      {currentActiveTask && (
                        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                          <button
                            type="button"
                            onClick={() => openEditTaskModal(currentActiveTask)}
                            className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3 py-2 sm:py-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 transition-colors cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                            <span>Edit Active Task</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteTask(currentActiveTask)}
                            className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3 py-2 sm:py-1.5 rounded-xl border border-rose-200 hover:bg-rose-50 text-xs font-semibold text-rose-600 transition-colors cursor-pointer"
                            title="Delete this task"
                          >
                            <Trash2 className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                            <span>Delete Task</span>
                          </button>
                        </div>
                      )}
                    </div>

                    {tasks.length === 0 ? (
                      <div className="py-4 text-center text-slate-500 text-xs space-y-1">
                        <p className="font-semibold text-slate-700">No coursework tasks created for this subject yet.</p>
                        <p className="text-[11px]">Click "Create Coursework Task" above to publish a task for both CR and Faculty.</p>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2.5 overflow-x-auto pb-1 pt-1 no-scrollbar">
                        {tasks.map((t) => {
                          const isSelected = currentActiveTask?.id === t.id
                          const taskSubs = submissions.filter((s) => s.taskId === t.id && s.submitted).length
                          return (
                            <button
                              key={t.id}
                              type="button"
                              onClick={() => {
                                setSelectedTaskId((prev) => (prev === t.id ? null : t.id))
                                setSelectedStudentForDetail(null)
                              }}
                              className={`shrink-0 text-left px-3.5 py-2.5 rounded-2xl border transition-all cursor-pointer ${isSelected
                                  ? 'bg-emerald-50 border-emerald-300 ring-2 ring-emerald-500/20 shadow-xs'
                                  : 'bg-slate-50/70 hover:bg-slate-100 border-slate-200 text-slate-700'
                                }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className={`text-sm font-bold leading-snug break-words ${isSelected ? 'text-emerald-950' : 'text-slate-900'}`}>
                                  {currentSubject.name}
                                </span>
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${isSelected
                                      ? 'bg-emerald-600 text-white'
                                      : 'bg-slate-200 text-slate-700'
                                    }`}
                                >
                                  {taskSubs}/{students.length}
                                </span>
                              </div>
                              <div className="flex items-center flex-wrap gap-1.5 mt-1">
                                <span className={`text-xs font-medium leading-snug break-words max-w-[200px] ${isSelected ? 'text-emerald-900' : 'text-slate-700'}`}>
                                  {t.name}
                                </span>
                                <span
                                  className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold border shrink-0 ${
                                    t.responseType === 'form'
                                      ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                                      : 'bg-slate-100 text-slate-700 border-slate-200'
                                  }`}
                                >
                                  {t.responseType === 'form' ? 'Form' : 'Grid'}
                                </span>
                              </div>
                              <div className="flex items-center gap-2 text-[10px] text-slate-400 mt-1">
                                {t.dueDate && (
                                  <span className="flex items-center gap-1 font-medium">
                                    <Calendar className="w-3 h-3 text-slate-400" />
                                    Due {formatDisplayDate(t.dueDate)}
                                  </span>
                                )}
                                {t.assignedTo && (
                                  <span className="truncate max-w-[120px] font-medium text-slate-500">
                                    • {t.assignedTo}
                                  </span>
                                )}
                              </div>
                            </button>
                          )
                        })}
                      </div>
                    )}
                  </div>

                  {/* Task Analytics Panel for the Selected Task */}
                  {tasks.length === 0 ? (
                    <div className="bg-white rounded-3xl border border-slate-200/80 p-8 text-center space-y-2 shadow-xs">
                      <BookOpen className="w-10 h-10 text-slate-300 mx-auto" />
                      <h4 className="text-sm font-bold text-slate-800">No Coursework Tasks Created</h4>
                      <p className="text-xs text-slate-500 max-w-md mx-auto">
                        There are no coursework tasks for {currentSubject.name} yet. Click &quot;Create Coursework Task&quot; above to publish an assignment and track student submissions.
                      </p>
                    </div>
                  ) : !currentActiveTask ? (
                    <div className="bg-white rounded-3xl border border-slate-200/80 p-8 text-center space-y-2 shadow-xs">
                      <BarChart3 className="w-10 h-10 text-slate-300 mx-auto" />
                      <h4 className="text-sm font-bold text-slate-800">Select a Coursework Task</h4>
                      <p className="text-xs text-slate-500 max-w-md mx-auto">
                        Click any coursework task above to open its task analysis and student submission grid.
                      </p>
                    </div>
                  ) : students.length === 0 ? (
                    <div className="bg-white rounded-3xl border border-slate-200/80 p-8 text-center space-y-2 shadow-xs">
                      <Users className="w-10 h-10 text-slate-300 mx-auto" />
                      <h4 className="text-sm font-bold text-slate-800">No Students Enrolled</h4>
                      <p className="text-xs text-slate-500 max-w-md mx-auto">
                        No student records were found enrolled in class {currentClass?.name || 'this selection'}. Task analytics will appear once students are enrolled.
                      </p>
                    </div>
                  ) : (
                    <div className="bg-white rounded-2xl sm:rounded-3xl border border-slate-200/80 p-4 sm:p-6 shadow-xs space-y-4 sm:space-y-6">
                      {/* Panel Header */}
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 pb-4 border-b border-slate-100">
                        <div className="space-y-1.5 min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider bg-emerald-100 text-emerald-800 border border-emerald-200">
                              <BarChart3 className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                              Selected Task Analytics
                            </span>
                            {currentActiveTask.dueDate && (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-slate-100 text-slate-700 border border-slate-200">
                                <Calendar className="w-3 h-3 text-slate-400 shrink-0" />
                                Due: {formatDisplayDate(currentActiveTask.dueDate)}
                              </span>
                            )}
                            {currentActiveTask.assignedTo && (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-slate-100 text-slate-700 border border-slate-200">
                                <UserCheck className="w-3 h-3 text-emerald-600 shrink-0" />
                                Submit to: {getSubmitTo(currentActiveTask.assignedTo)}
                              </span>
                            )}
                          </div>
                          <h3 className="text-base sm:text-xl font-black text-slate-900 tracking-tight break-words">
                            {currentActiveTask.name}
                          </h3>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto shrink-0">
                          <button
                            type="button"
                            onClick={() => openEditTaskModal(currentActiveTask)}
                            className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 transition-colors cursor-pointer shadow-2xs"
                          >
                            <Edit3 className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                            <span>Edit Active Task</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteTask(currentActiveTask)}
                            className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl border border-rose-200 hover:bg-rose-50 text-xs font-semibold text-rose-600 transition-colors cursor-pointer shadow-2xs"
                            title="Delete this task"
                          >
                            <Trash2 className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                            <span>Delete Task</span>
                          </button>
                        </div>
                      </div>

                      {/* 4 Metric Summary Cards */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                        {/* Metric 1: Total Students */}
                        <div className="bg-slate-50/80 rounded-2xl p-4 border border-slate-200/80 flex items-center justify-between">
                          <div>
                            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                              Total Students
                            </p>
                            <p className="text-2xl sm:text-3xl font-black text-slate-900 mt-1">
                              {stats.totalStudents}
                            </p>
                            <p className="text-[11px] text-slate-400 mt-0.5">
                              In {currentClass?.name || 'Class'}
                            </p>
                          </div>
                          <div className="w-11 h-11 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center border border-blue-100 shrink-0">
                            <Users className="w-5 h-5" />
                          </div>
                        </div>

                        {/* Metric 2: Submitted */}
                        <div className="bg-emerald-50/50 rounded-2xl p-4 border border-emerald-200/80 flex items-center justify-between">
                          <div>
                            <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-800">
                              Students Submitted
                            </p>
                            <p className="text-2xl sm:text-3xl font-black text-emerald-700 mt-1">
                              {stats.submittedCount}
                            </p>
                            <p className="text-[11px] text-emerald-600 font-medium mt-0.5">
                              {stats.percentage}% of class
                            </p>
                          </div>
                          <div className="w-11 h-11 rounded-xl bg-emerald-500 text-white flex items-center justify-center shadow-xs shadow-emerald-500/20 shrink-0">
                            <CheckCircle2 className="w-5 h-5" />
                          </div>
                        </div>

                        {/* Metric 3: Pending */}
                        <div className="bg-amber-50/40 rounded-2xl p-4 border border-amber-200/80 flex items-center justify-between">
                          <div>
                            <p className="text-[11px] font-bold uppercase tracking-wider text-amber-800">
                              Students Pending
                            </p>
                            <p className="text-2xl sm:text-3xl font-black text-amber-700 mt-1">
                              {stats.pendingCount}
                            </p>
                            <p className="text-[11px] text-amber-600 font-medium mt-0.5">
                              Awaiting submission
                            </p>
                          </div>
                          <div className="w-11 h-11 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center border border-amber-200 shrink-0">
                            <Clock className="w-5 h-5" />
                          </div>
                        </div>

                        {/* Metric 4: Latest Submission */}
                        <div className="bg-slate-50/80 rounded-2xl p-4 border border-slate-200/80 flex items-center justify-between">
                          <div>
                            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                              Latest Submission
                            </p>
                            <p className="text-base sm:text-lg font-black text-slate-800 mt-1 truncate max-w-[150px]">
                              {stats.latestSubmissionDate
                                ? formatDisplayDate(stats.latestSubmissionDate)
                                : 'None yet'}
                            </p>
                            <p className="text-[11px] text-slate-400 mt-0.5">
                              {stats.submittedCount > 0 ? 'Verified submission' : 'No records'}
                            </p>
                          </div>
                          <div className="w-11 h-11 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center border border-purple-100 shrink-0">
                            <Calendar className="w-5 h-5" />
                          </div>
                        </div>
                      </div>

                      {/* Progress Bar */}
                      <div className="space-y-1.5 bg-slate-50/70 p-3.5 rounded-2xl border border-slate-200/80">
                        <div className="flex items-center justify-between text-xs text-slate-600">
                          <span className="font-semibold text-slate-700">Class Submission Rate</span>
                          <span className="font-extrabold text-slate-900">
                            {stats.percentage}% ({stats.submittedCount}/{stats.totalStudents})
                          </span>
                        </div>
                        <div className="w-full bg-slate-200 h-2.5 rounded-full overflow-hidden">
                          <div
                            className="bg-emerald-500 h-full rounded-full transition-all duration-500 ease-out"
                            style={{ width: `${stats.percentage}%` }}
                          />
                        </div>
                      </div>

                      {/* Form Instructions Display (for Form tasks) */}
                      {currentActiveTask.responseType === 'form' && currentActiveTask.formInstructions && (
                        <div className="pt-2 border-t border-slate-100 space-y-2">
                          <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-700">
                            <ClipboardList className="w-3.5 h-3.5 text-emerald-600" />
                            <span>Form Instructions</span>
                          </div>
                          <div className="text-xs sm:text-sm text-emerald-950 leading-relaxed whitespace-pre-wrap break-words [overflow-wrap:anywhere] bg-emerald-50/70 p-4 rounded-2xl border border-emerald-200/80 select-text font-sans">
                            {currentActiveTask.formInstructions}
                          </div>
                        </div>
                      )}

                      {/* Task Description / Question Rubric Display (Preserving whitespace & line breaks) */}
                      {currentActiveTask.description && (
                        <div className="pt-2 border-t border-slate-100 space-y-2">
                          <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-600">
                            <FileText className="w-3.5 h-3.5 text-emerald-600" />
                            <span>Task Description &amp; Questions</span>
                          </div>
                          <div className="text-xs sm:text-sm text-slate-800 leading-relaxed whitespace-pre-wrap break-words [overflow-wrap:anywhere] bg-slate-50/80 p-4 rounded-2xl border border-slate-200/80 max-h-64 overflow-y-auto select-text font-sans">
                            {currentActiveTask.description}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Student Submission Controls & Grid — visible ONLY when a specific task is explicitly selected */}
                  {currentActiveTask && (
                    <>
                      {/* Submission Status Legend Bar (with Date Selector & Uncheck Toggle) */}
                      <StatusLegend
                        selectedDate={selectedDate}
                        onDateChange={(d) => setSelectedDate(d)}
                        isUncheckEnabled={uncheckWithoutConfirmation}
                        onToggleUncheck={(enabled) => setUncheckWithoutConfirmation(enabled)}
                      />

                      {/* View/Edit Mode Bar (Unified Layout & Mode Controls) */}
                      <ViewEditModeBar
                        taskViewMode={viewMode}
                        onTaskViewModeChange={(mode) => setViewMode(mode)}
                        gridMode={gridMode}
                        onModeChange={(mode) => setGridMode(mode)}
                        uncheckWithoutConfirmation={uncheckWithoutConfirmation}
                        onToggleUncheckWithoutConfirmation={(enabled) =>
                          setUncheckWithoutConfirmation(enabled)
                        }
                        stickyTopClass="top-16"
                      />

                      {/* Search and Student Count Bar */}
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-3 sm:p-4 rounded-2xl border border-slate-200/80 shadow-xs">
                        <div className="flex items-center gap-2 text-xs text-slate-500">
                          <span>
                            Showing <strong>{filteredStudents.length}</strong> of{' '}
                            <strong>{students.length}</strong> students in{' '}
                            <strong>{currentClass?.name || 'class'}</strong>
                          </span>
                          {currentActiveTask && (
                            <span className="hidden sm:inline text-slate-400">
                              • Selected Task: <strong className="text-slate-700">{currentActiveTask.name}</strong>
                            </span>
                          )}
                        </div>
                        <div className="relative w-full sm:w-72">
                          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <input
                            type="text"
                            placeholder="Search roll number or name..."
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            className="w-full pl-9 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                          />
                        </div>
                      </div>

                      {/* Students Display */}
                      {isLoadingContent ? (
                        <div className="bg-white rounded-3xl border border-slate-200 p-12 text-center">
                          <Loader2 className="w-8 h-8 text-emerald-600 animate-spin mx-auto mb-2" />
                          <p className="text-xs text-slate-500">Loading student records and submissions...</p>
                        </div>
                      ) : filteredStudents.length === 0 ? (
                        <div className="bg-white rounded-3xl border border-slate-200 p-12 text-center space-y-3">
                          <Users className="w-12 h-12 text-slate-300 mx-auto" />
                          <h3 className="text-base font-bold text-slate-800">No students enrolled in this selection</h3>
                          <p className="text-xs text-slate-500 max-w-sm mx-auto">
                            There are no student records currently enrolled in class {currentClass?.name || 'this selection'}.
                          </p>
                        </div>
                      ) : viewMode === 'grid' ? (
                        /* GRID MODE WITH CIRCLE BUTTONS */
                        <div className="bg-white rounded-2xl sm:rounded-3xl border border-slate-200/80 p-4 sm:p-6 shadow-xs space-y-4 sm:space-y-5">
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3 text-xs text-slate-500 border-b border-slate-100 pb-3">
                            <div className="leading-relaxed">
                              <span>
                                Showing <strong>{gridFilteredStudents.length}</strong> of{' '}
                                <strong>{filteredStudents.length}</strong> students enrolled in{' '}
                                <strong>{currentClass?.name || 'class'}</strong>
                              </span>
                              {currentActiveTask && (
                                <span className="block sm:inline sm:ml-2 text-slate-400">
                                  (Active Task: <strong className="text-slate-700">{currentActiveTask.name}</strong>)
                                </span>
                              )}
                            </div>
                            <div className="flex flex-wrap items-center gap-3 sm:gap-4">
                              <span className="inline-flex items-center gap-1.5 font-medium text-emerald-700">
                                <span className="w-3.5 h-3.5 rounded-full bg-emerald-500 border border-emerald-600 inline-block" />
                                Submitted ({stats.submittedCount})
                              </span>
                              <span className="inline-flex items-center gap-1.5 font-medium text-slate-600">
                                <span className="w-3.5 h-3.5 rounded-full bg-white border-2 border-slate-300 inline-block" />
                                Pending ({stats.pendingCount})
                              </span>
                            </div>
                          </div>

                          {/* Status Filter & Direct Roll Number Copy Controls */}
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                            <div className="flex items-center rounded-xl bg-slate-100 p-1 border border-slate-200 text-xs font-semibold w-full sm:w-auto">
                              <button
                                type="button"
                                onClick={() => setGridStatusFilter('all')}
                                className={`flex-1 sm:flex-none px-2.5 py-1 rounded-lg transition-colors cursor-pointer text-center ${
                                  gridStatusFilter === 'all'
                                    ? 'bg-white text-slate-900 shadow-xs'
                                    : 'text-slate-600 hover:text-slate-900'
                                }`}
                              >
                                All ({students.length})
                              </button>
                              <button
                                type="button"
                                onClick={() => setGridStatusFilter('submitted')}
                                className={`flex-1 sm:flex-none px-2.5 py-1 rounded-lg transition-colors cursor-pointer text-center ${
                                  gridStatusFilter === 'submitted'
                                    ? 'bg-emerald-500 text-white shadow-xs'
                                    : 'text-slate-600 hover:text-slate-900'
                                }`}
                              >
                                Submitted ({stats.submittedCount})
                              </button>
                              <button
                                type="button"
                                onClick={() => setGridStatusFilter('pending')}
                                className={`flex-1 sm:flex-none px-2.5 py-1 rounded-lg transition-colors cursor-pointer text-center ${
                                  gridStatusFilter === 'pending'
                                    ? 'bg-white text-slate-900 shadow-xs'
                                    : 'text-slate-600 hover:text-slate-900'
                                }`}
                              >
                                Not Submitted ({stats.pendingCount})
                              </button>
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                              {(gridStatusFilter === 'all' || gridStatusFilter === 'submitted') && (
                                <CopyRollNumbersButton
                                  statusTab="submitted"
                                  taskName={currentActiveTask?.name || 'Task'}
                                  orderedRollNumbers={orderedSubmittedRolls}
                                />
                              )}
                              {(gridStatusFilter === 'all' || gridStatusFilter === 'pending') && (
                                <CopyRollNumbersButton
                                  statusTab="pending"
                                  taskName={currentActiveTask?.name || 'Task'}
                                  orderedRollNumbers={orderedPendingRolls}
                                />
                              )}
                            </div>
                          </div>

                          {/* Circle Buttons Grid */}
                          {gridFilteredStudents.length === 0 ? (
                            <div className="py-10 text-center text-slate-400">
                              <Users className="w-8 h-8 mx-auto mb-2 text-slate-300" />
                              <p className="text-xs font-medium">
                                No students match the selected status filter.
                              </p>
                            </div>
                          ) : (
                          <div className="grid grid-cols-3 gap-3 justify-items-center sm:flex sm:flex-wrap sm:gap-6 sm:justify-start pt-1">
                            {gridFilteredStudents.map((std) => {
                              const sub = currentActiveTask
                                ? submissions.find(
                                  (s) =>
                                    s.taskId === currentActiveTask.id &&
                                    String(s.rollNumber ?? '').toUpperCase() ===
                                    String(std.rollNumber ?? '').toUpperCase()
                                )
                                : null
                              const isSubmitted = !!sub?.submitted

                              const studentObj: Student = {
                                id: std.id || `student-${std.rollNumber}`,
                                rollNumber: std.rollNumber,
                                entryType: std.entryType,
                                name: std.name,
                                contact: std.contact,
                                submitted: isSubmitted,
                                submissionDate: isSubmitted ? sub?.submissionDate ?? null : null,
                                classId: std.classId || null,
                                createdAt: '',
                                updatedAt: '',
                              }

                              return (
                                <StudentCircleButton
                                  key={std.id || std.rollNumber}
                                  student={studentObj}
                                  onToggle={handleToggleStudent}
                                  isUpdating={updatingRollNumber === String(std.rollNumber)}
                                  isSelected={selectedStudentForDetail?.rollNumber === std.rollNumber}
                                  onSelect={(s) => setSelectedStudentForDetail(s)}
                                  isReadOnly={gridMode === 'view'}
                                  uncheckWithoutConfirmation={uncheckWithoutConfirmation}
                                />
                              )
                            })}
                          </div>
                          )}

                          {/* Student Detail Inspector Panel */}
                          {selectedStudentForDetail && (
                            <StudentDetailPanel
                              student={selectedStudentForDetail}
                              onClose={() => setSelectedStudentForDetail(null)}
                              onToggleStatus={handleToggleStudent}
                              isUpdating={updatingRollNumber === String(selectedStudentForDetail.rollNumber)}
                              isReadOnly={gridMode === 'view'}
                              uncheckWithoutConfirmation={uncheckWithoutConfirmation}
                            />
                          )}
                        </div>
                      ) : (
                        /* EXCEL SPREADSHEET TABLE MODE */
                        (() => {
                          const isFormTask = currentActiveTask.responseType === 'form'
                          const taskSubMap = new Map<string, TaskSubmission>()
                          submissions.forEach((s) => {
                            if (s.taskId === currentActiveTask.id) {
                              taskSubMap.set(String(s.rollNumber ?? '').toUpperCase(), s)
                            }
                          })

                          const allExcelStudents: Student[] = filteredStudents.map((std) => {
                            const sub = taskSubMap.get(String(std.rollNumber ?? '').toUpperCase())
                            const isSubmitted = !!sub?.submitted
                            return {
                              id: std.id || `student-${std.rollNumber}`,
                              rollNumber: std.rollNumber,
                              entryType: std.entryType,
                              name: std.name,
                              contact: std.contact,
                              submitted: isSubmitted,
                              submissionDate: isSubmitted ? sub?.submissionDate ?? null : null,
                              responseText: isSubmitted ? sub?.responseText ?? null : null,
                              formAnswers: isSubmitted ? sub?.formAnswers ?? null : null,
                              formEvaluation: isSubmitted ? sub?.formEvaluation ?? null : null,
                              respondedAt: isSubmitted ? sub?.respondedAt ?? null : null,
                              classId: std.classId || null,
                              createdAt: '',
                              updatedAt: '',
                            }
                          })

                          const excelTotalCount = allExcelStudents.length
                          const excelSubmittedCount = allExcelStudents.filter((s) => s.submitted).length
                          const excelPendingCount = excelTotalCount - excelSubmittedCount

                          const displayedExcelStudents = allExcelStudents.filter((s) => {
                            if (excelStatusFilter === 'submitted') return s.submitted
                            if (excelStatusFilter === 'pending') return !s.submitted
                            return true
                          })

                          const handleFacultyExcelDownload = async () => {
                            if (!isFormTask) {
                              handleExportCSV()
                              return
                            }
                            try {
                              setIsExportingExcel(true)
                              await downloadFormTaskExcel({
                                taskName: currentActiveTask.name,
                                task: currentActiveTask,
                                className: currentClass?.name || null,
                                filter: excelStatusFilter,
                                students: displayedExcelStudents,
                              })
                              setToastMessage({
                                type: 'success',
                                text: `Downloaded Excel (${excelStatusFilter}) for ${currentActiveTask.name}.`,
                              })
                            } catch (err) {
                              console.error('Excel download failed:', err)
                              setToastMessage({
                                type: 'warning',
                                text: 'Failed to generate Excel file. Please try again.',
                              })
                            } finally {
                              setIsExportingExcel(false)
                            }
                          }

                          const handleFacultyExcelCopy = async () => {
                            try {
                              await copyFormTaskTSV(displayedExcelStudents, currentActiveTask)
                              setExcelCopyStatus('copied')
                              setToastMessage({
                                type: 'success',
                                text: `Copied ${displayedExcelStudents.length} row(s) to clipboard.`,
                              })
                              setTimeout(() => setExcelCopyStatus('idle'), 2500)
                            } catch (err) {
                              console.error('Copy failed:', err)
                              setExcelCopyStatus('error')
                              setToastMessage({
                                type: 'warning',
                                text: 'Failed to copy Excel data to clipboard.',
                              })
                              setTimeout(() => setExcelCopyStatus('idle'), 2500)
                            }
                          }

                          return (
                        <div className="bg-white rounded-2xl sm:rounded-3xl border border-slate-200/80 shadow-xs overflow-hidden">
                          {/* Excel Filter, Copy & Download Toolbar */}
                          <div className="px-4 py-3 bg-slate-50/80 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div className="flex flex-wrap items-center gap-1.5 bg-white p-1 rounded-xl border border-slate-200 text-xs font-semibold self-start">
                              <button
                                type="button"
                                onClick={() => setExcelStatusFilter('all')}
                                className={`px-3 py-1 rounded-lg transition-colors cursor-pointer ${
                                  excelStatusFilter === 'all'
                                    ? 'bg-emerald-100 text-emerald-900 border border-emerald-300'
                                    : 'text-slate-600 hover:text-slate-900'
                                }`}
                              >
                                All ({excelTotalCount})
                              </button>
                              <button
                                type="button"
                                onClick={() => setExcelStatusFilter('submitted')}
                                className={`px-3 py-1 rounded-lg transition-colors cursor-pointer ${
                                  excelStatusFilter === 'submitted'
                                    ? 'bg-emerald-600 text-white'
                                    : 'text-slate-600 hover:text-slate-900'
                                }`}
                              >
                                Submitted ({excelSubmittedCount})
                              </button>
                              <button
                                type="button"
                                onClick={() => setExcelStatusFilter('pending')}
                                className={`px-3 py-1 rounded-lg transition-colors cursor-pointer ${
                                  excelStatusFilter === 'pending'
                                    ? 'bg-amber-100 text-amber-900 border border-amber-300'
                                    : 'text-slate-600 hover:text-slate-900'
                                }`}
                              >
                                Pending ({excelPendingCount})
                              </button>
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                              {isFormTask && (
                                <button
                                  type="button"
                                  onClick={handleFacultyExcelCopy}
                                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 transition-colors cursor-pointer"
                                >
                                  {excelCopyStatus === 'copied' ? (
                                    <>
                                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                                      <span>Copied!</span>
                                    </>
                                  ) : (
                                    <>
                                      <Copy className="w-3.5 h-3.5" />
                                      <span>Copy</span>
                                    </>
                                  )}
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={handleFacultyExcelDownload}
                                disabled={isExportingExcel}
                                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white transition-colors cursor-pointer disabled:opacity-60"
                              >
                                {isExportingExcel ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <Download className="w-3.5 h-3.5" />
                                )}
                                <span>
                                  {isFormTask
                                    ? `Download Excel (${excelStatusFilter === 'all' ? 'All' : excelStatusFilter === 'submitted' ? 'Submitted' : 'Pending'})`
                                    : 'Download CSV'}
                                </span>
                              </button>
                            </div>
                          </div>

                          <div className="overflow-x-auto">
                            <table className="w-full text-left text-xs whitespace-nowrap">
                              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold uppercase tracking-wider">
                                <tr>
                                  <th className="py-3 px-4">#</th>
                                  <th className="py-3 px-4">Grid ID</th>
                                  <th className="py-3 px-4">Roll Number</th>
                                  <th className="py-3 px-4">Student Name</th>
                                  <th className="py-3 px-4">Contact</th>
                                  <th className="py-3 px-4">Entry Type</th>
                                  <th className="py-3 px-4">Submission Status</th>
                                  <th className="py-3 px-4">Submitted On</th>
                                  {isFormTask && (
                                    <th className="py-3 px-4 min-w-[280px]">Student Response</th>
                                  )}
                                  {!isFormTask && (
                                    <th className="py-3 px-4 text-right">Action</th>
                                  )}
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100">
                                {displayedExcelStudents.map((studentObj, idx) => {
                                  const isSubmitted = studentObj.submitted
                                  const gridLabel = getGridRollNumber(studentObj.rollNumber, studentObj.entryType)

                                  return (
                                    <tr key={studentObj.id} className="hover:bg-slate-50/60 transition-colors">
                                      <td className="py-3 px-4 text-slate-400 align-top">{idx + 1}</td>
                                      <td className="py-3 px-4 align-top">
                                        <span className="px-2 py-1 rounded-lg bg-slate-100 font-mono font-bold text-slate-900">
                                          {gridLabel}
                                        </span>
                                      </td>
                                      <td className="py-3 px-4 font-mono font-bold text-slate-900 align-top">
                                        {studentObj.rollNumber}
                                      </td>
                                      <td className="py-3 px-4 text-slate-700 align-top">{studentObj.name || '—'}</td>
                                      <td className="py-3 px-4 text-slate-500 font-mono align-top">{studentObj.contact || '—'}</td>
                                      <td className="py-3 px-4 capitalize text-slate-500 align-top">
                                        {studentObj.entryType || 'Regular'}
                                      </td>
                                      <td className="py-3 px-4 align-top">
                                        {isSubmitted ? (
                                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800">
                                            <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                                            Submitted
                                          </span>
                                        ) : (
                                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-slate-100 text-slate-600">
                                            <Clock className="w-3 h-3 text-slate-400" />
                                            Pending
                                          </span>
                                        )}
                                      </td>
                                      <td className="py-3 px-4 text-slate-500 font-mono align-top">
                                        {isSubmitted && studentObj.submissionDate
                                          ? formatDateDDMMYYYY(studentObj.submissionDate, '—')
                                          : '—'}
                                      </td>
                                      {isFormTask ? (
                                        <td className="py-3 px-4 text-slate-800 whitespace-normal align-top min-w-[280px] max-w-lg">
                                          {isSubmitted &&
                                          Array.isArray(currentActiveTask.formSchema) &&
                                          currentActiveTask.formSchema.length > 0 &&
                                          studentObj.formAnswers ? (
                                            <div className="space-y-1">
                                              {studentObj.formEvaluation &&
                                                studentObj.formEvaluation.gradedCount > 0 && (
                                                  <div className="inline-flex items-center px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-800 font-bold text-[11px] mb-1">
                                                    Score: {studentObj.formEvaluation.totalScore}/
                                                    {studentObj.formEvaluation.maxScore}
                                                  </div>
                                                )}
                                              {currentActiveTask.formSchema.map((q) => {
                                                const ans = studentObj.formAnswers?.[q.id]
                                                const qEval =
                                                  studentObj.formEvaluation?.results?.[q.id]
                                                const val =
                                                  q.type === 'text'
                                                    ? ans?.textAnswer || '—'
                                                    : ans?.selectedOptionLabels?.join(', ') || '—'
                                                const conds = Object.values(
                                                  ans?.conditionalTexts || {}
                                                )
                                                return (
                                                  <div key={q.id} className="text-[11px] leading-snug">
                                                    <span className="font-semibold text-slate-600">
                                                      {q.prompt}:{' '}
                                                    </span>
                                                    <span className="text-slate-900">{val}</span>
                                                    {qEval && (
                                                      <span
                                                        className={`ml-1 font-bold ${
                                                          qEval.isCorrect
                                                            ? 'text-emerald-700'
                                                            : 'text-rose-600'
                                                        }`}
                                                      >
                                                        ({qEval.isCorrect ? 'Correct' : 'Incorrect'})
                                                      </span>
                                                    )}
                                                    {conds.map((c, cIdx) => (
                                                      <div key={cIdx} className="text-slate-500 pl-2">
                                                        ↳ {c.promptLabel}: {c.text}
                                                      </div>
                                                    ))}
                                                  </div>
                                                )
                                              })}
                                            </div>
                                          ) : isSubmitted && studentObj.responseText ? (
                                            <div className="whitespace-pre-wrap break-words [overflow-wrap:anywhere] leading-relaxed">
                                              {studentObj.responseText}
                                            </div>
                                          ) : (
                                            <span className="text-slate-400">—</span>
                                          )}
                                        </td>
                                      ) : (
                                      <td className="py-3 px-4 text-right">
                                        {gridMode === 'view' ? (
                                          <span
                                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold select-none ${isSubmitted
                                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                                : 'bg-slate-100 text-slate-400 border border-slate-200'
                                              }`}
                                            title="View Mode is read-only. Switch to Edit Mode to check or uncheck."
                                          >
                                            {isSubmitted ? (
                                              <>
                                                <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                                                <span>Submitted</span>
                                              </>
                                            ) : (
                                              <>
                                                <Clock className="w-3 h-3 text-slate-400" />
                                                <span>Pending</span>
                                              </>
                                            )}
                                          </span>
                                        ) : (
                                          <button
                                            type="button"
                                            onClick={() => handleToggleStudent(studentObj)}
                                            disabled={
                                              !currentActiveTask || updatingRollNumber === String(studentObj.rollNumber)
                                            }
                                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer disabled:opacity-50 ${isSubmitted
                                                ? 'bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200'
                                                : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                                              }`}
                                            title={isSubmitted ? 'Click to unmark submission' : 'Click to mark as submitted'}
                                          >
                                            {updatingRollNumber === String(studentObj.rollNumber) ? (
                                              <>
                                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                                <span>Saving...</span>
                                              </>
                                            ) : isSubmitted ? (
                                              <>
                                                <RotateCcw className="w-3 h-3" />
                                                <span>Unmark</span>
                                              </>
                                            ) : (
                                              <>
                                                <CheckCircle2 className="w-3 h-3" />
                                                <span>Mark Submitted</span>
                                              </>
                                            )}
                                          </button>
                                        )}
                                      </td>
                                      )}
                                    </tr>
                                  )
                                })}
                              </tbody>
                            </table>
                          </div>
                        </div>
                          )
                        })()
                      )}
                    </>
                  )}
                </section>
              ) : (
                <div className="bg-white rounded-3xl border border-slate-200 p-12 text-center space-y-3">
                  <BookOpen className="w-12 h-12 text-slate-300 mx-auto" />
                  <h3 className="text-base font-bold text-slate-800">No subjects assigned for this selection</h3>
                  <p className="text-xs text-slate-500 max-w-sm mx-auto">
                    Please choose another department or academic year from your assigned list.
                  </p>
                </div>
              )}
            </>
          )}
        </main>
      </div>

      {/* Change Password Modal */}
      <Modal
        isOpen={isPasswordModalOpen}
        onClose={() => setIsPasswordModalOpen(false)}
        disableClose={isChangingPassword}
        maxWidthClass="max-w-md"
        backdropClassName="bg-slate-900/60 backdrop-blur-xs"
        panelClassName="rounded-2xl sm:rounded-3xl"
      >
        <div className="flex items-center justify-between gap-3 px-5 sm:px-6 pt-5 pb-3 border-b border-slate-100 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
              <KeyRound className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="font-bold text-slate-900 text-base truncate">Change Password</h3>
              <p className="text-xs text-slate-500 truncate">Update your faculty account credentials</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setIsPasswordModalOpen(false)}
            className="w-8 h-8 rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-400 hover:text-slate-600 shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form id="faculty-change-password-form" onSubmit={handleChangePasswordSubmit} className="modal-scroll-body px-5 sm:px-6 py-4 space-y-4 text-xs">
          {passwordError && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{passwordError}</span>
            </div>
          )}

          {passwordSuccess && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{passwordSuccess}</span>
            </div>
          )}

          <div>
            <label className="block font-bold uppercase tracking-wider text-slate-700 mb-1">
              Current Password
            </label>
            <input
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          <div>
            <label className="block font-bold uppercase tracking-wider text-slate-700 mb-1">
              New Password
            </label>
            <input
              type="password"
              required
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="At least 6 characters"
              className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          <div>
            <label className="block font-bold uppercase tracking-wider text-slate-700 mb-1">
              Confirm New Password
            </label>
            <input
              type="password"
              required
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Repeat new password"
              className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>
        </form>

        <div className="flex flex-wrap items-center justify-end gap-2 px-5 sm:px-6 pb-5 pt-3 border-t border-slate-100 shrink-0">
          <button
            type="button"
            onClick={() => setIsPasswordModalOpen(false)}
            className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 text-xs font-semibold cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            form="faculty-change-password-form"
            disabled={isChangingPassword}
            className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            {isChangingPassword && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>Save Password</span>
          </button>
        </div>
      </Modal>

      {/* Create Task Modal */}
      <Modal
        isOpen={isCreateTaskModalOpen}
        onClose={() => setIsCreateTaskModalOpen(false)}
        disableClose={isSubmittingTask}
        maxWidthClass="max-w-md"
        backdropClassName="bg-slate-900/60 backdrop-blur-xs"
        panelClassName="rounded-2xl sm:rounded-3xl"
      >
        <div className="flex items-center justify-between gap-3 px-5 sm:px-6 pt-5 pb-3 border-b border-slate-100 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
              <Plus className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="font-bold text-slate-900 text-base truncate">New Coursework Task</h3>
              <p className="text-xs text-slate-500 truncate">
                Assign a coursework task for {currentSubject?.name}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setIsCreateTaskModalOpen(false)}
            className="w-8 h-8 rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-400 hover:text-slate-600 shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form id="faculty-create-task-form" onSubmit={handleCreateTaskSubmit} className="modal-scroll-body px-5 sm:px-6 py-4 space-y-4 text-xs">
          {createTaskError && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{createTaskError}</span>
            </div>
          )}
              <div>
                <label className="block font-bold uppercase tracking-wider text-slate-700 mb-1">
                  Task Title
                </label>
                <input
                  type="text"
                  required
                  value={taskName}
                  onChange={(e) => setTaskName(e.target.value)}
                  placeholder="e.g. Lab Assignment 1: Recursion & Sorting"
                  className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              {/* Response Type Selection (Grid vs Form) */}
              <div>
                <label className="block font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                  Response Type
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setTaskResponseType('grid')}
                    className={`flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                      taskResponseType === 'grid'
                        ? 'bg-emerald-50 border-emerald-500 text-emerald-900 ring-1 ring-emerald-500/30'
                        : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    <span>Grid</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleSwitchToFormBuilder}
                    className={`flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                      taskResponseType === 'form'
                        ? 'bg-emerald-50 border-emerald-500 text-emerald-900 ring-1 ring-emerald-500/30'
                        : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    <span>Form</span>
                  </button>
                </div>
                <p className="text-[10px] text-slate-400 mt-1">
                  {taskResponseType === 'form'
                    ? 'Students will submit a written response in their dashboard.'
                    : 'CR/Faculty manually marks student submissions on the roll-number grid.'}
                </p>
              </div>

              {/* Form Instructions & Builder (When Form is selected) */}
              {taskResponseType === 'form' && (
                <div className="space-y-3">
                  <div>
                    <label className="block font-bold uppercase tracking-wider text-slate-700 mb-1">
                      Form Instructions {taskFormQuestions.length === 0 && <span className="text-rose-500">*</span>}
                    </label>
                    <textarea
                      rows={2}
                      value={taskFormInstructions}
                      onChange={(e) => setTaskFormInstructions(e.target.value)}
                      placeholder="Explain what students must describe in their response..."
                      className="w-full px-3 py-2 bg-emerald-50/40 border border-emerald-300 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>
                  <FormBuilder
                    questions={taskFormQuestions}
                    onChange={setTaskFormQuestions}
                    disabled={isSubmittingTask}
                  />
                </div>
              )}

              {/* "Create For" Multi-Select Selector */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="block font-bold uppercase tracking-wider text-slate-700">
                    Create For
                  </label>
                  <span className="text-[11px] font-semibold text-slate-500">
                    {isAllClassesForTask
                      ? `All classes (${eligibleClassesForTask.length})`
                      : `${eligibleClassesForTask.filter((c) =>
                        selectedClassIdsForTask.includes(c.id)
                      ).length
                      } of ${eligibleClassesForTask.length} selected`}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500">
                  Select which classes in this department and academic year receive this coursework task.
                </p>

                {eligibleClassesForTask.length === 0 ? (
                  <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 text-amber-600" />
                    <span>No classes are available for this department and academic year.</span>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {/* "All Classes" Option */}
                    <button
                      type="button"
                      id="create-for-all-classes"
                      onClick={handleToggleAllClasses}
                      className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl border text-xs font-semibold transition-all cursor-pointer ${isAllClassesForTask
                          ? 'bg-emerald-50 border-emerald-500 text-emerald-900 shadow-xs ring-1 ring-emerald-500/30'
                          : 'bg-slate-50/80 hover:bg-slate-100 border-slate-200 text-slate-700'
                        }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <div
                          className={`w-4 h-4 rounded-md flex items-center justify-center border transition-colors ${isAllClassesForTask
                              ? 'bg-emerald-600 border-emerald-600 text-white'
                              : 'border-slate-300 bg-white'
                            }`}
                        >
                          {isAllClassesForTask && <Check className="w-3 h-3 stroke-[3]" />}
                        </div>
                        <span>All Classes</span>
                      </div>
                      <span
                        className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${isAllClassesForTask
                            ? 'bg-emerald-200 text-emerald-800'
                            : 'bg-slate-200 text-slate-600'
                          }`}
                      >
                        {eligibleClassesForTask.length} {eligibleClassesForTask.length === 1 ? 'class' : 'classes'}
                      </span>
                    </button>

                    {/* Individual Classes Grid */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-40 overflow-y-auto pr-0.5">
                      {eligibleClassesForTask.map((cls) => {
                        const isSelected =
                          isAllClassesForTask || selectedClassIdsForTask.includes(cls.id)
                        return (
                          <button
                            key={cls.id}
                            type="button"
                            id={`create-for-class-${cls.id}`}
                            onClick={() => handleToggleClassForTask(cls.id)}
                            className={`flex items-center gap-2 p-2.5 rounded-xl border text-xs text-left transition-all cursor-pointer ${isSelected
                                ? 'bg-emerald-50 border-emerald-500 text-emerald-900 shadow-xs ring-1 ring-emerald-500/30'
                                : 'bg-slate-50/80 hover:bg-slate-100 border-slate-200 text-slate-700'
                              }`}
                          >
                            <div
                              className={`w-3.5 h-3.5 rounded-md flex items-center justify-center border shrink-0 transition-colors ${isSelected
                                  ? 'bg-emerald-600 border-emerald-600 text-white'
                                  : 'border-slate-300 bg-white'
                                }`}
                            >
                              {isSelected && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="font-bold truncate text-slate-800">{cls.name}</div>
                              {cls.studentCount !== undefined && cls.studentCount > 0 && (
                                <div className="text-[10px] text-slate-500">
                                  {cls.studentCount} students
                                </div>
                              )}
                            </div>
                          </button>
                        )
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* Submit To (Read-only, automatically populated from authenticated faculty profile) */}
              <div>
                <label className="block font-bold uppercase tracking-wider text-slate-700 mb-1">
                  Submit To
                </label>
                <input
                  type="text"
                  readOnly
                  disabled
                  value={facultyProfile?.name || ''}
                  aria-label="Submit To"
                  className="w-full px-3 py-2 bg-slate-100 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 cursor-not-allowed select-none"
                />
                <p className="text-[10px] text-slate-400 mt-1">
                  Automatically set to your faculty profile name.
                </p>
              </div>

              <div>
                <label className="block font-bold uppercase tracking-wider text-slate-700 mb-1">
                  Description (Optional)
                </label>
                <textarea
                  rows={3}
                  value={taskDescription}
                  onChange={(e) => setTaskDescription(e.target.value)}
                  placeholder="Provide instructions, rubric, or submission requirements..."
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div>
                <label className="block font-bold uppercase tracking-wider text-slate-700 mb-1">
                  Due Date
                </label>
                <CustomDatePicker
                  value={taskDueDate}
                  onChange={setTaskDueDate}
                  required
                  aria-label="Due Date"
                />
              </div>

        </form>

        <div className="flex flex-wrap items-center justify-end gap-2 px-5 sm:px-6 pb-5 pt-3 border-t border-slate-100 shrink-0">
          <button
            type="button"
            onClick={() => setIsCreateTaskModalOpen(false)}
            className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 text-xs font-semibold cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            form="faculty-create-task-form"
            disabled={isSubmittingTask || eligibleClassesForTask.length === 0}
            className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            {isSubmittingTask && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>Publish Task</span>
          </button>
        </div>
      </Modal>

      {/* Already Submitted / Unmark Confirmation Modal */}
      {confirmUnmarkStudent && currentActiveTask && (
        <AlreadySubmittedModal
          isOpen={!!confirmUnmarkStudent}
          student={confirmUnmarkStudent}
          task={currentActiveTask}
          onClose={() => setConfirmUnmarkStudent(null)}
          onConfirmUnmark={handleConfirmUnmark}
          isUpdating={updatingRollNumber === String(confirmUnmarkStudent.rollNumber)}
        />
      )}

      {/* Full-Screen Edit Active Task Modal */}
      {isEditTaskModalOpen && currentActiveTask && (
        <div className="fixed inset-0 z-50 bg-white flex flex-col overflow-hidden full-screen-modal animate-in fade-in duration-150">
          {/* 1. Modal Fixed Header */}
          <div className="px-5 sm:px-8 py-4 bg-white border-b border-slate-200 flex items-center justify-between shrink-0 shadow-2xs">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                <Edit3 className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="font-extrabold text-slate-900 text-base sm:text-lg">
                    Edit Active Coursework Task
                  </h3>
                  <span className="hidden sm:inline-flex px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-emerald-100 text-emerald-800 border border-emerald-200">
                    Full-Screen Editor
                  </span>
                </div>
                <p className="text-xs text-slate-500">
                  {currentSubject?.name ? `Subject: ${currentSubject.name}` : ''}
                  {currentClass?.name ? ` • Class: ${currentClass.name}` : ''}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setIsEditTaskModalOpen(false)}
              className="w-9 h-9 rounded-xl hover:bg-slate-100 flex items-center justify-center text-slate-400 hover:text-slate-700 transition-colors cursor-pointer"
              title="Close modal (Esc)"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Error Banner */}
          {editTaskError && (
            <div className="mx-5 sm:mx-8 mt-4 p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2.5 shrink-0">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span className="font-medium">{editTaskError}</span>
            </div>
          )}

          {/* 2. Scrollable Body: Allows long descriptions to scroll without hiding save controls */}
          <form
            id="edit-task-form"
            onSubmit={handleEditTaskSubmit}
            className="flex-1 overflow-y-auto px-5 sm:px-8 py-6 space-y-6"
          >
            <div className="max-w-4xl mx-auto space-y-6">
              <div>
                <label className="block font-bold uppercase tracking-wider text-slate-700 text-xs mb-1.5">
                  Task Title <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={editTaskName}
                  onChange={(e) => setEditTaskName(e.target.value)}
                  placeholder="e.g. Lab Assignment 1: Recursion & Sorting"
                  className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-2xl text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:bg-white transition-all"
                />
              </div>

              <div>
                <label className="block font-bold uppercase tracking-wider text-slate-700 text-xs mb-1.5">
                  Due Date
                </label>
                <div className="max-w-xs">
                  <CustomDatePicker
                    value={editTaskDueDate}
                    onChange={setEditTaskDueDate}
                    aria-label="Edit Due Date"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="block font-bold uppercase tracking-wider text-slate-700 text-xs">
                    Task Description &amp; Questions
                  </label>
                  <span className="text-[11px] text-slate-400 font-mono">
                    {editTaskDescription.split('\n').length} lines • {editTaskDescription.length} characters
                  </span>
                </div>
                <p className="text-xs text-slate-500">
                  Enter instructions, questions, or assignment rubrics. Spaces, tabs, and line breaks will be preserved exactly as entered.
                </p>
                <textarea
                  rows={16}
                  value={editTaskDescription}
                  onChange={(e) => setEditTaskDescription(e.target.value)}
                  placeholder={`Enter detailed assignment questions, test cases, or submission guidelines...\n\nExample:\nQ1. Implement Merge Sort in Python. (5 marks)\n    Input format: [3, 1, 4, 1, 5]\n    Output format: [1, 1, 3, 4, 5]\n\nQ2. Analyze the time and space complexity. (5 marks)`}
                  className="w-full min-h-[350px] sm:min-h-[440px] p-4 bg-slate-50/70 border border-slate-300 rounded-2xl font-mono text-xs sm:text-sm text-slate-900 leading-relaxed whitespace-pre-wrap break-words [overflow-wrap:anywhere] focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:bg-white transition-all resize-y"
                />
              </div>
            </div>
          </form>

          {/* 3. Fixed Sticky Footer: Save and Cancel controls never hidden by scrolling */}
          <div className="px-5 sm:px-8 py-4 bg-white border-t border-slate-200 flex items-center justify-between shrink-0 shadow-xs">
            <span className="text-xs text-slate-500 hidden sm:inline">
              Shared coursework task • updates CR and student portals
            </span>
            <div className="flex items-center justify-end gap-3 w-full sm:w-auto">
              <button
                type="button"
                onClick={() => setIsEditTaskModalOpen(false)}
                className="px-5 py-2.5 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 font-semibold text-xs transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                form="edit-task-form"
                disabled={isUpdatingTask}
                className="px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-sm flex items-center gap-2 transition-all cursor-pointer disabled:opacity-50"
              >
                {isUpdatingTask && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>Save Changes</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Task Confirmation Modal */}
      <Modal
        isOpen={Boolean(taskToDelete)}
        onClose={() => {
          if (!isDeletingTask) {
            setTaskToDelete(null)
          }
        }}
        disableClose={isDeletingTask}
        maxWidthClass="max-w-md"
        backdropClassName="bg-slate-900/60 backdrop-blur-xs"
        panelClassName="rounded-2xl sm:rounded-3xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 sm:px-7 pt-5 sm:pt-7 pb-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
              <Trash2 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-bold text-slate-900">
                Delete Coursework Task?
              </h3>
              <p className="text-xs text-slate-500 font-medium truncate max-w-[200px] sm:max-w-[220px]">
                {taskToDelete?.name}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              if (!isDeletingTask) {
                setTaskToDelete(null)
              }
            }}
            disabled={isDeletingTask}
            className="w-8 h-8 rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-400 hover:text-slate-600 cursor-pointer disabled:opacity-50 shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        {taskToDelete && (
          <div className="modal-scroll-body px-5 sm:px-7 py-4 space-y-4 text-xs">
            <p className="text-slate-600 leading-relaxed">
              Select which classes should have <strong className="text-slate-900 font-bold">"{taskToDelete.name}"</strong> deleted. Unselected classes will retain the task and all their submission records.
            </p>

            {/* Task Meta Details */}
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5 text-slate-600">
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500">Subject:</span>
                <span className="font-semibold text-slate-800 text-right">{currentSubject?.name || 'Assigned Subject'}</span>
              </div>
              {currentClass && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500">Current Section:</span>
                  <span className="font-semibold text-slate-800 text-right">{currentClass.name}</span>
                </div>
              )}
            </div>

            {/* Class Selection Popup Section (Reused from Create Task) */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="block font-bold uppercase tracking-wider text-slate-700">
                  Delete From Classes
                </label>
                {!isLoadingDeleteClasses && deleteClassAssignments.length > 0 && (
                  <span className="text-[11px] font-semibold text-slate-500">
                    {isAllDeleteClassesSelected
                      ? `All classes (${deleteClassAssignments.length})`
                      : `${selectedClassIdsToDelete.length} of ${deleteClassAssignments.length} selected`}
                  </span>
                )}
              </div>

              {isLoadingDeleteClasses ? (
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-slate-600 flex items-center justify-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin text-rose-600" />
                  <span>Loading associated classes...</span>
                </div>
              ) : deleteClassAssignments.length === 0 ? (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 text-amber-600" />
                  <span>This task has no class-specific associations and will be permanently deleted.</span>
                </div>
              ) : (
                <div className="space-y-2">
                  {/* "All Classes" Toggle */}
                  <button
                    type="button"
                    id="delete-for-all-classes"
                    onClick={handleToggleAllDeleteClasses}
                    disabled={isDeletingTask}
                    className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl border text-xs font-semibold transition-all cursor-pointer disabled:opacity-50 ${
                      isAllDeleteClassesSelected
                        ? 'bg-rose-50 border-rose-500 text-rose-900 shadow-xs ring-1 ring-rose-500/30'
                        : 'bg-slate-50/80 hover:bg-slate-100 border-slate-200 text-slate-700'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <div
                        className={`w-4 h-4 rounded-md flex items-center justify-center border transition-colors ${
                          isAllDeleteClassesSelected
                            ? 'bg-rose-600 border-rose-600 text-white'
                            : 'border-slate-300 bg-white'
                        }`}
                      >
                        {isAllDeleteClassesSelected && <Check className="w-3 h-3 stroke-[3]" />}
                      </div>
                      <span>All Classes</span>
                    </div>
                    <span
                      className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
                        isAllDeleteClassesSelected
                          ? 'bg-rose-200 text-rose-800'
                          : 'bg-slate-200 text-slate-600'
                      }`}
                    >
                      {deleteClassAssignments.length} {deleteClassAssignments.length === 1 ? 'class' : 'classes'}
                    </span>
                  </button>

                  {/* Individual Classes Grid */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-44 overflow-y-auto pr-0.5">
                    {deleteClassAssignments.map((cls) => {
                      const isSelected = selectedClassIdsToDelete.includes(cls.classId)
                      return (
                        <button
                          key={cls.classId}
                          type="button"
                          id={`delete-for-class-${cls.classId}`}
                          onClick={() => handleToggleClassForDelete(cls.classId)}
                          disabled={isDeletingTask}
                          className={`flex items-center gap-2 p-2.5 rounded-xl border text-xs text-left transition-all cursor-pointer disabled:opacity-50 ${
                            isSelected
                              ? 'bg-rose-50 border-rose-500 text-rose-900 shadow-xs ring-1 ring-rose-500/30'
                              : 'bg-slate-50/80 hover:bg-slate-100 border-slate-200 text-slate-700'
                          }`}
                        >
                          <div
                            className={`w-3.5 h-3.5 rounded-md flex items-center justify-center border shrink-0 transition-colors ${
                              isSelected
                                ? 'bg-rose-600 border-rose-600 text-white'
                                : 'border-slate-300 bg-white'
                            }`}
                          >
                            {isSelected && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="font-bold truncate text-slate-800">{cls.className}</div>
                            <div className="text-[10px] text-slate-500">
                              {cls.submittedCount} submitted
                            </div>
                          </div>
                        </button>
                      )
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Selected Classes Confirmation Summary */}
            {deleteClassAssignments.length > 0 && (
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl text-[11px] space-y-1">
                <div className="font-bold text-slate-700">Selected for deletion:</div>
                {selectedClassIdsToDelete.length > 0 ? (
                  <div className="text-rose-700 font-semibold">
                    {deleteClassAssignments
                      .filter((a) => selectedClassIdsToDelete.includes(a.classId))
                      .map((a) => a.className)
                      .join(', ')}
                  </div>
                ) : (
                  <div className="text-amber-700 font-medium">
                    No classes selected. Select at least one class to delete.
                  </div>
                )}
              </div>
            )}

            {/* Data-Retention / Cascading Explanation */}
            <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-2xl text-xs text-rose-800 space-y-1">
              <div className="flex items-center gap-1.5 font-bold text-rose-900">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>Class-Specific Deletion &amp; Data Retention</span>
              </div>
              <p className="text-[11px] text-rose-700 leading-relaxed pl-5.5">
                Deletion applies only to the selected classes. Student submissions and notifications for unselected classes will remain intact.
              </p>
            </div>
          </div>
        )}

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center justify-end gap-3 px-5 sm:px-7 pb-5 sm:pb-7 pt-3 border-t border-slate-100 shrink-0">
          <button
            type="button"
            onClick={() => {
              if (!isDeletingTask) {
                setTaskToDelete(null)
                setDeleteClassAssignments([])
                setSelectedClassIdsToDelete([])
              }
            }}
            disabled={isDeletingTask}
            className="px-4 py-2.5 text-xs font-semibold text-slate-600 hover:text-slate-800 hover:bg-slate-100 border border-slate-200 rounded-xl transition-colors cursor-pointer disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleConfirmDeleteTask}
            disabled={
              isDeletingTask ||
              isLoadingDeleteClasses ||
              (deleteClassAssignments.length > 0 && selectedClassIdsToDelete.length === 0)
            }
            className="px-5 py-2.5 text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white rounded-xl shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            {isDeletingTask && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>
              {isDeletingTask
                ? 'Deleting...'
                : deleteClassAssignments.length > 0 && selectedClassIdsToDelete.length < deleteClassAssignments.length
                  ? `Delete from ${selectedClassIdsToDelete.length} ${selectedClassIdsToDelete.length === 1 ? 'Class' : 'Classes'}`
                  : 'Delete Task'}
            </span>
          </button>
        </div>
      </Modal>

      {/* Floating Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-4 left-4 right-4 sm:left-auto sm:bottom-6 sm:right-6 sm:max-w-md z-50 animate-in fade-in slide-in-from-bottom-5 duration-200">
          <div
            className={`px-4 py-3 rounded-2xl shadow-xl border flex items-center gap-2.5 text-xs font-semibold ${toastMessage.type === 'success'
                ? 'bg-emerald-950 text-white border-emerald-700 shadow-emerald-950/20'
                : toastMessage.type === 'warning'
                  ? 'bg-rose-950 text-white border-rose-700 shadow-rose-950/20'
                  : 'bg-slate-900 text-white border-slate-700 shadow-slate-950/20'
              }`}
          >
            {toastMessage.type === 'success' && <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />}
            {toastMessage.type === 'warning' && <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />}
            {toastMessage.type === 'info' && <Clock className="w-4 h-4 text-blue-400 shrink-0" />}
            <span>{toastMessage.text}</span>
            <button
              type="button"
              onClick={() => setToastMessage(null)}
              className="ml-2 p-0.5 rounded-lg text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

export default FacultyDashboardPage
