import React from 'react'
import { BookOpen, ChevronRight } from 'lucide-react'
import type { StudentSubjectData, StudentTask } from '../../types/student'
import { formatAcademicDate } from '../../services/studentService'
import { getSubmitTo } from '../../utils/submitTo'

// Keep backwards-compatible exports
export const formatSubmissionDate = formatAcademicDate
export const formatTaskDate = formatAcademicDate

interface SubjectCardProps {
  subject: StudentSubjectData
  filter: string
  onSelectTask?: (taskId: string) => void
}

export const SubjectCard: React.FC<SubjectCardProps> = ({ subject, filter, onSelectTask }) => {
  // Filter tasks if filter is active
  const filteredTasks = subject.tasks.filter((t) => {
    if (filter === 'pending') return !t.isSubmitted
    if (filter === 'submitted') return t.isSubmitted
    if (filter === 'due-soon') return !t.isSubmitted && t.status === 'due-soon'
    if (filter === 'overdue') return !t.isSubmitted && t.status === 'overdue'
    return true
  })

  const isAllComplete =
    subject.totalCount > 0 && subject.submittedCount === subject.totalCount

  return (
    <div
      id={`subj-${subject.name.toLowerCase()}`}
      className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs hover:shadow-sm transition-shadow flex flex-col justify-between"
      data-purpose="subject-card"
    >
      <div>
        {/* Subject Header */}
        <div className="p-3.5 sm:p-4 border-b border-slate-100 flex items-start justify-between gap-2.5 sm:gap-3">
          <div className="flex items-start space-x-2.5 sm:space-x-3 min-w-0">
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-emerald-50 text-emerald-700 font-bold text-xs flex items-center justify-center border border-emerald-200 shrink-0 mt-0.5">
              <BookOpen className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              {subject.code && subject.code !== subject.name && (
                <span className="text-[11px] font-bold text-slate-500 font-mono uppercase tracking-wider block truncate">
                  {subject.code}
                </span>
              )}
              <h3 className="text-sm sm:text-base font-bold text-slate-900 leading-snug truncate">
                {subject.name}
              </h3>
            </div>
          </div>

          <span
            className={`text-[11px] sm:text-xs font-bold border px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-full shrink-0 whitespace-nowrap ${
              isAllComplete
                ? 'text-emerald-700 bg-emerald-50 border-emerald-200'
                : subject.submittedCount > 0
                ? 'text-amber-700 bg-amber-50 border-amber-200'
                : 'text-slate-600 bg-slate-50 border-slate-200'
            }`}
          >
            {subject.submittedCount} / {subject.totalCount} Submitted
          </span>
        </div>

        {/* Subject Tasks List */}
        <div className="p-3.5 sm:p-4 space-y-2.5 sm:space-y-3">
          {subject.tasks.length === 0 ? (
            <div className="py-6 text-center text-xs text-slate-400 bg-slate-50/50 rounded-xl border border-dashed border-slate-200">
              No assignments posted yet
            </div>
          ) : filteredTasks.length === 0 ? (
            <div className="py-4 text-center text-xs text-slate-400 bg-slate-50/50 rounded-xl border border-slate-200">
              No assignments matching current filter
            </div>
          ) : (
            filteredTasks.map((task) => (
              <TaskItem key={task.id} task={task} onSelectTask={onSelectTask} />
            ))
          )}
        </div>
      </div>

      {/* Subject Footer Progress Bar */}
      <div className="px-4 py-2.5 bg-slate-50/70 border-t border-slate-100 rounded-b-2xl">
        <div className="flex items-center justify-between text-[11px] text-slate-500 mb-1">
          <span>Overall Progress</span>
          <span
            className={`font-bold ${
              isAllComplete
                ? 'text-emerald-600'
                : subject.submittedCount > 0
                ? 'text-slate-700'
                : 'text-rose-600'
            }`}
          >
            {subject.totalCount === 0
              ? 'No assignments'
              : isAllComplete
              ? '100% (Completed)'
              : `${subject.completionPercentage}%`}
          </span>
        </div>
        <div className="w-full bg-slate-200 h-1.5 rounded-full overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-500 ${
              isAllComplete
                ? 'bg-emerald-500'
                : subject.submittedCount > 0
                ? 'bg-emerald-500'
                : 'bg-rose-400'
            }`}
            style={{
              width: `${subject.totalCount === 0 ? 0 : subject.completionPercentage}%`,
            }}
          />
        </div>
      </div>
    </div>
  )
}

/**
 * TaskItem component rendering strictly:
 * 1. Task/Assignment Title
 * 2. Due Date
 * 3. Submission Status
 *
 * Clickable to navigate to the dedicated Task Dashboard.
 */
const TaskItem: React.FC<{ task: StudentTask; onSelectTask?: (taskId: string) => void }> = ({
  task,
  onSelectTask,
}) => {
  return (
    <div
      onClick={() => onSelectTask?.(task.id)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          onSelectTask?.(task.id)
        }
      }}
      className={`p-3.5 rounded-xl border transition-all cursor-pointer group hover:shadow-xs ${
        task.isSubmitted
          ? 'bg-emerald-50/40 border-emerald-200/80 hover:border-emerald-300'
          : task.status === 'overdue'
          ? 'bg-rose-50/40 border-rose-200/80 hover:border-rose-300'
          : 'bg-slate-50/70 border-slate-200/80 hover:border-slate-300'
      }`}
      data-purpose={`task-item-${task.status}`}
      title={`Click to view Task Dashboard for ${task.name}`}
    >
      <div className="space-y-1">
        {/* 1. Task/Assignment Title with subtle indicator on hover */}
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center flex-wrap gap-1.5 min-w-0">
            <h4 className="text-xs sm:text-sm font-semibold text-slate-900 group-hover:text-emerald-700 transition-colors leading-snug break-words">
              {task.name}
            </h4>
            {task.responseType === 'form' && (
              <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200 shrink-0">
                Form
              </span>
            )}
          </div>
          <ChevronRight className="w-3.5 h-3.5 text-slate-300 group-hover:text-emerald-600 transition-colors shrink-0 mt-0.5" />
        </div>

        {/* 2. Due Date */}
        <div className="text-xs text-slate-500 font-medium">
          {task.dueDate ? `Due: ${formatAcademicDate(task.dueDate)}` : 'Due: No deadline'}
        </div>

        {/* Submit to */}
        <div className="text-xs text-slate-600 font-medium">
          Submit to: <span className="font-semibold text-slate-800">{getSubmitTo(task.assignedTo)}</span>
        </div>

        {/* Description where applicable */}
        {task.description && task.description.trim() && (
          <p className="text-xs text-slate-500 line-clamp-2 leading-relaxed pt-0.5 whitespace-pre-line">
            {task.description}
          </p>
        )}

        {/* 3. Submission Status */}
        <div className="pt-0.5">
          {task.isSubmitted ? (
            <span className="inline-flex items-center text-xs font-semibold text-emerald-800 bg-emerald-100/90 border border-emerald-300 px-2 py-0.5 rounded-md">
              Submitted on: {formatAcademicDate(task.submissionDate) || 'Verified'}
            </span>
          ) : task.status === 'overdue' ? (
            <span className="inline-flex items-center text-xs font-bold text-rose-800 bg-rose-100/90 border border-rose-300 px-2 py-0.5 rounded-md">
              Overdue
            </span>
          ) : (
            <span className="inline-flex items-center text-xs font-semibold text-amber-800 bg-amber-100/90 border border-amber-300 px-2 py-0.5 rounded-md">
              Pending
            </span>
          )}
        </div>
      </div>
    </div>
  )
}
