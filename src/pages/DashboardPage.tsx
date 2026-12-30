import React, { useEffect, useState, useMemo, useCallback, useRef } from 'react'
import { useSearchParams, useParams, useNavigate } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import type {
  Student,
  DashboardSummary as DashboardSummaryType,
  Task,
  TaskSubmission,
  CreateTaskInput,
  TaskOverviewStats,
  Subject,
  DepartmentStudent,
} from '../types'
import { taskService, mapRowToTask, mapRowToSubmission, doesTaskMatchClass } from '../services/taskService'
import { subjectService } from '../services/subjectService'
import { departmentClassService } from '../services/departmentClassService'
import { notificationService } from '../services/notificationService'
import { supabase } from '../services/supabase'
import type { AppNotification } from '../types/notifications'
import type { Database } from '../types/database'
import type { RealtimePostgresChangesPayload } from '@supabase/supabase-js'
import { Header } from '../components/Header'
import { DashboardSummary } from '../components/DashboardSummary'
import { StatusLegend } from '../components/StatusLegend'
import { RollNumberGrid } from '../components/RollNumberGrid'
import { ErrorMessage } from '../components/ErrorMessage'
import { CRSidebar } from '../components/CRSidebar'
import { AddTaskModal, type AddTaskDraftValues } from '../components/AddTaskModal'
import {
  createDraftId,
  loadFormBuilderDraft,
  saveFormBuilderDraft,
} from '../utils/formBuilderDraft'
import { CustomDatePicker } from '../components/ui/CustomDatePicker'
import { Modal } from '../components/ui/Modal'
import { OverviewDashboard } from '../components/OverviewDashboard'
import { SubjectDetailView } from '../components/SubjectDetailView'
import { SubjectExcelSheet } from '../components/SubjectExcelSheet'
import { UserProfileView } from '../components/UserProfileView'
import { TaskExcelSheet } from '../components/TaskExcelSheet'
import { FormShareLinkBox } from '../components/FormShareLinkBox'
import { AlreadySubmittedModal } from '../components/AlreadySubmittedModal'
import { ViewEditModeBar } from '../components/ViewEditModeBar'
import {
  formatRollNumber,
  generateRollNumbersList,
  sortStudentsByRollNumberGridOrder,
  sortRollNumbersByGridOrder,
} from '../utils/rollNumber'

import {
  Loader2,
  Calendar,
  ArrowLeft,
  Trash2,
  ClipboardList,
  CheckCircle2,
  BookOpen,
  AlertCircle,
  X,
  Pencil,
  Check,
  FolderKanban,
  AlignLeft,
  Plus,
  UserCheck,
  KeyRound,
  ShieldAlert,
} from 'lucide-react'
import { formatDisplayDate, getCurrentDateFormatted, formatDateDDMMYYYY } from '../utils/date'
import { getSubmitTo } from '../utils/submitTo'

type TaskRow = Database['public']['Tables']['tasks']['Row']
type TaskSubmissionRow = Database['public']['Tables']['task_submissions']['Row']

type DashboardView = 'dashboard' | 'profile' | 'task' | 'subject' | 'general'
type TaskViewMode = 'grid' | 'excel'

export const DashboardPage: React.FC = () => {
  const navigate = useNavigate()
  const { user, profile, refreshProfile } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()
  const { subjectId: routeSubjectId } = useParams<{ subjectId?: string }>()

  // Dismissible Password Prompt State (persisted per session)
  const [isPasswordPromptDismissed, setIsPasswordPromptDismissed] = useState<boolean>(() => {
    if (!user?.id) return false
    try {
      return sessionStorage.getItem(`seer_cr_pwd_dismissed_${user.id}`) === 'true'
    } catch {
      return false
    }
  })

  const handleDismissPasswordPrompt = () => {
    if (user?.id) {
      try {
        sessionStorage.setItem(`seer_cr_pwd_dismissed_${user.id}`, 'true')
      } catch {
        // Ignore sessionStorage errors
      }
    }
    setIsPasswordPromptDismissed(true)
  }

  const urlTaskId = searchParams.get('task')
  const urlMode = searchParams.get('mode') as TaskViewMode | null
  const urlView = searchParams.get('view') as DashboardView | null
  const urlSubjectId = routeSubjectId || searchParams.get('subject')
  const urlSheet = searchParams.get('sheet')

  // Subject Navigation State
  const [selectedSubjectId, setSelectedSubjectId] = useState<string | null>(() => urlSubjectId || null)
  const [activeModalSubjectId, setActiveModalSubjectId] = useState<string | null>(null)
  const [subjectViewMode, setSubjectViewMode] = useState<'dashboard' | 'excel'>(() => {
    return urlSheet === 'excel' ? 'excel' : 'dashboard'
  })
  const [generalViewMode, setGeneralViewMode] = useState<'dashboard' | 'excel'>(() => {
    return urlSheet === 'excel' ? 'excel' : 'dashboard'
  })
  const pushedStepsRef = useRef<number>(0)

  useEffect(() => {
    const onPopState = () => {
      if (pushedStepsRef.current > 0) {
        pushedStepsRef.current -= 1
      }
    }
    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [])

  const pushDashboardParams = useCallback(
    (params: Record<string, string>) => {
      pushedStepsRef.current += 1
      setSearchParams(params)
    },
    [setSearchParams]
  )

  // Navigation State derived from URL for reload persistence across multiple sessions
  const [currentView, setCurrentView] = useState<DashboardView>(() => {
    if (urlView === 'profile') return 'profile'
    if (urlView === 'general') return 'general'
    if (urlTaskId) return 'task'
    if (urlSubjectId) return 'subject'
    return 'dashboard'
  })
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(() => urlTaskId || null)
  const [taskViewMode, setTaskViewMode] = useState<TaskViewMode>(() => (urlMode === 'excel' ? 'excel' : 'grid'))

  // Keep a ref to selectedTaskId so Realtime handlers never re-subscribe when selectedTaskId changes
  const selectedTaskIdRef = useRef<string | null>(selectedTaskId)
  useEffect(() => {
    selectedTaskIdRef.current = selectedTaskId
  }, [selectedTaskId])

  // Class and subject context refs for Realtime matching without resubscription
  const crClassIdRef = useRef<string | null>(null)
  const crClassAliasesRef = useRef<string[]>([])
  const subjectIdsRef = useRef<string[]>([])

  // Tasks & Submissions State (Supabase is the authoritative source of truth)
  const [tasks, setTasks] = useState<Task[]>([])
  const [allSubmissions, setAllSubmissions] = useState<TaskSubmission[]>([])
  const [taskSubmissions, setTaskSubmissions] = useState<TaskSubmission[]>([])
  const [subjects, setSubjects] = useState<Subject[]>([])
  const [classSavedStudents, setClassSavedStudents] = useState<DepartmentStudent[]>([])

  useEffect(() => {
    subjectIdsRef.current = subjects.map((s) => s.id)
  }, [subjects])

  // Submission Date Selector (defaults to today's date, persists during session)
  const [selectedDate, setSelectedDate] = useState<string>(() => getCurrentDateFormatted())

  // Roll Number Grid View/Edit Mode (defaults to 'view' when opening a task)
  const [gridMode, setGridMode] = useState<'view' | 'edit'>('view')

  // Fluent unchecking option when in Edit Mode
  const [uncheckWithoutConfirmation, setUncheckWithoutConfirmation] = useState<boolean>(false)

  // Explicit Opt-In Uncheck Mode (for TaskExcelSheet backwards compatibility)
  const [isUncheckEnabled, setIsUncheckEnabled] = useState<boolean>(false)

  // Floating Toast Notification Message
  const [toastMessage, setToastMessage] = useState<{
    type: 'info' | 'warning' | 'success'
    text: string
  } | null>(null)

  // Auto-dismiss toast after 3.5 seconds
  useEffect(() => {
    if (toastMessage) {
      const timer = setTimeout(() => setToastMessage(null), 3500)
      return () => clearTimeout(timer)
    }
  }, [toastMessage])

  // UI State
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState<boolean>(false)
  // Confirmation modal and optimistic per-roll submission queue refs
  const [confirmUnmarkStudent, setConfirmUnmarkStudent] = useState<Student | null>(null)
  const [isInitialLoading, setIsInitialLoading] = useState<boolean>(true)
  const [isLoadingTaskSubmissions, setIsLoadingTaskSubmissions] = useState<boolean>(false)
  const [taskSubmissionsError, setTaskSubmissionsError] = useState<string | null>(null)
  const [isCreatingTask, setIsCreatingTask] = useState<boolean>(false)
  const [isAddTaskModalOpen, setIsAddTaskModalOpen] = useState<boolean>(false)
  const [resumedTaskDraft, setResumedTaskDraft] = useState<AddTaskDraftValues | null>(null)
  const [updatingStudentId] = useState<string | null>(null)
  const pendingSubmissionOpsRef = useRef<Map<string, Promise<void>>>(new Map())
  const latestSubmissionSeqRef = useRef<Map<string, number>>(new Map())
  const persistedSubmissionRef = useRef<Map<string, TaskSubmission | null>>(new Map())
  const [taskToDelete, setTaskToDelete] = useState<Task | null>(null)
  const [isDeletingTask, setIsDeletingTask] = useState<boolean>(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  // CR Notifications state
  const [crNotifications, setCrNotifications] = useState<AppNotification[]>([])
  const [crUnreadCount, setCrUnreadCount] = useState<number>(0)
  const [isLoadingCrNotifications, setIsLoadingCrNotifications] = useState<boolean>(false)

  const loadCrNotifications = useCallback(async (silent = false) => {
    if (!user?.id) return
    try {
      if (!silent) setIsLoadingCrNotifications(true)
      const res = await notificationService.getCRNotifications(user.id)
      setCrNotifications(res.notifications || [])
      setCrUnreadCount(res.unreadCount || 0)
    } catch (err) {
      console.warn('Failed to load CR notifications:', err)
    } finally {
      if (!silent) setIsLoadingCrNotifications(false)
    }
  }, [user?.id])

  useEffect(() => {
    if (!user?.id) return
    loadCrNotifications()

    let channel: ReturnType<typeof supabase.channel> | null = null

    const subscribeNotifications = () => {
      if (channel || document.visibilityState === 'hidden') return
      channel = supabase
        .channel(`cr-notifications:${user.id}`)
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'notifications',
            filter: `cr_id=eq.${user.id}`,
          },
          () => {
            loadCrNotifications(true)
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
        loadCrNotifications(true)
      }
    }

    subscribeNotifications()
    document.addEventListener('visibilitychange', handleVisibilityChange)

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange)
      unsubscribeNotifications()
    }
  }, [user?.id, loadCrNotifications])

  const handleMarkCrNotificationRead = async (notificationId: string) => {
    if (!user?.id) return
    setCrNotifications((prev) =>
      prev.map((n) => (n.id === notificationId ? { ...n, isRead: true } : n))
    )
    setCrUnreadCount((prev) => Math.max(0, prev - 1))
    try {
      await notificationService.markCRNotificationRead(user.id, notificationId, false)
    } catch {
      loadCrNotifications(true)
    }
  }

  const handleMarkAllCrNotificationsRead = async () => {
    if (!user?.id) return
    setCrNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })))
    setCrUnreadCount(0)
    try {
      await notificationService.markCRNotificationRead(user.id, undefined, true)
    } catch {
      loadCrNotifications(true)
    }
  }

  // Task Details Editing State
  const [isEditingDueDate, setIsEditingDueDate] = useState<boolean>(false)
  const [editDueDateValue, setEditDueDateValue] = useState<string>('')
  const [isSavingDueDate, setIsSavingDueDate] = useState<boolean>(false)
  const [isEditingAssignedTo, setIsEditingAssignedTo] = useState<boolean>(false)
  const [editAssignedToValue, setEditAssignedToValue] = useState<string>('')
  const [isSavingAssignedTo, setIsSavingAssignedTo] = useState<boolean>(false)
  const [isEditingDescription, setIsEditingDescription] = useState<boolean>(false)
  const [editDescriptionValue, setEditDescriptionValue] = useState<string>('')
  const [isSavingDescription, setIsSavingDescription] = useState<boolean>(false)
  const descriptionTextareaRef = useRef<HTMLTextAreaElement>(null)

  // Auto-resize description textarea dynamically as lines are entered
  useEffect(() => {
    if (isEditingDescription && descriptionTextareaRef.current) {
      descriptionTextareaRef.current.style.height = 'auto'
      descriptionTextareaRef.current.style.height = `${Math.max(
        160,
        descriptionTextareaRef.current.scrollHeight
      )}px`
    }
  }, [editDescriptionValue, isEditingDescription])

  // Master Roll Number Range derived from configured class saved student records or CR Profile fallback
  const rollNumbers = useMemo<(number | string)[]>(() => {
    if (classSavedStudents.length > 0) {
      return sortStudentsByRollNumberGridOrder(classSavedStudents).map((s) => s.rollNumber)
    }

    if (profile?.dept_code) {
      const generated = generateRollNumbersList({
        deptCode: profile.dept_code,
        startingRollNo: profile.starting_roll_no ?? '091',
        endingRollNo: profile.ending_roll_no ?? '180',
        leDeptCode: profile.le_dept_code ?? null,
        leStartingRollNo: profile.le_starting_roll_no ?? null,
        leEndingRollNo: profile.le_ending_roll_no ?? null,
      })
      return sortRollNumbersByGridOrder(generated)
    }

    // Fallback for legacy CR profiles without dept_code (only when roll ranges are explicitly configured)
    const list: string[] = []
    if (profile?.starting_roll_no != null && profile?.ending_roll_no != null) {
      const start = Number(profile.starting_roll_no)
      const end = Number(profile.ending_roll_no)
      if (!isNaN(start) && !isNaN(end) && start <= end) {
        for (let r = start; r <= end; r++) {
          list.push(String(r))
        }
      }
    }
    if (profile?.le_starting_roll_no != null && profile?.le_ending_roll_no != null) {
      const leStart = Number(profile.le_starting_roll_no)
      const leEnd = Number(profile.le_ending_roll_no)
      if (!isNaN(leStart) && !isNaN(leEnd) && leStart <= leEnd) {
        for (let le = leStart; le <= leEnd; le++) {
          const leStr = `LE${le}`
          if (!list.includes(leStr)) {
            list.push(leStr)
          }
        }
      }
    }
    return sortRollNumbersByGridOrder(list)
  }, [profile, classSavedStudents])

  const classStrength = rollNumbers.length

  // Currently selected Task object
  const selectedTask = useMemo(() => {
    if (!selectedTaskId) return null
    return tasks.find((t) => t.id === selectedTaskId) || null
  }, [tasks, selectedTaskId])

  // Currently selected Subject object
  const selectedSubject = useMemo(() => {
    if (!selectedSubjectId) return null
    return subjects.find((s) => s.id === selectedSubjectId) || null
  }, [subjects, selectedSubjectId])

  const latestLoadRequestRef = useRef<number>(0)

  // Load all authoritative dashboard data (shared tasks, submissions, saved class students, and subjects)
  const loadDashboardData = useCallback(async () => {
    const requestId = ++latestLoadRequestRef.current
    try {
      setIsInitialLoading(true)
      setErrorMessage(null)

      if (user?.id) {
        if (import.meta.env.DEV) {
          console.log('[CR Dashboard Debug] Loading data for CR User:', {
            userId: user.id,
            email: user.email,
            profileDepartmentId: profile?.department_id,
            profileDepartmentName: profile?.department_name,
            profileClassName: profile?.class_name,
          })
        }

        // 1. Load authoritative subjects for this department
        const loadedSubjects = await subjectService.getSubjects(profile?.department_id || undefined)
        const subjectIds = loadedSubjects.map((s) => s.id)

        // 2. Load saved student records and identify CR's class & aliases
        let crClassId: string | null = profile?.section_id || null
        const crClassAliases: string[] = []
        if (profile?.section_id) crClassAliases.push(profile.section_id)
        if (profile?.class_name) crClassAliases.push(profile.class_name)

        let savedClassStudents: DepartmentStudent[] = []
        if (profile?.department_id && profile?.class_name) {
          try {
            const cls = await departmentClassService.getClassByName(profile.department_id, profile.class_name)
            if (cls) {
              crClassId = cls.id
              crClassAliases.push(cls.id)
              savedClassStudents = await departmentClassService.getStudentsForClass(profile.department_id, cls.id)
            }
          } catch (err) {
            console.warn('[CR Dashboard] Could not load saved class students:', err)
          }
        }

        crClassIdRef.current = crClassId
        crClassAliasesRef.current = crClassAliases
        subjectIdsRef.current = subjectIds

        // 3. Load shared tasks for all CR's subjects + any tasks created by CR user (scoped to CR's class)
        const loadedTasks = await taskService.getTasksForSubjects(subjectIds, user.id, crClassId, crClassAliases)
        const taskIds = loadedTasks.map((t) => t.id)

        // 4. Load all submissions across these shared tasks
        const loadedSubmissions = await taskService.getAllSubmissionsForTasks(taskIds)

        if (requestId !== latestLoadRequestRef.current) return

        if (import.meta.env.DEV) {
          console.log('[CR Dashboard Debug] Loaded subjects count:', loadedSubjects.length)
          console.log('[CR Dashboard Debug] Loaded shared tasks count:', loadedTasks.length)
          console.log('[CR Dashboard Debug] Loaded saved class students count:', savedClassStudents.length)
        }

        setTasks(loadedTasks)
        setAllSubmissions(loadedSubmissions)
        setSubjects(loadedSubjects)
        setClassSavedStudents(savedClassStudents)
      }
    } catch (err: unknown) {
      if (requestId !== latestLoadRequestRef.current) return
      const msg = err instanceof Error ? err.message : 'Failed to load CR Dashboard.'
      console.error('Initialization error:', err)
      setErrorMessage(msg)
    } finally {
      if (requestId === latestLoadRequestRef.current) {
        setIsInitialLoading(false)
      }
    }
  }, [user?.id, user?.email, profile?.department_id, profile?.department_name, profile?.class_name, profile?.section_id])

  // Initial Authoritative Load on Mount / Profile Change
  useEffect(() => {
    loadDashboardData()
    return () => {
      latestLoadRequestRef.current += 1
    }
  }, [loadDashboardData])

  // Synchronize route and query parameter changes with selectedSubjectId
  useEffect(() => {
    const activeSubjectId = routeSubjectId || searchParams.get('subject')
    if (activeSubjectId) {
      setSelectedSubjectId(activeSubjectId)
      if (!urlTaskId && currentView !== 'profile') {
        setCurrentView('subject')
        const sheetParam = searchParams.get('sheet')
        if (sheetParam === 'excel') {
          setSubjectViewMode('excel')
        } else {
          setSubjectViewMode('dashboard')
        }
      }
    }
  }, [routeSubjectId, searchParams, urlTaskId, currentView])

  // Synchronize URL task param once tasks finish loading
  useEffect(() => {
    if (!isInitialLoading) {
      if (urlTaskId) {
        const found = tasks.find((t) => t.id === urlTaskId)
        if (found) {
          setSelectedTaskId(found.id)
          setCurrentView('task')
          if (urlMode === 'excel') setTaskViewMode('excel')
        } else if (tasks.length > 0) {
          // Task not found in active task list: clean up URL and show dashboard overview
          setSelectedTaskId(null)
          if (selectedSubjectId) {
            setCurrentView('subject')
            const params: Record<string, string> = { subject: selectedSubjectId }
            if (subjectViewMode === 'excel') params.sheet = 'excel'
            setSearchParams(params, { replace: true })
          } else if (urlView === 'general') {
            setCurrentView('general')
            const params: Record<string, string> = { view: 'general' }
            if (generalViewMode === 'excel') params.sheet = 'excel'
            setSearchParams(params, { replace: true })
          } else {
            setCurrentView('dashboard')
            setSearchParams({}, { replace: true })
          }
        }
      } else if (urlView === 'profile') {
        setCurrentView('profile')
        setSelectedTaskId(null)
      } else if (urlView === 'general') {
        setCurrentView('general')
        setSelectedTaskId(null)
        setSelectedSubjectId(null)
        if (searchParams.get('sheet') === 'excel') {
          setGeneralViewMode('excel')
        } else {
          setGeneralViewMode('dashboard')
        }
      } else if (urlSubjectId) {
        setSelectedTaskId(null)
        setSelectedSubjectId(urlSubjectId)
        setCurrentView('subject')
        if (searchParams.get('sheet') === 'excel') {
          setSubjectViewMode('excel')
        } else {
          setSubjectViewMode('dashboard')
        }
      } else {
        setSelectedTaskId(null)
        setSelectedSubjectId(null)
        setSubjectViewMode('dashboard')
        setGeneralViewMode('dashboard')
        setCurrentView('dashboard')
      }
    }
  }, [
    isInitialLoading,
    urlTaskId,
    urlMode,
    urlView,
    urlSubjectId,
    tasks,
    selectedSubjectId,
    subjectViewMode,
    generalViewMode,
    setSearchParams,
    searchParams,
  ])

  // When selectedTaskId changes, fetch that task's submissions and reset to View Mode
  useEffect(() => {
    setGridMode('view')
    setUncheckWithoutConfirmation(false)
    setIsEditingDueDate(false)
    setIsEditingAssignedTo(false)
    setIsEditingDescription(false)
    setTaskSubmissionsError(null)
    if (!selectedTaskId) {
      setTaskSubmissions([])
      return
    }

    setTaskSubmissions(allSubmissions.filter((s) => s.taskId === selectedTaskId))

    let isMounted = true
    const fetchSubmissions = async () => {
      try {
        setIsLoadingTaskSubmissions(true)
        setTaskSubmissionsError(null)
        const subs = await taskService.getTaskSubmissions(selectedTaskId)
        if (isMounted) {
          setTaskSubmissions(subs)
          setAllSubmissions((prev) => [
            ...prev.filter((s) => s.taskId !== selectedTaskId),
            ...subs,
          ])
        }
      } catch (err) {
        console.error('Error fetching submissions for task:', err)
        if (isMounted) {
          const msg = err instanceof Error ? err.message : 'Failed to load task submissions.'
          setTaskSubmissionsError(msg)
        }
      } finally {
        if (isMounted) {
          setIsLoadingTaskSubmissions(false)
        }
      }
    }

    fetchSubmissions()
    return () => {
      isMounted = false
    }
  }, [selectedTaskId])

  // Request-based refetch when switching to Excel View so Form responses are always fresh
  useEffect(() => {
    if (!selectedTaskId || taskViewMode !== 'excel') return
    let isMounted = true
    taskService
      .getTaskSubmissions(selectedTaskId)
      .then((subs) => {
        if (isMounted) setTaskSubmissions(subs)
      })
      .catch(() => {})
    return () => {
      isMounted = false
    }
  }, [selectedTaskId, taskViewMode])

  // ==========================================
  // REALTIME MULTI-USER SYNCHRONIZATION
  // ==========================================
  const MAX_REALTIME_IN_IDS = 25
  const channelSeqRef = useRef(0)

  const crTaskIdsSignature = useMemo(() => {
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

  const crSubjectIdsSignature = useMemo(
    () => subjects.map((s) => s.id).sort().slice(0, MAX_REALTIME_IN_IDS).join(','),
    [subjects]
  )

  useEffect(() => {
    if (!user?.id) return

    let isSubscribed = true
    const seenTaskEvents = new Map<string, number>()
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

        // Atomically update allSubmissions
        setAllSubmissions((prev) =>
          prev.filter((s) => {
            if (taskId && rollNum !== undefined) {
              return !(s.taskId === taskId && s.rollNumber === rollNum)
            }
            return s.id !== oldRow.id
          })
        )

        // Atomically update taskSubmissions if viewing this task
        if (taskId && selectedTaskIdRef.current === taskId) {
          setTaskSubmissions((prev) =>
            prev.filter((s) => s.rollNumber !== rollNum && s.id !== oldRow.id)
          )
        }
      } else {
        // INSERT or UPDATE
        const newRow = payload.new as TaskSubmissionRow
        if (!newRow || !newRow.task_id) return
        const mapped = mapRowToSubmission(newRow)

        // Atomically update allSubmissions with stale data protection
        setAllSubmissions((prev) => {
          const existing = prev.find(
            (s) => s.taskId === mapped.taskId && s.rollNumber === mapped.rollNumber
          )
          if (
            existing &&
            existing.updatedAt &&
            mapped.updatedAt &&
            new Date(existing.updatedAt).getTime() > new Date(mapped.updatedAt).getTime()
          ) {
            return prev // Discard stale packet
          }
          const filtered = prev.filter(
            (s) => !(s.taskId === mapped.taskId && s.rollNumber === mapped.rollNumber)
          )
          return [...filtered, mapped]
        })

        // Atomically update taskSubmissions if viewing this task
        if (selectedTaskIdRef.current === mapped.taskId) {
          setTaskSubmissions((prev) => {
            const existing = prev.find((s) => s.rollNumber === mapped.rollNumber)
            if (
              existing &&
              existing.updatedAt &&
              mapped.updatedAt &&
              new Date(existing.updatedAt).getTime() > new Date(mapped.updatedAt).getTime()
            ) {
              return prev
            }
            const filtered = prev.filter((s) => s.rollNumber !== mapped.rollNumber)
            return [...filtered, mapped]
          })
        }
      }
    }

    const handleTaskChange = (payload: RealtimePostgresChangesPayload<TaskRow>) => {
      if (!isSubscribed) return
      const rowId = ((payload.new as TaskRow | undefined)?.id ?? (payload.old as TaskRow | undefined)?.id)
      if (rowId) {
        const dedupeKey = `${payload.eventType}:${rowId}:${payload.commit_timestamp ?? ''}`
        const now = Date.now()
        const prevTs = seenTaskEvents.get(dedupeKey)
        if (prevTs && now - prevTs < 2000) return
        seenTaskEvents.set(dedupeKey, now)
        if (seenTaskEvents.size > 100) {
          const oldestKey = seenTaskEvents.keys().next().value
          if (oldestKey) seenTaskEvents.delete(oldestKey)
        }
      }

      if (payload.eventType === 'INSERT') {
        const newTask = mapRowToTask(payload.new as TaskRow)
        const matchesCurrentClass =
          newTask.crId === user.id ||
          (doesTaskMatchClass(newTask, crClassIdRef.current, crClassAliasesRef.current) &&
            (!newTask.subjectId || subjectIdsRef.current.includes(newTask.subjectId)))
        if (matchesCurrentClass) {
          setTasks((prev) => {
            if (prev.some((t) => t.id === newTask.id)) return prev
            return [newTask, ...prev]
          })
        }
      } else if (payload.eventType === 'UPDATE') {
        const updated = mapRowToTask(payload.new as TaskRow)
        const matchesCurrentClass =
          updated.crId === user.id ||
          (doesTaskMatchClass(updated, crClassIdRef.current, crClassAliasesRef.current) &&
            (!updated.subjectId || subjectIdsRef.current.includes(updated.subjectId)))
        if (matchesCurrentClass) {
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
        setAllSubmissions((prev) => prev.filter((s) => s.taskId !== deleted.id))
        if (selectedTaskIdRef.current === deleted.id) {
          setSelectedTaskId(null)
          setCurrentView('dashboard')
          setSearchParams({}, { replace: true })
          setToastMessage({
            type: 'info',
            text: 'The task you were viewing was removed by another session.',
          })
        }
      }
    }

    const subscribeChannel = () => {
      if (channel || document.visibilityState === 'hidden') return
      channelSeqRef.current += 1
      const nextChannel = supabase.channel(`cr-dashboard-realtime-${user.id}-${channelSeqRef.current}`)

      if (crTaskIdsSignature) {
        nextChannel.on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'task_submissions',
            filter: `task_id=in.(${crTaskIdsSignature})`,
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
          filter: `cr_id=eq.${user.id}`,
        },
        handleTaskChange
      )

      if (crSubjectIdsSignature) {
        nextChannel.on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'tasks',
            filter: `subject_id=in.(${crSubjectIdsSignature})`,
          },
          handleTaskChange
        )
      }

      nextChannel.on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'cr_profiles',
          filter: `id=eq.${user.id}`,
        },
        () => {
          if (!isSubscribed) return
          refreshProfile()
        }
      )

      nextChannel.subscribe((status, error) => {
        if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          console.error('Dashboard realtime subscription failed:', status, error)
        } else if (status === 'SUBSCRIBED') {
          console.info('Dashboard realtime subscription connected.')
        }
      })

      channel = nextChannel
    }

    const unsubscribeChannel = () => {
      if (!channel) return
      supabase.removeChannel(channel)
      channel = null
    }

    // Network online/visibility catch-up handler to reconcile authoritative state on reconnect
    const handleOnline = async () => {
      try {
        if (user?.id) {
          const subjectIds = subjectIdsRef.current
          let crClassId: string | null = profile?.section_id || null
          if (profile?.department_id && profile?.class_name) {
            try {
              const cls = await departmentClassService.getClassByName(profile.department_id, profile.class_name)
              if (cls) crClassId = cls.id
            } catch {
              // ignore
            }
          }
          const freshTasks = await taskService.getTasksForSubjects(
            subjectIds,
            user.id,
            crClassId,
            crClassAliasesRef.current
          )
          const taskIds = freshTasks.map((t) => t.id)
          const freshAllSubs = await taskService.getAllSubmissionsForTasks(taskIds)
          if (isSubscribed) {
            setTasks(freshTasks)
            setAllSubmissions(freshAllSubs)
            if (selectedTaskIdRef.current) {
              const freshTaskSubs = await taskService.getTaskSubmissions(
                selectedTaskIdRef.current
              )
              if (isSubscribed) {
                setTaskSubmissions(freshTaskSubs)
              }
            }
          }
        }
      } catch (err) {
        console.warn('Network catch-up reconciliation warning:', err)
      }
    }

    const handleOffline = () => {
    }

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        unsubscribeChannel()
      } else {
        subscribeChannel()
        handleOnline()
      }
    }

    subscribeChannel()
    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)
    document.addEventListener('visibilitychange', handleVisibilityChange)

    return () => {
      isSubscribed = false
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
      document.removeEventListener('visibilitychange', handleVisibilityChange)
      unsubscribeChannel()
    }
  }, [user?.id, crTaskIdsSignature, crSubjectIdsSignature, refreshProfile, setSearchParams])

  // Overview statistics computed dynamically across all tasks within configured class range
  const taskStats = useMemo<TaskOverviewStats[]>(() => {
    const totalStudents = classStrength
    const rollSet = new Set(rollNumbers.map((r) => r.toString().toUpperCase()))
    return tasks.map((task) => {
      const taskSubs = allSubmissions.filter(
        (s) =>
          s.taskId === task.id &&
          s.submitted &&
          s.status === 'completed' &&
          rollSet.has(s.rollNumber.toString().toUpperCase())
      )
      const uniqueSubmittedRolls = new Set(
        taskSubs.map((s) => s.rollNumber.toString().toUpperCase())
      )
      const submittedCount = uniqueSubmittedRolls.size
      const notSubmittedCount = Math.max(0, totalStudents - submittedCount)
      const completionPercentage =
        totalStudents > 0 ? (submittedCount / totalStudents) * 100 : 0

      let latestSubmissionDate: string | null = null
      taskSubs.forEach((s) => {
        if (s.submissionDate) {
          if (!latestSubmissionDate || s.submissionDate > latestSubmissionDate) {
            latestSubmissionDate = s.submissionDate
          }
        }
      })

      return {
        task,
        totalStudents,
        submittedCount,
        notSubmittedCount,
        completionPercentage,
        latestSubmissionDate,
      }
    })
  }, [tasks, allSubmissions, classStrength, rollNumbers])

  // Quick lookup map for task statistics
  const taskStatsMap = useMemo(() => {
    const map = new Map<string, TaskOverviewStats>()
    taskStats.forEach((stat) => map.set(stat.task.id, stat))
    return map
  }, [taskStats])

  // Computed students array for the currently selected task using dynamic roll numbers
  const currentTaskStudents = useMemo<Student[]>(() => {
    if (!selectedTask) return []

    const submissionsMap = new Map<string, TaskSubmission>()
    taskSubmissions.forEach((sub) => {
      submissionsMap.set(sub.rollNumber.toString().toUpperCase(), sub)
    })

    const studentsByRoll = new Map<string, DepartmentStudent>()
    classSavedStudents.forEach((std) => {
      studentsByRoll.set(std.rollNumber.toString().toUpperCase(), std)
    })

    const mapped = rollNumbers.map((roll) => {
      const rollStr = roll.toString()
      const sub = submissionsMap.get(rollStr.toUpperCase())
      const isSubmitted = !!(sub && sub.submitted && sub.status === 'completed')
      const studentMeta = studentsByRoll.get(rollStr.toUpperCase())

      return {
        id: sub?.id || studentMeta?.id || `student-roll-${roll}`,
        classId: studentMeta?.classId || null,
        rollNumber: roll,
        entryType: studentMeta?.entryType,
        name: studentMeta?.name,
        contact: studentMeta?.contact,
        submitted: isSubmitted,
        submissionDate: isSubmitted ? sub?.submissionDate ?? null : null,
        responseText: isSubmitted ? sub?.responseText ?? null : null,
        formAnswers: isSubmitted ? sub?.formAnswers ?? null : null,
        formEvaluation: isSubmitted ? sub?.formEvaluation ?? null : null,
        respondedAt: isSubmitted ? sub?.respondedAt ?? null : null,
        createdAt: sub?.createdAt || '',
        updatedAt: sub?.updatedAt || '',
      }
    })

    return sortStudentsByRollNumberGridOrder(mapped)
  }, [selectedTask, rollNumbers, taskSubmissions, classSavedStudents])

  // Summary calculation for the currently selected task
  const currentTaskSummary: DashboardSummaryType = useMemo(() => {
    const totalStudents = currentTaskStudents.length
    const submittedCount = currentTaskStudents.filter((s) => s.submitted).length
    const notSubmittedCount = totalStudents - submittedCount

    return {
      totalStudents,
      submittedCount,
      notSubmittedCount,
    }
  }, [currentTaskStudents])

  // Handle editing and updating the task due date
  const handleSaveDueDate = async () => {
    if (!selectedTask) return
    try {
      setIsSavingDueDate(true)
      const updated = await taskService.updateTask(selectedTask.id, {
        dueDate: editDueDateValue.trim() || null,
      })
      setTasks((prev) => prev.map((t) => (t.id === updated.id ? updated : t)))
      setIsEditingDueDate(false)
      setToastMessage({
        type: 'success',
        text: 'Task due date updated successfully.',
      })
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to update due date.'
      setErrorMessage(msg)
    } finally {
      setIsSavingDueDate(false)
    }
  }

  // Handle editing and updating the task submit to
  const handleSaveAssignedTo = async () => {
    if (!selectedTask) return
    try {
      setIsSavingAssignedTo(true)
      const assignedToToSave = editAssignedToValue.trim() ? editAssignedToValue.trim() : null
      const updated = await taskService.updateTask(selectedTask.id, {
        assignedTo: assignedToToSave,
      })
      setTasks((prev) => prev.map((t) => (t.id === updated.id ? { ...t, ...updated } : t)))
      setIsEditingAssignedTo(false)
      setToastMessage({
        type: 'success',
        text: assignedToToSave && assignedToToSave !== 'Class CR'
          ? `Submit to updated to ${assignedToToSave}.`
          : 'Submit to set to Class CR.',
      })
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to update Submit to.'
      setErrorMessage(msg)
    } finally {
      setIsSavingAssignedTo(false)
    }
  }

  // Handle editing and updating the task description
  const handleSaveDescription = async () => {
    if (!selectedTask) return
    try {
      setIsSavingDescription(true)
      const descToSave = editDescriptionValue.trim() ? editDescriptionValue : null
      const updated = await taskService.updateTask(selectedTask.id, {
        description: descToSave,
      })
      setTasks((prev) => prev.map((t) => (t.id === updated.id ? { ...t, ...updated } : t)))
      setIsEditingDescription(false)
      setToastMessage({
        type: 'success',
        text: 'Task description updated successfully.',
      })
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to update description.'
      setErrorMessage(msg)
    } finally {
      setIsSavingDescription(false)
    }
  }

  // Handle opening Add Task modal with optional preset subject
  const handleOpenAddTask = (defaultSubjectId?: string | null) => {
    setResumedTaskDraft(null)
    if (defaultSubjectId === 'general' || (defaultSubjectId === undefined && currentView === 'general')) {
      setActiveModalSubjectId('general')
    } else {
      setActiveModalSubjectId(defaultSubjectId || selectedSubjectId || null)
    }
    setIsAddTaskModalOpen(true)
  }

  // Resume AddTaskModal when returning from full-page Form Builder
  useEffect(() => {
    const draft = loadFormBuilderDraft()
    if (draft?.role === 'cr' && draft.reopenModalOnReturn) {
      setResumedTaskDraft({
        name: draft.name,
        description: draft.description,
        dueDate: draft.dueDate,
        assignedTo: draft.assignedTo,
        subjectId: draft.subjectId,
        isGeneral: draft.isGeneral,
      })
      setActiveModalSubjectId(draft.isGeneral ? 'general' : draft.subjectId || null)
      setIsAddTaskModalOpen(true)
      saveFormBuilderDraft({ ...draft, reopenModalOnReturn: false })
    }

    try {
      const rawSuccess = sessionStorage.getItem('seer_form_builder_success')
      if (rawSuccess) {
        const parsed = JSON.parse(rawSuccess) as { role?: string; message?: string }
        if (parsed.role === 'cr' && parsed.message) {
          setToastMessage({ type: 'success', text: parsed.message })
          sessionStorage.removeItem('seer_form_builder_success')
        }
      }
    } catch {
      // ignore
    }
  }, [])

  const handleSwitchToFormBuilder = async (draftValues: AddTaskDraftValues) => {
    if (!user?.id) return
    const isGeneral = Boolean(draftValues.isGeneral)
    const targetSubjectId = isGeneral ? '' : draftValues.subjectId || ''
    const matchedSubject = subjects.find((s) => s.id === targetSubjectId)

    let taskClassId: string | null = profile?.section_id || null
    const targetClassAliases: string[] = []
    if (profile?.section_id) targetClassAliases.push(profile.section_id)
    if (profile?.class_name) targetClassAliases.push(profile.class_name)

    if (profile?.department_id && profile?.class_name) {
      try {
        const cls = await departmentClassService.getClassByName(profile.department_id, profile.class_name)
        if (cls) {
          taskClassId = cls.id
          targetClassAliases.push(cls.id)
        }
      } catch {
        // ignore
      }
    }

    const existingDraft = loadFormBuilderDraft()
    saveFormBuilderDraft({
      id: existingDraft?.role === 'cr' ? existingDraft.id : createDraftId(),
      role: 'cr',
      returnPath: `${window.location.pathname}${window.location.search}`,
      name: draftValues.name,
      description: draftValues.description,
      dueDate: draftValues.dueDate,
      assignedTo: draftValues.assignedTo,
      subjectId: targetSubjectId,
      subjectLabel: matchedSubject
        ? `${matchedSubject.name}${matchedSubject.code ? ` (${matchedSubject.code})` : ''}`
        : undefined,
      isGeneral,
      classId: taskClassId,
      classIds: Array.from(new Set(targetClassAliases.filter(Boolean))),
      classTargets: profile?.class_name
        ? [{ id: taskClassId || profile.class_name, name: profile.class_name }]
        : undefined,
      userId: user.id,
      formInstructions: existingDraft?.role === 'cr' ? existingDraft.formInstructions : '',
      formQuestions: existingDraft?.role === 'cr' ? existingDraft.formQuestions : [],
      reopenModalOnReturn: false,
      updatedAt: Date.now(),
    })

    setIsAddTaskModalOpen(false)
    navigate('/form-builder')
  }

  // Handle creating a new task
  const handleCreateTask = async (input: CreateTaskInput) => {
    if (!user?.id) {
      throw new Error('You must be logged in as a CR to create a task.')
    }

    try {
      setIsCreatingTask(true)
      const isGeneral =
        activeModalSubjectId === 'general' ||
        (currentView === 'general' && !activeModalSubjectId && !input.subjectId)
      const targetSubjectId = isGeneral
        ? null
        : (input.subjectId !== undefined
            ? (input.subjectId || null)
            : (activeModalSubjectId || selectedSubjectId || null))

      let taskClassId: string | null = profile?.section_id || null
      const targetClassAliases: string[] = []
      if (profile?.section_id) targetClassAliases.push(profile.section_id)
      if (profile?.class_name) targetClassAliases.push(profile.class_name)

      if (profile?.department_id && profile?.class_name) {
        try {
          const cls = await departmentClassService.getClassByName(profile.department_id, profile.class_name)
          if (cls) {
            taskClassId = cls.id
            targetClassAliases.push(cls.id)
          }
        } catch {
          // ignore
        }
      }

      const taskInput: CreateTaskInput = {
        ...input,
        subjectId: targetSubjectId,
        classId: taskClassId,
        classIds: Array.from(new Set(targetClassAliases.filter(Boolean))),
      }
      const newTask = await taskService.createTask(taskInput, user.id)

      // Add to tasks immediately
      setTasks((prev) => [newTask, ...prev])

      // Automatically switch to the newly created task's grid view with subject context
      setSelectedTaskId(newTask.id)
      setCurrentView('task')
      const params: Record<string, string> = { task: newTask.id }
      if (newTask.subjectId) {
        params.subject = newTask.subjectId
      } else {
        setSelectedSubjectId(null)
      }
      setSearchParams(params, { replace: true })
      setIsAddTaskModalOpen(false)
      setActiveModalSubjectId(null)
      setToastMessage({
        type: 'success',
        text: `Task "${newTask.name}" created successfully.`,
      })
    } finally {
      setIsCreatingTask(false)
    }
  }

  // Handle deleting a task - opens confirmation pop-up
  const handleDeleteTask = (task: Task) => {
    setTaskToDelete(task)
  }

  // Handle confirming task deletion from modal
  const handleConfirmDeleteTask = async () => {
    if (!taskToDelete || isDeletingTask) return

    try {
      setIsDeletingTask(true)
      await taskService.deleteTask(taskToDelete.id)

      const deletedId = taskToDelete.id
      const deletedName = taskToDelete.name

      setTasks((prev) => prev.filter((t) => t.id !== deletedId))
      setAllSubmissions((prev) => prev.filter((s) => s.taskId !== deletedId))

      if (selectedTaskId === deletedId) {
        setSelectedTaskId(null)
        if (selectedSubjectId) {
          setCurrentView('subject')
          setSearchParams({ subject: selectedSubjectId }, { replace: true })
        } else if (currentView === 'general') {
          setCurrentView('general')
          setSearchParams({ view: 'general' }, { replace: true })
        } else {
          setCurrentView('dashboard')
          setSearchParams({}, { replace: true })
        }
      }

      setTaskToDelete(null)
      setToastMessage({
        type: 'success',
        text: `Task "${deletedName}" was deleted successfully.`,
      })
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to delete task.'
      setErrorMessage(msg)
    } finally {
      setIsDeletingTask(false)
    }
  }

  const applySubmissionState = useCallback(
    (taskId: string, rollNumber: number | string, submission: TaskSubmission | null) => {
      const rollKey = rollNumber.toString().toUpperCase()

      if (selectedTaskIdRef.current === taskId) {
        setTaskSubmissions((prev) => {
          const filtered = prev.filter(
            (s) => s.rollNumber.toString().toUpperCase() !== rollKey
          )
          if (submission) {
            filtered.push(submission)
          }
          return filtered
        })
      }

      setAllSubmissions((prev) => {
        const filtered = prev.filter(
          (s) =>
            !(
              s.taskId === taskId &&
              s.rollNumber.toString().toUpperCase() === rollKey
            )
        )
        if (submission) {
          filtered.push(submission)
        }
        return filtered
      })
    },
    []
  )

  const enqueueOptimisticToggle = useCallback(
    (taskId: string, student: Student, markSubmitted: boolean, targetDate: string) => {
      const rollKey = student.rollNumber.toString().toUpperCase()
      const opKey = `${taskId}:${rollKey}`

      if (!persistedSubmissionRef.current.has(opKey)) {
        const existing =
          taskSubmissions.find(
            (s) =>
              s.taskId === taskId &&
              s.rollNumber.toString().toUpperCase() === rollKey
          ) ||
          allSubmissions.find(
            (s) =>
              s.taskId === taskId &&
              s.rollNumber.toString().toUpperCase() === rollKey
          ) ||
          null
        persistedSubmissionRef.current.set(opKey, existing)
      }

      const seq = (latestSubmissionSeqRef.current.get(opKey) ?? 0) + 1
      latestSubmissionSeqRef.current.set(opKey, seq)

      const nowIso = new Date().toISOString()
      const optimisticSubmission: TaskSubmission | null = markSubmitted
        ? {
            id: `temp-${Date.now()}-${rollKey}`,
            taskId,
            rollNumber: student.rollNumber,
            status: 'completed',
            submitted: true,
            submissionDate: targetDate,
            createdAt: nowIso,
            updatedAt: nowIso,
          }
        : null

      setErrorMessage(null)
      applySubmissionState(taskId, student.rollNumber, optimisticSubmission)

      const previousOp = pendingSubmissionOpsRef.current.get(opKey) ?? Promise.resolve()
      const nextOp = previousOp
        .catch(() => {})
        .then(async () => {
          try {
            if (markSubmitted) {
              const result = await taskService.recordSubmission(
                taskId,
                student.rollNumber,
                targetDate
              )
              const committedSubmission: TaskSubmission = {
                id: optimisticSubmission?.id || `sub-${Date.now()}-${rollKey}`,
                taskId,
                rollNumber: student.rollNumber,
                status: 'completed',
                submitted: true,
                submissionDate: result.submissionDate || targetDate,
                createdAt: nowIso,
                updatedAt: nowIso,
              }
              persistedSubmissionRef.current.set(opKey, committedSubmission)

              if (
                latestSubmissionSeqRef.current.get(opKey) === seq &&
                result.alreadySubmitted &&
                result.submissionDate !== targetDate
              ) {
                applySubmissionState(taskId, student.rollNumber, committedSubmission)
              }
            } else {
              await taskService.unmarkSubmission(taskId, student.rollNumber)
              persistedSubmissionRef.current.set(opKey, null)
            }
          } catch (err: unknown) {
            const fallbackMsg = markSubmitted
              ? 'Failed to record submission.'
              : 'Failed to unmark submission.'
            const msg = err instanceof Error ? err.message : fallbackMsg
            console.error(
              markSubmitted ? 'Submission recording error:' : 'Submission unmark error:',
              err
            )
            setErrorMessage(`Roll #${student.rollNumber}: ${msg}`)
            setToastMessage({
              type: 'warning',
              text: `Roll #${student.rollNumber}: ${msg} Reverted.`,
            })

            if (latestSubmissionSeqRef.current.get(opKey) === seq) {
              const rollbackState = persistedSubmissionRef.current.get(opKey) ?? null
              applySubmissionState(taskId, student.rollNumber, rollbackState)
            }
          } finally {
            if (latestSubmissionSeqRef.current.get(opKey) === seq) {
              pendingSubmissionOpsRef.current.delete(opKey)
              persistedSubmissionRef.current.delete(opKey)
            }
          }
        })

      pendingSubmissionOpsRef.current.set(opKey, nextOp)
    },
    [allSubmissions, applySubmissionState, taskSubmissions]
  )

  // Handle clicking a roll number to record or unmark submission for the selected task
  const handleToggleStudent = async (student: Student) => {
    if (!selectedTask) return

    // View Mode: Cannot check or uncheck any roll number
    if (gridMode === 'view') {
      return
    }

    // Edit Mode:
    // Case 1: Student is already submitted -> uncheck flow
    if (student.submitted) {
      if (uncheckWithoutConfirmation) {
        // Fluent unchecking: immediately uncheck without confirmation modal
        enqueueOptimisticToggle(selectedTask.id, student, false, selectedDate)
      } else {
        // Confirmation required: show modal asking "Are you sure you want to uncheck this?"
        setConfirmUnmarkStudent(student)
      }
      return
    }

    // Case 2: Student is white/not submitted -> immediately mark submitted optimistically
    enqueueOptimisticToggle(selectedTask.id, student, true, selectedDate)
  }

  // Handle confirming unmarking of an already submitted student (when confirmation modal is confirmed)
  const handleConfirmUnmark = async (student: Student) => {
    if (!selectedTask) return

    setConfirmUnmarkStudent(null)
    enqueueOptimisticToggle(selectedTask.id, student, false, selectedDate)
  }

  // Navigation handlers synchronized with URL
  const handleNavigateToDashboard = () => {
    setSelectedTaskId(null)
    setSelectedSubjectId(null)
    setSubjectViewMode('dashboard')
    setGeneralViewMode('dashboard')
    setCurrentView('dashboard')
    if (pushedStepsRef.current > 0 && !routeSubjectId) {
      const steps = pushedStepsRef.current
      pushedStepsRef.current = 0
      navigate(-steps)
    } else if (routeSubjectId) {
      pushedStepsRef.current = 0
      navigate('/cr-dashboard', { replace: true })
    } else {
      setSearchParams({}, { replace: true })
    }
  }

  const handleSelectSubject = (
    subjectId: string | null,
    mode: 'dashboard' | 'excel' = 'dashboard'
  ) => {
    setSelectedTaskId(null)
    setSelectedSubjectId(subjectId)
    setSubjectViewMode(mode)
    if (subjectId) {
      setCurrentView('subject')
      const params: Record<string, string> = { subject: subjectId }
      if (mode === 'excel') {
        params.sheet = 'excel'
      }
      pushDashboardParams(params)
    } else {
      handleNavigateToDashboard()
    }
  }

  const handleSelectGeneral = (mode: 'dashboard' | 'excel' = 'dashboard') => {
    setSelectedTaskId(null)
    setSelectedSubjectId(null)
    setGeneralViewMode(mode)
    setCurrentView('general')
    const params: Record<string, string> = { view: 'general' }
    if (mode === 'excel') {
      params.sheet = 'excel'
    }
    pushDashboardParams(params)
  }

  const handleViewSubjectExcelSheet = () => {
    setSubjectViewMode('excel')
    const params: Record<string, string> = {}
    if (selectedSubjectId) {
      params.subject = selectedSubjectId
    }
    params.sheet = 'excel'
    pushDashboardParams(params)
  }

  const handleBackToSubjectDashboard = () => {
    if (pushedStepsRef.current > 0) {
      navigate(-1)
      return
    }
    setSubjectViewMode('dashboard')
    if (selectedSubjectId) {
      setSearchParams({ subject: selectedSubjectId }, { replace: true })
    } else {
      handleNavigateToDashboard()
    }
  }

  const handleBackFromGeneralExcel = () => {
    if (pushedStepsRef.current > 0) {
      navigate(-1)
      return
    }
    setGeneralViewMode('dashboard')
    setCurrentView('general')
    setSearchParams({ view: 'general' }, { replace: true })
  }

  // Handle editing/setting/clearing a submission date directly from the Subject Excel Sheet
  const handleUpdateSubjectCellDate = async (
    taskId: string,
    rollNumber: number | string,
    newDate: string | null
  ) => {
    try {
      setErrorMessage(null)
      const result = await taskService.updateSubmissionDate(taskId, rollNumber, newDate)

      // Atomically update allSubmissions so overview, tasks, and spreadsheet stay strictly synchronized
      setAllSubmissions((prev) => {
        const filtered = prev.filter(
          (s) => !(s.taskId === taskId && s.rollNumber.toString() === rollNumber.toString())
        )
        if (result.submitted && result.submissionDate) {
          filtered.push({
            id: `sub-${Date.now()}-${taskId}-${rollNumber}`,
            taskId,
            rollNumber,
            status: 'completed',
            submitted: true,
            submissionDate: result.submissionDate,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          })
        }
        return filtered
      })

      // Atomically update taskSubmissions if currently loaded for this task
      if (selectedTaskIdRef.current === taskId) {
        setTaskSubmissions((prev) => {
          const filtered = prev.filter(
            (s) => s.rollNumber.toString() !== rollNumber.toString()
          )
          if (result.submitted && result.submissionDate) {
            filtered.push({
              id: `sub-${Date.now()}-${taskId}-${rollNumber}`,
              taskId,
              rollNumber,
              status: 'completed',
              submitted: true,
              submissionDate: result.submissionDate,
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
            })
          }
          return filtered
        })
      }

      const formattedDisplay = result.submissionDate
        ? formatDateDDMMYYYY(result.submissionDate)
        : null

      setToastMessage({
        type: 'success',
        text: formattedDisplay
          ? `Roll #${rollNumber}: Recorded submission date ${formattedDisplay}.`
          : `Roll #${rollNumber}: Submission removed.`,
      })
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to update submission date.'
      console.error('Error updating submission date:', err)
      setErrorMessage(msg)
      throw err
    }
  }

  const handleSelectTask = (taskId: string | null, mode: TaskViewMode = 'grid') => {
    if (taskId) {
      const taskObj = tasks.find((t) => t.id === taskId)
      if (taskObj?.subjectId) {
        setSelectedSubjectId(taskObj.subjectId)
      } else {
        setSelectedSubjectId(null)
      }

      setSelectedTaskId(taskId)
      setTaskViewMode(mode)
      setGridMode('view')
      setUncheckWithoutConfirmation(false)
      setCurrentView('task')
      const params: Record<string, string> = { task: taskId, mode }
      if (taskObj?.subjectId) {
        params.subject = taskObj.subjectId
      }
      pushDashboardParams(params)
    } else {
      if (pushedStepsRef.current > 0) {
        navigate(-1)
        return
      }
      setSelectedTaskId(null)
      if (selectedSubjectId) {
        setCurrentView('subject')
        const params: Record<string, string> = { subject: selectedSubjectId }
        if (subjectViewMode === 'excel') params.sheet = 'excel'
        setSearchParams(params, { replace: true })
      } else if (currentView === 'general') {
        setCurrentView('general')
        const params: Record<string, string> = { view: 'general' }
        if (generalViewMode === 'excel') params.sheet = 'excel'
        setSearchParams(params, { replace: true })
      } else {
        setCurrentView('dashboard')
        setSearchParams({}, { replace: true })
      }
    }
  }

  const handleOpenProfile = () => {
    setSelectedTaskId(null)
    setCurrentView('profile')
    pushDashboardParams({ view: 'profile' })
  }

  return (
    <div className="h-screen h-[100dvh] w-screen overflow-hidden bg-slate-50 text-slate-800 flex font-sans select-none">
      {/* 1. Left Full-Height Structural Navigation Sidebar (Flush with top, left, bottom) */}
      <CRSidebar
        tasks={tasks}
        subjects={subjects}
        selectedTaskId={selectedTaskId}
        selectedSubjectId={selectedSubjectId}
        isGeneralSelected={currentView === 'general'}
        onSelectGeneral={handleSelectGeneral}
        onSelectTask={handleSelectTask}
        onSelectSubject={handleSelectSubject}
        onOpenAddTask={handleOpenAddTask}
        onDeleteTask={handleDeleteTask}
        taskStatsMap={taskStatsMap}
        isMobileOpen={isMobileSidebarOpen}
        onCloseMobile={() => setIsMobileSidebarOpen(false)}
        onOpenProfile={handleOpenProfile}
      />

      {/* 2. Main Content Column: occupies remaining width, scrolls vertically */}
      <div className="flex-1 min-w-0 h-screen h-[100dvh] flex flex-col overflow-y-auto overflow-x-clip bg-slate-50">
        <Header
          onToggleMobileSidebar={() => setIsMobileSidebarOpen((prev) => !prev)}
          onOpenProfile={handleOpenProfile}
          notifications={crNotifications}
          unreadCount={crUnreadCount}
          isLoadingNotifications={isLoadingCrNotifications}
          onMarkNotificationRead={handleMarkCrNotificationRead}
          onMarkAllNotificationsRead={handleMarkAllCrNotificationsRead}
          onSelectNotification={async (notif) => {
            if (!notif.taskId) return
            const existing = tasks.find((t) => t.id === notif.taskId)
            if (existing) {
              handleSelectTask(notif.taskId, 'grid')
              return
            }
            try {
              const fetched = await taskService.getTaskById(notif.taskId)
              if (!fetched) {
                setToastMessage({ type: 'warning', text: 'This task is no longer available.' })
                return
              }
              setTasks((prev) => (prev.some((t) => t.id === fetched.id) ? prev : [fetched, ...prev]))
              setSelectedSubjectId(fetched.subjectId || null)
              setSelectedTaskId(fetched.id)
              setTaskViewMode('grid')
              setGridMode('view')
              setUncheckWithoutConfirmation(false)
              setCurrentView('task')
              const params: Record<string, string> = { task: fetched.id, mode: 'grid' }
              if (fetched.subjectId) params.subject = fetched.subjectId
              setSearchParams(params, { replace: true })
            } catch {
              setToastMessage({ type: 'warning', text: 'Unable to open the selected task.' })
            }
          }}
          onRefreshNotifications={() => loadCrNotifications(true)}
        />

        <main className="flex-1 w-full px-4 sm:px-6 lg:px-8 py-6 space-y-6">
          {/* Dismissible First-Login Password Change Prompt */}
          {profile?.must_change_password && !isPasswordPromptDismissed && (
            <div className="bg-gradient-to-r from-amber-50 to-orange-50 border border-amber-200/90 rounded-2xl p-4 sm:p-5 shadow-xs relative flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 animate-in fade-in duration-200">
              <div className="flex items-start gap-3.5 flex-1 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center shrink-0 shadow-2xs">
                  <ShieldAlert className="w-5 h-5 text-amber-700" />
                </div>
                <div className="space-y-1 min-w-0 flex-1">
                  <h3 className="text-sm font-bold text-amber-950 flex items-center gap-2">
                    <span>Set Your Personal Password</span>
                    <span className="text-[10px] uppercase font-bold tracking-wider bg-amber-200/80 text-amber-900 px-2 py-0.5 rounded-full">
                      Recommended
                    </span>
                  </h3>
                  <p className="text-xs text-amber-800/90 leading-relaxed">
                    You are signed in with an admin-assigned temporary password. For your account security, please update it to a secure personal password.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2.5 shrink-0 w-full sm:w-auto justify-end pt-2 sm:pt-0 border-t sm:border-t-0 border-amber-200/60">
                <button
                  type="button"
                  onClick={handleDismissPasswordPrompt}
                  className="px-3.5 py-2 text-xs font-semibold text-amber-800 hover:text-amber-950 hover:bg-amber-100/70 rounded-xl transition-all cursor-pointer"
                >
                  Maybe later
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/change-password')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white text-xs font-bold rounded-xl shadow-xs transition-all cursor-pointer"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  <span>Change password</span>
                </button>
                <button
                  type="button"
                  onClick={handleDismissPasswordPrompt}
                  className="p-1.5 text-amber-700 hover:text-amber-900 hover:bg-amber-100/80 rounded-lg transition-colors cursor-pointer"
                  title="Close prompt"
                  aria-label="Close prompt"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {errorMessage && (
            <ErrorMessage
              message={errorMessage}
              onRetry={loadDashboardData}
              onDismiss={() => setErrorMessage(null)}
            />
          )}

          {/* Initial Loading State */}
          {isInitialLoading ? (
            <div className="flex flex-col items-center justify-center py-24 space-y-4">
              <Loader2 className="w-10 h-10 text-emerald-600 animate-spin" />
              <p className="text-sm font-semibold text-slate-600">
                Loading CR Dashboard...
              </p>
            </div>
          ) : currentView === 'profile' ? (
            /* Non-editable User Profile View */
            <UserProfileView
              profile={profile}
              onBackToDashboard={handleNavigateToDashboard}
            />
          ) : selectedTaskId && selectedTask ? (
            /* Task Specific Roll Number Grid View */
            <div className="space-y-6">
              {/* Task Header Navigation & Details */}
              <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5 sm:p-6 flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                <div className="space-y-1.5 flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleNavigateToDashboard}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-slate-800 transition-colors cursor-pointer"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      Dashboard
                    </button>
                    {selectedTask.subjectId && selectedTask.subjectName ? (
                      <>
                        <span className="text-xs text-slate-300">/</span>
                        <button
                          type="button"
                          onClick={() => handleSelectSubject(selectedTask.subjectId || null)}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-purple-700 hover:text-purple-900 bg-purple-50 px-2 py-0.5 rounded-full border border-purple-200 transition-colors cursor-pointer"
                        >
                          <BookOpen className="w-3 h-3" />
                          {selectedTask.subjectName}
                        </button>
                      </>
                    ) : (
                      <>
                        <span className="text-xs text-slate-300">/</span>
                        <button
                          type="button"
                          onClick={() => handleSelectGeneral('dashboard')}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:text-emerald-900 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200 transition-colors cursor-pointer"
                        >
                          <FolderKanban className="w-3 h-3" />
                          General
                        </button>
                      </>
                    )}
                    <span className="text-xs text-slate-300">/</span>
                    <span className="text-xs font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200 flex items-center gap-1">
                      <ClipboardList className="w-3 h-3" />
                      Active Task
                    </span>
                  </div>

                  <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
                    {selectedTask.name}
                  </h2>
                </div>

                <div className="flex flex-wrap items-center gap-2 sm:gap-3 self-start sm:self-center">
                  {/* Due Date with Edit Control */}
                  {isEditingDueDate ? (
                    <div className="inline-flex items-center gap-1.5 px-2 py-1 rounded-xl bg-slate-50 border border-emerald-400 ring-2 ring-emerald-500/20 text-xs font-semibold shadow-2xs">
                      <div className="w-40">
                        <CustomDatePicker
                          value={editDueDateValue}
                          onChange={setEditDueDateValue}
                          aria-label="Edit Due Date"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={handleSaveDueDate}
                        disabled={isSavingDueDate}
                        className="p-1 rounded text-emerald-700 hover:bg-emerald-100 transition-colors cursor-pointer"
                        title="Save due date"
                      >
                        {isSavingDueDate ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => setIsEditingDueDate(false)}
                        disabled={isSavingDueDate}
                        className="p-1 rounded text-slate-400 hover:text-slate-600 hover:bg-slate-200 transition-colors cursor-pointer"
                        title="Cancel"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : (
                    <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-700">
                      <Calendar className="w-3.5 h-3.5 text-slate-400" />
                      <span>{selectedTask.dueDate ? `Due: ${formatDisplayDate(selectedTask.dueDate)}` : 'No due date'}</span>
                      <button
                        type="button"
                        onClick={() => {
                          setEditDueDateValue(selectedTask.dueDate || '')
                          setIsEditingDueDate(true)
                        }}
                        className="ml-1 p-0.5 rounded text-slate-400 hover:text-emerald-700 hover:bg-slate-200/70 transition-colors cursor-pointer"
                        title="Edit due date"
                      >
                        <Pencil className="w-3 h-3" />
                      </button>
                    </div>
                  )}

                  {/* Submit to with Edit Control */}
                  {isEditingAssignedTo ? (
                    <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-50 border border-emerald-400 ring-2 ring-emerald-500/20 text-xs font-semibold shadow-2xs">
                      <UserCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      <input
                        type="text"
                        placeholder="e.g. Dr. Ramesh Kumar (default: Class CR)"
                        value={editAssignedToValue}
                        onChange={(e) => setEditAssignedToValue(e.target.value)}
                        className="bg-transparent text-xs font-medium text-slate-800 focus:outline-none w-36 sm:w-48 placeholder:text-slate-400"
                        autoFocus
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault()
                            handleSaveAssignedTo()
                          } else if (e.key === 'Escape') {
                            setIsEditingAssignedTo(false)
                          }
                        }}
                      />
                      {editAssignedToValue && (
                        <button
                          type="button"
                          onClick={() => setEditAssignedToValue('')}
                          className="p-1 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                          title="Clear name"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={handleSaveAssignedTo}
                        disabled={isSavingAssignedTo}
                        className="p-1 rounded text-emerald-700 hover:bg-emerald-100 transition-colors cursor-pointer"
                        title="Save Submit to"
                      >
                        {isSavingAssignedTo ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => setIsEditingAssignedTo(false)}
                        disabled={isSavingAssignedTo}
                        className="p-1 rounded text-slate-400 hover:text-slate-600 hover:bg-slate-200 transition-colors cursor-pointer"
                        title="Cancel"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : (
                    <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-700">
                      <UserCheck className="w-3.5 h-3.5 text-slate-400" />
                      <span>
                        Submit to:{' '}
                        <span className="font-bold text-slate-900">
                          {getSubmitTo(selectedTask.assignedTo)}
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          const val = selectedTask.assignedTo?.trim()
                          setEditAssignedToValue(val === 'Class CR' ? '' : (val || ''))
                          setIsEditingAssignedTo(true)
                        }}
                        className="ml-1 p-0.5 rounded text-slate-400 hover:text-emerald-700 hover:bg-slate-200/70 transition-colors cursor-pointer"
                        title="Edit Submit to"
                      >
                        <Pencil className="w-3 h-3" />
                      </button>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => handleDeleteTask(selectedTask)}
                    className="p-2 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 border border-slate-200 hover:border-rose-200 transition-colors cursor-pointer"
                    title="Delete this task"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Large Task Description Display & Professional Document Editor */}
              <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5 sm:p-6 transition-all w-full">
                {isEditingDescription ? (
                  <div className="space-y-3 w-full">
                    <div className="flex items-center justify-between pb-2.5 border-b border-slate-100">
                      <div className="flex items-center gap-2">
                        <AlignLeft className="w-4 h-4 text-emerald-600" />
                        <span className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                          Task Description & Instructions
                        </span>
                      </div>
                      <span className="text-[11px] text-slate-400 font-medium">
                        Plain-text formatting preserved
                      </span>
                    </div>

                    <div className="w-full">
                      <textarea
                        ref={descriptionTextareaRef}
                        value={editDescriptionValue}
                        onChange={(e) => {
                          setEditDescriptionValue(e.target.value)
                          if (descriptionTextareaRef.current) {
                            descriptionTextareaRef.current.style.height = 'auto'
                            descriptionTextareaRef.current.style.height = `${Math.max(
                              160,
                              descriptionTextareaRef.current.scrollHeight
                            )}px`
                          }
                        }}
                        placeholder="Enter detailed task instructions, questions, marking scheme, guidelines, or submission links...&#10;&#10;Example:&#10;Q1. 5 marks&#10;Q2. 5 marks&#10;Q3. 5 marks"
                        rows={6}
                        className="w-full min-h-[160px] p-4 text-sm text-slate-900 bg-slate-50/70 border border-emerald-400/90 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500/40 focus:border-emerald-500 leading-relaxed font-normal transition-all resize-y overflow-y-auto break-words [overflow-wrap:anywhere]"
                        autoFocus
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                      <p className="text-[11px] text-slate-500">
                        Line breaks, blank lines, and spaces are preserved exactly as entered.
                      </p>
                      <div className="flex items-center gap-2.5">
                        <button
                          type="button"
                          onClick={() => setIsEditingDescription(false)}
                          disabled={isSavingDescription}
                          className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-800 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer disabled:opacity-50"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={handleSaveDescription}
                          disabled={isSavingDescription}
                          className="inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white rounded-xl text-xs font-bold shadow-xs hover:shadow transition-all cursor-pointer disabled:opacity-50"
                        >
                          {isSavingDescription ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                          )}
                          <span>Save Description</span>
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3 w-full">
                    {/* Header bar of the description area */}
                    <div className="flex items-center justify-between pb-2.5 border-b border-slate-100">
                      <div className="flex items-center gap-2">
                        <AlignLeft className="w-4 h-4 text-slate-500" />
                        <span className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                          Task Description
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setEditDescriptionValue(selectedTask.description || '')
                          setIsEditingDescription(true)
                        }}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold text-slate-600 hover:text-emerald-700 hover:bg-emerald-50 border border-transparent hover:border-emerald-200 transition-all cursor-pointer"
                        title="Edit task description"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        <span>Edit Description</span>
                      </button>
                    </div>

                    {/* Form Instructions (if Form task) */}
                    {selectedTask.responseType === 'form' && selectedTask.formInstructions && (
                      <div className="mb-3 p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200/90 space-y-1">
                        <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-800">
                          Form Instructions
                        </div>
                        <p className="text-xs sm:text-sm text-emerald-950 leading-relaxed whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
                          {selectedTask.formInstructions}
                        </p>
                      </div>
                    )}

                    {/* Description Content */}
                    {selectedTask.description ? (
                      <div className="text-sm text-slate-800 leading-relaxed whitespace-pre-wrap break-words [overflow-wrap:anywhere] py-1 select-text">
                        {selectedTask.description}
                      </div>
                    ) : (
                      <div className="py-4 text-center sm:text-left flex flex-col sm:flex-row items-center justify-between gap-3 bg-slate-50/70 border border-dashed border-slate-200 rounded-xl p-4">
                        <p className="text-xs text-slate-500 italic">
                          No description or instructions provided for this task yet.
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            setEditDescriptionValue('')
                            setIsEditingDescription(true)
                          }}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Add Description</span>
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Shareable Form Link (CR for Form tasks in their class) */}
              {selectedTask.responseType === 'form' && (
                <FormShareLinkBox
                  task={selectedTask}
                  canManageLifecycle={false}
                  onTokenUpdated={(shareToken, revoked) => {
                    setTasks((prev) =>
                      prev.map((t) =>
                        t.id === selectedTask.id
                          ? { ...t, shareToken, shareTokenRevoked: revoked }
                          : t
                      )
                    )
                  }}
                />
              )}

              {/* Submission Status Legend Bar (with Date Selector & Enable Uncheck Toggle) */}
              <StatusLegend
                selectedDate={selectedDate}
                onDateChange={(d) => setSelectedDate(d)}
                isUncheckEnabled={isUncheckEnabled}
                onToggleUncheck={(enabled) => setIsUncheckEnabled(enabled)}
              />

              {/* Roll Number Grid Header (Unified Layout & Mode Controls) */}
              <ViewEditModeBar
                taskViewMode={taskViewMode}
                onTaskViewModeChange={(mode) => setTaskViewMode(mode)}
                gridMode={gridMode}
                onModeChange={(mode) => setGridMode(mode)}
                uncheckWithoutConfirmation={uncheckWithoutConfirmation}
                onToggleUncheckWithoutConfirmation={(enabled) =>
                  setUncheckWithoutConfirmation(enabled)
                }
              />

              {isLoadingTaskSubmissions ? (
                <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-12 text-center flex flex-col items-center justify-center space-y-3">
                  <Loader2 className="w-8 h-8 text-emerald-600 animate-spin" />
                  <p className="text-xs font-semibold text-slate-500">
                    Loading submissions for {selectedTask.name}...
                  </p>
                </div>
              ) : taskSubmissionsError ? (
                <div className="bg-white rounded-2xl border border-rose-200 shadow-xs p-8 text-center flex flex-col items-center justify-center space-y-3">
                  <p className="text-sm font-bold text-rose-700">Unable to load submissions</p>
                  <p className="text-xs text-rose-600 max-w-md">{taskSubmissionsError}</p>
                  <button
                    type="button"
                    onClick={() => {
                      if (!selectedTaskId) return
                      setIsLoadingTaskSubmissions(true)
                      setTaskSubmissionsError(null)
                      taskService
                        .getTaskSubmissions(selectedTaskId)
                        .then((subs) => {
                          setTaskSubmissions(subs)
                          setAllSubmissions((prev) => [
                            ...prev.filter((s) => s.taskId !== selectedTaskId),
                            ...subs,
                          ])
                        })
                        .catch((err) => {
                          setTaskSubmissionsError(
                            err instanceof Error ? err.message : 'Failed to load task submissions.'
                          )
                        })
                        .finally(() => setIsLoadingTaskSubmissions(false))
                    }}
                    className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors cursor-pointer"
                  >
                    Retry
                  </button>
                </div>
              ) : taskViewMode === 'excel' ? (
                /* In-built Task-Specific Excel-Style Spreadsheet View */
                <TaskExcelSheet
                  task={selectedTask}
                  students={currentTaskStudents}
                  onToggleStudent={handleToggleStudent}
                  updatingStudentId={updatingStudentId}
                  selectedDate={selectedDate}
                  gridMode={gridMode}
                  className={profile?.class_name || undefined}
                />
              ) : (
                /* Standard Roll Number Grid View */
                <>
                  {/* Task Summary Cards & Submission Rate */}
                  <DashboardSummary summary={currentTaskSummary} />

                  {/* Existing Roll Number Grid (Task-Specific Data) */}
                  <RollNumberGrid
                    students={currentTaskStudents}
                    taskName={selectedTask.name}
                    onToggleStudent={handleToggleStudent}
                    updatingStudentId={updatingStudentId}
                    gridMode={gridMode}
                    onModeChange={(mode) => setGridMode(mode)}
                    uncheckWithoutConfirmation={uncheckWithoutConfirmation}
                    onToggleUncheckWithoutConfirmation={(enabled) =>
                      setUncheckWithoutConfirmation(enabled)
                    }
                    showTopBar={false}
                  />
                </>
              )}
            </div>
          ) : currentView === 'subject' && selectedSubject ? (
            /* Subject View: Consolidated Excel Sheet or Subject Detail Dashboard */
            subjectViewMode === 'excel' ? (
              <SubjectExcelSheet
                subject={selectedSubject}
                className={profile?.class_name}
                departmentName={profile?.department_name}
                tasks={tasks}
                submissions={allSubmissions}
                rollNumbers={rollNumbers}
                onBack={handleBackToSubjectDashboard}
                onOpenAddTask={() => handleOpenAddTask(selectedSubject.id)}
                onUpdateSubmissionDate={handleUpdateSubjectCellDate}
                onSelectTask={(taskId) => handleSelectTask(taskId, 'grid')}
              />
            ) : (
              <SubjectDetailView
                subject={selectedSubject}
                tasks={tasks}
                taskStatsMap={taskStatsMap}
                onBack={handleNavigateToDashboard}
                onOpenAddTask={() => handleOpenAddTask(selectedSubject.id)}
                onSelectTask={handleSelectTask}
                onDeleteTask={handleDeleteTask}
                onViewExcelSheet={handleViewSubjectExcelSheet}
                classStrength={classStrength}
              />
            )
          ) : currentView === 'general' ? (
            /* General View: Consolidated Excel Sheet or General Detail Dashboard */
            generalViewMode === 'excel' ? (
              <SubjectExcelSheet
                isGeneral={true}
                subject={null}
                className={profile?.class_name}
                departmentName={profile?.department_name}
                tasks={tasks}
                submissions={allSubmissions}
                rollNumbers={rollNumbers}
                onBack={handleBackFromGeneralExcel}
                onOpenAddTask={() => handleOpenAddTask('general')}
                onUpdateSubmissionDate={handleUpdateSubjectCellDate}
                onSelectTask={(taskId) => handleSelectTask(taskId, 'grid')}
              />
            ) : (
              <SubjectDetailView
                isGeneral={true}
                subject={null}
                tasks={tasks}
                taskStatsMap={taskStatsMap}
                onBack={handleNavigateToDashboard}
                onOpenAddTask={() => handleOpenAddTask('general')}
                onSelectTask={handleSelectTask}
                onDeleteTask={handleDeleteTask}
                onViewExcelSheet={() => handleSelectGeneral('excel')}
                classStrength={classStrength}
              />
            )
          ) : (
            /* Overview Dashboard View with Subject Cards and General Section */
            <OverviewDashboard
              taskStats={taskStats}
              subjects={subjects}
              className={profile?.class_name}
              departmentName={profile?.department_name}
              classStrength={classStrength}
              onSelectSubject={handleSelectSubject}
              onSelectGeneral={handleSelectGeneral}
              onSelectTask={handleSelectTask}
              onOpenAddTask={handleOpenAddTask}
              isLoadingSubjects={isInitialLoading}
            />
          )}
        </main>

        <footer className="border-t border-slate-200 py-6 text-center text-xs text-slate-400 mt-auto shrink-0 bg-white/50">
          <p>Student Task Tracking Dashboard • Real-time persistence via Supabase</p>
        </footer>
      </div>

      {/* Floating Toast Notification Banner */}
      {toastMessage && (
        <div className="fixed top-[max(5rem,calc(env(safe-area-inset-top)+4rem))] inset-x-3 sm:inset-x-auto sm:top-20 sm:right-6 sm:w-full sm:max-w-sm z-50 animate-in slide-in-from-top-3 fade-in duration-200">
          <div
            className={`p-4 rounded-2xl shadow-xl border flex items-center justify-between gap-3 ${
              toastMessage.type === 'info'
                ? 'bg-amber-50 border-amber-300 text-amber-900'
                : toastMessage.type === 'success'
                ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                : 'bg-rose-50 border-rose-300 text-rose-900'
            }`}
          >
            <div className="flex items-center gap-2.5 text-xs font-bold min-w-0">
              {toastMessage.type === 'info' && (
                <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
              )}
              {toastMessage.type === 'warning' && (
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              )}
              {toastMessage.type === 'success' && (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              )}
              <span className="break-words min-w-0">{toastMessage.text}</span>
            </div>
            <button
              type="button"
              onClick={() => setToastMessage(null)}
              className="text-slate-400 hover:text-slate-700 p-1 rounded-lg cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Confirmation Dialog for Already Submitted Students */}
      <AlreadySubmittedModal
        isOpen={!!confirmUnmarkStudent}
        student={confirmUnmarkStudent}
        task={selectedTask}
        onClose={() => setConfirmUnmarkStudent(null)}
        onConfirmUnmark={handleConfirmUnmark}
        isUpdating={updatingStudentId === confirmUnmarkStudent?.id}
      />

      {/* Add Task Modal Dialog */}
      <AddTaskModal
        isOpen={isAddTaskModalOpen}
        onClose={() => {
          setIsAddTaskModalOpen(false)
          setActiveModalSubjectId(null)
          setResumedTaskDraft(null)
        }}
        onSubmit={handleCreateTask}
        isLoading={isCreatingTask}
        subjects={subjects}
        defaultSubjectId={activeModalSubjectId || selectedSubjectId || null}
        isGeneral={activeModalSubjectId === 'general' || (currentView === 'general' && !activeModalSubjectId)}
        initialDraft={resumedTaskDraft}
        onSwitchToForm={handleSwitchToFormBuilder}
      />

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
        panelClassName="rounded-2xl sm:rounded-3xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 sm:px-8 pt-5 sm:pt-7 pb-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
              <Trash2 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-bold text-slate-900">
                Delete Task?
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
            className="text-slate-400 hover:text-slate-700 p-1 rounded-lg cursor-pointer disabled:opacity-50 shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="modal-scroll-body px-5 sm:px-8 py-4 space-y-3">
          <p className="text-xs text-slate-600 leading-relaxed">
            Are you sure you want to delete{' '}
            <span className="font-semibold text-slate-900">"{taskToDelete?.name}"</span>?
          </p>

          <div className="p-3.5 bg-rose-50/80 border border-rose-200 rounded-2xl text-xs text-rose-800 space-y-1">
            <div className="flex items-center gap-1.5 font-semibold text-rose-900">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>This action cannot be undone.</span>
            </div>
            <p className="text-[11px] text-rose-700 leading-normal pl-5.5">
              All submission records and student tracking progress associated with this task will be permanently removed.
            </p>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center justify-end gap-3 px-5 sm:px-8 pb-5 sm:pb-7 pt-3 border-t border-slate-100 shrink-0">
          <button
            type="button"
            onClick={() => {
              if (!isDeletingTask) {
                setTaskToDelete(null)
              }
            }}
            disabled={isDeletingTask}
            className="px-4 py-2.5 text-xs font-semibold text-slate-600 hover:text-slate-800 hover:bg-slate-100 border border-slate-200 rounded-xl transition-colors cursor-pointer flex-1 disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleConfirmDeleteTask}
            disabled={isDeletingTask}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-rose-600 hover:bg-rose-700 active:bg-rose-800 text-white rounded-xl text-xs font-semibold shadow-sm transition-all cursor-pointer flex-1 disabled:opacity-50"
          >
            {isDeletingTask ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Deleting...</span>
              </>
            ) : (
              <>
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete Task</span>
              </>
            )}
          </button>
        </div>
      </Modal>
    </div>
  )
}
