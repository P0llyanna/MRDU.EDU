import React, { useState, useMemo, useRef, useEffect } from 'react'
import {
  FileSpreadsheet,
  Download,
  Search,
  ArrowLeft,
  Calendar,
  Check,
  Plus,
  Edit3,
  X,
  Loader2,
  Trash2,
  Maximize2,
  Minimize2,
  ExternalLink,
} from 'lucide-react'
import type { Subject, Task, TaskSubmission } from '../types'
import { formatDateDDMMYYYY, getCurrentDateFormatted } from '../utils/date'
import { downloadSubjectCSV } from '../utils/csvExport'
import { getSubmitTo } from '../utils/submitTo'
import { sortRollNumbersByGridOrder } from '../utils/rollNumber'
import { useBodyScrollLock } from '../hooks/useBodyScrollLock'

interface SubjectExcelSheetProps {
  subject?: Subject | null
  isGeneral?: boolean
  className?: string | null
  departmentName?: string | null
  tasks: Task[]
  submissions: TaskSubmission[]
  rollNumbers: (number | string)[]
  onBack: () => void
  onOpenAddTask: () => void
  onUpdateSubmissionDate: (
    taskId: string,
    rollNumber: number | string,
    newDate: string | null
  ) => Promise<void>
  onSelectTask?: (taskId: string) => void
}

/**
 * Returns column letters for Excel header (A, B, C, ..., Z, AA, AB, ...)
 */
function getColumnLetter(colIndex: number): string {
  let letter = ''
  let temp = colIndex
  while (temp >= 0) {
    letter = String.fromCharCode((temp % 26) + 65) + letter
    temp = Math.floor(temp / 26) - 1
  }
  return letter
}

export const SubjectExcelSheet: React.FC<SubjectExcelSheetProps> = ({
  subject = null,
  isGeneral = false,
  className,
  departmentName,
  tasks,
  submissions,
  rollNumbers,
  onBack,
  onOpenAddTask,
  onUpdateSubmissionDate,
  onSelectTask,
}) => {
  // Mode: View (read-only inspection with click-to-select) vs Edit (direct cell click-to-edit)
  const [sheetMode, setSheetMode] = useState<'view' | 'edit'>('edit')

  // Search roll number filter
  const [searchQuery, setSearchQuery] = useState('')

  // Full-screen / expansive mode
  const [isExpanded, setIsExpanded] = useState(false)
  useBodyScrollLock(isExpanded)

  // Currently focused / active cell: { rollNumber, taskId }
  const [selectedCell, setSelectedCell] = useState<{
    rollNumber: number | string
    taskId: string
  } | null>(null)

  // Cell currently being edited inline
  const [editingCell, setEditingCell] = useState<{
    rollNumber: number | string
    taskId: string
  } | null>(null)

  // Value in the active date input editor (YYYY-MM-DD)
  const [editDateValue, setEditDateValue] = useState<string>('')
  const [isSavingCell, setIsSavingCell] = useState<boolean>(false)

  // CSV Export state
  const [isExporting, setIsExporting] = useState<boolean>(false)
  const [exportSuccess, setExportSuccess] = useState<boolean>(false)

  const dateInputRef = useRef<HTMLInputElement>(null)

  // Tasks belonging to this specific subject or General tasks, sorted chronologically
  const subjectTasks = useMemo(() => {
    return tasks
      .filter((t) => (isGeneral ? !t.subjectId : t.subjectId === subject?.id))
      .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime())
  }, [tasks, subject?.id, isGeneral])

  // Submissions indexed by `${taskId}_${rollNumber}` for fast O(1) cell lookup
  const submissionMap = useMemo(() => {
    const map = new Map<string, TaskSubmission>()
    submissions.forEach((sub) => {
      if (sub.submitted && sub.status === 'completed') {
        map.set(`${sub.taskId}_${sub.rollNumber}`, sub)
      }
    })
    return map
  }, [submissions])

  // Filtered roll numbers based on search query
  const filteredRollNumbers = useMemo(() => {
    const list = !searchQuery.trim()
      ? rollNumbers
      : rollNumbers.filter((roll) => roll.toString().toLowerCase().includes(searchQuery.trim().toLowerCase()))
    return sortRollNumbersByGridOrder(list)
  }, [rollNumbers, searchQuery])

  // Statistics across the subject's tasks
  const stats = useMemo(() => {
    const totalRolls = rollNumbers.length
    const totalPossibleSubmissions = totalRolls * subjectTasks.length

    let totalRecordedSubmissions = 0
    subjectTasks.forEach((task) => {
      rollNumbers.forEach((roll) => {
        const sub = submissionMap.get(`${task.id}_${roll}`)
        if (sub && sub.submitted && sub.status === 'completed') {
          totalRecordedSubmissions++
        }
      })
    })

    const overallPercentage =
      totalPossibleSubmissions > 0
        ? ((totalRecordedSubmissions / totalPossibleSubmissions) * 100).toFixed(1)
        : '0.0'

    return {
      totalRolls,
      totalTasks: subjectTasks.length,
      totalRecordedSubmissions,
      totalPossibleSubmissions,
      overallPercentage,
    }
  }, [rollNumbers, subjectTasks, submissionMap])

  // Auto-focus date input when editing begins
  useEffect(() => {
    if (editingCell) {
      setTimeout(() => {
        dateInputRef.current?.focus()
      }, 50)
    }
  }, [editingCell])

  // Handle cell click
  const handleCellClick = (rollNumber: number | string, taskId: string) => {
    setSelectedCell({ rollNumber, taskId })

    if (sheetMode === 'edit') {
      startEditingCell(rollNumber, taskId)
    }
  }

  // Start editing a specific cell
  const startEditingCell = (rollNumber: number | string, taskId: string) => {
    const sub = submissionMap.get(`${taskId}_${rollNumber}`)
    let initialDate = ''
    if (sub?.submitted && sub.submissionDate) {
      // If date is already YYYY-MM-DD
      if (/^\d{4}-\d{2}-\d{2}$/.test(sub.submissionDate)) {
        initialDate = sub.submissionDate
      } else {
        // Try parsing to YYYY-MM-DD
        const parsed = new Date(sub.submissionDate)
        if (!isNaN(parsed.getTime())) {
          initialDate = parsed.toISOString().slice(0, 10)
        }
      }
    } else {
      initialDate = getCurrentDateFormatted()
    }

    setEditingCell({ rollNumber, taskId })
    setEditDateValue(initialDate)
  }

  // Save the edited cell date
  const handleSaveCellDate = async (targetDate: string | null) => {
    if (!editingCell || isSavingCell) return

    try {
      setIsSavingCell(true)
      await onUpdateSubmissionDate(editingCell.taskId, editingCell.rollNumber, targetDate)
      setEditingCell(null)
    } catch (err) {
      console.error('Failed to update submission date:', err)
      alert('Failed to save submission date. Please try again.')
    } finally {
      setIsSavingCell(false)
    }
  }

  // Quick action: set today's date for active cell
  const handleSetToday = async () => {
    const target = editingCell || selectedCell
    if (!target) return
    const today = getCurrentDateFormatted()
    try {
      setIsSavingCell(true)
      await onUpdateSubmissionDate(target.taskId, target.rollNumber, today)
      setEditingCell(null)
    } catch (err) {
      console.error('Failed to set today:', err)
      alert('Failed to save date.')
    } finally {
      setIsSavingCell(false)
    }
  }

  // Quick action: clear date / unmark submission
  const handleClearCell = async () => {
    const target = editingCell || selectedCell
    if (!target) return
    try {
      setIsSavingCell(true)
      await onUpdateSubmissionDate(target.taskId, target.rollNumber, null)
      setEditingCell(null)
    } catch (err) {
      console.error('Failed to clear date:', err)
      alert('Failed to clear date.')
    } finally {
      setIsSavingCell(false)
    }
  }

  // Handle CSV export
  const handleExportCSV = () => {
    try {
      setIsExporting(true)
      const exportName = isGeneral
        ? `General_Tasks_${className || 'Class'}`
        : `${subject?.name || 'Subject'}_${className || 'Class'}`
      downloadSubjectCSV(
        exportName,
        subjectTasks,
        rollNumbers,
        submissionMap
      )
      setExportSuccess(true)
      setTimeout(() => setExportSuccess(false), 2500)
    } catch (err) {
      console.error('Export error:', err)
      alert('Failed to export CSV. Please try again.')
    } finally {
      setIsExporting(false)
    }
  }

  // Selected cell helper information
  const selectedTaskObj = useMemo(() => {
    if (!selectedCell) return null
    return subjectTasks.find((t) => t.id === selectedCell.taskId) || null
  }, [selectedCell, subjectTasks])

  const selectedCellSubmission = useMemo(() => {
    if (!selectedCell) return null
    return submissionMap.get(`${selectedCell.taskId}_${selectedCell.rollNumber}`) || null
  }, [selectedCell, submissionMap])

  // Get active cell coordinate e.g. "B4"
  const selectedCellCoordinate = useMemo(() => {
    if (!selectedCell) return 'None'
    const colIdx = subjectTasks.findIndex((t) => t.id === selectedCell.taskId)
    const rowIdx = filteredRollNumbers.findIndex((r) => r === selectedCell.rollNumber)
    if (colIdx === -1 || rowIdx === -1) return 'Active'
    const colLetter = getColumnLetter(colIdx + 1) // +1 because Column A is Roll Number
    return `${colLetter}${rowIdx + 1}`
  }, [selectedCell, subjectTasks, filteredRollNumbers])

  const displayClassName = className || (departmentName ? `${departmentName} Class` : 'Class')

  return (
    <div
      className={`bg-white rounded-2xl border border-slate-200/90 shadow-sm flex flex-col transition-all duration-200 ${
        isExpanded ? 'fixed inset-2 sm:inset-4 z-50 shadow-2xl overflow-hidden max-h-[calc(100dvh-1rem)] sm:max-h-[calc(100dvh-2rem)]' : 'w-full'
      }`}
    >
      {/* 1. TOP SPREADSHEET HEADER: Subject & Class Information */}
      <div className="p-4 sm:p-5 border-b border-slate-200 bg-gradient-to-r from-slate-50 via-white to-emerald-50/30 flex flex-col lg:flex-row lg:items-center justify-between gap-4 rounded-t-2xl">
        {/* Left: Navigation and Title */}
        <div className="space-y-1.5 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-900 transition-colors cursor-pointer group"
            >
              <ArrowLeft className="w-3.5 h-3.5 group-hover:-translate-x-0.5 transition-transform" />
              <span>{isGeneral ? 'Back to General Dashboard' : 'Back to Subject Dashboard'}</span>
            </button>
            <span className="text-xs text-slate-300">/</span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
              {isGeneral ? 'General Master Sheet' : 'Subject Master Sheet'}
            </span>
          </div>

          {/* Subject / General & Class Information */}
          <div className="flex flex-wrap items-baseline gap-x-6 gap-y-1 pt-0.5">
            <div className="flex items-baseline gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                {isGeneral ? 'Section:' : 'Subject:'}
              </span>
              <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
                {isGeneral ? 'General Tasks' : subject?.name}
              </h2>
              {!isGeneral && subject?.code && (
                <span className="text-xs font-bold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-md">
                  {subject.code}
                </span>
              )}
            </div>

            <div className="flex items-baseline gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Class:
              </span>
              <span className="text-lg sm:text-xl font-black text-emerald-800 tracking-tight bg-emerald-50/80 px-2.5 py-0.5 rounded-lg border border-emerald-200">
                {displayClassName}
              </span>
            </div>
          </div>
        </div>

        {/* Right: Quick Action Controls */}
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {/* Quick Metrics */}
          <div className="hidden sm:flex items-center gap-2 bg-slate-100 px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700">
            <span className="text-slate-500">{stats.totalTasks} Tasks</span>
            <span className="text-slate-300">|</span>
            <span className="text-slate-500">{stats.totalRolls} Students</span>
            <span className="text-slate-300">|</span>
            <span className="text-emerald-700 font-mono">
              {stats.overallPercentage}% Done
            </span>
          </div>

          {/* Add Task Button */}
          <button
            type="button"
            onClick={onOpenAddTask}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold text-slate-700 hover:text-emerald-800 bg-white hover:bg-emerald-50 border border-slate-200 hover:border-emerald-300 shadow-2xs transition-all cursor-pointer"
            title={isGeneral ? 'Create a new general task' : 'Create a new assignment under this subject'}
          >
            <Plus className="w-3.5 h-3.5 text-emerald-600 stroke-[3]" />
            <span>{isGeneral ? 'Add General Task' : 'Add Assignment'}</span>
          </button>

          {/* Download CSV */}
          <button
            type="button"
            onClick={handleExportCSV}
            disabled={isExporting || subjectTasks.length === 0}
            className={`
              inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all shadow-2xs cursor-pointer active:scale-95
              ${
                exportSuccess
                  ? 'bg-emerald-700 text-white'
                  : 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-emerald-500/20'
              }
              disabled:opacity-50 disabled:cursor-not-allowed
            `}
            title={`Download ${isGeneral ? 'General Tasks' : (subject?.name || 'Subject')} consolidated CSV`}
          >
            {exportSuccess ? (
              <>
                <Check className="w-3.5 h-3.5 stroke-[3]" />
                <span>Downloaded!</span>
              </>
            ) : isExporting ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Exporting...</span>
              </>
            ) : (
              <>
                <Download className="w-3.5 h-3.5 stroke-[2.5]" />
                <span className="hidden sm:inline">Export CSV</span>
                <span className="sm:hidden">CSV</span>
              </>
            )}
          </button>

          {/* Expand/Collapse Toggle */}
          <button
            type="button"
            onClick={() => setIsExpanded((prev) => !prev)}
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
            title={isExpanded ? 'Exit full-screen sheet' : 'Expand full-screen sheet'}
          >
            {isExpanded ? (
              <Minimize2 className="w-4 h-4" />
            ) : (
              <Maximize2 className="w-4 h-4" />
            )}
          </button>
        </div>
      </div>

      {/* 2. EXCEL FORMULA & TOOLBAR BAR (Sticky with Mode Controls) */}
      <div
        className={`px-4 sm:px-5 py-2.5 bg-slate-50/95 backdrop-blur-md border-b border-slate-200 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 text-xs shadow-xs transition-all ${
          isExpanded ? 'sticky top-0 z-30' : 'sticky top-16 z-20'
        }`}
      >
        {/* Left: Formula bar display (active cell, coordinate, value) */}
        <div className="flex items-center gap-2 flex-1 min-w-0">
          <div className="flex items-center gap-1.5 bg-white px-2.5 py-1 rounded-lg border border-slate-200 text-slate-500 font-mono font-bold shrink-0">
            <span className="text-[10px] text-emerald-700 uppercase">Cell</span>
            <span className="text-slate-800">{selectedCellCoordinate}</span>
          </div>

          <div className="flex items-center gap-2 bg-white px-3 py-1 rounded-lg border border-slate-200 flex-1 min-w-0">
            <span className="text-slate-400 font-serif italic text-xs select-none">
              fx
            </span>
            <div className="text-xs truncate flex-1 min-w-0">
              {selectedCell && selectedTaskObj ? (
                <span className="text-slate-700">
                  <strong className="text-slate-900">
                    Roll {selectedCell.rollNumber}
                  </strong>{' '}
                  • {selectedTaskObj.name}:{' '}
                  <span className="font-mono font-bold text-emerald-800">
                    {selectedCellSubmission?.submitted &&
                    selectedCellSubmission.submissionDate
                      ? formatDateDDMMYYYY(selectedCellSubmission.submissionDate)
                      : '— (Not Submitted)'}
                  </span>
                </span>
              ) : (
                <span className="text-slate-400 italic">
                  Select any cell to inspect or edit submission date
                </span>
              )}
            </div>

            {/* Quick Actions in Formula Bar for selected cell */}
            {selectedCell && (
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={handleSetToday}
                  disabled={isSavingCell}
                  className="px-2 py-0.5 rounded text-[11px] font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 transition-colors cursor-pointer"
                  title="Record today's date for selected cell"
                >
                  Today
                </button>
                {selectedCellSubmission?.submitted && (
                  <button
                    type="button"
                    onClick={handleClearCell}
                    disabled={isSavingCell}
                    className="px-2 py-0.5 rounded text-[11px] font-bold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 transition-colors cursor-pointer flex items-center gap-1"
                    title="Remove submission date for selected cell"
                  >
                    <Trash2 className="w-2.5 h-2.5" />
                    <span>Clear</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Right: Roll Number Search & Sticky View Mode / Edit Mode Control */}
        <div className="flex flex-wrap items-center gap-2.5 shrink-0 justify-between sm:justify-end">
          <div className="relative max-w-xs shrink-0">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              placeholder="Search roll number..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-8 pr-7 py-1 text-xs rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500 font-medium text-slate-800 placeholder:text-slate-400"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>

          {/* Sticky View Mode / Edit Mode Segmented Control */}
          <div className="flex items-center rounded-xl bg-slate-200/80 p-0.5 border border-slate-300/80 text-xs font-bold shrink-0">
            <button
              type="button"
              onClick={() => {
                setSheetMode('view')
                setEditingCell(null)
              }}
              className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                sheetMode === 'view'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
              aria-pressed={sheetMode === 'view'}
            >
              View Mode
            </button>
            <button
              type="button"
              onClick={() => setSheetMode('edit')}
              className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer flex items-center gap-1 ${
                sheetMode === 'edit'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
              aria-pressed={sheetMode === 'edit'}
            >
              <Edit3 className="w-3 h-3" />
              <span>Edit Mode</span>
            </button>
          </div>
        </div>
      </div>

      {/* 3. SPREADSHEET TABLE GRID */}
      {subjectTasks.length === 0 ? (
        /* Empty state: Subject has no tasks yet (Requirement 11) */
        <div className="p-16 text-center space-y-4 my-auto">
          <div className="w-16 h-16 rounded-2xl bg-emerald-50 text-emerald-600 mx-auto flex items-center justify-center border border-emerald-200">
            <FileSpreadsheet className="w-8 h-8" />
          </div>
          <div className="space-y-1">
            <h3 className="text-lg font-bold text-slate-800">
              {isGeneral
                ? 'No general tasks created yet'
                : `No assignments created yet for ${subject?.name}`}
            </h3>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              {isGeneral
                ? 'Create general tasks (e.g. course completion, event registration, workshop participation) to automatically build and populate this consolidated Excel submission sheet.'
                : 'Create assignments under this subject to automatically build and populate the consolidated Excel submission sheet.'}
            </p>
          </div>
          <div className="flex items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={onOpenAddTask}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 shadow-sm transition-all cursor-pointer"
            >
              <Plus className="w-4 h-4 stroke-[3]" />
              <span>{isGeneral ? 'Create General Task' : 'Create Assignment'}</span>
            </button>
            <button
              type="button"
              onClick={onBack}
              className="px-4 py-2.5 rounded-xl text-xs font-bold text-slate-600 hover:text-slate-800 bg-slate-100 hover:bg-slate-200 transition-colors cursor-pointer"
            >
              {isGeneral ? 'Back to General Dashboard' : 'Back to Subject Dashboard'}
            </button>
          </div>
        </div>
      ) : (
        /* Full Spreadsheet Grid (Requirement 1, 4, 6, 7) */
        <div className="overflow-x-auto overflow-y-auto flex-1 max-h-[640px] relative select-text border-b border-slate-200">
          <table className="w-full border-collapse text-left border-spacing-0">
            {/* Spreadsheet Header Row */}
            <thead className="bg-slate-100 sticky top-0 z-20 shadow-xs">
              <tr className="border-b border-slate-300">
                {/* 1. Top-Left Fixed Intersection: Row Index '#' */}
                <th
                  scope="col"
                  className="sticky left-0 top-0 z-30 w-12 min-w-[48px] max-w-[48px] px-2 py-2.5 text-[11px] font-mono font-bold text-slate-400 bg-slate-100 border-r border-b border-slate-300 text-center select-none"
                >
                  #
                </th>

                {/* 2. Sticky Column A: Roll Number */}
                <th
                  scope="col"
                  className="sticky left-12 top-0 z-30 min-w-[150px] px-4 py-2.5 text-xs font-bold text-slate-800 bg-slate-100 border-r border-b border-slate-300 select-none shadow-[2px_0_5px_-2px_rgba(0,0,0,0.06)] text-right"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[10px] font-mono text-slate-400 font-bold bg-white px-1.5 py-0.5 rounded border border-slate-200">
                        A
                      </span>
                      <span className="text-[10px] font-mono text-slate-400 font-normal">
                        ({filteredRollNumbers.length})
                      </span>
                    </div>
                    <span>Roll Number</span>
                  </div>
                </th>

                {/* 3. Dynamic Assignment Columns: B, C, D, ... (Requirement 4) */}
                {subjectTasks.map((task, colIdx) => {
                  const colLetter = getColumnLetter(colIdx + 1)
                  const isTaskColumnActive = selectedCell?.taskId === task.id

                  return (
                    <th
                      key={task.id}
                      scope="col"
                      className={`min-w-[160px] max-w-[220px] px-4 py-2.5 text-xs font-bold border-r border-b border-slate-300 transition-colors ${
                        isTaskColumnActive
                          ? 'bg-emerald-50/80 text-emerald-950 border-b-emerald-400'
                          : 'bg-slate-100 text-slate-800'
                      }`}
                    >
                      <div className="space-y-1">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-mono text-slate-400 font-bold bg-white px-1.5 py-0.5 rounded border border-slate-200">
                            {colLetter}
                          </span>
                          {onSelectTask && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation()
                                onSelectTask(task.id)
                              }}
                              className="text-slate-400 hover:text-emerald-700 transition-colors p-0.5 rounded"
                              title={`Jump to ${task.name} grid view`}
                            >
                              <ExternalLink className="w-3 h-3" />
                            </button>
                          )}
                        </div>

                        <div className="truncate font-bold text-slate-900" title={task.name}>
                          {task.name}
                        </div>

                        {task.dueDate && (
                          <div className="flex items-center gap-1 text-[10px] text-slate-500 font-normal font-mono">
                            <Calendar className="w-2.5 h-2.5 text-slate-400" />
                            <span>Due: {task.dueDate}</span>
                          </div>
                        )}

                        <div className="text-[10px] text-slate-500 font-normal truncate" title={`Submit to: ${getSubmitTo(task.assignedTo)}`}>
                          Submit to: {getSubmitTo(task.assignedTo)}
                        </div>
                      </div>
                    </th>
                  )
                })}
              </tr>
            </thead>

            {/* Spreadsheet Body Rows */}
            <tbody className="divide-y divide-slate-200 font-sans text-xs bg-white">
              {filteredRollNumbers.length === 0 ? (
                <tr>
                  <td
                    colSpan={subjectTasks.length + 2}
                    className="py-12 text-center text-slate-400"
                  >
                    No matching roll numbers found
                  </td>
                </tr>
              ) : (
                filteredRollNumbers.map((roll, rowIdx) => {
                  const isRollActive = selectedCell?.rollNumber === roll

                  return (
                    <tr
                      key={roll}
                      className={`transition-colors duration-75 group ${
                        isRollActive
                          ? 'bg-slate-50/90'
                          : rowIdx % 2 === 0
                          ? 'bg-white hover:bg-slate-50/60'
                          : 'bg-slate-50/30 hover:bg-slate-50/80'
                      }`}
                    >
                      {/* 1. Left Sticky Row Number */}
                      <td
                        className={`sticky left-0 z-10 w-12 min-w-[48px] max-w-[48px] px-2 py-2 text-[11px] font-mono border-r border-slate-200 text-center select-none transition-colors ${
                          isRollActive
                            ? 'bg-emerald-100/70 text-emerald-800 font-bold'
                            : 'bg-slate-50 text-slate-400 group-hover:bg-slate-100 group-hover:text-slate-600'
                        }`}
                      >
                        {rowIdx + 1}
                      </td>

                      {/* 2. Left Sticky Column A: Roll Number */}
                      <td
                        className={`sticky left-12 z-10 min-w-[150px] px-4 py-2 border-r border-slate-200 font-mono font-bold text-slate-900 tracking-tight text-sm shadow-[2px_0_5px_-2px_rgba(0,0,0,0.06)] text-right transition-colors ${
                          isRollActive
                            ? 'bg-emerald-50/90 text-emerald-950'
                            : 'bg-white group-hover:bg-slate-50/90'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`w-2 h-2 rounded-full shrink-0 ${
                              isRollActive ? 'bg-emerald-600' : 'bg-slate-300'
                            }`}
                          />
                          <span className="w-full text-right">{roll}</span>
                        </div>
                      </td>

                      {/* 3. Task Assignment Cells (Requirement 1, 3, 7) */}
                      {subjectTasks.map((task) => {
                        const subKey = `${task.id}_${roll}`
                        const sub = submissionMap.get(subKey)
                        const isSubmitted = !!(sub && sub.submitted && sub.status === 'completed')
                        const formattedDate = isSubmitted
                          ? formatDateDDMMYYYY(sub.submissionDate, '—')
                          : '—'

                        const isCellSelected =
                          selectedCell?.rollNumber === roll && selectedCell?.taskId === task.id
                        const isCellEditing =
                          editingCell?.rollNumber === roll && editingCell?.taskId === task.id

                        return (
                          <td
                            key={task.id}
                            onClick={() => handleCellClick(roll, task.id)}
                            onDoubleClick={() => startEditingCell(roll, task.id)}
                            className={`
                              px-3 py-2 border-r border-slate-200 text-xs font-mono transition-all duration-75 relative cursor-pointer
                              ${
                                isCellSelected
                                  ? 'ring-2 ring-emerald-500 ring-inset bg-emerald-50/80 z-10'
                                  : isSubmitted
                                  ? 'bg-emerald-50/30 hover:bg-emerald-100/50'
                                  : 'hover:bg-slate-100/70'
                              }
                            `}
                          >
                            {/* Cell Editing Mode */}
                            {isCellEditing ? (
                              <div
                                className="flex items-center gap-1.5"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <input
                                  ref={dateInputRef}
                                  type="date"
                                  value={editDateValue}
                                  onChange={(e) => setEditDateValue(e.target.value)}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                      handleSaveCellDate(editDateValue || null)
                                    } else if (e.key === 'Escape') {
                                      setEditingCell(null)
                                    }
                                  }}
                                  className="w-full px-2 py-0.5 text-xs font-mono bg-white border border-emerald-500 rounded focus:outline-none focus:ring-1 focus:ring-emerald-500 shadow-xs text-slate-800"
                                />
                                <button
                                  type="button"
                                  onClick={() => handleSaveCellDate(editDateValue || null)}
                                  disabled={isSavingCell}
                                  className="p-1 rounded bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer shadow-2xs"
                                  title="Save date"
                                >
                                  {isSavingCell ? (
                                    <Loader2 className="w-3 h-3 animate-spin" />
                                  ) : (
                                    <Check className="w-3 h-3 stroke-[2.5]" />
                                  )}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingCell(null)}
                                  className="p-1 rounded text-slate-400 hover:text-slate-600 hover:bg-slate-200 cursor-pointer"
                                  title="Cancel"
                                >
                                  <X className="w-3 h-3" />
                                </button>
                              </div>
                            ) : (
                              /* Cell View Mode */
                              <div className="flex items-center justify-between group/cell min-h-[22px]">
                                {isSubmitted ? (
                                  <span className="font-semibold text-emerald-900 bg-emerald-100/70 px-2 py-0.5 rounded border border-emerald-200/80 tracking-tight">
                                    {formattedDate}
                                  </span>
                                ) : (
                                  <span className="text-slate-400 select-none px-2 py-0.5">
                                    —
                                  </span>
                                )}

                                {/* Hover edit trigger icon */}
                                {sheetMode === 'edit' && !isCellSelected && (
                                  <span className="opacity-0 group-hover/cell:opacity-100 text-slate-400 hover:text-emerald-700 p-0.5 transition-opacity">
                                    <Edit3 className="w-3 h-3" />
                                  </span>
                                )}
                              </div>
                            )}
                          </td>
                        )
                      })}
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* 4. SPREADSHEET FOOTER BAR */}
      <div className="p-3.5 px-5 bg-slate-50 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between text-xs text-slate-500 gap-2 shrink-0">
        <div className="flex flex-wrap items-center gap-3">
          <span className="font-semibold text-slate-700">
            Showing {filteredRollNumbers.length} of {rollNumbers.length} students
          </span>
          <span className="text-slate-300">•</span>
          <span className="text-slate-600">
            {isGeneral ? (
              <span>Section: <strong>General Tasks</strong></span>
            ) : (
              <span>Subject: <strong>{subject?.name}</strong></span>
            )}
          </span>
          <span className="text-slate-300">•</span>
          <span className="text-slate-600">
            {isGeneral ? 'Tasks:' : 'Assignments:'} <strong>{subjectTasks.length} columns</strong>
          </span>
        </div>

        <div className="flex items-center gap-3 text-[11px] text-slate-400">
          <span>
            {sheetMode === 'edit'
              ? 'Click any cell to edit or record date • Double click to type • Enter to save'
              : 'View Mode: Click cells to inspect formula • Switch to Edit Mode to modify dates'}
          </span>
        </div>
      </div>
    </div>
  )
}
