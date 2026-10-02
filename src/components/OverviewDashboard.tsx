import React from 'react'
import {
  ClipboardList,
  CheckCircle2,
  Clock,
  Calendar,
  ArrowRight,
  Plus,
  Users,
  FileCheck2,
  FileSpreadsheet,
} from 'lucide-react'
import type { TaskOverviewStats } from '../types'
import { formatDisplayDate } from '../utils/date'

interface OverviewDashboardProps {
  taskStats: TaskOverviewStats[]
  className?: string | null
  classStrength: number
  onSelectTask: (taskId: string, mode?: 'grid' | 'excel') => void
  onOpenAddTask: () => void
}

export const OverviewDashboard: React.FC<OverviewDashboardProps> = ({
  taskStats,
  className,
  classStrength,
  onSelectTask,
  onOpenAddTask,
}) => {
  // Aggregate stats across all tasks
  const totalTasks = taskStats.length
  const averageCompletionRate =
    totalTasks > 0
      ? Math.round(
          taskStats.reduce((sum, t) => sum + t.completionPercentage, 0) /
            totalTasks
        )
      : 0

  const dynamicClassLabel = className && className.trim()
    ? `${className.trim().toUpperCase()} STRENGTH`
    : 'CLASS STRENGTH'

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {/* Aggregate Metric Cards (Top Header Banner removed as requested) */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {/* 1. Total Tasks */}
        <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Total Tasks
            </p>
            <p className="text-3xl font-extrabold text-slate-900 mt-1 tracking-tight">
              {totalTasks}
            </p>
          </div>
          <div className="w-12 h-12 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center border border-slate-200">
            <ClipboardList className="w-6 h-6" />
          </div>
        </div>

        {/* 2. Dynamic [CLASS NAME] STRENGTH Card */}
        <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-xs flex items-center justify-between">
          <div className="min-w-0 pr-2">
            <p
              className="text-xs font-semibold uppercase tracking-wider text-slate-500 truncate"
              title={dynamicClassLabel}
            >
              {dynamicClassLabel}
            </p>
            <p className="text-3xl font-extrabold text-slate-900 mt-1 tracking-tight">
              {classStrength}
            </p>
          </div>
          <div className="w-12 h-12 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center border border-blue-100 shrink-0">
            <Users className="w-6 h-6" />
          </div>
        </div>

        {/* 3. Average Completion Rate */}
        <div className="bg-white rounded-2xl p-5 border border-emerald-200/80 shadow-xs bg-gradient-to-br from-white to-emerald-50/30 flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
              Avg. Completion Rate
            </p>
            <p className="text-3xl font-extrabold text-emerald-600 mt-1 tracking-tight">
              {averageCompletionRate}%
            </p>
          </div>
          <div className="w-12 h-12 rounded-xl bg-emerald-500 text-white flex items-center justify-center shadow-md shadow-emerald-500/20">
            <FileCheck2 className="w-6 h-6" />
          </div>
        </div>
      </div>

      {/* Task List / Cards Section */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold uppercase tracking-wider text-slate-600">
            All Tasks ({totalTasks})
          </h3>
          <span className="text-xs text-slate-400">
            Click any task to view and update its roll-number grid
          </span>
        </div>

        {taskStats.length === 0 ? (
          /* Empty State: No tasks created yet */
          <div className="bg-white rounded-2xl border-2 border-dashed border-slate-200 p-12 text-center space-y-4">
            <div className="w-14 h-14 rounded-2xl bg-emerald-50 text-emerald-600 mx-auto flex items-center justify-center border border-emerald-100">
              <ClipboardList className="w-7 h-7" />
            </div>
            <div>
              <h4 className="text-base font-bold text-slate-800">
                No tasks created yet.
              </h4>
              <p className="text-xs text-slate-500 max-w-sm mx-auto mt-1">
                Create assignments, assessments, or presentations to independently track roll numbers and submission dates.
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenAddTask}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 shadow-sm hover:shadow transition-all cursor-pointer"
            >
              <Plus className="w-4 h-4 stroke-[3]" />
              Add Task
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {taskStats.map((item) => {
              const { task, totalStudents, submittedCount, notSubmittedCount, completionPercentage, latestSubmissionDate } = item
              const formattedPercentage = (Math.round(completionPercentage * 10) / 10).toFixed(1)

              return (
                <div
                  key={task.id}
                  onClick={() => onSelectTask(task.id)}
                  className="bg-white rounded-2xl border border-slate-200/80 shadow-xs hover:shadow-md hover:border-emerald-300 transition-all p-5 flex flex-col justify-between cursor-pointer group"
                >
                  <div>
                    {/* Header */}
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h4 className="text-base font-bold text-slate-900 group-hover:text-emerald-700 transition-colors">
                          {task.name}
                        </h4>
                        {task.description && (
                          <p className="text-xs text-slate-500 mt-1 line-clamp-2">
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
                          style={{ width: `${Math.min(100, Math.max(0, completionPercentage))}%` }}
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
                      <span className="flex items-center gap-1 text-[11px] text-slate-400">
                        <Clock className="w-3 h-3" />
                        {latestSubmissionDate
                          ? `Latest: ${formatDisplayDate(latestSubmissionDate)}`
                          : 'No submissions yet'}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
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
