import React from 'react'
import {
  ClipboardList,
  CheckCircle2,
  Clock,
  Calendar,
  ArrowRight,
  Plus,
  Users,
  FileSpreadsheet,
  BookOpen,
  Layers,
  GraduationCap,
  FolderKanban,
  UserCheck,
} from 'lucide-react'
import type { Subject, TaskOverviewStats } from '../types'
import { formatDisplayDate } from '../utils/date'
import { getSubmitTo } from '../utils/submitTo'

interface OverviewDashboardProps {
  taskStats: TaskOverviewStats[]
  subjects: Subject[]
  className?: string | null
  departmentName?: string | null
  classStrength: number
  onSelectSubject: (subjectId: string, mode?: 'dashboard' | 'excel') => void
  onSelectGeneral: (mode?: 'dashboard' | 'excel') => void
  onSelectTask: (taskId: string, mode?: 'grid' | 'excel') => void
  onOpenAddTask: (defaultSubjectId?: string | null) => void
  isLoadingSubjects?: boolean
}

export const OverviewDashboard: React.FC<OverviewDashboardProps> = ({
  taskStats,
  subjects,
  className,
  departmentName,
  classStrength,
  onSelectSubject,
  onSelectGeneral,
  onSelectTask,
  onOpenAddTask,
  isLoadingSubjects = false,
}) => {
  const totalTasks = taskStats.length
  const totalSubjects = subjects.length
  const generalTaskStats = taskStats.filter((item) => !item.task.subjectId)
  const generalTaskCount = generalTaskStats.length

  const dynamicClassLabel =
    className && className.trim()
      ? `${className.trim().toUpperCase()} STRENGTH`
      : 'CLASS STRENGTH'

  return (
    <div className="space-y-8 animate-in fade-in duration-200">
      {/* Top Welcome & CR Identity Banner */}
      <div className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200 flex items-center gap-1.5">
              <GraduationCap className="w-3.5 h-3.5" />
              CR Dashboard
            </span>
            {(departmentName || className) && (
              <span className="text-xs font-bold text-slate-700 bg-slate-100 px-2.5 py-0.5 rounded-full border border-slate-200">
                {[departmentName, className].filter(Boolean).join(' • ')}
              </span>
            )}
          </div>
          <h2 className="text-2xl font-black text-slate-900 tracking-tight">
            Department Overview
          </h2>
          <p className="text-xs text-slate-500">
            Manage your department subjects, general tasks, and track real-time student roll-number submissions.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onOpenAddTask(null)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 shadow-sm hover:shadow active:scale-[0.98] transition-all cursor-pointer"
          >
            <Plus className="w-4 h-4 stroke-[3]" />
            <span>Add Task</span>
          </button>
        </div>
      </div>

      {/* Aggregate Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* 1. Total Subjects */}
        <div className="bg-white rounded-2xl p-5 border border-purple-200/80 shadow-xs flex items-center justify-between bg-gradient-to-br from-white to-purple-50/30">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-purple-700">
              Your Subjects
            </p>
            <p className="text-3xl font-extrabold text-purple-950 mt-1 tracking-tight">
              {totalSubjects}
            </p>
          </div>
          <div className="w-12 h-12 rounded-xl bg-purple-100 text-purple-700 flex items-center justify-center border border-purple-200 shadow-xs">
            <BookOpen className="w-6 h-6" />
          </div>
        </div>

        {/* 2. General Tasks */}
        <div
          onClick={() => onSelectGeneral('dashboard')}
          className="bg-white rounded-2xl p-5 border border-emerald-200/80 shadow-xs flex items-center justify-between bg-gradient-to-br from-white to-emerald-50/30 hover:border-emerald-300 hover:shadow-sm transition-all cursor-pointer group"
          title="View General Tasks section"
        >
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700 group-hover:text-emerald-800 transition-colors">
              General Tasks
            </p>
            <p className="text-3xl font-extrabold text-emerald-950 mt-1 tracking-tight">
              {generalTaskCount}
            </p>
          </div>
          <div className="w-12 h-12 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center border border-emerald-200 shadow-xs group-hover:scale-105 transition-transform">
            <FolderKanban className="w-6 h-6" />
          </div>
        </div>

        {/* 3. Total Tasks */}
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

        {/* 4. Class Strength */}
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
      </div>

      {/* SECTION 1: GENERAL TASKS (Administrative, Extracurricular, Course Tracking) */}
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200/80 pb-3">
          <div>
            <h3 className="text-lg font-black text-slate-900 tracking-tight flex items-center gap-2">
              <FolderKanban className="w-5 h-5 text-emerald-600" />
              General
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Administrative, extracurricular, and non-academic class tasks (course completion, event registrations, surveys, certificates).
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onSelectGeneral('excel')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold text-emerald-800 bg-emerald-50 hover:bg-emerald-100/90 border border-emerald-300 transition-colors cursor-pointer shadow-2xs"
              title="Open General Tasks consolidated Excel Sheet"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
              <span>View Excel Sheet</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenAddTask('general')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 transition-colors cursor-pointer shadow-2xs"
            >
              <Plus className="w-3.5 h-3.5 stroke-[3]" />
              <span>Add Task</span>
            </button>
            <button
              type="button"
              onClick={() => onSelectGeneral('dashboard')}
              className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 hover:text-emerald-900 px-2 py-1 transition-colors cursor-pointer"
            >
              <span>View All</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {generalTaskStats.length === 0 ? (
          <div className="bg-white rounded-2xl border-2 border-dashed border-slate-200 p-8 text-center space-y-3">
            <div className="w-12 h-12 rounded-xl bg-emerald-50 text-emerald-600 mx-auto flex items-center justify-center border border-emerald-100">
              <FolderKanban className="w-6 h-6" />
            </div>
            <div>
              <h4 className="text-sm font-bold text-slate-800">
                No general tasks yet
              </h4>
              <p className="text-xs text-slate-500 max-w-md mx-auto mt-1">
                Track tasks that are not associated with any academic subject, such as online course completions, workshop attendance, event signups, or document collection.
              </p>
            </div>
            <div className="pt-1">
              <button
                type="button"
                onClick={() => onOpenAddTask('general')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 shadow-sm transition-all cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5 stroke-[3]" />
                <span>Create General Task</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {generalTaskStats.map((item) => {
              const {
                task,
                totalStudents,
                submittedCount,
                notSubmittedCount,
                completionPercentage,
                latestSubmissionDate,
              } = item
              const formattedPercentage = (
                Math.round(completionPercentage * 10) / 10
              ).toFixed(1)

              return (
                <div
                  key={task.id}
                  onClick={() => onSelectTask(task.id)}
                  className="bg-white rounded-2xl border border-slate-200/80 shadow-xs hover:shadow-md hover:border-emerald-300 transition-all p-5 flex flex-col justify-between cursor-pointer group hover:bg-gradient-to-br hover:from-white hover:to-emerald-50/20"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                        General
                      </span>
                      <span className="shrink-0 inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                        {formattedPercentage}%
                      </span>
                    </div>

                    <div>
                      <h4 className="text-base font-bold text-slate-900 group-hover:text-emerald-700 transition-colors tracking-tight">
                        {task.name}
                      </h4>
                      {task.description && (
                        <p className="text-xs text-slate-500 mt-1 line-clamp-2 whitespace-pre-line break-words">
                          {task.description}
                        </p>
                      )}
                    </div>

                    {/* Progress Bar */}
                    <div className="space-y-1.5 pt-1">
                      <div className="flex justify-between text-[11px] font-semibold text-slate-600">
                        <span className="flex items-center gap-1 text-emerald-700">
                          <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                          {submittedCount} / {totalStudents} completed
                        </span>
                        <span className="text-slate-400 font-medium">
                          {notSubmittedCount} pending
                        </span>
                      </div>
                      <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
                        <div
                          className="bg-emerald-500 h-2 rounded-full transition-all duration-500 ease-out"
                          style={{
                            width: `${Math.min(100, Math.max(0, completionPercentage))}%`,
                          }}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
                      {task.dueDate && (
                        <span className="flex items-center gap-1 font-medium text-slate-500 font-mono">
                          <Calendar className="w-3 h-3 text-slate-400" />
                          Due: {task.dueDate}
                        </span>
                      )}
                      <span className="flex items-center gap-1 text-slate-500 font-medium">
                        <UserCheck className="w-3 h-3 text-slate-400" />
                        <span>Submit to: {getSubmitTo(task.assignedTo)}</span>
                      </span>
                      {!task.dueDate && latestSubmissionDate && (
                        <span className="flex items-center gap-1 text-slate-400 font-mono">
                          <Clock className="w-3 h-3" />
                          {formatDisplayDate(latestSubmissionDate)}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          onSelectTask(task.id, 'excel')
                        }}
                        className="inline-flex items-center gap-1 font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 px-2 py-0.5 rounded-lg transition-colors cursor-pointer"
                        title={`Open ${task.name} spreadsheet`}
                      >
                        <FileSpreadsheet className="w-3 h-3 text-emerald-600" />
                        <span>Sheet</span>
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          onSelectTask(task.id, 'grid')
                        }}
                        className="inline-flex items-center gap-1 font-bold text-slate-700 group-hover:text-emerald-700 transition-colors cursor-pointer"
                      >
                        <span>Grid</span>
                        <ArrowRight className="w-3 h-3 group-hover:translate-x-0.5 transition-transform" />
                      </button>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>

      {/* SECTION 1: YOUR SUBJECTS (Central Subject Dashboard) */}
      <div className="space-y-4">
        <div className="flex items-center justify-between border-b border-slate-200/80 pb-3">
          <div>
            <h3 className="text-lg font-black text-slate-900 tracking-tight flex items-center gap-2">
              <BookOpen className="w-5 h-5 text-purple-600" />
              Your Subjects
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Subjects assigned to your department ({departmentName || 'Department'}). Click any subject to view and manage its tasks.
            </p>
          </div>
          <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-purple-50 text-purple-700 border border-purple-200">
            {totalSubjects} Available
          </span>
        </div>

        {isLoadingSubjects ? (
          <div className="p-8 text-center text-xs font-medium text-slate-500">
            Loading subjects...
          </div>
        ) : subjects.length === 0 ? (
          /* Empty subject state */
          <div className="bg-white rounded-2xl border-2 border-dashed border-slate-200 p-10 text-center space-y-3">
            <div className="w-12 h-12 rounded-xl bg-purple-50 text-purple-600 mx-auto flex items-center justify-center border border-purple-100">
              <BookOpen className="w-6 h-6" />
            </div>
            <div>
              <h4 className="text-sm font-bold text-slate-800">
                No subjects available
              </h4>
              <p className="text-xs text-slate-500 max-w-sm mx-auto mt-1">
                Your administrator has not added any subjects to your department yet.
              </p>
            </div>
          </div>
        ) : (
          /* Subject Cards Grid */
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {subjects.map((sub) => {
              // Calculate real tasks belonging to this subject
              const subjectTaskStats = taskStats.filter(
                (item) => item.task.subjectId === sub.id
              )
              const count = subjectTaskStats.length
              const completedTasksCount = subjectTaskStats.filter(
                (item) => item.completionPercentage === 100
              ).length

              return (
                <div
                  key={sub.id}
                  onClick={() => onSelectSubject(sub.id)}
                  className="bg-white rounded-2xl border border-slate-200/80 shadow-xs hover:shadow-md hover:border-purple-300 transition-all p-5 flex flex-col justify-between cursor-pointer group hover:bg-gradient-to-br hover:from-white hover:to-purple-50/20"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="w-10 h-10 rounded-xl bg-purple-50 text-purple-700 flex items-center justify-center border border-purple-100 group-hover:bg-purple-100 group-hover:scale-105 transition-all">
                        <BookOpen className="w-5 h-5" />
                      </div>
                      <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 group-hover:bg-purple-100 group-hover:text-purple-800 transition-colors">
                        {count} {count === 1 ? 'Task' : 'Tasks'}
                      </span>
                    </div>

                    <div>
                      <h4 className="text-xl font-black text-slate-900 group-hover:text-purple-700 transition-colors tracking-tight">
                        {sub.name}
                      </h4>
                      {sub.code && (
                        <p className="text-xs font-semibold text-slate-500 mt-0.5">
                          Code: {sub.code}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="mt-5 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                    <span className="text-slate-400 font-medium">
                      {count > 0
                        ? `${completedTasksCount}/${count} completed`
                        : 'No tasks created yet'}
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          onSelectSubject(sub.id, 'excel')
                        }}
                        className="inline-flex items-center gap-1 font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100/90 border border-emerald-200 px-2 py-0.5 rounded-lg transition-colors cursor-pointer"
                        title={`Open ${sub.name} Excel Sheet`}
                      >
                        <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Sheet</span>
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          onSelectSubject(sub.id, 'dashboard')
                        }}
                        className="inline-flex items-center gap-1 font-bold text-purple-700 group-hover:text-purple-800 transition-colors cursor-pointer"
                      >
                        <span>View</span>
                        <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
                      </button>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>

      {/* SECTION 2: ALL TASKS (Recent Activity) */}
      <div className="space-y-4 pt-4 border-t border-slate-200/80">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold uppercase tracking-wider text-slate-700 flex items-center gap-2">
              <Layers className="w-4 h-4 text-emerald-600" />
              All Department Tasks ({totalTasks})
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Direct access to roll-number tracker grids across all subjects
            </p>
          </div>
        </div>

        {taskStats.length === 0 ? (
          <div className="bg-white rounded-2xl border-2 border-dashed border-slate-200 p-8 text-center space-y-3">
            <p className="text-xs font-medium text-slate-500">
              No tasks created yet. Choose a subject above to add the first task.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {taskStats.map((item) => {
              const {
                task,
                totalStudents,
                submittedCount,
                notSubmittedCount,
                completionPercentage,
                latestSubmissionDate,
              } = item
              const formattedPercentage = (
                Math.round(completionPercentage * 10) / 10
              ).toFixed(1)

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
                        <div className="flex items-center gap-2">
                          <h4 className="text-base font-bold text-slate-900 group-hover:text-emerald-700 transition-colors">
                            {task.name}
                          </h4>
                          {task.subjectName ? (
                            <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-purple-50 text-purple-700 border border-purple-200">
                              {task.subjectName}
                            </span>
                          ) : (
                            <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                              General
                            </span>
                          )}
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
                            width: `${Math.min(
                              100,
                              Math.max(0, completionPercentage)
                            )}%`,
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
