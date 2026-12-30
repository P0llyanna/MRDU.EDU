import React, { useState, useMemo } from 'react'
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
  FolderKanban,
  UserCheck,
  ChevronDown,
  ChevronRight,
} from 'lucide-react'
import type { Subject, TaskOverviewStats } from '../types'
import { formatDisplayDate, formatDateDDMMYYYY } from '../utils/date'
import { getSubmitTo } from '../utils/submitTo'

type ExpandableOverviewCard = 'subjects' | 'general' | 'total'

const CRTaskRow: React.FC<{
  item: TaskOverviewStats
  subjectMap: Map<string, Subject>
  hideSubjectName?: boolean
  onSelectTask: (taskId: string, mode?: 'grid' | 'excel') => void
}> = ({ item, subjectMap, hideSubjectName = false, onSelectTask }) => {
  const { task, totalStudents, submittedCount, completionPercentage } = item
  const isGeneral = !task.subjectId
  const showSubjectAsHeading = !hideSubjectName && !isGeneral
  const matchedSubject = task.subjectId ? subjectMap.get(task.subjectId) : null
  const subjectLabel =
    matchedSubject?.name || matchedSubject?.code?.trim() || task.subjectName || 'Subject'
  const pct = Math.round(completionPercentage)
  const isComplete = totalStudents > 0 && pct >= 100

  return (
    <button
      type="button"
      onClick={() => onSelectTask(task.id)}
      className="w-full bg-white hover:bg-emerald-50/70 active:bg-emerald-100/60 active:scale-[0.99] rounded-xl px-3.5 py-2.5 border border-slate-200/90 hover:border-emerald-300 shadow-2xs flex items-center justify-between gap-3 min-w-0 text-left transition-all cursor-pointer group focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
      title={`Open ${task.name}`}
    >
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex items-center flex-wrap gap-1.5 min-w-0">
          <span className="text-xs sm:text-sm font-bold text-slate-900 group-hover:text-emerald-700 transition-colors leading-snug break-words min-w-0">
            {showSubjectAsHeading ? subjectLabel : task.name}
          </span>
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

        {showSubjectAsHeading && (
          <div className="text-xs font-medium text-slate-700 leading-snug break-words">
            {task.name}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500 font-medium">
          <span className="inline-flex items-center gap-1">
            <Calendar className="w-3 h-3 text-slate-400 shrink-0" />
            <span>{task.dueDate ? `Due: ${formatDateDDMMYYYY(task.dueDate)}` : 'No deadline'}</span>
          </span>
          <span
            className={`inline-flex items-center gap-1 font-semibold ${
              isComplete ? 'text-emerald-700' : 'text-slate-600'
            }`}
          >
            <CheckCircle2
              className={`w-3 h-3 shrink-0 ${isComplete ? 'text-emerald-600' : 'text-slate-400'}`}
            />
            <span>
              {submittedCount} / {totalStudents} ({pct}%)
            </span>
          </span>
        </div>
      </div>
      <ChevronRight className="w-4 h-4 text-slate-300 group-hover:text-emerald-600 transition-colors shrink-0" />
    </button>
  )
}

const ExpandableCRSubjectCard: React.FC<{
  subject: Subject
  subjectTasks: TaskOverviewStats[]
  subjectMap: Map<string, Subject>
  isExpanded: boolean
  onToggle: () => void
  onSelectSubject: (subjectId: string, mode?: 'dashboard' | 'excel') => void
  onSelectTask: (taskId: string, mode?: 'grid' | 'excel') => void
}> = ({
  subject,
  subjectTasks,
  subjectMap,
  isExpanded,
  onToggle,
  onSelectSubject,
  onSelectTask,
}) => {
  const count = subjectTasks.length
  const completedTasksCount = subjectTasks.filter(
    (item) => item.totalStudents > 0 && item.completionPercentage >= 100
  ).length
  const isAllComplete = count > 0 && completedTasksCount === count

  return (
    <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs hover:shadow-sm transition-shadow flex flex-col justify-between overflow-hidden">
      <div>
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={isExpanded}
          className="w-full text-left p-3.5 sm:p-4 flex items-center justify-between gap-2.5 sm:gap-3 hover:bg-slate-50/80 transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
        >
          <div className="flex items-center space-x-2.5 sm:space-x-3 min-w-0">
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-emerald-50 text-emerald-700 font-bold text-xs flex items-center justify-center border border-emerald-200 shrink-0">
              <BookOpen className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              {subject.code && subject.code !== subject.name && (
                <span className="text-[11px] font-bold text-slate-500 font-mono uppercase tracking-wider block truncate">
                  {subject.code}
                </span>
              )}
              <h4 className="text-sm sm:text-base font-bold text-slate-900 leading-snug truncate">
                {subject.name}
              </h4>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span
              className={`text-[11px] sm:text-xs font-bold border px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-full whitespace-nowrap ${
                isAllComplete
                  ? 'text-emerald-700 bg-emerald-50 border-emerald-200'
                  : count > 0
                  ? 'text-amber-700 bg-amber-50 border-amber-200'
                  : 'text-slate-600 bg-slate-50 border-slate-200'
              }`}
            >
              {count} {count === 1 ? 'Task' : 'Tasks'}
            </span>
            <ChevronDown
              className={`w-4 h-4 text-slate-400 transition-transform duration-200 ${
                isExpanded ? 'rotate-180 text-emerald-600' : ''
              }`}
            />
          </div>
        </button>

        <div
          className={`grid transition-all duration-200 ease-in-out ${
            isExpanded ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
          }`}
        >
          <div className="overflow-hidden">
            <div className="px-3.5 sm:px-4 pb-3.5 sm:pb-4 pt-2 border-t border-slate-100 space-y-2 bg-slate-50/40">
              {subjectTasks.length === 0 ? (
                <div className="py-4 text-center text-xs text-slate-400 bg-white rounded-xl border border-dashed border-slate-200">
                  No tasks posted for this subject yet
                </div>
              ) : (
                <div className="space-y-2">
                  {subjectTasks.map((item) => (
                    <CRTaskRow
                      key={item.task.id}
                      item={item}
                      subjectMap={subjectMap}
                      hideSubjectName
                      onSelectTask={onSelectTask}
                    />
                  ))}
                </div>
              )}

              <div className="pt-1 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation()
                    onSelectSubject(subject.id, 'excel')
                  }}
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 px-2.5 py-1 rounded-lg transition-colors cursor-pointer"
                >
                  <FileSpreadsheet className="w-3 h-3" />
                  <span>Excel Sheet</span>
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation()
                    onSelectSubject(subject.id, 'dashboard')
                  }}
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-700 hover:text-emerald-700 px-2 py-1 rounded-lg transition-colors cursor-pointer"
                >
                  <span>Open Subject</span>
                  <ArrowRight className="w-3 h-3" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="px-4 py-2 bg-slate-50/70 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
        <span>Subject Progress</span>
        <span className="font-bold text-slate-700">
          {count === 0 ? 'No tasks' : `${completedTasksCount}/${count} completed`}
        </span>
      </div>
    </div>
  )
}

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
  const [isMobileSubjectsExpanded, setIsMobileSubjectsExpanded] = useState(false)
  const [isMobileGeneralExpanded, setIsMobileGeneralExpanded] = useState(false)
  const [isMobileTasksExpanded, setIsMobileTasksExpanded] = useState(false)
  const [desktopExpandedCard, setDesktopExpandedCard] = useState<ExpandableOverviewCard | null>(null)
  const [expandedSubjectIds, setExpandedSubjectIds] = useState<Record<string, boolean>>({})

  const uniqueTaskStats = useMemo(() => {
    const map = new Map<string, TaskOverviewStats>()
    for (const item of taskStats) {
      if (!map.has(item.task.id)) {
        map.set(item.task.id, item)
      }
    }
    return Array.from(map.values())
  }, [taskStats])

  const totalTasks = uniqueTaskStats.length
  const totalSubjects = subjects.length
  const generalTaskStats = useMemo(
    () => uniqueTaskStats.filter((item) => !item.task.subjectId),
    [uniqueTaskStats]
  )
  const generalTaskCount = generalTaskStats.length

  const subjectMap = useMemo(() => {
    const map = new Map<string, Subject>()
    for (const sub of subjects) {
      map.set(sub.id, sub)
    }
    return map
  }, [subjects])

  const tasksBySubjectMap = useMemo(() => {
    const map = new Map<string, TaskOverviewStats[]>()
    for (const item of uniqueTaskStats) {
      if (item.task.subjectId) {
        const list = map.get(item.task.subjectId) || []
        list.push(item)
        map.set(item.task.subjectId, list)
      }
    }
    return map
  }, [uniqueTaskStats])

  const toggleSubjectExpanded = (subjectId: string) => {
    setExpandedSubjectIds((prev) => ({
      ...prev,
      [subjectId]: !prev[subjectId],
    }))
  }

  const toggleDesktopCard = (card: ExpandableOverviewCard) => {
    setDesktopExpandedCard((prev) => (prev === card ? null : card))
  }

  const dynamicClassLabel =
    className && className.trim()
      ? `${className.trim().toUpperCase()} STRENGTH`
      : 'CLASS STRENGTH'

  return (
    <div className="space-y-8 animate-in fade-in duration-200">
      {/* Top Welcome & CR Identity Banner */}
      <div className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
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

      {/* Mobile Aggregate Metric Cards (Your Subjects, General Tasks, Total Tasks, Class Strength) */}
      <div className="flex flex-col gap-4 sm:hidden">
        {/* 1. Expandable Your Subjects Card */}
        <div className="bg-white rounded-2xl border border-purple-200/80 shadow-xs bg-gradient-to-br from-white to-purple-50/30 overflow-hidden transition-all">
          <button
            type="button"
            onClick={() => setIsMobileSubjectsExpanded((prev) => !prev)}
            aria-expanded={isMobileSubjectsExpanded}
            className="w-full p-5 flex items-center justify-between text-left cursor-pointer active:bg-purple-50/40 transition-colors"
          >
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-purple-700">
                Your Subjects
              </p>
              <p className="text-3xl font-extrabold text-purple-950 mt-1 tracking-tight">
                {totalSubjects}
              </p>
            </div>
            <div className="flex items-center gap-2.5 shrink-0">
              <ChevronDown
                className={`w-5 h-5 text-purple-600 transition-transform duration-200 ${
                  isMobileSubjectsExpanded ? 'rotate-180' : ''
                }`}
              />
              <div className="w-12 h-12 rounded-xl bg-purple-100 text-purple-700 flex items-center justify-center border border-purple-200 shadow-xs">
                <BookOpen className="w-6 h-6" />
              </div>
            </div>
          </button>

          <div
            className={`grid transition-all duration-200 ease-in-out ${
              isMobileSubjectsExpanded
                ? 'grid-rows-[1fr] opacity-100'
                : 'grid-rows-[0fr] opacity-0'
            }`}
          >
            <div className="overflow-hidden">
              <div className="px-4 pb-4 pt-3 border-t border-purple-100 bg-purple-50/25 space-y-2.5">
                {isLoadingSubjects ? (
                  <p className="text-xs text-slate-500 text-center py-2">
                    Loading subjects...
                  </p>
                ) : subjects.length === 0 ? (
                  <p className="text-xs text-slate-500 text-center py-2">
                    No subjects assigned yet.
                  </p>
                ) : (
                  subjects.map((sub) => (
                    <ExpandableCRSubjectCard
                      key={sub.id}
                      subject={sub}
                      subjectTasks={tasksBySubjectMap.get(sub.id) || []}
                      subjectMap={subjectMap}
                      isExpanded={Boolean(expandedSubjectIds[sub.id])}
                      onToggle={() => toggleSubjectExpanded(sub.id)}
                      onSelectSubject={onSelectSubject}
                      onSelectTask={onSelectTask}
                    />
                  ))
                )}
              </div>
            </div>
          </div>
        </div>

        {/* 2. Expandable General Tasks Card */}
        <div className="bg-white rounded-2xl border border-emerald-200/80 shadow-xs bg-gradient-to-br from-white to-emerald-50/30 overflow-hidden transition-all">
          <button
            type="button"
            onClick={() => setIsMobileGeneralExpanded((prev) => !prev)}
            aria-expanded={isMobileGeneralExpanded}
            className="w-full p-5 flex items-center justify-between text-left cursor-pointer active:bg-emerald-50/50 transition-colors"
          >
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
                General Tasks
              </p>
              <p className="text-3xl font-extrabold text-emerald-950 mt-1 tracking-tight">
                {generalTaskCount}
              </p>
            </div>
            <div className="flex items-center gap-2.5 shrink-0">
              <ChevronDown
                className={`w-5 h-5 text-emerald-600 transition-transform duration-200 ${
                  isMobileGeneralExpanded ? 'rotate-180' : ''
                }`}
              />
              <div className="w-12 h-12 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center border border-emerald-200 shadow-xs">
                <FolderKanban className="w-6 h-6" />
              </div>
            </div>
          </button>

          <div
            className={`grid transition-all duration-200 ease-in-out ${
              isMobileGeneralExpanded
                ? 'grid-rows-[1fr] opacity-100'
                : 'grid-rows-[0fr] opacity-0'
            }`}
          >
            <div className="overflow-hidden">
              <div className="px-4 pb-4 pt-3 border-t border-emerald-100 bg-emerald-50/25 space-y-2">
                {generalTaskStats.length === 0 ? (
                  <p className="text-xs text-slate-500 text-center py-2">
                    No general tasks created yet.
                  </p>
                ) : (
                  generalTaskStats.map((item) => (
                    <CRTaskRow
                      key={item.task.id}
                      item={item}
                      subjectMap={subjectMap}
                      onSelectTask={onSelectTask}
                    />
                  ))
                )}
              </div>
            </div>
          </div>
        </div>

        {/* 3. Expandable Total Tasks Card */}
        <div className="bg-white rounded-2xl border border-emerald-200/80 shadow-xs bg-gradient-to-br from-white to-emerald-50/30 overflow-hidden transition-all">
          <button
            type="button"
            onClick={() => setIsMobileTasksExpanded((prev) => !prev)}
            aria-expanded={isMobileTasksExpanded}
            className="w-full p-5 flex items-center justify-between text-left cursor-pointer active:bg-emerald-50/50 transition-colors"
          >
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
                Total Tasks
              </p>
              <p className="text-3xl font-extrabold text-slate-900 mt-1 tracking-tight">
                {totalTasks}
              </p>
            </div>
            <div className="flex items-center gap-2.5 shrink-0">
              <ChevronDown
                className={`w-5 h-5 text-emerald-600 transition-transform duration-200 ${
                  isMobileTasksExpanded ? 'rotate-180' : ''
                }`}
              />
              <div className="w-12 h-12 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center border border-emerald-200 shadow-xs">
                <ClipboardList className="w-6 h-6" />
              </div>
            </div>
          </button>

          <div
            className={`grid transition-all duration-200 ease-in-out ${
              isMobileTasksExpanded
                ? 'grid-rows-[1fr] opacity-100'
                : 'grid-rows-[0fr] opacity-0'
            }`}
          >
            <div className="overflow-hidden">
              <div className="px-4 pb-4 pt-3 border-t border-emerald-100 bg-emerald-50/25 space-y-2">
                {uniqueTaskStats.length === 0 ? (
                  <p className="text-xs text-slate-500 text-center py-2">
                    No tasks created yet.
                  </p>
                ) : (
                  uniqueTaskStats.map((item) => (
                    <CRTaskRow
                      key={item.task.id}
                      item={item}
                      subjectMap={subjectMap}
                      onSelectTask={onSelectTask}
                    />
                  ))
                )}
              </div>
            </div>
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

      {/* Desktop Aggregate Metric Cards + Inline Expanded Panel */}
      <div className="hidden sm:block space-y-4">
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* 1. Your Subjects */}
          <button
            type="button"
            onClick={() => toggleDesktopCard('subjects')}
            aria-expanded={desktopExpandedCard === 'subjects'}
            className={`bg-white rounded-2xl p-5 border shadow-xs flex items-center justify-between text-left bg-gradient-to-br from-white to-purple-50/30 transition-all cursor-pointer group ${
              desktopExpandedCard === 'subjects'
                ? 'border-purple-400 ring-2 ring-purple-200'
                : 'border-purple-200/80 hover:border-purple-300 hover:shadow-sm'
            }`}
          >
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-purple-700">
                Your Subjects
              </p>
              <p className="text-3xl font-extrabold text-purple-950 mt-1 tracking-tight">
                {totalSubjects}
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <ChevronDown
                className={`w-4 h-4 text-purple-500 transition-transform duration-200 ${
                  desktopExpandedCard === 'subjects' ? 'rotate-180' : ''
                }`}
              />
              <div className="w-12 h-12 rounded-xl bg-purple-100 text-purple-700 flex items-center justify-center border border-purple-200 shadow-xs">
                <BookOpen className="w-6 h-6" />
              </div>
            </div>
          </button>

          {/* 2. General Tasks */}
          <button
            type="button"
            onClick={() => toggleDesktopCard('general')}
            aria-expanded={desktopExpandedCard === 'general'}
            className={`bg-white rounded-2xl p-5 border shadow-xs flex items-center justify-between text-left bg-gradient-to-br from-white to-emerald-50/30 transition-all cursor-pointer group ${
              desktopExpandedCard === 'general'
                ? 'border-emerald-400 ring-2 ring-emerald-200'
                : 'border-emerald-200/80 hover:border-emerald-300 hover:shadow-sm'
            }`}
          >
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700 group-hover:text-emerald-800 transition-colors">
                General Tasks
              </p>
              <p className="text-3xl font-extrabold text-emerald-950 mt-1 tracking-tight">
                {generalTaskCount}
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <ChevronDown
                className={`w-4 h-4 text-emerald-600 transition-transform duration-200 ${
                  desktopExpandedCard === 'general' ? 'rotate-180' : ''
                }`}
              />
              <div className="w-12 h-12 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center border border-emerald-200 shadow-xs">
                <FolderKanban className="w-6 h-6" />
              </div>
            </div>
          </button>

          {/* 3. Total Tasks */}
          <button
            type="button"
            onClick={() => toggleDesktopCard('total')}
            aria-expanded={desktopExpandedCard === 'total'}
            className={`bg-white rounded-2xl p-5 border shadow-xs flex items-center justify-between text-left transition-all cursor-pointer group ${
              desktopExpandedCard === 'total'
                ? 'border-emerald-400 ring-2 ring-emerald-200 bg-emerald-50/20'
                : 'border-slate-200/80 hover:border-emerald-300 hover:shadow-sm'
            }`}
          >
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-600">
                Total Tasks
              </p>
              <p className="text-3xl font-extrabold text-slate-900 mt-1 tracking-tight">
                {totalTasks}
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <ChevronDown
                className={`w-4 h-4 text-slate-500 transition-transform duration-200 ${
                  desktopExpandedCard === 'total' ? 'rotate-180 text-emerald-600' : ''
                }`}
              />
              <div className="w-12 h-12 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center border border-slate-200">
                <ClipboardList className="w-6 h-6" />
              </div>
            </div>
          </button>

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

        {/* Desktop Inline Expanded Panel */}
        {desktopExpandedCard === 'subjects' && (
          <div className="bg-white rounded-2xl border border-purple-200/80 p-5 shadow-xs space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-purple-600" />
                <span>Your Subjects ({totalSubjects})</span>
              </h3>
              <button
                type="button"
                onClick={() => setDesktopExpandedCard(null)}
                className="text-xs font-semibold text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                Collapse
              </button>
            </div>
            {isLoadingSubjects ? (
              <p className="text-xs text-slate-500 py-3">Loading subjects...</p>
            ) : subjects.length === 0 ? (
              <p className="text-xs text-slate-500 py-3">No subjects assigned yet.</p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 items-start">
                {subjects.map((sub) => (
                  <ExpandableCRSubjectCard
                    key={sub.id}
                    subject={sub}
                    subjectTasks={tasksBySubjectMap.get(sub.id) || []}
                    subjectMap={subjectMap}
                    isExpanded={Boolean(expandedSubjectIds[sub.id])}
                    onToggle={() => toggleSubjectExpanded(sub.id)}
                    onSelectSubject={onSelectSubject}
                    onSelectTask={onSelectTask}
                  />
                ))}
              </div>
            )}
          </div>
        )}

        {desktopExpandedCard === 'general' && (
          <div className="bg-white rounded-2xl border border-emerald-200/80 p-5 shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <FolderKanban className="w-4 h-4 text-emerald-600" />
                <span>General Tasks ({generalTaskCount})</span>
              </h3>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => onSelectGeneral('dashboard')}
                  className="text-xs font-bold text-emerald-700 hover:text-emerald-900 cursor-pointer"
                >
                  Open General Section →
                </button>
                <button
                  type="button"
                  onClick={() => setDesktopExpandedCard(null)}
                  className="text-xs font-semibold text-slate-500 hover:text-slate-800 cursor-pointer"
                >
                  Collapse
                </button>
              </div>
            </div>
            {generalTaskStats.length === 0 ? (
              <p className="text-xs text-slate-500 py-3">No general tasks created yet.</p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {generalTaskStats.map((item) => (
                  <CRTaskRow
                    key={item.task.id}
                    item={item}
                    subjectMap={subjectMap}
                    onSelectTask={onSelectTask}
                  />
                ))}
              </div>
            )}
          </div>
        )}

        {desktopExpandedCard === 'total' && (
          <div className="bg-white rounded-2xl border border-emerald-200/80 p-5 shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <ClipboardList className="w-4 h-4 text-emerald-600" />
                <span>All Accessible Tasks ({totalTasks})</span>
              </h3>
              <button
                type="button"
                onClick={() => setDesktopExpandedCard(null)}
                className="text-xs font-semibold text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                Collapse
              </button>
            </div>
            {uniqueTaskStats.length === 0 ? (
              <p className="text-xs text-slate-500 py-3">No tasks created yet.</p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {uniqueTaskStats.map((item) => (
                  <CRTaskRow
                    key={item.task.id}
                    item={item}
                    subjectMap={subjectMap}
                    onSelectTask={onSelectTask}
                  />
                ))}
              </div>
            )}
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

      {/* SECTION 2: GENERAL TASKS (Administrative, Extracurricular, Course Tracking) */}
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
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <h4 className="text-base sm:text-lg font-bold text-slate-900 group-hover:text-emerald-700 transition-colors tracking-tight leading-snug break-words min-w-0">
                        {task.name}
                      </h4>
                      <span className="shrink-0 inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                        {formattedPercentage}%
                      </span>
                    </div>

                    <div>
                      <div className="flex items-center flex-wrap gap-1.5 min-w-0">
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
                      <div className="min-w-0">
                        <h4 className="text-base sm:text-lg font-bold text-slate-900 group-hover:text-emerald-700 transition-colors leading-snug break-words">
                          {task.subjectId
                            ? subjectMap.get(task.subjectId)?.name ||
                              task.subjectName ||
                              'Subject'
                            : task.name}
                        </h4>
                        <div className="flex items-center flex-wrap gap-1.5 mt-1 min-w-0">
                          {Boolean(task.subjectId) && (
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
