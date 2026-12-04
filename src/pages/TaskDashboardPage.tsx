import React, { useState, useEffect } from 'react'
import { useParams, useNavigate, useSearchParams } from 'react-router-dom'
import {
  ArrowLeft,
  Calendar,
  Clock,
  CheckCircle2,
  AlertCircle,
  Users,
  FileText,
  BookOpen,
  Loader2,
  RefreshCw,
  GraduationCap,
  UserCheck,
} from 'lucide-react'
import mrLogo from '../assets/MRlogo.png'
import { supabase } from '../services/supabase'
import {
  studentService,
  formatAcademicDate,
  formatFullAcademicDate,
} from '../services/studentService'
import { getSubmitTo } from '../utils/submitTo'
import type { TaskDashboardData } from '../types/student'

export const TaskDashboardPage: React.FC = () => {
  const { taskId } = useParams<{ taskId: string }>()
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()

  const [data, setData] = useState<TaskDashboardData | null>(null)
  const [isLoading, setIsLoading] = useState<boolean>(true)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [isDatabaseError, setIsDatabaseError] = useState<boolean>(false)

  // Current student roll from URL param or saved session
  const rollFromUrl = searchParams.get('roll')
  const session = studentService.getStudentSession()
  const activeRollNumber = rollFromUrl || session?.rollNumber || null

  const loadTask = async (id: string, roll: string | null) => {
    try {
      setIsLoading(true)
      setErrorMessage(null)
      setIsDatabaseError(false)
      const res = await studentService.getTaskDashboardData(id, roll)
      setData(res)
    } catch (err: any) {
      const msg = err?.message || 'Unable to load task dashboard.'
      const isDb = err?.type === 'database_error'
      setErrorMessage(msg)
      setIsDatabaseError(isDb)
      setData(null)
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    if (!taskId) {
      setErrorMessage('Task ID is missing.')
      setIsDatabaseError(false)
      setIsLoading(false)
      return
    }

    loadTask(taskId, activeRollNumber)
  }, [taskId, activeRollNumber])

  // Targeted Realtime sync for this specific task & its submissions
  useEffect(() => {
    if (!taskId) return

    let isSubscribed = true
    let debounceTimer: ReturnType<typeof setTimeout> | null = null

    const scheduleSilentRefresh = () => {
      if (!isSubscribed) return
      if (debounceTimer) clearTimeout(debounceTimer)
      debounceTimer = setTimeout(async () => {
        if (!isSubscribed) return
        try {
          const fresh = await studentService.getTaskDashboardData(taskId, activeRollNumber)
          if (isSubscribed) setData(fresh)
        } catch {
          // Keep current view if background refresh fails
        }
      }, 250)
    }

    const channel = supabase
      .channel(`task-detail-realtime-${taskId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'task_submissions', filter: `task_id=eq.${taskId}` },
        () => scheduleSilentRefresh()
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'tasks', filter: `id=eq.${taskId}` },
        () => scheduleSilentRefresh()
      )
      .subscribe()

    return () => {
      isSubscribed = false
      if (debounceTimer) clearTimeout(debounceTimer)
      supabase.removeChannel(channel)
    }
  }, [taskId, activeRollNumber])

  const handleBackToDashboard = () => {
    if (activeRollNumber) {
      navigate(`/student-dashboard?roll=${encodeURIComponent(activeRollNumber)}`)
    } else {
      navigate('/student-dashboard')
    }
  }

  // Loading State
  if (isLoading) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex flex-col items-center justify-center p-6 text-center select-none font-sans">
        <div className="w-14 h-14 rounded-2xl bg-white border border-slate-200/80 p-2 shadow-md mb-4 animate-bounce flex items-center justify-center">
          <img
            src={mrLogo}
            alt="Malla Reddy University Logo"
            className="w-full h-full object-contain"
          />
        </div>
        <Loader2 className="w-8 h-8 text-emerald-600 animate-spin mb-3" />
        <h2 className="text-base font-bold text-slate-900">Loading task details...</h2>
        <p className="text-xs text-slate-500 mt-1">
          Fetching assignment specifications, deadlines, and real-time class statistics.
        </p>
      </div>
    )
  }

  // Error State
  if (errorMessage || !data) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex flex-col items-center justify-center p-6 text-center select-none font-sans">
        <div className="max-w-md w-full bg-white rounded-3xl p-8 border border-slate-200/90 shadow-sm space-y-5">
          <div
            className={`w-12 h-12 rounded-2xl flex items-center justify-center mx-auto border ${
              isDatabaseError
                ? 'bg-amber-50 text-amber-600 border-amber-200'
                : 'bg-rose-50 text-rose-600 border-rose-100'
            }`}
          >
            <AlertCircle className="w-6 h-6" />
          </div>

          <div>
            <h2 className="text-lg font-bold text-slate-900">
              {isDatabaseError ? 'Database Connection Error' : 'Task Not Found'}
            </h2>
            <p
              className={`text-xs font-medium mt-1.5 leading-relaxed ${
                isDatabaseError ? 'text-amber-800' : 'text-rose-600'
              }`}
            >
              {errorMessage || (isDatabaseError ? 'Unable to connect to academic database. Please try again.' : 'Task not found.')}
            </p>
          </div>

          <div className="pt-2 flex flex-col sm:flex-row gap-2.5 justify-center">
            {taskId && (
              <button
                type="button"
                onClick={() => loadTask(taskId, activeRollNumber)}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-sm transition-colors cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" />
                <span>Retry</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleBackToDashboard}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back to Student Dashboard</span>
            </button>
          </div>
        </div>
      </div>
    )
  }

  const { task, studentStatus, stats } = data
  const completionPercentage =
    stats.totalStudents > 0
      ? Math.round((stats.submittedCount / stats.totalStudents) * 100)
      : 0

  return (
    <div className="bg-[#F8FAFC] text-slate-800 min-h-screen flex flex-col font-sans selection:bg-emerald-500 selection:text-white">
      {/* Top Application Header */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-40 px-4 sm:px-6 py-2.5 flex items-center justify-between shadow-xs select-none">
        <div className="flex items-center space-x-3">
          <img
            src={mrLogo}
            alt="Malla Reddy University Logo"
            className="w-9 h-9 object-contain rounded-xl shadow-xs shrink-0"
          />
          <div>
            <div className="flex items-center space-x-2">
              <span className="text-sm font-bold text-slate-900 leading-tight">
                Task Dashboard
              </span>
              {task.className && (
                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                  {task.className}
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-500 font-medium">
              Student Academic Portal • Task Detail
            </p>
          </div>
        </div>

        {/* Student Profile Pill */}
        {activeRollNumber && (
          <div className="flex items-center space-x-2 bg-slate-50 px-3 py-1 rounded-full border border-slate-200 text-xs">
            <span className="text-slate-500 font-medium hidden sm:inline">Student:</span>
            <span className="font-mono font-bold text-slate-900">{activeRollNumber}</span>
          </div>
        )}
      </header>

      {/* Main Content Area */}
      <main className="flex-1 w-full p-4 sm:p-6 lg:p-8 space-y-6">
        {/* Navigation Action Back Button */}
        <div>
          <button
            type="button"
            onClick={handleBackToDashboard}
            className="inline-flex items-center space-x-2 text-xs sm:text-sm font-semibold text-slate-600 hover:text-emerald-700 hover:bg-slate-100/80 px-3 py-1.5 rounded-lg transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Student Dashboard</span>
          </button>
        </div>

        {/* Task Header & Subject Metadata Card */}
        <section
          className="bg-white rounded-2xl p-6 sm:p-7 border border-slate-200 shadow-2xs space-y-5"
          data-purpose="task-header-card"
        >
          {/* Subject Badge & Due Date Indicator */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center space-x-2">
              <span className="inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-bold bg-slate-100 text-slate-700 border border-slate-200">
                <BookOpen className="w-3.5 h-3.5 mr-1.5 text-emerald-600" />
                {task.subjectCode ? `${task.subjectCode} — ` : ''}
                {task.subjectName && !task.subjectName.toLowerCase().includes('general') ? task.subjectName : 'Other'}
              </span>
              {task.className && (
                <span className="inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200">
                  <GraduationCap className="w-3.5 h-3.5 mr-1 text-emerald-600" />
                  {task.className}
                </span>
              )}
            </div>

            {/* Badges: Due Date & Submit to */}
            <div className="flex flex-wrap items-center gap-2">
              {/* Due Date Display */}
              <div className="inline-flex items-center space-x-1.5 text-xs text-slate-600 bg-slate-50 px-3 py-1 rounded-lg border border-slate-200 font-medium">
                <Calendar className="w-3.5 h-3.5 text-slate-500" />
                <span>
                  {task.dueDate
                    ? `Due: ${formatFullAcademicDate(task.dueDate)}`
                    : 'Due: No deadline specified'}
                </span>
              </div>

              {/* Submit to Display */}
              <div className="inline-flex items-center space-x-1.5 text-xs text-slate-700 bg-slate-50 px-3 py-1 rounded-lg border border-slate-200 font-medium">
                <UserCheck className="w-3.5 h-3.5 text-emerald-600" />
                <span>
                  Submit to:{' '}
                  <span className="font-bold text-slate-900">
                    {getSubmitTo(task.assignedTo)}
                  </span>
                </span>
              </div>
            </div>
          </div>

          {/* Task Title */}
          <div>
            <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight leading-snug">
              {task.name}
            </h1>
          </div>

          {/* Personal Submission Status Banner */}
          <div className="pt-1" data-purpose="personal-status-banner">
            <div className="text-[11px] font-bold tracking-wider text-slate-400 uppercase mb-2">
              Your Submission Status
            </div>

            {studentStatus.isSubmitted ? (
              <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 flex items-start space-x-3">
                <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0 mt-0.5">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 stroke-[2.5]" />
                </div>
                <div className="space-y-0.5">
                  <div className="text-sm font-bold text-emerald-950">
                    Submitted on {formatAcademicDate(studentStatus.submissionDate) || 'Record Verified'}
                  </div>
                  <p className="text-xs text-emerald-800">
                    Your submission has been verified and registered by your Class Representative.
                  </p>
                </div>
              </div>
            ) : studentStatus.status === 'overdue' ? (
              <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 flex items-start space-x-3">
                <div className="w-8 h-8 rounded-lg bg-rose-100 text-rose-700 flex items-center justify-center shrink-0 mt-0.5">
                  <AlertCircle className="w-5 h-5 text-rose-600 stroke-[2.5]" />
                </div>
                <div className="space-y-0.5">
                  <div className="text-sm font-bold text-rose-950">
                    Overdue
                  </div>
                  <p className="text-xs text-rose-800">
                    The deadline for this task was {formatAcademicDate(task.dueDate)} and has passed without a recorded submission. Contact your CR if you have submitted outside the portal.
                  </p>
                </div>
              </div>
            ) : (
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex items-start space-x-3">
                <div className="w-8 h-8 rounded-lg bg-slate-200 text-slate-700 flex items-center justify-center shrink-0 mt-0.5">
                  <Clock className="w-5 h-5 text-slate-600 stroke-[2.5]" />
                </div>
                <div className="space-y-0.5">
                  <div className="text-sm font-bold text-slate-900">
                    Pending
                  </div>
                  <p className="text-xs text-slate-600">
                    You have not submitted this task yet. Please submit your coursework before the due date ({formatAcademicDate(task.dueDate) || 'deadline'}).
                  </p>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Task Description Section */}
        <section
          className="bg-white rounded-2xl p-6 sm:p-7 border border-slate-200 shadow-2xs space-y-3"
          data-purpose="task-description-card"
        >
          <div className="flex items-center space-x-2 border-b border-slate-100 pb-3">
            <FileText className="w-4 h-4 text-emerald-600" />
            <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wider">
              Description
            </h2>
          </div>

          {task.description && task.description.trim() ? (
            <div className="text-xs sm:text-sm text-slate-700 leading-relaxed whitespace-pre-wrap break-words [overflow-wrap:anywhere] pt-1">
              {task.description}
            </div>
          ) : (
            <div className="py-6 text-center text-xs text-slate-400 italic bg-slate-50/50 rounded-xl border border-dashed border-slate-200">
              No description provided.
            </div>
          )}
        </section>

        {/* Class Statistics Section */}
        <section
          className="bg-white rounded-2xl p-6 sm:p-7 border border-slate-200 shadow-2xs space-y-5"
          data-purpose="task-statistics-card"
        >
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 border-b border-slate-100 pb-3">
            <div className="flex items-center space-x-2">
              <Users className="w-4 h-4 text-emerald-600" />
              <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wider">
                Task Statistics
              </h2>
            </div>
            <span className="text-xs text-slate-500 font-medium">
              Class Scope: {task.className || 'Assigned Section'}
            </span>
          </div>

          {stats.totalStudents === 0 ? (
            <div className="py-6 text-center text-xs text-slate-400 italic bg-slate-50/50 rounded-xl border border-dashed border-slate-200">
              No students are currently assigned to this task.
            </div>
          ) : (
            <>
              {/* 3 Metric Summary Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                {/* Metric 1: Total Students */}
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/90 text-center sm:text-left">
                  <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                    Total Students
                  </div>
                  <div className="text-2xl sm:text-3xl font-extrabold text-slate-900 mt-1">
                    {stats.totalStudents}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5">
                    Eligible Students
                  </div>
                </div>

                {/* Metric 2: Submitted Students */}
                <div className="p-4 rounded-xl bg-emerald-50/70 border border-emerald-200 text-center sm:text-left">
                  <div className="text-[11px] font-bold text-emerald-700 uppercase tracking-wider">
                    Submitted
                  </div>
                  <div className="text-2xl sm:text-3xl font-extrabold text-emerald-700 mt-1">
                    {stats.submittedCount}
                  </div>
                  <div className="text-[11px] text-emerald-600 font-medium mt-0.5">
                    {completionPercentage}% of Class
                  </div>
                </div>

                {/* Metric 3: Pending Students */}
                <div className="p-4 rounded-xl bg-amber-50/60 border border-amber-200 text-center sm:text-left">
                  <div className="text-[11px] font-bold text-amber-700 uppercase tracking-wider">
                    Pending
                  </div>
                  <div className="text-2xl sm:text-3xl font-extrabold text-amber-700 mt-1">
                    {stats.pendingCount}
                  </div>
                  <div className="text-[11px] text-amber-600 font-medium mt-0.5">
                    Awaiting Submission
                  </div>
                </div>
              </div>

              {/* Completion Progress Bar */}
              <div className="pt-2 space-y-1.5">
                <div className="flex items-center justify-between text-xs text-slate-600">
                  <span className="font-medium">Class Submission Rate</span>
                  <span className="font-bold text-slate-900">
                    {stats.submittedCount} / {stats.totalStudents} ({completionPercentage}%)
                  </span>
                </div>
                <div className="w-full bg-slate-200 h-2 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-emerald-500 rounded-full transition-all duration-500"
                    style={{ width: `${completionPercentage}%` }}
                  />
                </div>
              </div>
            </>
          )}
        </section>
      </main>
    </div>
  )
}

export default TaskDashboardPage
