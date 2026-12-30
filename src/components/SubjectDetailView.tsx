import React from 'react'
import {
  ArrowLeft,
  BookOpen,
  Plus,
  ClipboardList,
  Calendar,
  CheckCircle2,
  Clock,
  ArrowRight,
  FileSpreadsheet,
  Trash2,
  FolderKanban,
  UserCheck,
} from 'lucide-react'
import type { Subject, Task, TaskOverviewStats } from '../types'
import { formatDisplayDate } from '../utils/date'
import { getSubmitTo } from '../utils/submitTo'

interface SubjectDetailViewProps {
  subject?: Subject | null
  isGeneral?: boolean
  tasks: Task[]
  taskStatsMap: Map<string, TaskOverviewStats>
  onBack: () => void
  onOpenAddTask: () => void
  onSelectTask: (taskId: string, mode?: 'grid' | 'excel') => void
  onDeleteTask?: (task: Task) => void
  onViewExcelSheet?: () => void
  classStrength: number
}

export const SubjectDetailView: React.FC<SubjectDetailViewProps> = ({
  subject = null,
  isGeneral = false,
  tasks,
  taskStatsMap,
  onBack,
  onOpenAddTask,
  onSelectTask,
  onDeleteTask,
  onViewExcelSheet,
}) => {
  const subjectTasks = tasks.filter((t) => (isGeneral ? !t.subjectId : t.subjectId === subject?.id))
  const taskCount = subjectTasks.length
  const displayName = isGeneral ? 'General Tasks' : (subject?.name || 'Subject')

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {/* Navigation & Header Banner */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-2 flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-900 transition-colors cursor-pointer group"
            >
              <ArrowLeft className="w-3.5 h-3.5 group-hover:-translate-x-0.5 transition-transform" />
              <span>Back to Dashboard</span>
            </button>
            <span className="text-xs text-slate-300">/</span>
            {isGeneral ? (
              <span className="text-xs font-semibold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200 flex items-center gap-1">
                <FolderKanban className="w-3 h-3" />
                General
              </span>
            ) : (
              <span className="text-xs font-semibold text-purple-700 bg-purple-50 px-2.5 py-0.5 rounded-full border border-purple-200 flex items-center gap-1">
                <BookOpen className="w-3 h-3" />
                Subject
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-baseline gap-3">
            <h2 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
              {displayName}
            </h2>
            {!isGeneral && subject?.code && (
              <span className="text-xs font-bold text-slate-500 bg-slate-100 px-2.5 py-1 rounded-lg">
                {subject.code}
              </span>
            )}
            <span className="text-xs font-bold text-slate-600 bg-slate-100/80 px-2.5 py-1 rounded-full border border-slate-200">
              {taskCount} {taskCount === 1 ? 'Task' : 'Tasks'}
            </span>
          </div>
        </div>

        {/* Primary Actions: View Excel Sheet and Add Task */}
        <div className="shrink-0 flex items-center gap-2.5">
          {onViewExcelSheet && (
            <button
              type="button"
              onClick={onViewExcelSheet}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold text-emerald-800 bg-emerald-50 hover:bg-emerald-100/90 border border-emerald-300 shadow-2xs hover:shadow-xs active:scale-[0.98] transition-all cursor-pointer"
              title={isGeneral ? 'View consolidated General tasks spreadsheet' : `View consolidated submission spreadsheet for ${subject?.name}`}
            >
              <FileSpreadsheet className="w-4 h-4 text-emerald-600 stroke-[2.5]" />
              <span>View Excel Sheet</span>
            </button>
          )}

          <button
            type="button"
            onClick={onOpenAddTask}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 shadow-sm hover:shadow active:scale-[0.98] transition-all cursor-pointer"
          >
            <Plus className="w-4 h-4 stroke-[3]" />
            <span>Add Task</span>
          </button>
        </div>
      </div>

      {/* Tasks Section */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold uppercase tracking-wider text-slate-700 flex items-center gap-2">
            <ClipboardList className="w-4 h-4 text-emerald-600" />
            {isGeneral ? `General Tasks (${taskCount})` : `Tasks for ${subject?.name} (${taskCount})`}
          </h3>
          <div className="flex items-center gap-3">
            {taskCount > 0 && onViewExcelSheet && (
              <button
                type="button"
                onClick={onViewExcelSheet}
                className="hidden sm:inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 hover:text-emerald-800 transition-colors cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>{isGeneral ? 'Open General Sheet' : 'Open Subject Sheet'}</span>
              </button>
            )}
            <span className="text-xs text-slate-400">
              Click any task to view roll-number submissions
            </span>
          </div>
        </div>

        {taskCount === 0 ? (
          /* Empty state */
          <div className="bg-white rounded-2xl border-2 border-dashed border-slate-200 p-12 text-center space-y-4">
            <div className={`w-14 h-14 rounded-2xl mx-auto flex items-center justify-center border ${
              isGeneral
                ? 'bg-emerald-50 text-emerald-600 border-emerald-100'
                : 'bg-purple-50 text-purple-600 border-purple-100'
            }`}>
              <ClipboardList className="w-7 h-7" />
            </div>
            <div>
              <h4 className="text-base font-bold text-slate-800">
                No tasks yet.
              </h4>
              <p className="text-xs text-slate-500 max-w-sm mx-auto mt-1">
                {isGeneral
                  ? 'Create the first general task (e.g. course completion, workshop participation, or document collection) to start tracking student submissions and roll numbers.'
                  : 'Create the first task for this subject to start tracking student submissions and roll numbers.'}
              </p>
            </div>
            <div className="flex items-center justify-center gap-3 pt-1">
              <button
                type="button"
                onClick={onOpenAddTask}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 shadow-sm hover:shadow transition-all cursor-pointer"
              >
                <Plus className="w-4 h-4 stroke-[3]" />
                <span>Add Task</span>
              </button>
              {onViewExcelSheet && (
                <button
                  type="button"
                  onClick={onViewExcelSheet}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold text-slate-700 hover:text-emerald-800 bg-slate-100 hover:bg-emerald-50 border border-slate-200 hover:border-emerald-300 transition-colors cursor-pointer"
                >
                  <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
                  <span>View Excel Sheet</span>
                </button>
              )}
            </div>
          </div>
        ) : (
          /* List of tasks inside this Subject */
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {subjectTasks.map((task) => {
              const stats = taskStatsMap.get(task.id)
              const totalStudents = stats?.totalStudents ?? 0
              const submittedCount = stats?.submittedCount ?? 0
              const notSubmittedCount = stats?.notSubmittedCount ?? 0
              const completionPercentage = stats?.completionPercentage ?? 0
              const formattedPercentage = (
                Math.round(completionPercentage * 10) / 10
              ).toFixed(1)
              const latestSubmissionDate = stats?.latestSubmissionDate ?? null

              return (
                <div
                  key={task.id}
                  onClick={() => onSelectTask(task.id)}
                  className="bg-white rounded-2xl border border-slate-200/80 shadow-xs hover:shadow-md hover:border-emerald-300 transition-all p-5 flex flex-col justify-between cursor-pointer group"
                >
                  <div>
                    {/* Header */}
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h4 className="text-base sm:text-lg font-bold text-slate-900 group-hover:text-emerald-700 transition-colors leading-snug break-words">
                          {isGeneral ? task.name : (subject?.name || task.subjectName || 'Subject')}
                        </h4>
                        <div className="flex items-center flex-wrap gap-1.5 mt-1 min-w-0">
                          {!isGeneral && (
                            <span className="text-xs sm:text-sm font-medium text-slate-700 leading-snug break-words">
                              {task.name}
                            </span>
                          )}
                          <span
                            className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold border shrink-0 ${
                              task.responseType === 'form'
                                ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                                : 'bg-slate-100 text-slate-700 border-slate-200'
                            }`}
                          >
                            {task.responseType === 'form' ? 'Form' : 'Grid'}
                          </span>
                        </div>
                        {task.description && (
                          <p className="text-xs text-slate-500 mt-1 line-clamp-2 whitespace-pre-line break-words">
                            {task.description}
                          </p>
                        )}
                      </div>
                      <span className="shrink-0 inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                        {formattedPercentage}%
                      </span>
                    </div>

                    {/* Progress Bar */}
                    <div className="mt-4 space-y-1.5">
                      <div className="flex justify-between text-xs font-semibold text-slate-700">
                        <span className="flex items-center gap-1 text-emerald-700">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                          {submittedCount} / {totalStudents} completed
                        </span>
                        <span className="text-slate-500 font-medium">
                          {notSubmittedCount} pending
                        </span>
                      </div>
                      <div className="w-full bg-slate-100 rounded-full h-2.5 overflow-hidden">
                        <div
                          className="bg-emerald-500 h-2.5 rounded-full transition-all duration-500 ease-out"
                          style={{
                            width: `${Math.min(100, Math.max(0, completionPercentage))}%`,
                          }}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Footer Meta */}
                  <div className="mt-5 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                    <div className="flex flex-wrap items-center gap-3">
                      {task.dueDate && (
                        <span className="flex items-center gap-1 font-medium text-slate-600">
                          <Calendar className="w-3.5 h-3.5 text-slate-400" />
                          Due: {task.dueDate}
                        </span>
                      )}
                      <span className="flex items-center gap-1 text-[11px] text-slate-500 font-medium">
                        <UserCheck className="w-3.5 h-3.5 text-slate-400" />
                        <span>Submit to: {getSubmitTo(task.assignedTo)}</span>
                      </span>
                      <span className="flex items-center gap-1 text-[11px] text-slate-400">
                        <Clock className="w-3 h-3" />
                        {latestSubmissionDate
                          ? `Latest: ${formatDisplayDate(latestSubmissionDate)}`
                          : 'No submissions yet'}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      {onDeleteTask && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            onDeleteTask(task)
                          }}
                          className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                          title="Delete task"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          onSelectTask(task.id, 'excel')
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100/90 border border-emerald-200 transition-colors cursor-pointer"
                        title={`Open ${task.name} spreadsheet view`}
                      >
                        <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                        <span>UN Excel</span>
                      </button>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          onSelectTask(task.id, 'grid')
                        }}
                        className="inline-flex items-center gap-1 text-xs font-bold text-slate-700 hover:text-emerald-700 transition-colors cursor-pointer"
                      >
                        <span>Grid View</span>
                        <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                      </button>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
