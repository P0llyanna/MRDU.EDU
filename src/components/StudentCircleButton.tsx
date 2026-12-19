import React, { useState } from 'react'
import { Loader2, Check } from 'lucide-react'
import type { Student } from '../types'
import { formatDisplayDate } from '../utils/date'
import { getGridRollNumber } from '../utils/rollNumber'

interface StudentCircleButtonProps {
  student: Student
  onToggle: (student: Student) => Promise<void>
  isUpdating: boolean
  isSelected?: boolean
  onSelect?: (student: Student) => void
  isReadOnly?: boolean
  uncheckWithoutConfirmation?: boolean
  showTooltip?: boolean
}

export const StudentCircleButton = React.memo<StudentCircleButtonProps>(({
  student,
  onToggle,
  isUpdating,
  isSelected = false,
  onSelect,
  isReadOnly = false,
  uncheckWithoutConfirmation = false,
  showTooltip: enableTooltip = true,
}) => {
  const [showTooltip, setShowTooltip] = useState(false)

  const handleClick = (e: React.MouseEvent) => {
    e.stopPropagation()
    onSelect?.(student)
    if (!isReadOnly) {
      onToggle(student)
    }
  }

  const formattedDate = formatDisplayDate(student.submissionDate)
  const gridRoll = getGridRollNumber(student.rollNumber, student.entryType)

  return (
    <div
      className="relative flex items-center justify-center group"
      onMouseEnter={enableTooltip ? () => setShowTooltip(true) : undefined}
      onMouseLeave={enableTooltip ? () => setShowTooltip(false) : undefined}
    >
      <button
        type="button"
        onClick={handleClick}
        disabled={isUpdating}
        aria-label={`Roll number ${gridRoll} (${student.rollNumber}), ${student.submitted ? 'Submitted' : 'Not submitted'}${isReadOnly ? ' (View Mode: Read-only)' : ''}`}
        className={`
          w-16 h-16 sm:w-20 sm:h-20 rounded-full font-bold transition-all duration-200
          flex flex-col items-center justify-center text-center select-none
          border-2 relative
          ${isReadOnly ? 'cursor-default' : 'cursor-pointer active:scale-95'}
          ${
            student.submitted
              ? isReadOnly
                ? 'bg-emerald-500 text-white border-emerald-600 shadow-md shadow-emerald-500/20'
                : 'bg-emerald-500 text-white border-emerald-600 shadow-md shadow-emerald-500/25 hover:bg-emerald-600 hover:border-emerald-700'
              : isReadOnly
              ? 'bg-white text-slate-800 border-slate-300 shadow-2xs'
              : 'bg-white text-slate-800 border-slate-300 shadow-sm hover:border-slate-400 hover:bg-slate-50'
          }
          ${isSelected ? 'ring-4 ring-emerald-300/80 ring-offset-2' : ''}
          ${isUpdating ? 'opacity-70 cursor-wait' : ''}
        `}
      >
        {isUpdating ? (
          <Loader2 className="w-5 h-5 animate-spin" />
        ) : (
          <>
            <span className="text-base sm:text-lg font-black tracking-tight leading-none">
              {gridRoll}
            </span>
            {student.submitted && (
              <span className="mt-1 flex items-center justify-center">
                <Check className="w-3.5 h-3.5 stroke-[3]" />
              </span>
            )}
          </>
        )}
      </button>

      {/* Popover / Tooltip */}
      {enableTooltip && showTooltip && (
        <div
          role="tooltip"
          className="absolute bottom-full mb-2.5 z-30 pointer-events-none w-52 p-2.5 bg-slate-900 text-white text-xs rounded-xl shadow-xl border border-slate-800 animate-in fade-in zoom-in-95 duration-150"
        >
          <div className="font-bold text-slate-100 flex items-center justify-between pb-1 border-b border-slate-800 mb-1.5">
            <span>Roll #{gridRoll}</span>
            <span
              className={`px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase ${
                student.submitted
                  ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                  : 'bg-slate-800 text-slate-400 border border-slate-700'
              }`}
            >
              {student.submitted ? 'Submitted' : 'Not Submitted'}
            </span>
          </div>
          <div className="text-[11px] text-slate-300 space-y-0.5">
            <div className="flex justify-between font-mono text-[10px] text-slate-400 pb-0.5">
              <span>Full ID:</span>
              <span className="text-slate-200 font-semibold">{student.rollNumber}</span>
            </div>
            {student.name && (
              <div className="flex justify-between text-[10px] text-slate-400 pb-0.5">
                <span>Name:</span>
                <span className="text-slate-200 font-medium truncate max-w-[120px]">{student.name}</span>
              </div>
            )}
            {student.entryType && (
              <div className="flex justify-between text-[10px] text-slate-400 pb-0.5">
                <span>Type:</span>
                <span className="text-slate-200 font-medium capitalize">{student.entryType}</span>
              </div>
            )}
            <div className="flex justify-between">
              <span className="text-slate-400">Date:</span>
              <span className="font-medium text-slate-200">{formattedDate}</span>
            </div>
            <div className="text-[10px] text-slate-400 italic pt-1 text-center">
              {isReadOnly
                ? 'View Mode: Switch to Edit Mode to modify'
                : student.submitted
                ? uncheckWithoutConfirmation
                  ? 'Click to uncheck immediately'
                  : 'Click to uncheck (confirmation required)'
                : 'Click to mark as submitted'}
            </div>
          </div>
          {/* Arrow */}
          <div className="absolute top-full left-1/2 -translate-x-1/2 -mt-1 border-4 border-transparent border-t-slate-900" />
        </div>
      )}
    </div>
  )
})

