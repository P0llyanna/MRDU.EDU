import React, { useState } from 'react'
import type { Student } from '../types'
import { StudentCircleButton } from './StudentCircleButton'
import { CopyRollNumbersButton } from './CopyRollNumbersButton'
import { Search, Filter, Eye, Pencil } from 'lucide-react'
import { matchesRollNumberSearch, sortStudentsByRollNumberGridOrder } from '../utils/rollNumber'

interface RollNumberGridProps {
  students: Student[]
  taskName?: string
  onToggleStudent: (student: Student) => Promise<void>
  updatingStudentId: string | null
  selectedStudent: Student | null
  onSelectStudent: (student: Student) => void
  gridMode?: 'view' | 'edit'
  onModeChange?: (mode: 'view' | 'edit') => void
  uncheckWithoutConfirmation?: boolean
  onToggleUncheckWithoutConfirmation?: (enabled: boolean) => void
  showTopBar?: boolean
}

type FilterType = 'all' | 'submitted' | 'pending'

export const RollNumberGrid: React.FC<RollNumberGridProps> = ({
  students,
  taskName = 'Task',
  onToggleStudent,
  updatingStudentId,
  selectedStudent,
  onSelectStudent,
  gridMode = 'view',
  onModeChange = () => {},
  uncheckWithoutConfirmation = false,
  onToggleUncheckWithoutConfirmation = () => {},
  showTopBar = false,
}) => {
  const [searchQuery, setSearchQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<FilterType>('all')

  const orderedStudents = sortStudentsByRollNumberGridOrder(students)

  const filteredStudents = orderedStudents.filter((student) => {
    // Filter by search query (supports both canonical full roll number and shortened grid representation)
    if (searchQuery.trim() !== '') {
      const match = matchesRollNumberSearch(student.rollNumber, searchQuery)
      if (!match) return false
    }

    // Filter by submission status
    if (statusFilter === 'submitted') return student.submitted
    if (statusFilter === 'pending') return !student.submitted

    return true
  })

  // Copy uses all matching students for the active tab (independent of search/pagination)
  const copyTargetRolls =
    statusFilter === 'submitted'
      ? orderedStudents.filter((s) => s.submitted).map((s) => s.rollNumber)
      : statusFilter === 'pending'
      ? orderedStudents.filter((s) => !s.submitted).map((s) => s.rollNumber)
      : []

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm space-y-0">
      {/* Optional Top Bar if rendered standalone */}
      {showTopBar && (
        <div className="sticky top-16 z-20 bg-slate-50/95 backdrop-blur-md border-b border-slate-200/80 px-5 sm:px-7 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs rounded-t-2xl transition-all">
        {/* Left Side: Uncheck without confirmation when in Edit Mode, or Read-only badge in View Mode */}
        <div className="flex items-center gap-3">
          {gridMode === 'edit' ? (
            <label
              htmlFor="uncheck-without-confirmation-toggle"
              className={`inline-flex items-center gap-2.5 px-3 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer select-none transition-all ${
                uncheckWithoutConfirmation
                  ? 'bg-amber-50 border-amber-300 text-amber-900 shadow-2xs ring-1 ring-amber-300/60'
                  : 'bg-white hover:bg-slate-100 border-slate-300/80 text-slate-700'
              }`}
            >
              <input
                id="uncheck-without-confirmation-toggle"
                type="checkbox"
                checked={uncheckWithoutConfirmation}
                onChange={(e) => onToggleUncheckWithoutConfirmation(e.target.checked)}
                className="w-4 h-4 rounded text-amber-600 focus:ring-amber-500 border-slate-300 cursor-pointer"
              />
              <span className="font-bold">Uncheck without confirmation</span>
              {uncheckWithoutConfirmation && (
                <span className="text-[10px] uppercase font-black px-1.5 py-0.5 rounded bg-amber-200 text-amber-900">
                  ON
                </span>
              )}
            </label>
          ) : (
            <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-xs font-semibold text-slate-700 shadow-2xs">
                <Eye className="w-3.5 h-3.5 text-slate-500" />
                View Mode
              </span>
              <span className="text-slate-400 text-xs hidden sm:inline">
                Read-only: roll numbers cannot be modified
              </span>
            </div>
          )}
        </div>

        {/* Right Side: Mode Switcher (View Mode vs Edit Mode) */}
        <div className="flex items-center bg-slate-200/80 p-1 rounded-xl border border-slate-300/80 text-xs font-semibold self-start sm:self-auto">
          <button
            type="button"
            onClick={() => onModeChange('view')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg transition-all cursor-pointer ${
              gridMode === 'view'
                ? 'bg-white text-slate-900 shadow-xs font-bold'
                : 'text-slate-600 hover:text-slate-900'
            }`}
            aria-pressed={gridMode === 'view'}
          >
            <Eye className="w-3.5 h-3.5" />
            View Mode
          </button>
          <button
            type="button"
            onClick={() => onModeChange('edit')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg transition-all cursor-pointer ${
              gridMode === 'edit'
                ? 'bg-emerald-600 text-white shadow-xs font-bold'
                : 'text-slate-600 hover:text-slate-900'
            }`}
            aria-pressed={gridMode === 'edit'}
          >
            <Pencil className="w-3.5 h-3.5" />
            Edit Mode
          </button>
        </div>
      </div>
      )}

      <div className="p-5 sm:p-7 space-y-6">
        {/* Grid Controls Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-4">
          <div>
            <h3 className="text-base font-bold text-slate-900 tracking-tight">
              Roll Number Grid
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Showing {filteredStudents.length} of {students.length} students
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* Quick Search */}
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search roll #..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9 pr-3 py-1.5 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500 font-medium text-slate-800 w-36 sm:w-44"
              />
            </div>

            {/* Quick Filter */}
            <div className="flex items-center rounded-xl bg-slate-100 p-1 border border-slate-200 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setStatusFilter('all')}
                className={`px-2.5 py-1 rounded-lg transition-colors cursor-pointer ${
                  statusFilter === 'all'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                All ({students.length})
              </button>
              <button
                type="button"
                onClick={() => setStatusFilter('submitted')}
                className={`px-2.5 py-1 rounded-lg transition-colors cursor-pointer ${
                  statusFilter === 'submitted'
                    ? 'bg-emerald-500 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Submitted
              </button>
              <button
                type="button"
                onClick={() => setStatusFilter('pending')}
                className={`px-2.5 py-1 rounded-lg transition-colors cursor-pointer ${
                  statusFilter === 'pending'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Not Submitted
              </button>
            </div>

            {statusFilter !== 'all' && (
              <CopyRollNumbersButton
                statusTab={statusFilter}
                taskName={taskName}
                orderedRollNumbers={copyTargetRolls}
              />
            )}
          </div>
        </div>

        {/* Grid of Circular Buttons: approximately 5 roll numbers per row on standard screens */}
        {filteredStudents.length === 0 ? (
          <div className="py-12 text-center text-slate-400">
            <Filter className="w-8 h-8 mx-auto mb-2 text-slate-300" />
            <p className="text-sm font-medium">No students match your filter criteria.</p>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 lg:grid-cols-5 gap-4 sm:gap-6 justify-items-center">
            {filteredStudents.map((student) => (
              <StudentCircleButton
                key={student.rollNumber}
                student={student}
                onToggle={onToggleStudent}
                isUpdating={updatingStudentId === student.id}
                isSelected={selectedStudent?.id === student.id}
                onSelect={onSelectStudent}
                isReadOnly={gridMode === 'view'}
                uncheckWithoutConfirmation={uncheckWithoutConfirmation}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
