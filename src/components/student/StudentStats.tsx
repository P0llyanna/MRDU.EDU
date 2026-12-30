import React, { useState } from 'react'
import {
  CheckCircle2,
  ClipboardList,
  AlertTriangle,
  ChevronDown,
  ChevronRight,
  Calendar,
  BookOpen,
  FolderKanban,
} from 'lucide-react'
import type { StudentDashboardStats, StudentTask } from '../../types/student'
import { formatAcademicDate } from '../../services/studentService'

interface StudentStatsProps {
  stats: StudentDashboardStats
  urgentTasks?: StudentTask[]
  onScrollToSubjects?: () => void
  onScrollToPending?: () => void
  onSelectTask?: (taskId: string) => void
}

export const StudentStats: React.FC<StudentStatsProps> = ({
  stats,
  urgentTasks = [],
  onScrollToSubjects,
  onScrollToPending,
  onSelectTask,
}) => {
  const [isUrgentExpanded, setIsUrgentExpanded] = useState(false)

  return (
    <section
      className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-4 items-start"
      data-purpose="summary-metric-cards"
    >
      {/* Metric 1: Submitted Tasks */}
      <button
        type="button"
        onClick={onScrollToSubjects}
        className="w-full text-left bg-white rounded-2xl p-3.5 sm:p-5 border border-slate-200/90 hover:border-emerald-300 shadow-2xs hover:shadow-xs active:scale-[0.99] transition-all flex items-center justify-between gap-2 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
        title="Jump to Subjects"
      >
        <div className="min-w-0">
          <div className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-emerald-600 leading-tight">
            Submitted Tasks
          </div>
          <div className="text-2xl sm:text-3xl font-extrabold text-slate-900 mt-1">
            {stats.submittedCount}{' '}
            <span className="text-sm sm:text-lg font-semibold text-slate-400">
              / {stats.totalAssignments}
            </span>
          </div>
          <div className="text-[10px] sm:text-[11px] text-emerald-600 font-medium mt-0.5 leading-tight">
            {stats.completionPercentage}% Completed
          </div>
        </div>
        <div className="w-9 h-9 sm:w-12 sm:h-12 rounded-xl bg-emerald-50 text-emerald-600 border border-emerald-100 flex items-center justify-center shrink-0">
          <CheckCircle2 className="w-4 h-4 sm:w-6 sm:h-6" />
        </div>
      </button>

      {/* Metric 2: Pending Tasks */}
      <button
        type="button"
        onClick={onScrollToPending}
        className="w-full text-left bg-white rounded-2xl p-3.5 sm:p-5 border border-slate-200/90 hover:border-slate-300 shadow-2xs hover:shadow-xs active:scale-[0.99] transition-all flex items-center justify-between gap-2 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
        title="Jump to Pending Tasks"
      >
        <div className="min-w-0">
          <div className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-slate-500 leading-tight">
            Pending Tasks
          </div>
          <div className="text-2xl sm:text-3xl font-extrabold text-slate-900 mt-1">
            {stats.pendingCount}
          </div>
          <div className="text-[10px] sm:text-[11px] text-slate-400 mt-0.5 leading-tight">
            Requires Submission
          </div>
        </div>
        <div className="w-9 h-9 sm:w-12 sm:h-12 rounded-xl bg-slate-100 text-slate-600 border border-slate-200 flex items-center justify-center shrink-0">
          <ClipboardList className="w-4 h-4 sm:w-6 sm:h-6" />
        </div>
      </button>

      {/* Metric 3: Expandable Urgent Deadlines */}
      <div className="col-span-2 sm:col-span-1 bg-white rounded-2xl border border-amber-200/80 hover:border-amber-300 shadow-2xs hover:shadow-xs transition-all overflow-hidden">
        <button
          type="button"
          onClick={() => setIsUrgentExpanded((prev) => !prev)}
          aria-expanded={isUrgentExpanded}
          className="w-full text-left p-3.5 sm:p-5 flex items-center justify-between gap-2 cursor-pointer active:bg-amber-50/40 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
          title={isUrgentExpanded ? 'Collapse Urgent Tasks' : 'Expand Urgent Tasks'}
        >
          <div className="min-w-0">
            <div className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-amber-600 leading-tight">
              Urgent (≤ 3 Days)
            </div>
            <div className="text-2xl sm:text-3xl font-extrabold text-amber-600 mt-1">
              {stats.urgentCount}
            </div>
            <div className="text-[10px] sm:text-[11px] text-amber-700/80 font-medium mt-0.5 leading-tight">
              {stats.overdueCount > 0 ? `${stats.overdueCount} Overdue • ` : ''}
              Immediate attention
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <ChevronDown
              className={`w-4 h-4 sm:w-5 sm:h-5 text-amber-600 transition-transform duration-200 ${
                isUrgentExpanded ? 'rotate-180' : ''
              }`}
            />
            <div className="w-9 h-9 sm:w-12 sm:h-12 rounded-xl bg-amber-50 text-amber-600 border border-amber-200 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-4 h-4 sm:w-6 sm:h-6" />
            </div>
          </div>
        </button>

        {/* Expandable Urgent Tasks Dropdown */}
        <div
          className={`grid transition-all duration-200 ease-in-out ${
            isUrgentExpanded
              ? 'grid-rows-[1fr] opacity-100'
              : 'grid-rows-[0fr] opacity-0'
          }`}
        >
          <div className="overflow-hidden">
            <div className="px-3.5 pb-3.5 pt-2.5 border-t border-amber-100 bg-amber-50/30">
              {urgentTasks.length === 0 ? (
                <p className="text-xs font-medium text-slate-500 text-center py-2">
                  No urgent tasks right now
                </p>
              ) : (
                <div className="space-y-2 max-h-64 overflow-y-auto pr-0.5">
                  {urgentTasks.map((task) => {
                    const isGeneral = !task.subjectId
                    const categoryLabel = isGeneral
                      ? task.name
                      : task.subjectName || 'Subject'

                    return (
                      <button
                        key={task.id}
                        type="button"
                        onClick={() => onSelectTask?.(task.id)}
                        className="w-full text-left bg-white hover:bg-amber-50/60 active:scale-[0.99] rounded-xl px-3 py-2.5 border border-amber-200/80 hover:border-amber-300 shadow-2xs flex items-center justify-between gap-2 min-w-0 transition-all cursor-pointer group focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
                        title={`Open ${task.name}`}
                      >
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex items-center gap-1.5 min-w-0">
                            {isGeneral ? (
                              <FolderKanban className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                            ) : (
                              <BookOpen className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                            )}
                            <span className="text-xs sm:text-sm font-bold text-slate-900 group-hover:text-emerald-700 transition-colors truncate">
                              {categoryLabel}
                            </span>
                          </div>
                          {!isGeneral && (
                            <div className="flex items-center flex-wrap gap-1.5 min-w-0">
                              <span className="text-xs font-medium text-slate-700 leading-snug break-words">
                                {task.name}
                              </span>
                            </div>
                          )}
                          <div className="flex items-center gap-1 text-[11px] text-amber-800 font-medium">
                            <Calendar className="w-3 h-3 text-amber-600 shrink-0" />
                            <span className="truncate">
                              {task.dueDate
                                ? `Due: ${formatAcademicDate(task.dueDate)}`
                                : 'Due soon'}
                            </span>
                          </div>
                        </div>
                        <ChevronRight className="w-4 h-4 text-amber-500 group-hover:text-emerald-600 shrink-0" />
                      </button>
                    )
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
