import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  LayoutDashboard,
  Clock,
  History,
  AlertCircle,
  HelpCircle,
  ChevronRight,
  Check,
} from 'lucide-react'
import type { StudentInfo, StudentSubjectData, StudentOtherData, StudentDashboardStats } from '../../types/student'
import { formatAcademicDate, isAssignmentOverdue } from '../../services/studentService'
import { getSubmitTo } from '../../utils/submitTo'

interface StudentSidebarProps {
  student: StudentInfo
  subjects: StudentSubjectData[]
  other?: StudentOtherData
  stats: StudentDashboardStats
  activeFilter: string
  onSelectFilter: (filter: string) => void
  onSelectTask?: (taskId: string) => void
}

export const StudentSidebar: React.FC<StudentSidebarProps> = ({
  student,
  subjects,
  other,
  stats,
  activeFilter,
  onSelectFilter,
  onSelectTask,
}) => {
  const navigate = useNavigate()

  // Independent expand/collapse state for each subject (VS Code file explorer style)
  const [expandedSubjects, setExpandedSubjects] = useState<Record<string, boolean>>({})
  const [isOtherExpanded, setIsOtherExpanded] = useState<boolean>(false)

  // Local sidebar-only expand/collapse toggles (no page navigation or card scrolling)
  const toggleSubject = (subjectId: string) => {
    setExpandedSubjects((prev) => ({
      ...prev,
      [subjectId]: !prev[subjectId],
    }))
  }

  const toggleOther = () => {
    setIsOtherExpanded((prev) => !prev)
  }

  const handleTaskClick = (taskId: string, e: React.MouseEvent) => {
    e.stopPropagation()
    if (onSelectTask) {
      onSelectTask(taskId)
    } else {
      const roll = student?.rollNumber
      navigate(`/task/${taskId}${roll ? `?roll=${encodeURIComponent(roll)}` : ''}`)
    }
  }

  return (
    <aside
      className="w-72 bg-white border-r border-slate-200 flex flex-col justify-between shrink-0 overflow-y-auto select-none"
      data-purpose="student-navigation-sidebar"
    >
      <div className="p-3.5 sm:p-4 space-y-5">
        {/* Student Identity Card */}
        <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200/90 shadow-2xs space-y-2">
          <div className="text-[10px] font-bold tracking-wider text-slate-400 uppercase">
            Student Identity
          </div>

          <div className="space-y-0.5">
            <div className="text-sm font-bold text-slate-900 leading-snug">
              {student.departmentName}
            </div>
            <div className="text-xs font-semibold text-slate-600 leading-snug">
              {student.sectionName || student.className}
            </div>
          </div>

          <div className="pt-2 border-t border-slate-200 flex items-center justify-between text-xs">
            <span className="text-slate-500 font-medium">Roll Number:</span>
            <span className="font-mono text-xs font-bold text-slate-900 bg-white px-2 py-0.5 rounded border border-slate-200 shadow-2xs">
              {student.rollNumber}
            </span>
          </div>
        </div>

        {/* Primary Navigation */}
        <nav className="space-y-1" data-purpose="primary-navigation">
          {/* Active 'My Dashboard' (All) */}
          <button
            type="button"
            onClick={() => onSelectFilter('all')}
            className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-[13px] font-semibold transition-colors cursor-pointer ${
              activeFilter === 'all'
                ? 'text-white bg-emerald-600 shadow-sm'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              <LayoutDashboard className="w-4 h-4 shrink-0" />
              <span className="whitespace-nowrap">My Dashboard</span>
            </div>
            <span
              className={`text-[11px] px-2 py-0.5 rounded-full font-bold shrink-0 whitespace-nowrap ${
                activeFilter === 'all' ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
              }`}
            >
              {stats.totalSubjects}
            </span>
          </button>

          {/* Upcoming Deadlines */}
          <button
            type="button"
            onClick={() => onSelectFilter('due-soon')}
            className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-[13px] font-medium transition-colors cursor-pointer ${
              activeFilter === 'due-soon'
                ? 'text-amber-800 bg-amber-100/90 font-semibold'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              <Clock className="w-4 h-4 text-amber-500 shrink-0" />
              <span className="whitespace-nowrap">Upcoming Deadlines</span>
            </div>
            <span className="bg-amber-100 text-amber-800 text-[10.5px] font-bold px-2 py-0.5 rounded-full border border-amber-200 shrink-0 whitespace-nowrap">
              {stats.urgentCount} Urgent
            </span>
          </button>

          {/* Overdue Deadlines Filter */}
          <button
            type="button"
            onClick={() => onSelectFilter('overdue')}
            className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-[13px] font-medium transition-colors cursor-pointer ${
              activeFilter === 'overdue'
                ? 'text-rose-800 bg-rose-100/90 font-semibold border border-rose-200'
                : 'text-slate-600 hover:bg-rose-50/60 hover:text-rose-700'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              <AlertCircle
                className={`w-4 h-4 shrink-0 ${
                  activeFilter === 'overdue' ? 'text-rose-600' : 'text-rose-500'
                }`}
              />
              <span className="whitespace-nowrap">Overdue Tasks</span>
            </div>
            <span
              className={`text-[10.5px] font-bold px-2 py-0.5 rounded-full border shrink-0 whitespace-nowrap ${
                stats.overdueCount > 0
                  ? 'bg-rose-100 text-rose-800 border-rose-200'
                  : 'bg-slate-100 text-slate-500 border-slate-200'
              }`}
            >
              {stats.overdueCount} Overdue
            </span>
          </button>

          {/* Submission History */}
          <button
            type="button"
            onClick={() => onSelectFilter('submitted')}
            className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-[13px] font-medium transition-colors cursor-pointer ${
              activeFilter === 'submitted'
                ? 'text-emerald-800 bg-emerald-100/90 font-semibold'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              <History className="w-4 h-4 text-emerald-600 shrink-0" />
              <span className="whitespace-nowrap">Submission History</span>
            </div>
            <span className="text-[11px] text-slate-500 font-mono font-bold shrink-0 px-1.5">
              {stats.submittedCount}
            </span>
          </button>
        </nav>

        {/* Expandable Department Subjects List (VS Code file explorer style) */}
        <div className="pt-2">
          <div className="flex items-center justify-between px-1 mb-2">
            <h2 className="text-[11px] font-bold tracking-wider text-slate-400 uppercase">
              Department Subjects ({subjects.length})
            </h2>
          </div>

          {subjects.length === 0 ? (
            <div className="text-xs text-slate-400 italic px-2 py-2">
              No subjects registered yet
            </div>
          ) : (
            <div className="space-y-1.5 text-xs">
              {subjects.map((subj) => {
                const isExpanded = !!expandedSubjects[subj.id]
                const displayName = subj.name || subj.code || 'Subject'

                return (
                  <div key={subj.id} className="rounded-lg overflow-hidden">
                    {/* Expandable Subject Row */}
                    <button
                      type="button"
                      onClick={() => toggleSubject(subj.id)}
                      className="w-full group flex items-center justify-between px-2.5 py-2 rounded-lg text-slate-700 hover:bg-slate-100/80 transition-colors text-left cursor-pointer"
                      aria-expanded={isExpanded}
                    >
                      <div className="flex items-center space-x-2 min-w-0">
                        {/* VS Code chevron arrow: ▸ when collapsed, ▾ when expanded with smooth 90deg rotation */}
                        <ChevronRight
                          className={`w-3.5 h-3.5 text-slate-400 group-hover:text-slate-600 transition-transform duration-200 shrink-0 ${
                            isExpanded ? 'rotate-90 text-slate-700' : 'rotate-0'
                          }`}
                        />
                        <span
                          className="font-bold text-slate-800 group-hover:text-emerald-700 truncate"
                          title={subj.code && subj.code !== subj.name ? `${subj.name} (${subj.code})` : subj.name}
                        >
                          {displayName}
                        </span>
                      </div>

                      {/* Subject-level progress badge */}
                      <span className="text-[11px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 group-hover:bg-white border border-slate-200/80 shrink-0">
                        {subj.submittedCount}/{subj.totalCount}
                      </span>
                    </button>

                    {/* Smooth expanding container for task cards */}
                    <div
                      className={`grid transition-all duration-200 ease-in-out ${
                        isExpanded ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
                      }`}
                    >
                      <div className="overflow-hidden">
                        <div className="ml-5 pl-2.5 border-l border-slate-200/90 my-1 space-y-1.5">
                          {subj.tasks.length === 0 ? (
                            <div className="text-[11px] text-slate-400 italic py-1 px-1">
                              No assignments
                            </div>
                          ) : (
                            subj.tasks.map((task) => {
                              const isSubmitted = task.isSubmitted
                              const isOverdue =
                                !isSubmitted &&
                                (task.status === 'overdue' || isAssignmentOverdue(task.dueDate))

                              // Priority: Submitted (Green) > Overdue (Red) > Pending (Grey)
                              let statusBadge = {
                                container:
                                  'bg-slate-50 border-slate-200/90 hover:bg-slate-100/90 hover:border-slate-300 text-slate-800',
                                icon: (
                                  <span className="w-1.5 h-1.5 rounded-full bg-slate-400 shrink-0 mt-1" />
                                ),
                                dateText: task.dueDate
                                  ? `Due: ${formatAcademicDate(task.dueDate)}`
                                  : 'Due: No deadline',
                                dateColor: 'text-slate-500',
                              }

                              if (isSubmitted) {
                                statusBadge = {
                                  container:
                                    'bg-emerald-50/70 border-emerald-200/90 hover:bg-emerald-100/80 hover:border-emerald-300 text-emerald-950',
                                  icon: (
                                    <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5 stroke-[2.5]" />
                                  ),
                                  dateText: task.submissionDate
                                    ? `Submitted: ${formatAcademicDate(task.submissionDate)}`
                                    : 'Submitted: Verified',
                                  dateColor: 'text-emerald-700 font-medium',
                                }
                              } else if (isOverdue) {
                                statusBadge = {
                                  container:
                                    'bg-rose-50/70 border-rose-200/90 hover:bg-rose-100/80 hover:border-rose-300 text-rose-950',
                                  icon: (
                                    <AlertCircle className="w-3.5 h-3.5 text-rose-500 shrink-0 mt-0.5" />
                                  ),
                                  dateText: task.dueDate
                                    ? `Due: ${formatAcademicDate(task.dueDate)}`
                                    : 'Due: Deadline passed',
                                  dateColor: 'text-rose-600 font-medium',
                                }
                              }

                              return (
                                <button
                                  key={task.id}
                                  type="button"
                                  onClick={(e) => handleTaskClick(task.id, e)}
                                  className={`w-full text-left p-2 rounded-lg border transition-all cursor-pointer group space-y-0.5 block ${statusBadge.container}`}
                                  title={`Click to view Task Dashboard for ${task.name}`}
                                >
                                  <div className="flex items-start space-x-1.5 min-w-0">
                                    <span className="shrink-0">{statusBadge.icon}</span>
                                    <span className="text-xs font-semibold leading-snug truncate group-hover:text-emerald-700 transition-colors">
                                      {task.name}
                                    </span>
                                  </div>
                                  <div
                                    className={`text-[11px] pl-5 font-medium leading-none ${statusBadge.dateColor}`}
                                  >
                                    {statusBadge.dateText}
                                  </div>
                                  <div className="text-[10px] pl-5 text-slate-500 font-normal leading-none pt-0.5 truncate">
                                    Submit to: {getSubmitTo(task.assignedTo)}
                                  </div>
                                </button>
                              )
                            })
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>

        {/* Expandable Other Section (General Tasks created by CR) */}
        <div className="pt-3 border-t border-slate-100">
          <div className="flex items-center justify-between px-1 mb-2">
            <h2 className="text-[11px] font-bold tracking-wider text-slate-400 uppercase">
              Other ({other?.totalCount || 0})
            </h2>
          </div>

          <div className="rounded-lg overflow-hidden">
            {/* Expandable Other Row */}
            <button
              type="button"
              onClick={toggleOther}
              className="w-full group flex items-center justify-between px-2.5 py-2 rounded-lg text-slate-700 hover:bg-slate-100/80 transition-colors text-left cursor-pointer"
              aria-expanded={isOtherExpanded}
            >
              <div className="flex items-center space-x-2 min-w-0">
                <ChevronRight
                  className={`w-3.5 h-3.5 text-slate-400 group-hover:text-slate-600 transition-transform duration-200 shrink-0 ${
                    isOtherExpanded ? 'rotate-90 text-slate-700' : 'rotate-0'
                  }`}
                />
                <span className="font-bold text-slate-800 group-hover:text-emerald-700 truncate">
                  Other
                </span>
              </div>

              {/* Other-level progress badge */}
              <span className="text-[11px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 group-hover:bg-white border border-slate-200/80 shrink-0">
                {other?.submittedCount || 0}/{other?.totalCount || 0}
              </span>
            </button>

            {/* Smooth expanding container for task cards */}
            <div
              className={`grid transition-all duration-200 ease-in-out ${
                isOtherExpanded ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
              }`}
            >
              <div className="overflow-hidden">
                <div className="ml-5 pl-2.5 border-l border-slate-200/90 my-1 space-y-1.5">
                  {!other || other.tasks.length === 0 ? (
                    <div className="text-[11px] text-slate-400 italic py-1 px-1">
                      No other tasks
                    </div>
                  ) : (
                    other.tasks.map((task) => {
                      const isSubmitted = task.isSubmitted
                      const isOverdue =
                        !isSubmitted &&
                        (task.status === 'overdue' || isAssignmentOverdue(task.dueDate))

                      // Priority: Submitted (Green) > Overdue (Red) > Pending (Grey)
                      let statusBadge = {
                        container:
                          'bg-slate-50 border-slate-200/90 hover:bg-slate-100/90 hover:border-slate-300 text-slate-800',
                        icon: (
                          <span className="w-1.5 h-1.5 rounded-full bg-slate-400 shrink-0 mt-1" />
                        ),
                        dateText: task.dueDate
                          ? `Due: ${formatAcademicDate(task.dueDate)}`
                          : 'Due: No deadline',
                        dateColor: 'text-slate-500',
                      }

                      if (isSubmitted) {
                        statusBadge = {
                          container:
                            'bg-emerald-50/70 border-emerald-200/90 hover:bg-emerald-100/80 hover:border-emerald-300 text-emerald-950',
                          icon: (
                            <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5 stroke-[2.5]" />
                          ),
                          dateText: task.submissionDate
                            ? `Submitted: ${formatAcademicDate(task.submissionDate)}`
                            : 'Submitted: Verified',
                          dateColor: 'text-emerald-700 font-medium',
                        }
                      } else if (isOverdue) {
                        statusBadge = {
                          container:
                            'bg-rose-50/70 border-rose-200/90 hover:bg-rose-100/80 hover:border-rose-300 text-rose-950',
                          icon: (
                            <AlertCircle className="w-3.5 h-3.5 text-rose-500 shrink-0 mt-0.5" />
                          ),
                          dateText: task.dueDate
                            ? `Due: ${formatAcademicDate(task.dueDate)}`
                            : 'Due: Deadline passed',
                          dateColor: 'text-rose-600 font-medium',
                        }
                      }

                      return (
                        <button
                          key={task.id}
                          type="button"
                          onClick={(e) => handleTaskClick(task.id, e)}
                          className={`w-full text-left p-2 rounded-lg border transition-all cursor-pointer group space-y-0.5 block ${statusBadge.container}`}
                          title={`Click to view Task Dashboard for ${task.name}`}
                        >
                          <div className="flex items-start space-x-1.5 min-w-0">
                            <span className="shrink-0">{statusBadge.icon}</span>
                            <span className="text-xs font-semibold leading-snug truncate group-hover:text-emerald-700 transition-colors">
                              {task.name}
                            </span>
                          </div>
                          <div
                            className={`text-[11px] pl-5 font-medium leading-none ${statusBadge.dateColor}`}
                          >
                            {statusBadge.dateText}
                          </div>
                          <div className="text-[10px] pl-5 text-slate-500 font-normal leading-none pt-0.5 truncate">
                            Submit to: {getSubmitTo(task.assignedTo)}
                          </div>
                        </button>
                      )
                    })
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Sidebar Support / CR Help Card Footer */}
      <div className="p-3 border-t border-slate-200 bg-slate-50/70 m-3 rounded-xl flex items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 shrink-0">
          <span className="flex h-2 w-2 relative shrink-0">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
            <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
          </span>
          <span className="text-slate-600 font-medium whitespace-nowrap">CR Desk Active</span>
        </div>
        <div className="flex items-center gap-1 text-emerald-600 font-semibold text-xs min-w-0">
          <HelpCircle className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">Section {student.sectionName}</span>
        </div>
      </div>
    </aside>
  )
}
