import React from 'react'
import { CheckCircle2, ChevronRight, BookOpen, FolderKanban, Calendar } from 'lucide-react'
import type { StudentTask } from '../../types/student'
import { formatAcademicDate } from '../../services/studentService'

interface SubmittedTasksSectionProps {
  tasks: StudentTask[]
  onSelectTask: (taskId: string) => void
  sectionRef?: React.RefObject<HTMLElement | null>
}

export const SubmittedTasksSection: React.FC<SubmittedTasksSectionProps> = ({
  tasks,
  onSelectTask,
  sectionRef,
}) => {
  return (
    <section
      ref={sectionRef}
      id="submitted-tasks-section"
      className="bg-white rounded-2xl border border-emerald-200/90 shadow-2xs overflow-hidden scroll-mt-20 sm:scroll-mt-24"
      data-purpose="combined-submitted-tasks-section"
    >
      {/* Section Header */}
      <div className="px-4 sm:px-5 py-3 bg-emerald-50/70 border-b border-emerald-100 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center border border-emerald-200 shrink-0">
            <CheckCircle2 className="w-3.5 h-3.5 stroke-[2.5]" />
          </div>
          <div className="min-w-0">
            <h3 className="text-xs sm:text-sm font-bold text-slate-900 uppercase tracking-wider truncate">
              Submitted Tasks
            </h3>
          </div>
        </div>

        <span className="text-[11px] sm:text-xs font-bold px-2.5 py-0.5 rounded-full border shrink-0 whitespace-nowrap bg-emerald-100 text-emerald-800 border-emerald-200">
          {tasks.length === 0 ? '0 Submitted' : `${tasks.length} Submitted`}
        </span>
      </div>

      {/* Section Body */}
      <div className="p-3.5 sm:p-4">
        {tasks.length === 0 ? (
          <div className="py-5 px-4 text-center bg-slate-50/70 rounded-xl border border-dashed border-slate-200 flex flex-col sm:flex-row items-center justify-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-slate-400 shrink-0" />
            <p className="text-xs sm:text-sm font-semibold text-slate-600">
              No submitted tasks yet
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5 sm:gap-3 max-h-[320px] overflow-y-auto pr-0.5">
            {tasks.map((task) => {
              const isGeneral = !task.subjectId
              const categoryLabel = isGeneral ? task.name : (task.subjectName || 'Subject')
              const rawDate =
                task.submissionDate ||
                (task.respondedAt ? task.respondedAt.slice(0, 10) : null)

              return (
                <div
                  key={task.id}
                  onClick={() => onSelectTask(task.id)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault()
                      onSelectTask(task.id)
                    }
                  }}
                  className="p-3 rounded-xl border bg-emerald-50/35 border-emerald-200/80 hover:border-emerald-300 hover:bg-emerald-50/60 transition-all cursor-pointer group hover:shadow-xs flex flex-col justify-between gap-2 min-w-0"
                  title={`Open ${task.name}`}
                >
                  <div className="space-y-1.5 min-w-0">
                    {/* 1. Primary Heading: Subject Name or General + Chevron */}
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-1.5 min-w-0">
                        {isGeneral ? (
                          <FolderKanban className="w-4 h-4 text-indigo-500 shrink-0 mt-0.5" />
                        ) : (
                          <BookOpen className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                        )}
                        <h4 className="text-sm sm:text-base font-bold text-slate-900 group-hover:text-emerald-700 transition-colors leading-snug break-words min-w-0">
                          {categoryLabel}
                        </h4>
                      </div>
                      <ChevronRight className="w-3.5 h-3.5 text-slate-300 group-hover:text-emerald-600 transition-colors shrink-0 mt-1" />
                    </div>

                    {/* 2. Secondary: Task Title (omitted for General tasks since task.name is the primary heading) */}
                    {!isGeneral && (
                      <div className="flex items-center flex-wrap gap-1.5 min-w-0">
                        <span className="text-xs font-medium text-slate-700 leading-snug break-words">
                          {task.name}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Submission Date + Submitted Status */}
                  <div className="flex items-center justify-between gap-2 pt-1 border-t border-emerald-200/60">
                    <span className="inline-flex items-center gap-1 text-[11px] text-slate-600 font-medium truncate">
                      <Calendar className="w-3 h-3 text-emerald-600 shrink-0" />
                      <span className="truncate">
                        {rawDate
                          ? `Submitted: ${formatAcademicDate(rawDate)}`
                          : 'Submitted'}
                      </span>
                    </span>

                    <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200 shrink-0">
                      Submitted
                    </span>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </section>
  )
}
