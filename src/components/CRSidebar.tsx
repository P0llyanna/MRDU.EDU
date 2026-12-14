import React, { useMemo, useState } from 'react'
import {
  LayoutDashboard,
  Plus,
  ClipboardList,
  Calendar,
  Layers,
  Trash2,
  X,
  User,
  Search,
  FileSpreadsheet,
  BookOpen,
  FolderKanban,
} from 'lucide-react'
import type { Task, TaskOverviewStats, Subject } from '../types'
import { useAuth } from '../contexts/AuthContext'
import { useBodyScrollLock } from '../hooks/useBodyScrollLock'

interface CRSidebarProps {
  tasks: Task[]
  subjects: Subject[]
  selectedTaskId: string | null // null indicates "Dashboard" overview or "Subject" is selected
  selectedSubjectId: string | null
  isGeneralSelected?: boolean
  onSelectGeneral?: (mode?: 'dashboard' | 'excel') => void
  onSelectTask: (taskId: string | null, mode?: 'grid' | 'excel') => void
  onSelectSubject: (subjectId: string | null, mode?: 'dashboard' | 'excel') => void
  onOpenAddTask: (defaultSubjectId?: string | null) => void
  onDeleteTask?: (task: Task) => void
  taskStatsMap?: Map<string, TaskOverviewStats>
  isMobileOpen?: boolean
  onCloseMobile?: () => void
  onOpenProfile?: () => void
}

export const CRSidebar: React.FC<CRSidebarProps> = ({
  tasks,
  subjects = [],
  selectedTaskId,
  selectedSubjectId,
  isGeneralSelected = false,
  onSelectGeneral,
  onSelectTask,
  onSelectSubject,
  onOpenAddTask,
  onDeleteTask,
  taskStatsMap,
  isMobileOpen = false,
  onCloseMobile,
  onOpenProfile,
}) => {
  const { user, profile } = useAuth()
  const [searchQuery, setSearchQuery] = useState('')
  useBodyScrollLock(isMobileOpen)

  const isDashboardActive = selectedTaskId === null && selectedSubjectId === null && !isGeneralSelected

  const handleSelectDashboard = () => {
    onSelectSubject(null)
    onSelectTask(null)
    if (onCloseMobile) onCloseMobile()
  }

  const handleSelectSubjectItem = (subjectId: string, mode: 'dashboard' | 'excel' = 'dashboard') => {
    onSelectTask(null)
    onSelectSubject(subjectId, mode)
    if (onCloseMobile) onCloseMobile()
  }

  const handleSelectTaskItem = (taskId: string) => {
    onSelectTask(taskId)
    if (onCloseMobile) onCloseMobile()
  }

  // Filter tasks in real time (case-insensitive, matched against task name)
  const filteredTasks = tasks.filter((t) =>
    t.name.toLowerCase().includes(searchQuery.toLowerCase().trim())
  )

  const generalTasks = tasks.filter((t) => !t.subjectId)
  const generalTaskCount = generalTasks.length

  const subjectCodeById = useMemo(() => {
    const map = new Map<string, string>()
    for (const sub of subjects) {
      const code = sub.code?.trim()
      if (code) {
        map.set(sub.id, code)
      }
    }
    return map
  }, [subjects])

  return (
    <>
      {/* Mobile Backdrop Overlay */}
      {isMobileOpen && (
        <div
          onClick={onCloseMobile}
          className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs z-30 md:hidden animate-in fade-in duration-200"
          aria-hidden="true"
        />
      )}

      {/* Main Structural Full-Height Sidebar */}
      <aside
        className={`
          w-[260px] min-w-[260px] max-w-[260px] h-screen h-[100dvh]
          bg-white border-r border-slate-200 flex flex-col shrink-0 select-none
          transition-transform duration-200 ease-in-out z-40
          ${
            isMobileOpen
              ? 'fixed inset-y-0 left-0 translate-x-0 shadow-2xl md:shadow-none'
              : 'fixed md:static inset-y-0 left-0 -translate-x-full md:translate-x-0'
          }
        `}
      >
        {/* Top Fixed Section: Dashboard, Add Task */}
        <div className="shrink-0 p-3.5 space-y-2.5 border-b border-slate-100">
          {/* Mobile Close Button Header */}
          <div className="flex md:hidden items-center justify-between pb-2 border-b border-slate-100">
            <span className="text-xs font-bold text-slate-700 uppercase tracking-wider">
              Navigation
            </span>
            <button
              type="button"
              onClick={onCloseMobile}
              className="p-1 text-slate-400 hover:text-slate-600 rounded-lg transition-colors cursor-pointer"
              aria-label="Close sidebar"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* 1. Dashboard Primary Navigation Item */}
          <button
            type="button"
            onClick={handleSelectDashboard}
            className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl transition-all cursor-pointer text-left ${
              isDashboardActive
                ? 'bg-emerald-600 text-white shadow-xs font-bold'
                : 'text-slate-800 hover:bg-slate-100 hover:text-slate-900 font-bold'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <LayoutDashboard
                className={`w-4.5 h-4.5 shrink-0 ${
                  isDashboardActive ? 'text-white' : 'text-slate-500'
                }`}
              />
              <span className="text-[14px] font-bold tracking-tight truncate">
                Dashboard
              </span>
            </div>

            <span
              className={`text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ml-2 ${
                isDashboardActive
                  ? 'bg-emerald-700/60 text-emerald-100'
                  : 'bg-slate-100 text-slate-600'
              }`}
            >
              {tasks.length}
            </span>
          </button>

          {/* 2. Add Task Button */}
          <button
            type="button"
            onClick={() => {
              onOpenAddTask(isGeneralSelected ? 'general' : selectedSubjectId)
              if (onCloseMobile) onCloseMobile()
            }}
            className="w-full flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl text-[13px] font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100/90 border border-emerald-200 transition-all cursor-pointer shadow-2xs active:scale-[0.98]"
          >
            <Plus className="w-4 h-4 stroke-[3] text-emerald-600" />
            <span>Add Task</span>
          </button>
        </div>

        {/* Scrollable Container for General, Subjects & Tasks */}
        <div className="flex-1 overflow-y-auto px-2 py-3 space-y-4 min-h-0">
          {/* Default General Navigation Section */}
          <div className="space-y-1">
            <div className="px-2 pb-1 flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-400">
              <span className="flex items-center gap-1.5 truncate">
                <FolderKanban className="w-3.5 h-3.5 text-emerald-600" />
                General
              </span>
              <span className="text-[10px] font-semibold text-slate-400 shrink-0">
                {generalTaskCount}
              </span>
            </div>

            <div
              className={`group relative flex items-center justify-between w-full rounded-xl transition-all ${
                isGeneralSelected && selectedTaskId === null
                  ? 'bg-emerald-100/80 text-emerald-950 font-bold border border-emerald-300 shadow-2xs'
                  : 'hover:bg-slate-100 border border-transparent'
              }`}
            >
              <button
                type="button"
                onClick={() => {
                  if (onSelectGeneral) onSelectGeneral('dashboard')
                  if (onCloseMobile) onCloseMobile()
                }}
                className="flex-1 text-left px-3 py-2 cursor-pointer min-w-0"
                title="General Tasks (administrative, extracurricular, course tracking)"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 ${
                      isGeneralSelected && selectedTaskId === null
                        ? 'bg-emerald-600'
                        : 'bg-slate-300'
                    }`}
                  />
                  <span className="text-[13px] truncate font-medium">
                    General Tasks
                  </span>
                </div>
              </button>

              <div className="flex items-center gap-1 shrink-0 pr-1.5">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation()
                    if (onSelectGeneral) onSelectGeneral('excel')
                    if (onCloseMobile) onCloseMobile()
                  }}
                  className="opacity-0 group-hover:opacity-100 p-1 text-slate-400 hover:text-emerald-700 hover:bg-emerald-50 rounded-lg transition-all cursor-pointer shrink-0"
                  title="Open General Tasks Excel Sheet"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                </button>

                <span
                  className={`text-[10px] font-bold px-1.5 py-0.2 rounded-full shrink-0 ${
                    isGeneralSelected && selectedTaskId === null
                      ? 'bg-emerald-200 text-emerald-900'
                      : 'bg-slate-100 text-slate-500'
                  }`}
                >
                  {generalTaskCount}
                </span>
              </div>
            </div>
          </div>

          <div className="border-t border-slate-100" />

          {/* Dynamic Subjects Navigation Section */}
          <div className="space-y-1">
            <div className="px-2 pb-1.5 flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-400">
              <span className="flex items-center gap-1.5 truncate">
                <BookOpen className="w-3.5 h-3.5 text-purple-600" />
                Subjects
              </span>
              <span className="text-[10px] font-semibold text-slate-400 shrink-0">
                {subjects.length}
              </span>
            </div>

            {subjects.length === 0 ? (
              <div className="px-3 py-2 text-xs text-slate-400 italic">
                No subjects
              </div>
            ) : (
              <div className="space-y-0.5">
                {subjects.map((sub) => {
                  const isSubjectSelected =
                    selectedSubjectId === sub.id && selectedTaskId === null
                  const subjectTaskCount = tasks.filter(
                    (t) => t.subjectId === sub.id
                  ).length

                  return (
                    <div
                      key={sub.id}
                      className={`group relative flex items-center justify-between w-full rounded-xl transition-all ${
                        isSubjectSelected
                          ? 'bg-purple-100/80 text-purple-950 font-bold border border-purple-200 shadow-2xs'
                          : 'hover:bg-slate-100 border border-transparent'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => handleSelectSubjectItem(sub.id, 'dashboard')}
                        className="flex-1 text-left px-3 py-2 cursor-pointer min-w-0"
                        title={sub.name}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className={`w-2 h-2 rounded-full shrink-0 ${
                              isSubjectSelected ? 'bg-purple-600' : 'bg-slate-300'
                            }`}
                          />
                          <span className="text-[13px] truncate font-medium">
                            {sub.code?.trim() || sub.name}
                          </span>
                        </div>
                      </button>

                      <div className="flex items-center gap-1 shrink-0 pr-1.5">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            handleSelectSubjectItem(sub.id, 'excel')
                          }}
                          className="opacity-0 group-hover:opacity-100 p-1 text-slate-400 hover:text-emerald-700 hover:bg-emerald-50 rounded-lg transition-all cursor-pointer shrink-0"
                          title={`Open ${sub.name} Excel Sheet`}
                        >
                          <FileSpreadsheet className="w-3.5 h-3.5" />
                        </button>

                        <span
                          className={`text-[10px] font-bold px-1.5 py-0.2 rounded-full shrink-0 ${
                            isSubjectSelected
                              ? 'bg-purple-200 text-purple-900'
                              : 'bg-slate-100 text-slate-500'
                          }`}
                        >
                          {subjectTaskCount}
                        </span>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          <div className="border-t border-slate-100" />

          {/* Tasks Section with Search */}
          <div className="space-y-1.5">
            <div className="px-2 flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-400">
              <span className="flex items-center gap-1.5 truncate">
                <Layers className="w-3 h-3 shrink-0" />
                Tasks
              </span>
              <span className="text-[10px] font-medium text-slate-400 shrink-0">
                {filteredTasks.length}
                {searchQuery ? ` of ${tasks.length}` : ''}
              </span>
            </div>

            {/* Task Search Input */}
            <div className="relative px-1 pb-1">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                placeholder="Search tasks..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-8 pr-7 py-1.5 text-xs bg-slate-50 hover:bg-slate-100/80 focus:bg-white rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500/50 focus:border-emerald-500 font-medium text-slate-800 placeholder:text-slate-400 transition-all"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5 rounded cursor-pointer"
                  aria-label="Clear search"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>

            {/* Tasks List */}
            {tasks.length === 0 ? (
              <div className="py-4 px-3 text-center border border-dashed border-slate-200 rounded-xl m-1">
                <ClipboardList className="w-5 h-5 mx-auto mb-1 text-slate-300" />
                <p className="text-[11px] text-slate-500">No tasks created</p>
              </div>
            ) : filteredTasks.length === 0 ? (
              <div className="py-4 px-3 text-center text-xs text-slate-400">
                No matching tasks
              </div>
            ) : (
              <div className="space-y-0.5">
                {filteredTasks.map((task) => {
                  const isSelected = selectedTaskId === task.id
                  const stats = taskStatsMap?.get(task.id)

                  return (
                    <div
                      key={task.id}
                      className={`group relative flex items-center justify-between w-full rounded-xl transition-all ${
                        isSelected
                          ? 'bg-emerald-50 border border-emerald-300/80 shadow-2xs'
                          : 'hover:bg-slate-100 border border-transparent'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => handleSelectTaskItem(task.id)}
                        className="flex-1 text-left px-3 py-2 cursor-pointer min-w-0"
                        title={task.name}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <ClipboardList
                            className={`w-3.5 h-3.5 shrink-0 ${
                              isSelected
                                ? 'text-emerald-600 font-bold'
                                : 'text-slate-400'
                            }`}
                          />
                          <span
                            className={`text-[13px] truncate flex-1 min-w-0 ${
                              isSelected
                                ? 'text-emerald-950 font-bold'
                                : 'text-slate-700 group-hover:text-slate-900 font-medium'
                            }`}
                          >
                            {task.name}
                          </span>
                        </div>

                        {/* Sub-meta: Subject badge, stats, due date */}
                        <div className="mt-1 flex items-center gap-1.5 text-[10px] text-slate-400 pl-5 min-w-0 flex-wrap">
                          {task.subjectId || task.subjectName ? (
                            <span
                              className="font-bold text-purple-700 bg-purple-50 px-1.5 py-0.2 rounded text-[9px] shrink-0 border border-purple-200"
                              title={task.subjectName || undefined}
                            >
                              {(task.subjectId ? subjectCodeById.get(task.subjectId) : undefined) || task.subjectName}
                            </span>
                          ) : (
                            <span className="font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.2 rounded text-[9px] shrink-0 border border-emerald-200">
                              General
                            </span>
                          )}

                          {stats ? (
                            <span
                              className={`font-semibold shrink-0 ${
                                isSelected
                                  ? 'text-emerald-700'
                                  : 'text-slate-500'
                              }`}
                            >
                              {stats.submittedCount}/{stats.totalStudents} (
                              {Math.round(stats.completionPercentage)}%)
                            </span>
                          ) : null}

                          {task.dueDate && (
                            <span className="flex items-center gap-0.5 text-slate-400 truncate">
                              <Calendar className="w-2.5 h-2.5 shrink-0" />
                              <span className="truncate">{task.dueDate}</span>
                            </span>
                          )}
                        </div>
                      </button>

                      <div className="flex items-center shrink-0 pr-1">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            onSelectTask(task.id, 'excel')
                            if (onCloseMobile) onCloseMobile()
                          }}
                          className="opacity-0 group-hover:opacity-100 p-1 text-slate-400 hover:text-emerald-700 hover:bg-emerald-50 rounded-lg transition-all cursor-pointer shrink-0"
                          title={`Open ${task.name} in UN Excel`}
                        >
                          <FileSpreadsheet className="w-3.5 h-3.5" />
                        </button>

                        {onDeleteTask && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation()
                              onDeleteTask(task)
                            }}
                            className="opacity-0 group-hover:opacity-100 p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-all cursor-pointer shrink-0"
                            title={`Delete ${task.name}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </div>

        {/* Bottom Section: CR Profile Info */}
        {user && (
          <div className="shrink-0 p-3 border-t border-slate-100 bg-slate-50/70">
            <button
              type="button"
              onClick={() => {
                if (onOpenProfile) onOpenProfile()
                if (onCloseMobile) onCloseMobile()
              }}
              className="w-full flex items-center justify-between text-left p-1.5 rounded-xl hover:bg-slate-100 transition-colors cursor-pointer group"
              title="Click to view account status & details"
            >
              <div className="flex items-center gap-2 min-w-0">
                <div className="w-7 h-7 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                  <User className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-800 truncate group-hover:text-emerald-700 transition-colors">
                    {(() => {
                      const roleLabel = (profile?.role || 'CR').toUpperCase()
                      const rawName = profile?.name?.trim() || ''
                      const rawClass = profile?.class_name?.trim() || ''
                      const baseLabel = rawName || rawClass || user.email?.split('@')[0] || ''
                      if (!baseLabel) return roleLabel
                      if (baseLabel.toUpperCase().endsWith(roleLabel)) return baseLabel
                      if (rawClass && !baseLabel.toUpperCase().includes(rawClass.toUpperCase())) {
                        return `${rawClass} ${roleLabel}`
                      }
                      return `${baseLabel} ${roleLabel}`
                    })()}
                  </p>
                </div>
              </div>
            </button>
          </div>
        )}
      </aside>
    </>
  )
}
