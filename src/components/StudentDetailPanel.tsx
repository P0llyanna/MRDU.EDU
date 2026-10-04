import React from 'react'
import { Calendar, UserCheck, UserX, X } from 'lucide-react'
import type { Student } from '../types'
import { formatDisplayDate } from '../utils/date'
import { getGridRollNumber } from '../utils/rollNumber'

interface StudentDetailPanelProps {
  student: Student | null
  onClose: () => void
  onToggleStatus: (student: Student) => void
  isUpdating: boolean
  isUncheckEnabled?: boolean
  isReadOnly?: boolean
  uncheckWithoutConfirmation?: boolean
}

export const StudentDetailPanel: React.FC<StudentDetailPanelProps> = ({
  student,
  onClose,
  onToggleStatus,
  isUpdating,
  isReadOnly = false,
  uncheckWithoutConfirmation = false,
}) => {
  if (!student) return null

  const formattedDate = formatDisplayDate(student.submissionDate)
  const gridRoll = getGridRollNumber(student.rollNumber)

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 sm:p-5 relative transition-all">
      <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-3">
        <div className="flex items-center gap-2">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Student Inspector
          </span>
          <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-mono">
            Roll #{gridRoll}
          </span>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-100 transition-colors"
          aria-label="Close inspector"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-center">
        <div>
          <p className="text-xs text-slate-500 font-medium">Roll Number</p>
          <div className="flex items-baseline gap-2 mt-0.5">
            <span className="text-xl font-black text-slate-900 font-mono">
              {student.rollNumber}
            </span>
            {gridRoll !== String(student.rollNumber) && (
              <span className="text-xs font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                Grid: {gridRoll}
              </span>
            )}
          </div>
        </div>

        <div>
          <p className="text-xs text-slate-500">Status</p>
          <div className="mt-1">
            {student.submitted ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800 border border-emerald-200">
                <UserCheck className="w-3.5 h-3.5" />
                Submitted
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-slate-100 text-slate-700 border border-slate-200">
                <UserX className="w-3.5 h-3.5" />
                Not Submitted
              </span>
            )}
          </div>
        </div>

        <div>
          <p className="text-xs text-slate-500">Submitted on</p>
          <div className="flex items-center gap-1.5 mt-1 text-sm font-semibold text-slate-800">
            <Calendar className="w-4 h-4 text-slate-400" />
            <span>{formattedDate}</span>
          </div>
        </div>
      </div>

      <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-end">
        {isReadOnly ? (
          <span className="text-xs font-semibold text-slate-400 bg-slate-50 px-3 py-1.5 rounded-xl border border-slate-200">
            View Mode: Switch to Edit Mode to modify
          </span>
        ) : (
          <button
            type="button"
            onClick={() => onToggleStatus(student)}
            disabled={isUpdating}
            className={`
              px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer shadow-sm
              ${
                student.submitted
                  ? 'bg-rose-50 text-rose-700 hover:bg-rose-100 border border-rose-200'
                  : 'bg-emerald-600 text-white hover:bg-emerald-700'
              }
              disabled:opacity-50
            `}
          >
            {isUpdating
              ? 'Updating...'
              : student.submitted
              ? uncheckWithoutConfirmation
                ? 'Uncheck Submission'
                : 'Uncheck Submission'
              : 'Mark as Submitted'}
          </button>
        )}
      </div>
    </div>
  )
}
