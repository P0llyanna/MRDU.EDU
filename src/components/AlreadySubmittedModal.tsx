import React from 'react'
import { Calendar, X, RotateCcw } from 'lucide-react'
import { Modal } from './ui/Modal'
import type { Student, Task } from '../types'
import { formatDateDDMMYYYY } from '../utils/date'
import { getGridRollNumber } from '../utils/rollNumber'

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
  const gridRoll = getGridRollNumber(student.rollNumber)

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      disableClose={isUpdating}
      maxWidthClass="max-w-md"
      backdropClassName="bg-slate-900/60 backdrop-blur-xs"
      panelClassName="rounded-2xl"
      ariaLabelledBy="confirm-uncheck-title"
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-3 px-5 sm:px-6 pt-5 sm:pt-6 pb-3 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center border border-amber-200 shrink-0">
            <RotateCcw className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h3
              id="confirm-uncheck-title"
              className="text-base font-bold text-slate-900 break-words"
            >
              Are you sure you want to uncheck this?
            </h3>
            <p className="text-xs text-slate-500 font-mono truncate">
              Roll #{gridRoll} ({student.rollNumber}) • {task.name}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          disabled={isUpdating}
          className="text-slate-400 hover:text-slate-600 p-1 rounded-lg transition-colors cursor-pointer shrink-0 disabled:opacity-50"
          aria-label="Close dialog"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Scrollable Content */}
      <div className="modal-scroll-body px-5 sm:px-6 py-2 space-y-4">
        <div className="p-4 bg-slate-50 rounded-xl border border-slate-200/80 space-y-2 text-xs">
          <div className="flex justify-between items-center gap-2 text-slate-600">
            <span>Roll Number:</span>
            <span className="font-bold text-slate-900 text-sm">
              {student.rollNumber}
            </span>
          </div>
          <div className="flex justify-between items-center gap-2 text-slate-600">
            <span>Task:</span>
            <span className="font-semibold text-slate-800 truncate max-w-[180px] sm:max-w-[200px]">
              {task.name}
            </span>
          </div>
          <div className="flex justify-between items-center gap-2 text-slate-600 pt-1 border-t border-slate-200">
            <span>Current Submission Date:</span>
            <span className="font-bold text-emerald-700 flex items-center gap-1.5 text-sm shrink-0">
              <Calendar className="w-3.5 h-3.5 text-emerald-600" />
              {formattedDate}
            </span>
          </div>
        </div>

        <p className="text-xs text-slate-600 leading-relaxed">
          This will uncheck Roll #{student.rollNumber} and reset its submission status to Not Submitted.
        </p>
      </div>

      {/* Action Buttons */}
      <div className="flex flex-col-reverse sm:flex-row items-center justify-end gap-2 px-5 sm:px-6 pb-5 sm:pb-6 pt-3 border-t border-slate-100 shrink-0">
        <button
          type="button"
          onClick={onClose}
          disabled={isUpdating}
          className="w-full sm:w-auto px-4 py-2.5 rounded-xl text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 transition-colors cursor-pointer"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={() => onConfirmUnmark(student)}
          disabled={isUpdating}
          className="w-full sm:w-auto px-4 py-2.5 rounded-xl text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 active:bg-rose-800 shadow-xs transition-colors cursor-pointer disabled:opacity-50"
        >
          {isUpdating ? 'Unchecking...' : 'Confirm'}
        </button>
      </div>
    </Modal>
  )
}
