import React from 'react'
import { Calendar, X, RotateCcw } from 'lucide-react'
import type { Student, Task } from '../types'
import { formatDateDDMMYYYY } from '../utils/date'

interface AlreadySubmittedModalProps {
  isOpen: boolean
  student: Student | null
  task: Task | null
  onClose: () => void
  onConfirmUnmark: (student: Student) => void
  isUpdating: boolean
}

export const AlreadySubmittedModal: React.FC<AlreadySubmittedModalProps> = ({
  isOpen,
  student,
  task,
  onClose,
  onConfirmUnmark,
  isUpdating,
}) => {
  if (!isOpen || !student || !task) return null

  const formattedDate = formatDateDDMMYYYY(student.submissionDate)

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl max-w-md w-full border border-slate-200 shadow-2xl p-6 space-y-5 animate-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-uncheck-title"
      >
        {/* Header */}
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center border border-amber-200 shrink-0">
              <RotateCcw className="w-5 h-5" />
            </div>
            <div>
              <h3
                id="confirm-uncheck-title"
                className="text-base font-bold text-slate-900"
              >
                Confirm Uncheck Submission
              </h3>
              <p className="text-xs text-slate-500">
                Roll #{student.rollNumber} • {task.name}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 p-1 rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content Box */}
        <div className="p-4 bg-slate-50 rounded-xl border border-slate-200/80 space-y-2 text-xs">
          <div className="flex justify-between items-center text-slate-600">
            <span>Roll Number:</span>
            <span className="font-bold text-slate-900 text-sm">
              {student.rollNumber}
            </span>
          </div>
          <div className="flex justify-between items-center text-slate-600">
            <span>Task:</span>
            <span className="font-semibold text-slate-800 truncate max-w-[200px]">
              {task.name}
            </span>
          </div>
          <div className="flex justify-between items-center text-slate-600 pt-1 border-t border-slate-200">
            <span>Current Submission Date:</span>
            <span className="font-bold text-emerald-700 flex items-center gap-1.5 text-sm">
              <Calendar className="w-3.5 h-3.5 text-emerald-600" />
              {formattedDate}
            </span>
          </div>
        </div>

        <p className="text-xs text-slate-600 leading-relaxed">
          You have <strong className="text-amber-800">Enable Uncheck</strong> turned on. Are you sure you want to uncheck this roll number? This will remove the submission record for this task and reset its status to Not Submitted.
        </p>

        {/* Action Buttons */}
        <div className="flex flex-col-reverse sm:flex-row items-center justify-end gap-2 pt-2 border-t border-slate-100">
          <button
            type="button"
            onClick={onClose}
            disabled={isUpdating}
            className="w-full sm:w-auto px-4 py-2.5 rounded-xl text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 transition-colors cursor-pointer"
          >
            Cancel (Keep Submitted)
          </button>
          <button
            type="button"
            onClick={() => onConfirmUnmark(student)}
            disabled={isUpdating}
            className="w-full sm:w-auto px-4 py-2.5 rounded-xl text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 active:bg-rose-800 shadow-xs transition-colors cursor-pointer disabled:opacity-50"
          >
            {isUpdating ? 'Unchecking...' : 'Confirm & Uncheck'}
          </button>
        </div>
      </div>
    </div>
  )
}
