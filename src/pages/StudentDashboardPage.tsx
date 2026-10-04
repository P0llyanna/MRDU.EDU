import React, { useState, useEffect, useCallback, useMemo } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import {
  Loader2,
  Menu,
  X,
  AlertCircle,
  RefreshCw,
  GraduationCap,
} from 'lucide-react'
import { studentDashboardService } from '../services/studentDashboardService'
import type { StudentDashboardData, StudentSubjectData, StudentTask } from '../types/student'
import { StudentHeader } from '../components/student/StudentHeader'
import { StudentSidebar } from '../components/student/StudentSidebar'
import { StudentStats } from '../components/student/StudentStats'
import { StudentFilterBar } from '../components/student/StudentFilterBar'
import { SubjectCard } from '../components/student/SubjectCard'
import { StudentGuidelines } from '../components/student/StudentGuidelines'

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

  // Determine current active roll number from URL or stored session
  const rollFromUrl = searchParams.get('roll')
  const session = studentDashboardService.getStudentSession()
  const activeRollNumber = rollFromUrl || session?.rollNumber || null

  const loadData = useCallback(async (roll: string) => {
    try {
      setIsLoading(true)
      setErrorMessage(null)

      const data = await studentDashboardService.getStudentDashboardData(roll)
      setDashboardData(data)

      // Persist active session in localStorage
      studentDashboardService.setStudentSession({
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
    if (!activeRollNumber) {
      // No active session or query parameter -> redirect to sign in
      navigate('/sign-in?role=student', { replace: true })
      return
    }

    loadData(activeRollNumber)
  }, [activeRollNumber, loadData, navigate])

  const handleSignOut = () => {
    studentDashboardService.clearStudentSession()
    navigate('/sign-in?role=student', { replace: true })
  }

  const handleSelectSubject = (subjectId: string) => {
    setIsMobileSidebarOpen(false)
    const targetSubject = dashboardData?.subjects.find(
      (s: StudentSubjectData) => s.id === subjectId
    )
    if (!targetSubject) return

    const elementId = `subj-${targetSubject.name.toLowerCase()}`
    const el = document.getElementById(elementId)
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' })
      el.classList.add('ring-2', 'ring-emerald-500', 'ring-offset-2')
      setTimeout(() => {
        el.classList.remove('ring-2', 'ring-emerald-500', 'ring-offset-2')
      }, 2000)
    }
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

  // Loading State
  if (isLoading && !dashboardData) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex flex-col items-center justify-center p-6 text-center select-none font-sans">
        <div className="w-14 h-14 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shadow-lg shadow-emerald-600/25 mb-5 animate-bounce">
          <GraduationCap className="w-8 h-8" />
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
                studentDashboardService.clearStudentSession()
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
      />

      {/* Mobile Top Bar with Navigation Toggle */}
      <div className="md:hidden bg-white border-b border-slate-200 px-4 py-2 flex items-center justify-between">
        <button
          type="button"
          onClick={() => setIsMobileSidebarOpen(true)}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 px-2.5 py-1.5 rounded-lg transition-colors cursor-pointer"
        >
          <Menu className="w-4 h-4" />
          <span>Student Menu</span>
        </button>
        <span className="text-xs font-bold text-slate-800">
          {student.sectionName} • {student.rollNumber}
        </span>
      </div>

      {/* Main Layout Container */}
      <div className="flex-1 flex overflow-hidden">
        {/* Left Desktop Sidebar */}
        <div className="hidden md:flex">
          <StudentSidebar
            student={student}
            subjects={dashboardData.subjects}
            stats={stats}
            activeFilter={activeFilter}
            onSelectFilter={setActiveFilter}
            onSelectSubject={handleSelectSubject}
          />
        </div>

        {/* Mobile Slide-over Sidebar Drawer */}
        {isMobileSidebarOpen && (
          <div className="fixed inset-0 z-50 md:hidden flex">
            <div
              className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs"
              onClick={() => setIsMobileSidebarOpen(false)}
            />
            <div className="relative w-72 bg-white h-full shadow-2xl flex flex-col z-10">
              <div className="p-3 border-b border-slate-100 flex items-center justify-between">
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
              <div className="flex-1 overflow-y-auto">
                <StudentSidebar
                  student={student}
                  subjects={dashboardData.subjects}
                  stats={stats}
                  activeFilter={activeFilter}
                  onSelectFilter={(f) => {
                    setActiveFilter(f)
                    setIsMobileSidebarOpen(false)
                  }}
                  onSelectSubject={handleSelectSubject}
                />
              </div>
            </div>
          </div>
        )}

        {/* Main Content Area */}
        <main
          className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-7 space-y-6"
          data-purpose="student-dashboard-main"
        >
          {/* Department Overview & Greeting Header */}
          <section
            className="space-y-1.5 select-none"
            data-purpose="dashboard-greeting-banner"
          >
            <div className="flex items-center space-x-2">
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                <GraduationCap className="w-3.5 h-3.5 mr-1" />
                Student Dashboard
              </span>
              <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200">
                {student.departmentName} • {student.sectionName}
              </span>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-1">
              <div>
                <h2 className="text-2xl font-black text-slate-900 tracking-tight">
                  Department Overview &amp; Task Submissions
                </h2>
                <p className="text-xs sm:text-sm text-slate-500">
                  Track your {stats.totalSubjects} subject assignments, submissions, and approaching deadlines in real time.
                </p>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center space-x-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => activeRollNumber && loadData(activeRollNumber)}
                  disabled={isLoading}
                  className="inline-flex items-center px-3.5 py-2 text-xs font-semibold rounded-lg text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 shadow-2xs transition-colors cursor-pointer disabled:opacity-50"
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

          {/* Subjects Grid (Responsive 3x2 Grid) */}
          <section
            className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5"
            data-purpose="subjects-and-tasks-grid"
          >
            {displayedSubjects.length === 0 ? (
              <div className="col-span-full py-12 text-center bg-white rounded-2xl border border-slate-200 p-8 space-y-2">
                <p className="text-sm font-semibold text-slate-700">
                  {searchQuery.trim()
                    ? `No subjects or assignments matched "${searchQuery}"`
                    : 'No subjects or assignments available for the selected filter.'}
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
              displayedSubjects.map((subject) => (
                <SubjectCard
                  key={subject.id}
                  subject={subject}
                  filter={activeFilter}
                />
              ))
            )}
          </section>

          {/* Guidelines Footer Section */}
          <div id="subj-guidelines">
            <StudentGuidelines
              rollNumber={student.rollNumber}
              sectionName={student.sectionName}
            />
          </div>
        </main>
      </div>
    </div>
  )
}

export default StudentDashboardPage
