import React, { useState } from 'react'
import { FolderKanban, ChevronDown, ChevronRight } from 'lucide-react'
import type { StudentOtherData, StudentTask } from '../../types/student'
import { formatAcademicDate } from '../../services/studentService'

interface OtherCardProps {
  other: StudentOtherData
  filter: string
  onSelectTask?: (taskId: string) => void
}

export const OtherCard: React.FC<OtherCardProps> = ({ other, filter, onSelectTask }) => {
  const [isExpanded, setIsExpanded] = useState(false)

  // Filter tasks if filter is active
  const filteredTasks = other.tasks.filter((t) => {
    if (filter === 'pending') return !t.isSubmitted
    if (filter === 'submitted') return t.isSubmitted
    if (filter === 'due-soon') return !t.isSubmitted && t.status === 'due-soon'
    if (filter === 'overdue') return !t.isSubmitted && t.status === 'overdue'
    return true
  })

  const isAllComplete =
    other.totalCount > 0 && other.submittedCount === other.totalCount

  return (
    <div
      id="subj-other"
      className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs hover:shadow-sm transition-shadow flex flex-col justify-between overflow-hidden"
      data-purpose="other-card"
    >
      <div>
        {/* Clickable Expandable Card Header */}
        <button
          type="button"
          onClick={() => setIsExpanded((prev) => !prev)}
          aria-expanded={isExpanded}
          className="w-full text-left p-3.5 sm:p-4 flex items-center justify-between gap-2.5 sm:gap-3 hover:bg-slate-50/80 transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
        >
          <div className="flex items-center space-x-2.5 sm:space-x-3 min-w-0">
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-indigo-50 text-indigo-700 font-bold text-xs flex items-center justify-center border border-indigo-200 shrink-0">
              <FolderKanban className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <span className="text-[11px] font-bold text-slate-500 font-mono uppercase tracking-wider block truncate">
                General Tasks
              </span>
              <h3 className="text-sm sm:text-base font-bold text-slate-900 leading-snug truncate">
                Other
              </h3>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span
              className={`text-[11px] sm:text-xs font-bold border px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-full whitespace-nowrap ${
                isAllComplete
                  ? 'text-emerald-700 bg-emerald-50 border-emerald-200'
                  : other.submittedCount > 0
                  ? 'text-amber-700 bg-amber-50 border-amber-200'
                  : 'text-slate-600 bg-slate-50 border-slate-200'
              }`}
            >
              {other.submittedCount} / {other.totalCount} Submitted
            </span>
            <ChevronDown
              className={`w-4 h-4 text-slate-400 transition-transform duration-200 ${
                isExpanded ? 'rotate-180 text-indigo-600' : ''
              }`}
            />
          </div>
        </button>

        {/* Expandable Tasks List */}
        <div
          className={`grid transition-all duration-200 ease-in-out ${
            isExpanded ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
          }`}
        >
          <div className="overflow-hidden">
            <div className="px-3.5 sm:px-4 pb-3.5 sm:pb-4 pt-2 border-t border-slate-100 space-y-2">
              {other.tasks.length === 0 ? (
                <div className="py-5 text-center text-xs text-slate-400 bg-slate-50/50 rounded-xl border border-dashed border-slate-200">
                  No other tasks posted yet
                </div>
              ) : filteredTasks.length === 0 ? (
                <div className="py-4 text-center text-xs text-slate-400 bg-slate-50/50 rounded-xl border border-slate-200">
                  No other tasks matching current filter
                </div>
              ) : (
                <div className="divide-y divide-slate-100 rounded-xl border border-slate-200/80 overflow-hidden bg-white">
                  {filteredTasks.map((task) => (
                    <OtherTaskItem key={task.id} task={task} onSelectTask={onSelectTask} />
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Card Footer Progress Bar */}
      <div className="px-4 py-2.5 bg-slate-50/70 border-t border-slate-100">
        <div className="flex items-center justify-between text-[11px] text-slate-500 mb-1">
          <span>Overall Progress</span>
          <span
            className={`font-bold ${
              isAllComplete
                ? 'text-emerald-600'
                : other.submittedCount > 0
                ? 'text-slate-700'
                : 'text-rose-600'
            }`}
          >
            {other.totalCount === 0
              ? 'No tasks'
              : isAllComplete
              ? '100% (Completed)'
              : `${other.completionPercentage}%`}
          </span>
        </div>
        <div className="w-full bg-slate-200 h-1.5 rounded-full overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-500 ${
              isAllComplete
                ? 'bg-emerald-500'
                : other.submittedCount > 0
                ? 'bg-emerald-500'
                : 'bg-rose-400'
            }`}
            style={{
              width: `${other.totalCount === 0 ? 0 : other.completionPercentage}%`,
            }}
          />
        </div>
      </div>
    </div>
  )
}

const OtherTaskItem: React.FC<{ task: StudentTask; onSelectTask?: (taskId: string) => void }> = ({
  task,
  onSelectTask,
}) => {
  return (
    <button
      type="button"
      onClick={() => onSelectTask?.(task.id)}
      className="w-full text-left px-3 py-2.5 hover:bg-slate-50/90 transition-colors cursor-pointer group flex items-center justify-between gap-3"
      data-purpose={`other-task-item-${task.status}`}
      title={`Open ${task.name}`}
    >
      <div className="min-w-0 flex-1 space-y-0.5">
        <div className="text-xs sm:text-sm font-semibold text-slate-900 group-hover:text-emerald-700 transition-colors leading-snug break-words">
          {task.name}
        </div>
        <div className="text-[11px] text-slate-500 font-medium">
          {task.dueDate ? `Due: ${formatAcademicDate(task.dueDate)}` : 'No deadline'}
        </div>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        {task.isSubmitted ? (
          <span className="inline-flex items-center text-[11px] font-semibold text-emerald-800 bg-emerald-100/90 border border-emerald-300 px-2 py-0.5 rounded-md whitespace-nowrap">
            Submitted
          </span>
        ) : task.status === 'overdue' ? (
          <span className="inline-flex items-center text-[11px] font-bold text-rose-800 bg-rose-100/90 border border-rose-300 px-2 py-0.5 rounded-md whitespace-nowrap">
            Overdue
          </span>
        ) : (
          <span className="inline-flex items-center text-[11px] font-semibold text-amber-800 bg-amber-100/90 border border-amber-300 px-2 py-0.5 rounded-md whitespace-nowrap">
            Pending
          </span>
        )}
        <ChevronRight className="w-3.5 h-3.5 text-slate-300 group-hover:text-emerald-600 transition-colors shrink-0" />
      </div>
    </button>
  )
}

export default OtherCard
