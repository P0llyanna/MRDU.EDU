import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import {
  Loader2,
  Menu,
  X,
  AlertCircle,
  RefreshCw,
  GraduationCap,
  BookOpen,
  FolderKanban,
} from 'lucide-react'
import mrLogo from '../assets/MRlogo.png'
import { supabase } from '../services/supabase'
import { studentService } from '../services/studentService'
import { notificationService } from '../services/notificationService'
import type { StudentDashboardData, StudentSubjectData, StudentTask } from '../types/student'
import type { AppNotification } from '../types/notifications'
import { StudentHeader } from '../components/student/StudentHeader'
import { StudentSidebar } from '../components/student/StudentSidebar'
import { StudentStats } from '../components/student/StudentStats'
import { StudentFilterBar } from '../components/student/StudentFilterBar'
import { SubjectCard } from '../components/student/SubjectCard'
import { OtherCard } from '../components/student/OtherCard'
import { useBodyScrollLock } from '../hooks/useBodyScrollLock'

export const StudentDashboardPage: React.FC = () => {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()

  const [dashboardData, setDashboardData] = useState<StudentDashboardData | null>(null)
  const [isLoading, setIsLoading] = useState<boolean>(true)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  // Filters & Search
  const [searchQuery, setSearchQuery] = useState<string>('')
  const [activeFilter, setActiveFilter] = useState<string>('all')
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState<boolean>(false)
  useBodyScrollLock(isMobileSidebarOpen)

  // Notifications state
  const [notifications, setNotifications] = useState<AppNotification[]>([])
  const [unreadCount, setUnreadCount] = useState<number>(0)
  const [isLoadingNotifications, setIsLoadingNotifications] = useState<boolean>(false)
  const [studentClassId, setStudentClassId] = useState<string | null>(null)

  // Determine current active roll number from URL or stored session
  const rollFromUrl = searchParams.get('roll')
  const session = studentService.getStudentSession()
  const activeRollNumber = rollFromUrl || session?.rollNumber || null

  const loadData = useCallback(async (roll: string) => {
    try {
      setIsLoading(true)
      setErrorMessage(null)

      const data = await studentService.getStudentDashboardData(roll)
      setDashboardData(data)

      // Persist active session in localStorage
      studentService.setStudentSession({
        rollNumber: data.student.rollNumber,
        name: data.student.name,
        className: data.student.className,
        departmentName: data.student.departmentName,
        lastActive: new Date().toISOString(),
      })

      // Sync URL parameter cleanly without page reload
      if (searchParams.get('roll') !== data.student.rollNumber) {
        setSearchParams({ roll: data.student.rollNumber }, { replace: true })
      }
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Unable to load dashboard data. Please try again.'
      setErrorMessage(msg)
      setDashboardData(null)
    } finally {
      setIsLoading(false)
    }
  }, [searchParams, setSearchParams])

  useEffect(() => {
    const taskIdFromUrl = searchParams.get('taskId')
    if (taskIdFromUrl && activeRollNumber) {
      navigate(`/task/${taskIdFromUrl}?roll=${encodeURIComponent(activeRollNumber)}`, { replace: true })
      return
    }

    if (!activeRollNumber) {
      // No active session or query parameter -> redirect to sign in
      navigate('/sign-in?role=student', { replace: true })
      return
    }

    loadData(activeRollNumber)
  }, [activeRollNumber, loadData, navigate, searchParams])

  const dashboardRef = useRef<StudentDashboardData | null>(null)
  dashboardRef.current = dashboardData

  // Targeted Realtime sync for student dashboard (refreshes via student-api / shared Redis cache)
  useEffect(() => {
    const rollToWatch = dashboardData?.student?.rollNumber || activeRollNumber
    if (!rollToWatch) return

    let isSubscribed = true
    let debounceTimer: ReturnType<typeof setTimeout> | null = null

    const scheduleSilentRefresh = () => {
      if (!isSubscribed) return
      if (debounceTimer) clearTimeout(debounceTimer)
      debounceTimer = setTimeout(async () => {
        if (!isSubscribed) return
        try {
          const fresh = await studentService.getStudentDashboardData(rollToWatch)
          if (isSubscribed) setDashboardData(fresh)
        } catch {
          // Keep current view if background refresh fails
        }
      }, 250)
    }

    const canonicalUpper = rollToWatch.trim().toUpperCase()
    const channel = supabase
      .channel(`student-dashboard-realtime-${canonicalUpper}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'task_submissions' },
        (payload: any) => {
          const row = payload.new || payload.old || {}
          const rowRoll = row.roll_number ? String(row.roll_number).trim().toUpperCase() : null
          const currentTasks = dashboardRef.current?.allTasks || []
          const isRelevantTask = row.task_id ? currentTasks.some((t) => t.id === row.task_id) : false
          if (rowRoll === canonicalUpper || (payload.eventType === 'DELETE' && (isRelevantTask || !rowRoll))) {
            scheduleSilentRefresh()
          }
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'tasks' },
        (payload: any) => {
          const row = payload.new || payload.old || {}
          const current = dashboardRef.current
          if (!current) return
          const subjectMatch = row.subject_id && current.subjects.some((s) => s.id === row.subject_id)
          const taskMatch = row.id && current.allTasks.some((t) => t.id === row.id)
          const crMatch = row.cr_id && current.allTasks.some((t) => t.crId === row.cr_id)
          if (subjectMatch || taskMatch || crMatch || payload.eventType === 'DELETE') {
            scheduleSilentRefresh()
          }
        }
      )
      .subscribe()

    return () => {
      isSubscribed = false
      if (debounceTimer) clearTimeout(debounceTimer)
      supabase.removeChannel(channel)
    }
  }, [dashboardData?.student?.rollNumber, activeRollNumber])

  const loadNotifications = useCallback(async (roll: string, silent = false) => {
    try {
      if (!silent) setIsLoadingNotifications(true)
      const res = await notificationService.getStudentNotifications(roll)
      setNotifications(res.notifications || [])
      setUnreadCount(res.unreadCount || 0)
      if (res.classId) {
        setStudentClassId(res.classId)
      }
    } catch (err) {
      console.warn('Failed to load student notifications:', err)
    } finally {
      if (!silent) setIsLoadingNotifications(false)
    }
  }, [])

  useEffect(() => {
    const rollToLoad = dashboardData?.student?.rollNumber || activeRollNumber
    if (!rollToLoad) return
    loadNotifications(rollToLoad)
  }, [dashboardData?.student?.rollNumber, activeRollNumber, loadNotifications])

  useEffect(() => {
    const rollToWatch = dashboardData?.student?.rollNumber || activeRollNumber
    if (!rollToWatch || !studentClassId) return

    const refreshOnNewNotification = () => {
      loadNotifications(rollToWatch, true)
      studentService
        .getStudentDashboardData(rollToWatch)
        .then((fresh) => setDashboardData(fresh))
        .catch(() => {})
    }

    const dbChannel = supabase
      .channel(`student-notifications:${studentClassId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'notifications',
          filter: `class_id=eq.${studentClassId}`,
        },
        () => {
          loadNotifications(rollToWatch, true)
        }
      )
      .subscribe()

    const broadcastChannel = supabase
      .channel(`class-notifications:${studentClassId}`)
      .on('broadcast', { event: 'new_notification' }, refreshOnNewNotification)
      .subscribe()

    return () => {
      supabase.removeChannel(dbChannel)
      supabase.removeChannel(broadcastChannel)
    }
  }, [dashboardData?.student?.rollNumber, activeRollNumber, studentClassId, loadNotifications])

  const handleMarkNotificationRead = async (notificationId: string) => {
    const roll = dashboardData?.student?.rollNumber || activeRollNumber
    if (!roll) return
    setNotifications((prev) =>
      prev.map((n) => (n.id === notificationId ? { ...n, isRead: true } : n))
    )
    setUnreadCount((prev) => Math.max(0, prev - 1))
    try {
      await notificationService.markStudentNotificationRead(roll, notificationId, false)
    } catch {
      loadNotifications(roll, true)
    }
  }

  const handleMarkAllNotificationsRead = async () => {
    const roll = dashboardData?.student?.rollNumber || activeRollNumber
    if (!roll) return
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })))
    setUnreadCount(0)
    try {
      await notificationService.markStudentNotificationRead(roll, undefined, true)
    } catch {
      loadNotifications(roll, true)
    }
  }

  const handleSelectNotification = (notif: AppNotification) => {
    if (notif.taskId) {
      handleSelectTask(notif.taskId)
    }
  }

  const handleSignOut = () => {
    studentService.clearStudentSession()
    navigate('/sign-in?role=student', { replace: true })
  }

  const handleSelectTask = (taskId: string) => {
    setIsMobileSidebarOpen(false)
    navigate(`/task/${taskId}${activeRollNumber ? `?roll=${encodeURIComponent(activeRollNumber)}` : ''}`)
  }

  // Filtered subjects based on search query and active filter
  const displayedSubjects = useMemo(() => {
    if (!dashboardData) return []
    let list: StudentSubjectData[] = dashboardData.subjects

    // Apply search query across subject name, code, and task names
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim()
      list = list.filter(
        (s: StudentSubjectData) =>
          s.name.toLowerCase().includes(q) ||
          (s.code && s.code.toLowerCase().includes(q)) ||
          s.tasks.some(
            (t: StudentTask) =>
              t.name.toLowerCase().includes(q) ||
              (t.description && t.description.toLowerCase().includes(q))
          )
      )
    }

    // Apply category filter
    if (activeFilter === 'pending') {
      list = list.filter((s: StudentSubjectData) => s.tasks.some((t: StudentTask) => !t.isSubmitted))
    } else if (activeFilter === 'submitted') {
      list = list.filter((s: StudentSubjectData) => s.tasks.some((t: StudentTask) => t.isSubmitted))
    } else if (activeFilter === 'due-soon') {
      list = list.filter((s: StudentSubjectData) =>
        s.tasks.some((t: StudentTask) => !t.isSubmitted && t.status === 'due-soon')
      )
    } else if (activeFilter === 'overdue') {
      list = list.filter((s: StudentSubjectData) =>
        s.tasks.some((t: StudentTask) => !t.isSubmitted && t.status === 'overdue')
      )
    }

    return list
  }, [dashboardData, searchQuery, activeFilter])

  // Filtered Other (General) tasks based on search query and active filter
  const displayedOther = useMemo(() => {
    if (!dashboardData?.other) return null
    let list: StudentTask[] = dashboardData.other.tasks

    // Apply search query across task name and description
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim()
      list = list.filter(
        (t: StudentTask) =>
          t.name.toLowerCase().includes(q) ||
          (t.description && t.description.toLowerCase().includes(q))
      )
    }

    // Apply category filter
    if (activeFilter === 'pending') {
      list = list.filter((t: StudentTask) => !t.isSubmitted)
    } else if (activeFilter === 'submitted') {
      list = list.filter((t: StudentTask) => t.isSubmitted)
    } else if (activeFilter === 'due-soon') {
      list = list.filter((t: StudentTask) => !t.isSubmitted && t.status === 'due-soon')
    } else if (activeFilter === 'overdue') {
      list = list.filter((t: StudentTask) => !t.isSubmitted && t.status === 'overdue')
    }

    const submittedCount = list.filter((t) => t.isSubmitted).length
    const totalCount = list.length
    const completionPercentage =
      totalCount > 0 ? Math.round((submittedCount / totalCount) * 100) : 0

    return {
      id: 'other',
      name: 'Other',
      tasks: list,
      submittedCount,
      totalCount,
      completionPercentage,
    }
  }, [dashboardData, searchQuery, activeFilter])

  // Loading State
  if (isLoading && !dashboardData) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex flex-col items-center justify-center p-6 text-center select-none font-sans">
        <div className="w-16 h-16 rounded-2xl bg-white border border-slate-200/80 p-2 shadow-md mb-5 animate-bounce flex items-center justify-center">
          <img
            src={mrLogo}
            alt="Malla Reddy University Logo"
            className="w-full h-full object-contain"
          />
        </div>
        <Loader2 className="w-8 h-8 text-emerald-600 animate-spin mb-3" />
        <h2 className="text-lg font-bold text-slate-900">
          Loading your dashboard...
        </h2>
        <p className="text-xs text-slate-500 mt-1">
          Fetching subjects, coursework assignments, and real-time submission records.
        </p>
      </div>
    )
  }

  // Error State
  if (errorMessage && !dashboardData) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex flex-col items-center justify-center p-6 text-center select-none font-sans">
        <div className="max-w-md w-full bg-white rounded-3xl p-8 border border-slate-200/90 shadow-sm space-y-5">
          <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 border border-rose-100 flex items-center justify-center mx-auto">
            <AlertCircle className="w-6 h-6" />
          </div>

          <div>
            <h2 className="text-lg font-bold text-slate-900">
              Unable to Load Dashboard
            </h2>
            <p className="text-xs text-rose-600 font-medium mt-1.5 leading-relaxed">
              {errorMessage}
            </p>
          </div>

          <div className="pt-2 flex flex-col sm:flex-row gap-2.5 justify-center">
            {activeRollNumber && (
              <button
                type="button"
                onClick={() => loadData(activeRollNumber)}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-sm transition-colors cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" />
                <span>Retry</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                studentService.clearStudentSession()
                navigate('/sign-in?role=student')
              }}
              className="inline-flex items-center justify-center px-4 py-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold transition-colors cursor-pointer"
            >
              Sign In with different Roll No
            </button>
          </div>
        </div>
      </div>
    )
  }

  if (!dashboardData) return null

  const { student, stats } = dashboardData

  return (
    <div className="bg-[#F8FAFC] text-slate-800 min-h-screen flex flex-col font-sans selection:bg-emerald-500 selection:text-white">
      {/* Top Application Header */}
      <StudentHeader
        student={student}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        onSignOut={handleSignOut}
        notifications={notifications}
        unreadCount={unreadCount}
        isLoadingNotifications={isLoadingNotifications}
        onMarkNotificationRead={handleMarkNotificationRead}
        onMarkAllNotificationsRead={handleMarkAllNotificationsRead}
        onSelectNotification={handleSelectNotification}
        onRefreshNotifications={() => activeRollNumber && loadNotifications(activeRollNumber, true)}
      />

      {/* Mobile Top Bar with Navigation Toggle */}
      <div className="md:hidden bg-white border-b border-slate-200 px-3 sm:px-4 py-2 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setIsMobileSidebarOpen(true)}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 px-2.5 py-1.5 rounded-lg transition-colors cursor-pointer shrink-0 whitespace-nowrap"
        >
          <Menu className="w-4 h-4 shrink-0" />
          <span>Student Menu</span>
        </button>
        <span className="text-xs font-bold text-slate-800 truncate whitespace-nowrap">
          {student.sectionName} • {student.rollNumber}
        </span>
      </div>

      {/* Main Layout Container */}
      <div className="flex-1 flex min-w-0">
        {/* Left Desktop Sidebar */}
        <div className="hidden md:flex">
          <StudentSidebar
            student={student}
            subjects={dashboardData.subjects}
            other={dashboardData.other}
            stats={stats}
            activeFilter={activeFilter}
            onSelectFilter={setActiveFilter}
            onSelectTask={handleSelectTask}
          />
        </div>

        {/* Mobile Slide-over Sidebar Drawer */}
        {isMobileSidebarOpen && (
          <div className="fixed inset-0 z-50 md:hidden flex h-dvh">
            <div
              className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs"
              onClick={() => setIsMobileSidebarOpen(false)}
            />
            <div className="relative w-72 max-w-[82vw] bg-white h-full shadow-2xl flex flex-col z-10">
              <div className="p-3 border-b border-slate-100 flex items-center justify-between shrink-0">
                <span className="text-xs font-bold text-slate-900">
                  Navigation
                </span>
                <button
                  type="button"
                  onClick={() => setIsMobileSidebarOpen(false)}
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain">
                <StudentSidebar
                  student={student}
                  subjects={dashboardData.subjects}
                  other={dashboardData.other}
                  stats={stats}
                  activeFilter={activeFilter}
                  onSelectFilter={(f) => {
                    setActiveFilter(f)
                    setIsMobileSidebarOpen(false)
                  }}
                  onSelectTask={handleSelectTask}
                />
              </div>
            </div>
          </div>
        )}

        {/* Main Content Area */}
        <main
          className="flex-1 min-w-0 overflow-y-auto p-3.5 sm:p-6 lg:p-7 space-y-5 sm:space-y-6"
          data-purpose="student-dashboard-main"
        >
          {/* Department Overview & Greeting Header */}
          <section
            className="space-y-1.5 select-none"
            data-purpose="dashboard-greeting-banner"
          >
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 whitespace-nowrap">
                <GraduationCap className="w-3.5 h-3.5 mr-1 shrink-0" />
                Student Dashboard
              </span>
              <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200 whitespace-nowrap">
                {student.departmentName} • {student.sectionName}
              </span>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-1">
              <div className="min-w-0">
                <h2 className="text-xl sm:text-2xl font-extrabold sm:font-black text-slate-900 tracking-tight leading-snug">
                  Department Overview &amp; Task Submissions
                </h2>
                <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                  Track your coursework assignments, other tasks, submissions, and approaching deadlines in real time.
                </p>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center space-x-2.5 shrink-0 self-start sm:self-auto">
                <button
                  type="button"
                  onClick={() => activeRollNumber && loadData(activeRollNumber)}
                  disabled={isLoading}
                  className="inline-flex items-center px-3 sm:px-3.5 py-2 text-xs font-semibold rounded-lg text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 shadow-2xs transition-colors cursor-pointer disabled:opacity-50"
                  title="Reload data from database"
                >
                  <RefreshCw
                    className={`w-4 h-4 mr-1.5 text-slate-500 ${
                      isLoading ? 'animate-spin' : ''
                    }`}
                  />
                  <span>Refresh</span>
                </button>
              </div>
            </div>
          </section>

          {/* 4 Summary Metric Cards */}
          <StudentStats stats={stats} />

          {/* Filter Bar and Status Legend */}
          <StudentFilterBar
            stats={stats}
            activeFilter={activeFilter}
            onFilterChange={setActiveFilter}
          />

          {/* Combined Tasks Content: Subjects and Other */}
          {displayedSubjects.length === 0 && (!displayedOther || displayedOther.tasks.length === 0) ? (
            <div className="py-12 text-center bg-white rounded-2xl border border-slate-200 p-8 space-y-2">
              <p className="text-sm font-semibold text-slate-700">
                {searchQuery.trim()
                  ? `No subjects, coursework, or other tasks matched "${searchQuery}"`
                  : 'No subjects, coursework, or other tasks available for the selected filter.'}
              </p>
              <p className="text-xs text-slate-400">
                Try clearing the search query or switching back to "All".
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('')
                  setActiveFilter('all')
                }}
                className="mt-2 px-3 py-1.5 text-xs font-semibold text-emerald-600 hover:text-emerald-700 bg-emerald-50 rounded-lg transition-colors cursor-pointer"
              >
                Reset Filters
              </button>
            </div>
          ) : (
            <div className="space-y-6">
              {/* SECTION 1: SUBJECTS */}
              <section className="space-y-3.5" data-purpose="subjects-section">
                <div className="flex items-center justify-between pb-1">
                  <div className="flex items-center space-x-2">
                    <BookOpen className="w-4 h-4 text-emerald-600" />
                    <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider">
                      Subjects ({displayedSubjects.length})
                    </h3>
                  </div>
                </div>

                {displayedSubjects.length === 0 ? (
                  <div className="py-8 text-center text-xs text-slate-400 italic bg-white rounded-2xl border border-slate-200">
                    No subject assignments match the selected filter.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 sm:gap-5">
                    {displayedSubjects.map((subject) => (
                      <SubjectCard
                        key={subject.id}
                        subject={subject}
                        filter={activeFilter}
                        onSelectTask={handleSelectTask}
                      />
                    ))}
                  </div>
                )}
              </section>

              {/* SECTION 2: OTHER (GENERAL TASKS CREATED BY CR) */}
              <section id="subj-other" className="space-y-3.5 pt-2" data-purpose="other-tasks-section">
                <div className="flex items-center justify-between pb-1">
                  <div className="flex items-center space-x-2">
                    <FolderKanban className="w-4 h-4 text-indigo-600" />
                    <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider">
                      Other ({displayedOther?.totalCount || 0})
                    </h3>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 sm:gap-5">
                  {displayedOther && (
                    <OtherCard
                      other={displayedOther}
                      filter={activeFilter}
                      onSelectTask={handleSelectTask}
                    />
                  )}
                </div>
              </section>
            </div>
          )}
        </main>
      </div>
    </div>
  )
}

export default StudentDashboardPage
