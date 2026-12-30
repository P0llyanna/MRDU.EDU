import React, { useState, useEffect } from 'react'
import { useParams, useNavigate, useSearchParams, useLocation } from 'react-router-dom'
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
  ClipboardList,
  Send,
  Pencil,
  Trash2,
  User,
  ArrowRight,
} from 'lucide-react'
import mrLogo from '../assets/MRlogo.png'
import {
  studentService,
  formatAcademicDate,
  formatFullAcademicDate,
} from '../services/studentService'
import { getSubmitTo } from '../utils/submitTo'
import { FormRenderer, validateStudentFormAnswers } from '../components/FormRenderer'
import type { StudentFormAnswers } from '../types'
import type { TaskDashboardData } from '../types/student'

export const TaskDashboardPage: React.FC = () => {
  const { taskId, shareToken } = useParams<{ taskId?: string; shareToken?: string }>()
  const [searchParams, setSearchParams] = useSearchParams()
  const navigate = useNavigate()
  const location = useLocation()

  const [data, setData] = useState<TaskDashboardData | null>(null)
  const [isLoading, setIsLoading] = useState<boolean>(true)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [errorType, setErrorType] = useState<string | null>(null)
  const [isDatabaseError, setIsDatabaseError] = useState<boolean>(false)

  // Form task submission state
  const [responseDraft, setResponseDraft] = useState<string>('')
  const [formAnswersDraft, setFormAnswersDraft] = useState<StudentFormAnswers>({})
  const [isEditingResponse, setIsEditingResponse] = useState<boolean>(false)
  const [isSubmittingForm, setIsSubmittingForm] = useState<boolean>(false)
  const [isDeletingForm, setIsDeletingForm] = useState<boolean>(false)
  const [showDeleteConfirmModal, setShowDeleteConfirmModal] = useState<boolean>(false)
  const [formSubmitError, setFormSubmitError] = useState<string | null>(null)
  const [formSubmitSuccess, setFormSubmitSuccess] = useState<string | null>(null)

  // Shared Form authentication gate (scoped strictly to this page instance, never persisted)
  const [sharedAuth, setSharedAuth] = useState<{ token: string; rollNumber: string } | null>(null)
  const [sharedRollInput, setSharedRollInput] = useState<string>('')
  const [sharedGateError, setSharedGateError] = useState<string | null>(null)
  const [isVerifyingSharedRoll, setIsVerifyingSharedRoll] = useState<boolean>(false)
  const [shareTokenValidated, setShareTokenValidated] = useState<boolean>(false)

  // Current student roll:
  // - For shared form links (/forms/:shareToken), NEVER reuse URL params or saved localStorage session.
  // - For normal /task/:taskId links, use URL param or saved session.
  const rollFromUrl = searchParams.get('roll')
  const session = studentService.getStudentSession()
  const activeRollNumber = shareToken
    ? (sharedAuth && sharedAuth.token === shareToken ? sharedAuth.rollNumber : null)
    : (rollFromUrl || session?.rollNumber || null)
  const displayedRollNumber = data?.studentStatus?.rollNumber || activeRollNumber
  const effectiveTaskId = data?.task.id || taskId || ''

  const applyLoadedTaskData = (res: TaskDashboardData) => {
    setData(res)
    const resolvedRoll = res.studentStatus?.rollNumber
    if (resolvedRoll && !shareToken) {
      if (rollFromUrl && rollFromUrl !== resolvedRoll) {
        setSearchParams({ roll: resolvedRoll }, { replace: true })
      }
      if (session && session.rollNumber !== resolvedRoll) {
        studentService.setStudentSession({ ...session, rollNumber: resolvedRoll })
      }
    }
    if (res.studentStatus.isSubmitted && (res.studentStatus.responseText || res.studentStatus.formAnswers)) {
      setResponseDraft(res.studentStatus.responseText || '')
      setFormAnswersDraft(res.studentStatus.formAnswers || {})
      setIsEditingResponse(false)
    } else {
      setResponseDraft('')
      setFormAnswersDraft({})
      setIsEditingResponse(true)
    }
  }

  const loadTask = async (id: string, roll: string | null) => {
    try {
      setIsLoading(true)
      setErrorMessage(null)
      setErrorType(null)
      setIsDatabaseError(false)
      const res = await studentService.getTaskDashboardData(id, roll)
      applyLoadedTaskData(res)
    } catch (err: any) {
      const msg = err?.message || 'Unable to load task dashboard.'
      const isDb = err?.type === 'database_error'
      setErrorMessage(msg)
      setErrorType(err?.type || null)
      setIsDatabaseError(isDb)
      setData(null)
    } finally {
      setIsLoading(false)
    }
  }

  const loadSharedTask = async (token: string, roll: string | null) => {
    try {
      setIsLoading(true)
      setErrorMessage(null)
      setErrorType(null)
      setIsDatabaseError(false)
      const result = await studentService.resolveShareToken(token, roll)
      if (result.requiresAuth) {
        setData(null)
        setShareTokenValidated(true)
        return
      }
      applyLoadedTaskData(result.data)
    } catch (err: any) {
      const msg = err?.message || 'Unable to open shared form link.'
      const isDb = err?.type === 'database_error'
      setErrorMessage(msg)
      setErrorType(err?.type || null)
      setIsDatabaseError(isDb)
      setData(null)
    } finally {
      setIsLoading(false)
    }
  }

  const handleSharedRollSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!shareToken) return
    setSharedGateError(null)

    const cleanRoll = sharedRollInput.trim().toUpperCase()
    if (!cleanRoll) {
      setSharedGateError('Please enter your complete roll number.')
      return
    }
    if (/^\d+$/.test(cleanRoll) || !/^[A-Z0-9]*[A-Z]\d+$/.test(cleanRoll)) {
      setSharedGateError(
        'Please enter your complete roll number (e.g. 25EU05R0001). Partial or digit-only roll numbers are not accepted.'
      )
      return
    }

    try {
      setIsVerifyingSharedRoll(true)
      const result = await studentService.resolveShareToken(shareToken, cleanRoll)
      if (result.requiresAuth) {
        setSharedGateError('Please enter your student roll number to continue.')
        return
      }
      const verifiedRoll = result.data.studentStatus?.rollNumber || cleanRoll
      setSharedAuth({ token: shareToken, rollNumber: verifiedRoll })
      setErrorMessage(null)
      setErrorType(null)
      setIsDatabaseError(false)
      applyLoadedTaskData(result.data)
    } catch (err: any) {
      const msg = err?.message || 'Unable to verify roll number.'
      const errType = err?.type || null
      if (errType === 'unauthorized' || errType === 'revoked' || errType === 'database_error') {
        setErrorMessage(msg)
        setErrorType(errType)
        setIsDatabaseError(errType === 'database_error')
        setData(null)
      } else {
        setSharedGateError(msg)
      }
    } finally {
      setIsVerifyingSharedRoll(false)
    }
  }

  const taskEffectRoll = shareToken ? null : activeRollNumber

  useEffect(() => {
    if (shareToken) {
      setSharedRollInput('')
      setSharedGateError(null)
      setShareTokenValidated(false)
      setData(null)
      setErrorMessage(null)
      setErrorType(null)
      setIsDatabaseError(false)
      setFormSubmitError(null)
      setFormSubmitSuccess(null)
      loadSharedTask(shareToken, null)
      return
    }
    if (!taskId) {
      setErrorMessage('Task ID is missing.')
      setErrorType('not_found')
      setIsDatabaseError(false)
      setIsLoading(false)
      return
    }

    loadTask(taskId, taskEffectRoll)
  }, [taskId, shareToken, taskEffectRoll])

  // Refresh task detail when the browser tab regains visibility
  useEffect(() => {
    if (!taskId && !shareToken) return

    let isActive = true
    const handleVisibilityChange = () => {
      if (document.visibilityState !== 'visible' || !isActive) return
      if (shareToken) {
        if (!activeRollNumber) return
        studentService
          .resolveShareToken(shareToken, activeRollNumber)
          .then((res) => {
            if (isActive && !res.requiresAuth) setData(res.data)
          })
          .catch(() => {})
        return
      }
      if (taskId) {
        studentService
          .getTaskDashboardData(taskId, activeRollNumber)
          .then((fresh) => {
            if (isActive) setData(fresh)
          })
          .catch(() => {
            // Keep current view if background refresh fails
          })
      }
    }

    document.addEventListener('visibilitychange', handleVisibilityChange)
    return () => {
      isActive = false
      document.removeEventListener('visibilitychange', handleVisibilityChange)
    }
  }, [taskId, shareToken, activeRollNumber])

  const handleBackToDashboard = () => {
    if ((location.state as { fromStudentDashboard?: boolean } | null)?.fromStudentDashboard) {
      navigate(-1)
      return
    }
    if (displayedRollNumber) {
      navigate(`/student-dashboard?roll=${encodeURIComponent(displayedRollNumber)}`, { replace: true })
    } else {
      navigate('/student-dashboard', { replace: true })
    }
  }

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!data || !effectiveTaskId || !displayedRollNumber) return

    const formSchema = Array.isArray(data.task.formSchema) ? data.task.formSchema : []
    const hasStructuredForm = formSchema.length > 0

    const trimmed = responseDraft.trim()
    if (hasStructuredForm) {
      const validationError = validateStudentFormAnswers(formSchema, formAnswersDraft)
      if (validationError) {
        setFormSubmitError(validationError)
        return
      }
    } else if (!trimmed) {
      setFormSubmitError('Please enter your response before submitting.')
      return
    }

    try {
      setIsSubmittingForm(true)
      setFormSubmitError(null)
      setFormSubmitSuccess(null)

      const wasAlreadySubmitted = data.studentStatus.isSubmitted
      const result = await studentService.submitFormResponse(
        effectiveTaskId,
        displayedRollNumber,
        trimmed,
        hasStructuredForm ? formAnswersDraft : null,
        shareToken || null
      )

      setData((prev) => {
        if (!prev) return prev
        const nextSubmittedCount = wasAlreadySubmitted
          ? prev.stats.submittedCount
          : prev.stats.submittedCount + 1
        const nextPendingCount = Math.max(0, prev.stats.totalStudents - nextSubmittedCount)

        return {
          ...prev,
          studentStatus: {
            rollNumber: prev.studentStatus.rollNumber,
            isSubmitted: true,
            submissionDate: result.submission.submissionDate,
            responseText: result.submission.responseText ?? trimmed,
            formAnswers: result.submission.formAnswers ?? (hasStructuredForm ? formAnswersDraft : null),
            formEvaluation: result.submission.formEvaluation ?? null,
            respondedAt: result.submission.respondedAt ?? new Date().toISOString(),
            status: 'submitted',
          },
          stats: {
            ...prev.stats,
            submittedCount: nextSubmittedCount,
            pendingCount: nextPendingCount,
          },
        }
      })

      setResponseDraft(result.submission.responseText ?? trimmed)
      if (result.submission.formAnswers) {
        setFormAnswersDraft(result.submission.formAnswers)
      }
      setIsEditingResponse(false)
      setFormSubmitSuccess(
        result.isResubmission
          ? 'Your response has been updated and resubmitted.'
          : 'Your response has been submitted successfully.'
      )
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to submit response. Please try again.'
      setFormSubmitError(msg)
    } finally {
      setIsSubmittingForm(false)
    }
  }

  const handleDeleteFormResponse = async () => {
    if (!data || !effectiveTaskId || !displayedRollNumber || !data.studentStatus.isSubmitted) return

    try {
      setIsDeletingForm(true)
      setFormSubmitError(null)
      setFormSubmitSuccess(null)

      await studentService.deleteFormResponse(effectiveTaskId, displayedRollNumber)

      setData((prev) => {
        if (!prev) return prev
        const nextSubmittedCount = Math.max(0, prev.stats.submittedCount - 1)
        const nextPendingCount = Math.max(0, prev.stats.totalStudents - nextSubmittedCount)

        return {
          ...prev,
          studentStatus: {
            rollNumber: prev.studentStatus.rollNumber,
            isSubmitted: false,
            submissionDate: null,
            responseText: null,
            formAnswers: null,
            formEvaluation: null,
            respondedAt: null,
            status: 'pending',
          },
          stats: {
            ...prev.stats,
            submittedCount: nextSubmittedCount,
            pendingCount: nextPendingCount,
          },
        }
      })

      setResponseDraft('')
      setFormAnswersDraft({})
      setIsEditingResponse(true)
      setShowDeleteConfirmModal(false)
      setFormSubmitSuccess('Your response has been deleted. Your task status is now Pending.')
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to delete response. Please try again.'
      setFormSubmitError(msg)
      setShowDeleteConfirmModal(false)
    } finally {
      setIsDeletingForm(false)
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

  // Mandatory Roll-Number Gate for Shared Form Links (/forms/:shareToken)
  if (shareToken && !activeRollNumber && !errorMessage && shareTokenValidated) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col justify-center py-12 sm:px-6 lg:px-8 font-sans selection:bg-emerald-500 selection:text-white">
        <div className="sm:mx-auto sm:w-full sm:max-w-md text-center">
          <div className="inline-flex items-center justify-center gap-3">
            <img
              src={mrLogo}
              alt="Malla Reddy University Logo"
              className="w-14 h-14 object-contain rounded-2xl shadow-md"
            />
            <div className="text-left">
              <span className="font-extrabold text-xl tracking-tight text-slate-900 block leading-tight">
                Academic Portal
              </span>
              <span className="text-xs text-slate-500 block">Shared Form Verification</span>
            </div>
          </div>
        </div>

        <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md px-4">
          <div className="bg-white py-8 px-6 sm:px-8 rounded-3xl border border-slate-200/80 shadow-sm space-y-6">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Form Access Gate
              </span>
              <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                Student Access
              </span>
            </div>

            <div className="text-center space-y-1">
              <h2 className="text-xl font-extrabold text-slate-900">
                Student Roll Number Login
              </h2>
              <p className="text-xs text-slate-500">
                Enter your university roll number to verify your eligibility and open this form.
              </p>
            </div>

            {sharedGateError && (
              <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 flex items-start gap-3 text-xs leading-relaxed">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{sharedGateError}</span>
              </div>
            )}

            <form onSubmit={handleSharedRollSubmit} className="space-y-5" autoComplete="off">
              <div>
                <label
                  htmlFor="sharedRollNumber"
                  className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5"
                >
                  Roll Number
                </label>
                <div className="relative rounded-xl shadow-sm">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                    <User className="w-4 h-4" />
                  </div>
                  <input
                    id="sharedRollNumber"
                    name="sharedRollNumber"
                    type="text"
                    required
                    autoFocus
                    autoComplete="off"
                    value={sharedRollInput}
                    onChange={(e) => setSharedRollInput(e.target.value)}
                    placeholder="e.g. 25EU05R0001"
                    className="block w-full pl-10 pr-3 py-2.5 bg-slate-50/50 border border-slate-200 rounded-xl text-sm placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent font-mono transition-all uppercase"
                  />
                </div>
                <p className="text-[11px] text-slate-400 mt-1.5">
                  Enter your complete assigned roll number (e.g. 25EU05R0001).
                </p>
              </div>

              <button
                type="submit"
                disabled={isVerifyingSharedRoll}
                className="w-full flex justify-center items-center gap-2 py-3 px-4 border border-transparent rounded-xl shadow-sm text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-emerald-500 transition-all cursor-pointer disabled:opacity-50"
              >
                {isVerifyingSharedRoll ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Verifying Roll Number...</span>
                  </>
                ) : (
                  <>
                    <span>Verify &amp; Open Form</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </form>
          </div>
        </div>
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
              {isDatabaseError
                ? 'Database Connection Error'
                : errorType === 'unauthorized'
                ? 'Access Denied'
                : errorType === 'revoked'
                ? 'Link Revoked'
                : 'Task Not Found'}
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
            {shareToken && errorType === 'unauthorized' && (
              <button
                type="button"
                onClick={() => {
                  setSharedAuth(null)
                  setSharedRollInput('')
                  setSharedGateError(null)
                  setErrorMessage(null)
                  setErrorType(null)
                  setShareTokenValidated(true)
                }}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-sm transition-colors cursor-pointer"
              >
                <span>Try Another Roll Number</span>
              </button>
            )}
            {taskId && !shareToken && (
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
        {displayedRollNumber && (
          <div className="flex items-center space-x-2 bg-slate-50 px-3 py-1 rounded-full border border-slate-200 text-xs">
            <span className="text-slate-500 font-medium hidden sm:inline">Student:</span>
            <span className="font-mono font-bold text-slate-900">{displayedRollNumber}</span>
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
              {task.responseType === 'form' && (
                <span className="inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
                  <ClipboardList className="w-3.5 h-3.5 mr-1 text-emerald-700" />
                  Form Task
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

        {/* Form Submission Section (Only for Form tasks) */}
        {task.responseType === 'form' && (
          <section
            className="bg-white rounded-2xl p-5 sm:p-7 border border-emerald-200/90 shadow-2xs space-y-4"
            data-purpose="student-form-submission-card"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div className="flex items-center space-x-2">
                <ClipboardList className="w-4 h-4 text-emerald-600" />
                <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wider">
                  Response Form
                </h2>
              </div>
              {studentStatus.isSubmitted && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                  <CheckCircle2 className="w-3 h-3" />
                  Submitted
                </span>
              )}
            </div>

            {/* Prominent Form Instructions */}
            {(task.formInstructions || !task.formSchema?.length) && (
              <div className="p-4 rounded-xl bg-emerald-50/70 border border-emerald-200/90 space-y-1.5">
                <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-800">
                  Instructions
                </div>
                <p className="text-xs sm:text-sm text-emerald-950 leading-relaxed whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
                  {task.formInstructions || 'Please complete the form below.'}
                </p>
              </div>
            )}

            {formSubmitSuccess && (
              <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-300 text-emerald-900 text-xs font-semibold flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>{formSubmitSuccess}</span>
              </div>
            )}

            {formSubmitError && (
              <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{formSubmitError}</span>
              </div>
            )}

            {!activeRollNumber ? (
              <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs">
                Please sign in with your roll number to submit a response to this form.
              </div>
            ) : studentStatus.isSubmitted && !isEditingResponse ? (
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                      Your Submitted Response
                    </span>
                    {studentStatus.respondedAt && (
                      <span className="text-[11px] text-slate-400">
                        Last updated: {formatFullAcademicDate(studentStatus.respondedAt)}
                      </span>
                    )}
                  </div>
                  {Array.isArray(task.formSchema) && task.formSchema.length > 0 ? (
                    <FormRenderer
                      questions={task.formSchema}
                      answers={studentStatus.formAnswers || formAnswersDraft}
                      onChange={() => {}}
                      readOnly
                      evaluation={studentStatus.formEvaluation || null}
                      showEvaluation={true}
                    />
                  ) : (
                    <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs sm:text-sm text-slate-800 leading-relaxed whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
                      {studentStatus.responseText || responseDraft}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setFormSubmitError(null)
                      setShowDeleteConfirmModal(true)
                    }}
                    disabled={isDeletingForm}
                    className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold transition-colors cursor-pointer disabled:opacity-50 w-full sm:w-auto"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete Response</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setResponseDraft(studentStatus.responseText || responseDraft || '')
                      setFormAnswersDraft(studentStatus.formAnswers || {})
                      setFormSubmitError(null)
                      setFormSubmitSuccess(null)
                      setIsEditingResponse(true)
                    }}
                    className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs transition-colors cursor-pointer w-full sm:w-auto"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    <span>Edit Response / Resubmit</span>
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleFormSubmit} className="space-y-4">
                {Array.isArray(task.formSchema) && task.formSchema.length > 0 ? (
                  <FormRenderer
                    questions={task.formSchema}
                    answers={formAnswersDraft}
                    onChange={setFormAnswersDraft}
                    disabled={isSubmittingForm}
                  />
                ) : (
                  <div>
                    <label
                      htmlFor="student-form-response-input"
                      className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5"
                    >
                      Your Response <span className="text-rose-500">*</span>
                    </label>
                    <textarea
                      id="student-form-response-input"
                      rows={6}
                      required
                      value={responseDraft}
                      onChange={(e) => setResponseDraft(e.target.value)}
                      disabled={isSubmittingForm}
                      placeholder="Type your response clearly here..."
                      className="w-full min-h-[160px] p-3.5 sm:p-4 text-sm text-slate-900 bg-slate-50/70 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 leading-relaxed resize-y disabled:opacity-50 break-words [overflow-wrap:anywhere]"
                    />
                  </div>
                )}

                <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5">
                  {studentStatus.isSubmitted && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setFormSubmitError(null)
                          setShowDeleteConfirmModal(true)
                        }}
                        disabled={isSubmittingForm || isDeletingForm}
                        className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-xs font-bold transition-colors cursor-pointer disabled:opacity-50 w-full sm:w-auto sm:mr-auto"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Delete Response</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setResponseDraft(studentStatus.responseText || '')
                          setFormAnswersDraft(studentStatus.formAnswers || {})
                          setFormSubmitError(null)
                          setIsEditingResponse(false)
                        }}
                        disabled={isSubmittingForm || isDeletingForm}
                        className="px-4 py-2.5 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 w-full sm:w-auto"
                      >
                        Cancel
                      </button>
                    </>
                  )}
                  <button
                    type="submit"
                    disabled={isSubmittingForm}
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold shadow-sm transition-colors cursor-pointer disabled:opacity-50 w-full sm:w-auto"
                  >
                    {isSubmittingForm ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>{studentStatus.isSubmitted ? 'Resubmitting...' : 'Submitting...'}</span>
                      </>
                    ) : (
                      <>
                        <Send className="w-4 h-4" />
                        <span>{studentStatus.isSubmitted ? 'Resubmit Response' : 'Submit Response'}</span>
                      </>
                    )}
                  </button>
                </div>
              </form>
            )}
          </section>
        )}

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

      {/* Delete Response Confirmation Modal */}
      {showDeleteConfirmModal && task.responseType === 'form' && studentStatus.isSubmitted && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-response-modal-title"
        >
          <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-xl p-6 space-y-5">
            <div className="flex items-start gap-3.5">
              <div className="w-10 h-10 rounded-xl bg-rose-50 border border-rose-200 flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5 text-rose-600" />
              </div>
              <div className="space-y-1.5">
                <h3
                  id="delete-response-modal-title"
                  className="text-base font-bold text-slate-900"
                >
                  Delete Submitted Response?
                </h3>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                  Are you sure you want to delete your submitted response? Once deleted, your task status will change back to Pending.
                </p>
              </div>
            </div>

            <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setShowDeleteConfirmModal(false)}
                disabled={isDeletingForm}
                className="px-4 py-2.5 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 w-full sm:w-auto"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteFormResponse}
                disabled={isDeletingForm}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-xs transition-colors cursor-pointer disabled:opacity-50 w-full sm:w-auto"
              >
                {isDeletingForm ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Deleting...</span>
                  </>
                ) : (
                  <>
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Confirm Delete</span>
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

export default TaskDashboardPage
