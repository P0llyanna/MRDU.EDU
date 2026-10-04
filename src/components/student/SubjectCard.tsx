import React from 'react'
import { Check, Circle, AlertCircle, BookOpen } from 'lucide-react'
import type { StudentSubjectData, StudentTask } from '../../types/student'

interface SubjectCardProps {
  subject: StudentSubjectData
  filter: string
}

export function formatSubmissionDate(dateStr: string | null): string {
  if (!dateStr) return ''
  try {
    const parts = dateStr.split('T')[0].split('-').map(Number)
    if (parts.length === 3 && !isNaN(parts[0]) && !isNaN(parts[1]) && !isNaN(parts[2])) {
      const d = new Date(parts[0], parts[1] - 1, parts[2])
      return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'long', year: 'numeric' })
    }
    const d = new Date(dateStr)
    if (!isNaN(d.getTime())) {
      return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'long', year: 'numeric' })
    }
  } catch {
    // fallback
  }
  return dateStr
}

export function formatTaskDate(dateStr: string | null): string {
  if (!dateStr) return ''
  try {
    const parts = dateStr.split('T')[0].split('-').map(Number)
    if (parts.length === 3 && !isNaN(parts[0]) && !isNaN(parts[1]) && !isNaN(parts[2])) {
      const d = new Date(parts[0], parts[1] - 1, parts[2])
      return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
    }
    const d = new Date(dateStr)
    if (!isNaN(d.getTime())) {
      return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
    }
  } catch {
    // fallback
  }
  return dateStr
}

export const SubjectCard: React.FC<SubjectCardProps> = ({ subject, filter }) => {
  // Filter tasks if filter is active
  const filteredTasks = subject.tasks.filter((t) => {
    if (filter === 'pending') return !t.isSubmitted
    if (filter === 'submitted') return t.isSubmitted
    if (filter === 'due-soon') return !t.isSubmitted && t.status === 'due-soon'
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
        <div className="p-4 border-b border-slate-100 flex items-start justify-between gap-3">
          <div className="flex items-start space-x-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-700 font-bold text-xs flex items-center justify-center border border-emerald-200 shrink-0 mt-0.5">
              <BookOpen className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              {subject.code && (
                <span className="text-[11px] font-bold text-slate-500 font-mono uppercase tracking-wider block">
                  {subject.code}
                </span>
              )}
              <h3 className="text-base font-bold text-slate-900 leading-snug truncate">
                {subject.name}
              </h3>
            </div>
          </div>

          <span
            className={`text-xs font-bold border px-2.5 py-1 rounded-full shrink-0 ${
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
        <div className="p-4 space-y-3">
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
              <TaskItem key={task.id} task={task} />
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

const TaskItem: React.FC<{ task: StudentTask }> = ({ task }) => {
  if (task.isSubmitted) {
    // Submitted Task Design
    return (
      <div
        className="p-3.5 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] transition-colors"
        data-purpose="task-item-submitted"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="space-y-1 min-w-0">
            <span className="inline-flex items-center text-[11px] font-bold text-emerald-800">
              <Check className="w-3.5 h-3.5 mr-1 text-emerald-600 stroke-[3]" />
              Submitted
            </span>
            <h4 className="text-xs font-semibold text-slate-900 leading-snug break-words">
              {task.name}
            </h4>
            {task.description && (
              <p className="text-[11px] text-slate-600 line-clamp-2">
                {task.description}
              </p>
            )}
            {task.submissionDate && (
              <div className="pt-1 text-[11px]">
                <span className="text-slate-500 block text-[10px]">Submitted on:</span>
                <span className="font-semibold text-emerald-950">
                  {formatSubmissionDate(task.submissionDate)}
                </span>
              </div>
            )}
          </div>

          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-100 text-emerald-800 border border-emerald-300 shrink-0">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 mr-1.5" />
            Verified
          </span>
        </div>
      </div>
    )
  }

  // Not Submitted Task
  const isOverdue = task.status === 'overdue'
  const isDueSoon = task.status === 'due-soon'

  return (
    <div
      className={`p-3.5 rounded-xl bg-[#F8FAFC] transition-colors ${
        isOverdue
          ? 'border-l-4 border-l-rose-500 border-t border-r border-b border-slate-200'
          : isDueSoon
          ? 'border border-amber-300 bg-amber-50/20'
          : 'border border-[#E2E8F0]'
      }`}
      data-purpose={isOverdue ? 'task-item-overdue' : 'task-item-pending'}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="space-y-1 min-w-0">
          <span className="inline-flex items-center text-[11px] font-bold text-slate-500">
            <Circle className="w-2 h-2 text-slate-400 fill-slate-400 mr-1.5" />
            Not Submitted
          </span>
          <h4 className="text-xs font-semibold text-slate-800 leading-snug break-words">
            {task.name}
          </h4>
          {task.description && (
            <p className="text-[11px] text-slate-500 line-clamp-2">
              {task.description}
            </p>
          )}
        </div>

        {/* Due Date Badge */}
        {task.dueDate && (
          isOverdue ? (
            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800 border border-rose-300 shrink-0">
              <span className="w-1.5 h-1.5 rounded-full bg-rose-600 mr-1.5" />
              Deadline Passed{task.daysUntilDue !== null ? ` (${Math.abs(task.daysUntilDue)}d ago)` : ''}
            </span>
          ) : isDueSoon ? (
            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-300 shrink-0">
              <span className="w-2 h-2 rounded-full bg-amber-500 mr-1.5 animate-pulse" />
              {task.daysUntilDue === 0
                ? 'Due Today'
                : task.daysUntilDue === 1
                ? 'Due Tomorrow'
                : `Due in ${task.daysUntilDue} days`}
            </span>
          ) : (
            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 text-slate-700 border border-slate-300 shrink-0">
              <span className="w-1.5 h-1.5 rounded-full bg-slate-400 mr-1.5" />
              Due {formatTaskDate(task.dueDate)}
            </span>
          )
        )}
      </div>

      {/* Due Status Strip (NO submit buttons) */}
      <div className="mt-2.5 pt-2 border-t border-slate-200/80 flex items-center justify-between text-[11px]">
        {isOverdue ? (
          <span className="text-[10px] text-rose-600 font-semibold flex items-center gap-1">
            <AlertCircle className="w-3 h-3" />
            Deadline Passed
          </span>
        ) : isDueSoon ? (
          <span className="text-amber-700 font-semibold">⚠️ Approaching Deadline</span>
        ) : (
          <span className="text-slate-500">
            {task.daysUntilDue !== null
              ? `${task.daysUntilDue} days left`
              : task.dueDate
              ? `Due: ${formatTaskDate(task.dueDate)}`
              : 'Pending'}
          </span>
        )}
      </div>
    </div>
  )
}
