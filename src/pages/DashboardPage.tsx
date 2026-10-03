import React, { useEffect, useState, useMemo, useCallback, useRef } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import type {
  Student,
  DashboardSummary as DashboardSummaryType,
  Task,
  TaskSubmission,
  CreateTaskInput,
  TaskOverviewStats,
} from '../types'
import { taskService, mapRowToTask, mapRowToSubmission } from '../services/taskService'
import { supabase } from '../services/supabase'
import type { Database } from '../types/database'
import type { RealtimePostgresChangesPayload } from '@supabase/supabase-js'
import { Header } from '../components/Header'
import { DashboardSummary } from '../components/DashboardSummary'
import { StatusLegend } from '../components/StatusLegend'
import { RollNumberGrid } from '../components/RollNumberGrid'
import { StudentDetailPanel } from '../components/StudentDetailPanel'
import { ErrorMessage } from '../components/ErrorMessage'
import { CRSidebar } from '../components/CRSidebar'
import { AddTaskModal } from '../components/AddTaskModal'
import { OverviewDashboard } from '../components/OverviewDashboard'
import { UserProfileView } from '../components/UserProfileView'
import { TaskExcelSheet } from '../components/TaskExcelSheet'
import { AlreadySubmittedModal } from '../components/AlreadySubmittedModal'
import { ViewEditModeBar } from '../components/ViewEditModeBar'
import { formatRollNumber } from '../utils/rollNumber'
import {
  Loader2,
  Calendar,
  ArrowLeft,
  Trash2,
  ClipboardList,
  LayoutGrid,
  FileSpreadsheet,
  CheckCircle2,
  AlertCircle,
  X,
  Pencil,
  Check,
} from 'lucide-react'
import { formatDisplayDate, getCurrentDateFormatted } from '../utils/date'

type TaskRow = Database['public']['Tables']['tasks']['Row']
type TaskSubmissionRow = Database['public']['Tables']['task_submissions']['Row']

type DashboardView = 'dashboard' | 'profile' | 'task'
type TaskViewMode = 'grid' | 'excel'

export const DashboardPage: React.FC = () => {
  const { user, profile, refreshProfile } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()

  const urlTaskId = searchParams.get('task')
  const urlMode = searchParams.get('mode') as TaskViewMode | null
  const urlView = searchParams.get('view') as DashboardView | null

  // Navigation State derived from URL for reload persistence across multiple sessions
  const [currentView, setCurrentView] = useState<DashboardView>(() => {
    if (urlView === 'profile') return 'profile'
    if (urlTaskId) return 'task'
    return 'dashboard'
  })
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(() => urlTaskId || null)
  const [taskViewMode, setTaskViewMode] = useState<TaskViewMode>(() => (urlMode === 'excel' ? 'excel' : 'grid'))

  // Realtime Connection State
  const [isRealtimeConnected, setIsRealtimeConnected] = useState<boolean>(true)

  // Keep a ref to selectedTaskId so Realtime handlers never re-subscribe when selectedTaskId changes
  const selectedTaskIdRef = useRef<string | null>(selectedTaskId)
  useEffect(() => {
    selectedTaskIdRef.current = selectedTaskId
  }, [selectedTaskId])

  // Tasks & Submissions State (Supabase is the authoritative source of truth)
  const [tasks, setTasks] = useState<Task[]>([])
  const [allSubmissions, setAllSubmissions] = useState<TaskSubmission[]>([])
  const [taskSubmissions, setTaskSubmissions] = useState<TaskSubmission[]>([])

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
  const [selectedStudent, setSelectedStudent] = useState<Student | null>(null)
  const [confirmUnmarkStudent, setConfirmUnmarkStudent] = useState<Student | null>(null)
  const [isInitialLoading, setIsInitialLoading] = useState<boolean>(true)
  const [isLoadingTaskSubmissions, setIsLoadingTaskSubmissions] = useState<boolean>(false)
  const [isCreatingTask, setIsCreatingTask] = useState<boolean>(false)
  const [isAddTaskModalOpen, setIsAddTaskModalOpen] = useState<boolean>(false)
  const [updatingStudentId, setUpdatingStudentId] = useState<string | null>(null)
  const [taskToDelete, setTaskToDelete] = useState<Task | null>(null)
  const [isDeletingTask, setIsDeletingTask] = useState<boolean>(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  // Task Details Editing State
  const [isEditingDueDate, setIsEditingDueDate] = useState<boolean>(false)
  const [editDueDateValue, setEditDueDateValue] = useState<string>('')
  const [isSavingDueDate, setIsSavingDueDate] = useState<boolean>(false)
  const [isEditingDescription, setIsEditingDescription] = useState<boolean>(false)
  const [editDescriptionValue, setEditDescriptionValue] = useState<string>('')
  const [isSavingDescription, setIsSavingDescription] = useState<boolean>(false)

  // Master Roll Number Range derived from CR Profile
  const startRoll = profile?.starting_roll_no ?? 91
  const endRoll = profile?.ending_roll_no ?? 180
  const leStartRoll = profile?.le_starting_roll_no ?? null
  const leEndRoll = profile?.le_ending_roll_no ?? null

  // Dynamically generate the roll numbers list:
  // Normal roll-number range first, followed by LE roll numbers appended at the bottom
  const rollNumbers = useMemo<(number | string)[]>(() => {
    const list: (number | string)[] = []
    if (startRoll <= endRoll) {
      for (let r = startRoll; r <= endRoll; r++) {
        list.push(r)
      }
    }
    if (leStartRoll !== null && leEndRoll !== null && leStartRoll <= leEndRoll) {
      for (let le = leStartRoll; le <= leEndRoll; le++) {
        const leStr = `LE${le}`
        if (!list.includes(leStr)) {
          list.push(leStr)
        }
      }
    }
    return list
  }, [startRoll, endRoll, leStartRoll, leEndRoll])

  const classStrength = rollNumbers.length

  // Currently selected Task object
  const selectedTask = useMemo(() => {
    if (!selectedTaskId) return null
    return tasks.find((t) => t.id === selectedTaskId) || null
  }, [tasks, selectedTaskId])

  // Load all authoritative dashboard data (tasks and all CR task submissions)
  const loadDashboardData = useCallback(async () => {
    try {
      setIsInitialLoading(true)
      setErrorMessage(null)

      if (user?.id) {
        const [loadedTasks, loadedSubmissions] = await Promise.all([
          taskService.getTasks(user.id),
          taskService.getAllSubmissionsForCR(),
        ])
        setTasks(loadedTasks)
        setAllSubmissions(loadedSubmissions)
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to connect to Supabase.'
      console.error('Initialization error:', err)
      setErrorMessage(msg)
    } finally {
      setIsInitialLoading(false)
    }
  }, [user])

  // Initial Authoritative Load on Mount
  useEffect(() => {
    let isCancelled = false
    async function init() {
      try {
        if (user?.id) {
          const [loadedTasks, loadedSubmissions] = await Promise.all([
            taskService.getTasks(user.id),
            taskService.getAllSubmissionsForCR(),
          ])
          if (isCancelled) return
          setTasks(loadedTasks)
          setAllSubmissions(loadedSubmissions)
        }
      } catch (err: unknown) {
        if (isCancelled) return
        const msg = err instanceof Error ? err.message : 'Failed to connect to Supabase.'
        console.error('Initialization error:', err)
        setErrorMessage(msg)
      } finally {
        if (!isCancelled) {
          setIsInitialLoading(false)
        }
      }
    }

    init()
    return () => {
      isCancelled = true
    }
  }, [user])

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
          setCurrentView('dashboard')
          setSearchParams({}, { replace: true })
        }
      } else if (urlView === 'profile') {
        setCurrentView('profile')
        setSelectedTaskId(null)
      }
    }
  }, [isInitialLoading, urlTaskId, urlMode, urlView, tasks, setSearchParams])

  // When selectedTaskId changes, fetch that task's submissions and reset to View Mode
  useEffect(() => {
    setGridMode('view')
    setUncheckWithoutConfirmation(false)
    setIsEditingDueDate(false)
    setIsEditingDescription(false)
    if (!selectedTaskId) {
      setTaskSubmissions([])
      setSelectedStudent(null)
      return
    }

    let isMounted = true
    const fetchSubmissions = async () => {
      try {
        setIsLoadingTaskSubmissions(true)
        const subs = await taskService.getTaskSubmissions(selectedTaskId)
        if (isMounted) {
          setTaskSubmissions(subs)
          setSelectedStudent(null)
        }
      } catch (err) {
        console.error('Error fetching submissions for task:', err)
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

  // ==========================================
  // REALTIME MULTI-USER SYNCHRONIZATION
  // ==========================================
  useEffect(() => {
    if (!user?.id) return

    let isSubscribed = true
    const channelName = `cr-dashboard-realtime-${user.id}`
    const channel = supabase.channel(channelName)

    channel
      // 1. Task submissions live sync (INSERT, UPDATE, DELETE)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'task_submissions',
        },
        (payload: RealtimePostgresChangesPayload<TaskSubmissionRow>) => {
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

            // Update selectedStudent panel if open
            setSelectedStudent((prev) => {
              if (!prev) return null
              if (prev.rollNumber === rollNum || prev.id === oldRow.id) {
                return { ...prev, submitted: false, submissionDate: null }
              }
              return prev
            })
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

            // Update selectedStudent inspector
            setSelectedStudent((prev) => {
              if (!prev) return null
              if (prev.rollNumber === mapped.rollNumber) {
                return {
                  ...prev,
                  submitted: mapped.submitted,
                  submissionDate: mapped.submissionDate,
                }
              }
              return prev
            })
          }
        }
      )
      // 2. Tasks table live sync (live additions, edits, deletions across sessions)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'tasks',
        },
        (payload: RealtimePostgresChangesPayload<TaskRow>) => {
          if (!isSubscribed) return

          if (payload.eventType === 'INSERT') {
            const newTask = mapRowToTask(payload.new as TaskRow)
            if (newTask.crId === user.id) {
              setTasks((prev) => {
                if (prev.some((t) => t.id === newTask.id)) return prev
                return [newTask, ...prev]
              })
            }
          } else if (payload.eventType === 'UPDATE') {
            const updated = mapRowToTask(payload.new as TaskRow)
            if (updated.crId === user.id) {
              setTasks((prev) =>
                prev.map((t) => (t.id === updated.id ? { ...t, ...updated } : t))
              )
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
      )
      // 3. CR Profile live sync (roll number range changes, class name)
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'cr_profiles',
        },
        () => {
          if (!isSubscribed) return
          refreshProfile()
        }
      )
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          setIsRealtimeConnected(true)
        } else if (
          status === 'CLOSED' ||
          status === 'CHANNEL_ERROR' ||
          status === 'TIMED_OUT'
        ) {
          setIsRealtimeConnected(false)
        }
      })

    // Network online/offline event handlers to catch up authoritative state on reconnect
    const handleOnline = async () => {
      setIsRealtimeConnected(true)
      try {
        if (user?.id) {
          const [freshTasks, freshAllSubs] = await Promise.all([
            taskService.getTasks(user.id),
            taskService.getAllSubmissionsForCR(),
          ])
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
      setIsRealtimeConnected(false)
    }

    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)

    return () => {
      isSubscribed = false
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
      supabase.removeChannel(channel)
    }
  }, [user?.id, refreshProfile, setSearchParams])

  // Overview statistics computed dynamically across all tasks within configured class range
  const taskStats = useMemo<TaskOverviewStats[]>(() => {
    const totalStudents = classStrength
    const rollSet = new Set(rollNumbers.map((r) => r.toString()))
    return tasks.map((task) => {
      const taskSubs = allSubmissions.filter(
        (s) =>
          s.taskId === task.id &&
          s.submitted &&
          s.status === 'completed' &&
          rollSet.has(s.rollNumber.toString())
      )
      const submittedCount = taskSubs.length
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
      submissionsMap.set(sub.rollNumber.toString(), sub)
    })

    return rollNumbers.map((roll) => {
      const sub = submissionsMap.get(roll.toString())
      const isSubmitted = !!(sub && sub.submitted && sub.status === 'completed')

      return {
        id: sub?.id || `student-roll-${roll}`,
        classId: null,
        rollNumber: roll,
        submitted: isSubmitted,
        submissionDate: isSubmitted ? sub?.submissionDate ?? null : null,
        createdAt: sub?.createdAt || '',
        updatedAt: sub?.updatedAt || '',
      }
    })
  }, [selectedTask, rollNumbers, taskSubmissions])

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

  // Handle editing and updating the task description
  const handleSaveDescription = async () => {
    if (!selectedTask) return
    try {
      setIsSavingDescription(true)
      const updated = await taskService.updateTask(selectedTask.id, {
        description: editDescriptionValue.trim() || null,
      })
      setTasks((prev) => prev.map((t) => (t.id === updated.id ? updated : t)))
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

  // Handle creating a new task
  const handleCreateTask = async (input: CreateTaskInput) => {
    if (!user?.id) {
      throw new Error('You must be logged in as a CR to create a task.')
    }

    try {
      setIsCreatingTask(true)
      const newTask = await taskService.createTask(input, user.id)

      // Add to tasks immediately
      setTasks((prev) => [newTask, ...prev])

      // Automatically switch to the newly created task's grid view
      setSelectedTaskId(newTask.id)
      setCurrentView('task')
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
        setCurrentView('dashboard')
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

  // Handle clicking a roll number to record or unmark submission for the selected task
  const handleToggleStudent = async (student: Student) => {
    if (!selectedTask || updatingStudentId) return

    // View Mode: Cannot check or uncheck any roll number
    if (gridMode === 'view') {
      return
    }

    // Edit Mode:
    // Case 1: Student is already submitted -> uncheck flow
    if (student.submitted) {
      if (uncheckWithoutConfirmation) {
        // Fluent unchecking: immediately uncheck without confirmation modal
        await handleConfirmUnmark(student)
      } else {
        // Confirmation required: show modal asking "Are you sure you want to uncheck this?"
        setConfirmUnmarkStudent(student)
      }
      return
    }

    // Case 2: Student is white/not submitted -> immediately record with currently selectedDate (no modal)
    try {
      setUpdatingStudentId(student.id)
      setErrorMessage(null)

      const result = await taskService.recordSubmission(
        selectedTask.id,
        student.rollNumber,
        selectedDate
      )

      if (result.alreadySubmitted) {
        setToastMessage({
          type: 'info',
          text: `Roll #${student.rollNumber}: This person has already submitted.`,
        })
        return
      }

      // Update taskSubmissions state immediately
      setTaskSubmissions((prev) => {
        const filtered = prev.filter((s) => s.rollNumber !== student.rollNumber)
        filtered.push({
          id: `temp-${Date.now()}`,
          taskId: selectedTask.id,
          rollNumber: student.rollNumber,
          status: 'completed',
          submitted: true,
          submissionDate: result.submissionDate,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        })
        return filtered
      })

      // Update allSubmissions so sidebar/overview statistics update instantly
      setAllSubmissions((prev) => {
        const filtered = prev.filter(
          (s) => !(s.taskId === selectedTask.id && s.rollNumber === student.rollNumber)
        )
        filtered.push({
          id: `temp-${Date.now()}`,
          taskId: selectedTask.id,
          rollNumber: student.rollNumber,
          status: 'completed',
          submitted: true,
          submissionDate: result.submissionDate,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        })
        return filtered
      })

      // Update selectedStudent inspector if currently inspecting this student
      if (selectedStudent?.id === student.id || selectedStudent?.rollNumber === student.rollNumber) {
        setSelectedStudent({
          ...student,
          submitted: true,
          submissionDate: result.submissionDate,
        })
      }
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : 'Failed to record submission.'
      console.error('Submission recording error:', err)
      setErrorMessage(msg)
    } finally {
      setUpdatingStudentId(null)
    }
  }

  // Handle confirming unmarking of an already submitted student (when Enable Uncheck is active)
  const handleConfirmUnmark = async (student: Student) => {
    if (!selectedTask || updatingStudentId) return

    try {
      setUpdatingStudentId(student.id)
      setErrorMessage(null)

      await taskService.unmarkSubmission(selectedTask.id, student.rollNumber)

      // Remove from taskSubmissions immediately
      setTaskSubmissions((prev) =>
        prev.filter((s) => s.rollNumber !== student.rollNumber)
      )

      // Remove from allSubmissions immediately
      setAllSubmissions((prev) =>
        prev.filter(
          (s) => !(s.taskId === selectedTask.id && s.rollNumber === student.rollNumber)
        )
      )

      // Update selectedStudent inspector
      if (selectedStudent?.id === student.id || selectedStudent?.rollNumber === student.rollNumber) {
        setSelectedStudent({
          ...student,
          submitted: false,
          submissionDate: null,
        })
      }

      setConfirmUnmarkStudent(null)
      setToastMessage({
        type: 'success',
        text: `Roll #${student.rollNumber}: Submission removed.`,
      })
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : 'Failed to unmark submission.'
      console.error('Submission unmark error:', err)
      setErrorMessage(msg)
    } finally {
      setUpdatingStudentId(null)
    }
  }

  // Navigation handlers synchronized with URL
  const handleNavigateToDashboard = () => {
    setSelectedTaskId(null)
    setCurrentView('dashboard')
    setSearchParams({}, { replace: true })
  }

  const handleSelectTask = (taskId: string | null, mode: TaskViewMode = 'grid') => {
    if (taskId) {
      setSelectedTaskId(taskId)
      setTaskViewMode(mode)
      setGridMode('view')
      setUncheckWithoutConfirmation(false)
      setCurrentView('task')
      setSearchParams({ task: taskId, mode }, { replace: true })
    } else {
      setSelectedTaskId(null)
      setCurrentView('dashboard')
      setSearchParams({}, { replace: true })
    }
  }

  const handleOpenProfile = () => {
    setSelectedTaskId(null)
    setCurrentView('profile')
    setSearchParams({ view: 'profile' }, { replace: true })
  }

  return (
    <div className="h-screen h-[100dvh] w-screen overflow-hidden bg-slate-50 text-slate-800 flex font-sans select-none">
      {/* 1. Left Full-Height Structural Navigation Sidebar (Flush with top, left, bottom) */}
      <CRSidebar
        tasks={tasks}
        selectedTaskId={selectedTaskId}
        onSelectTask={handleSelectTask}
        onOpenAddTask={() => setIsAddTaskModalOpen(true)}
        onDeleteTask={handleDeleteTask}
        taskStatsMap={taskStatsMap}
        isMobileOpen={isMobileSidebarOpen}
        onCloseMobile={() => setIsMobileSidebarOpen(false)}
        onOpenProfile={handleOpenProfile}
      />

      {/* 2. Main Content Column: occupies remaining width, scrolls vertically */}
      <div className="flex-1 min-w-0 h-screen h-[100dvh] flex flex-col overflow-y-auto overflow-x-hidden bg-slate-50">
        <Header
          onToggleMobileSidebar={() => setIsMobileSidebarOpen((prev) => !prev)}
          onOpenProfile={handleOpenProfile}
          isRealtimeConnected={isRealtimeConnected}
        />

        <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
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
                Connecting to Supabase and loading CR dashboard...
              </p>
            </div>
          ) : currentView === 'profile' ? (
            /* Non-editable User Profile View */
            <UserProfileView
              profile={profile}
              onBackToDashboard={handleNavigateToDashboard}
            />
          ) : currentView === 'dashboard' || selectedTaskId === null || !selectedTask ? (
            /* Overview Dashboard View */
            <OverviewDashboard
              taskStats={taskStats}
              className={profile?.class_name}
              classStrength={classStrength}
              onSelectTask={handleSelectTask}
              onOpenAddTask={() => setIsAddTaskModalOpen(true)}
            />
          ) : (
            /* Task Specific Roll Number Grid View */
            <div className="space-y-6 animate-in fade-in duration-200">
              {/* Task Header Navigation & Details */}
              <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5 sm:p-6 flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                <div className="space-y-1.5 flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleNavigateToDashboard}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-slate-800 transition-colors cursor-pointer"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      Dashboard
                    </button>
                    <span className="text-xs text-slate-300">/</span>
                    <span className="text-xs font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200 flex items-center gap-1">
                      <ClipboardList className="w-3 h-3" />
                      Active Task
                    </span>
                  </div>

                  <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
                    {selectedTask.name}
                  </h2>

                  {/* Task Description with Edit Control */}
                  {isEditingDescription ? (
                    <div className="space-y-2 pt-1 max-w-xl">
                      <textarea
                        value={editDescriptionValue}
                        onChange={(e) => setEditDescriptionValue(e.target.value)}
                        placeholder="Add task description or instructions..."
                        rows={2}
                        className="w-full px-3.5 py-2 text-xs text-slate-800 bg-slate-50 border border-emerald-400 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-all resize-y"
                        autoFocus
                      />
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={handleSaveDescription}
                          disabled={isSavingDescription}
                          className="inline-flex items-center gap-1 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white rounded-lg text-xs font-semibold shadow-2xs transition-all cursor-pointer disabled:opacity-50"
                        >
                          {isSavingDescription ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                          )}
                          <span>Save</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setIsEditingDescription(false)}
                          disabled={isSavingDescription}
                          className="px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-800 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 group">
                      {selectedTask.description ? (
                        <p className="text-xs text-slate-600 max-w-2xl leading-relaxed">
                          {selectedTask.description}
                        </p>
                      ) : (
                        <span className="text-xs text-slate-400 italic">No description provided</span>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setEditDescriptionValue(selectedTask.description || '')
                          setIsEditingDescription(true)
                        }}
                        className="p-1 rounded-md text-slate-400 hover:text-emerald-700 hover:bg-slate-100 transition-colors cursor-pointer shrink-0"
                        title="Edit description"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 sm:gap-3 self-start sm:self-center">
                  {/* View Mode Toggle: [ Grid View ] [ UN Excel ] */}
                  <div className="flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200 text-xs font-semibold">
                    <button
                      type="button"
                      onClick={() => setTaskViewMode('grid')}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                        taskViewMode === 'grid'
                          ? 'bg-white text-slate-900 shadow-xs font-bold'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <LayoutGrid className="w-3.5 h-3.5" />
                      Grid View
                    </button>
                    <button
                      type="button"
                      onClick={() => setTaskViewMode('excel')}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                        taskViewMode === 'excel'
                          ? 'bg-emerald-600 text-white shadow-xs font-bold'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5" />
                      UN Excel
                    </button>
                  </div>

                  {/* Due Date with Edit Control */}
                  {isEditingDueDate ? (
                    <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-50 border border-emerald-400 ring-2 ring-emerald-500/20 text-xs font-semibold shadow-2xs">
                      <Calendar className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      <input
                        type="date"
                        value={editDueDateValue}
                        onChange={(e) => setEditDueDateValue(e.target.value)}
                        className="bg-transparent text-xs font-mono font-bold text-slate-800 focus:outline-none"
                        autoFocus
                      />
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

              {/* Submission Status Legend Bar (with Date Selector & Enable Uncheck Toggle) */}
              <StatusLegend
                selectedDate={selectedDate}
                onDateChange={(d) => setSelectedDate(d)}
                isUncheckEnabled={isUncheckEnabled}
                onToggleUncheck={(enabled) => setIsUncheckEnabled(enabled)}
              />

              {/* View / Edit Mode Bar (Remains visible in both Grid Mode and Excel Mode) */}
              <ViewEditModeBar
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
              ) : taskViewMode === 'excel' ? (
                /* In-built Task-Specific Excel-Style Spreadsheet View */
                <TaskExcelSheet
                  task={selectedTask}
                  students={currentTaskStudents}
                  onToggleStudent={handleToggleStudent}
                  updatingStudentId={updatingStudentId}
                  selectedDate={selectedDate}
                  gridMode={gridMode}
                />
              ) : (
                /* Standard Roll Number Grid View */
                <>
                  {/* Task Summary Cards & Submission Rate */}
                  <DashboardSummary summary={currentTaskSummary} />

                  {/* Selected Student Details Panel */}
                  {selectedStudent && (
                    <StudentDetailPanel
                      student={selectedStudent}
                      onClose={() => setSelectedStudent(null)}
                      onToggleStatus={handleToggleStudent}
                      isUpdating={updatingStudentId === selectedStudent.id}
                      isReadOnly={gridMode === 'view'}
                      uncheckWithoutConfirmation={uncheckWithoutConfirmation}
                    />
                  )}

                  {/* Existing Roll Number Grid (Task-Specific Data) */}
                  <RollNumberGrid
                    students={currentTaskStudents}
                    onToggleStudent={handleToggleStudent}
                    updatingStudentId={updatingStudentId}
                    selectedStudent={selectedStudent}
                    onSelectStudent={(student) => setSelectedStudent(student)}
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
          )}
        </main>

        <footer className="border-t border-slate-200 py-6 text-center text-xs text-slate-400 mt-auto shrink-0 bg-white/50">
          <p>Student Task Tracking Dashboard • Real-time persistence via Supabase</p>
        </footer>
      </div>

      {/* Floating Toast Notification Banner */}
      {toastMessage && (
        <div className="fixed top-20 right-6 z-50 max-w-sm w-full animate-in slide-in-from-top-3 fade-in duration-200">
          <div
            className={`p-4 rounded-2xl shadow-xl border flex items-center justify-between gap-3 ${
              toastMessage.type === 'info'
                ? 'bg-amber-50 border-amber-300 text-amber-900'
                : toastMessage.type === 'success'
                ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                : 'bg-rose-50 border-rose-300 text-rose-900'
            }`}
          >
            <div className="flex items-center gap-2.5 text-xs font-bold">
              {toastMessage.type === 'info' && (
                <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
              )}
              {toastMessage.type === 'success' && (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              )}
              <span>{toastMessage.text}</span>
            </div>
            <button
              type="button"
              onClick={() => setToastMessage(null)}
              className="text-slate-400 hover:text-slate-700 p-1 rounded-lg cursor-pointer"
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
        onClose={() => setIsAddTaskModalOpen(false)}
        onSubmit={handleCreateTask}
        isLoading={isCreatingTask}
      />

      {/* Delete Task Confirmation Modal */}
      {taskToDelete && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-slate-200 shadow-xl max-w-md w-full p-6 sm:p-8 space-y-5 animate-in fade-in zoom-in-95 duration-150">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center">
                  <Trash2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Delete Task?
                  </h3>
                  <p className="text-xs text-slate-500 font-medium truncate max-w-[220px]">
                    {taskToDelete.name}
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
                className="text-slate-400 hover:text-slate-700 p-1 rounded-lg cursor-pointer disabled:opacity-50"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Content */}
            <div className="space-y-3">
              <p className="text-xs text-slate-600 leading-relaxed">
                Are you sure you want to delete{' '}
                <span className="font-semibold text-slate-900">"{taskToDelete.name}"</span>?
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
            <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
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
          </div>
        </div>
      )}
    </div>
  )
}
