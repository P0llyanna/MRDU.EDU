import React from 'react'
import { RotateCcw, X } from 'lucide-react'
import { Modal } from '../ui/Modal'
import type { AttendanceStudent } from '../../types/attendance'
import { getGridRollNumber } from '../../utils/rollNumber'

interface AttendanceConfirmModalProps {
  isOpen: boolean
  student: AttendanceStudent | null
  confirmationKind: 'unmark_present' | 'unmark_absent' | null
  onCancel: () => void
  onConfirm: () => void
}

export const AttendanceConfirmModal: React.FC<AttendanceConfirmModalProps> = ({
  isOpen,
  student,
  confirmationKind,
  onCancel,
  onConfirm,
}) => {
  if (!isOpen || !student || !confirmationKind) return null

  const gridRoll = getGridRollNumber(student.rollNumber, student.entryType)
  const isAbsent = confirmationKind === 'unmark_absent'

  return (
    <Modal
      isOpen={isOpen}
      onClose={onCancel}
      maxWidthClass="max-w-md"
      backdropClassName="bg-slate-900/60 backdrop-blur-xs"
      panelClassName="rounded-2xl"
      ariaLabelledBy="attendance-confirm-title"
    >
      <div className="flex items-start justify-between gap-3 px-5 sm:px-6 pt-5 sm:pt-6 pb-3 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center border border-amber-200 shrink-0">
            <RotateCcw className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h3 id="attendance-confirm-title" className="text-base font-bold text-slate-900 break-words">
              {isAbsent ? 'Remove Absent Status?' : 'Remove Present Status?'}
            </h3>
            <p className="text-xs text-slate-500 font-mono truncate">
              Roll #{gridRoll} ({student.rollNumber})
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onCancel}
          className="text-slate-400 hover:text-slate-600 p-1 rounded-lg transition-colors cursor-pointer shrink-0"
          aria-label="Close confirmation dialog"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="modal-scroll-body px-5 sm:px-6 py-2 space-y-4">
        <div className="p-4 bg-slate-50 rounded-xl border border-slate-200/80 space-y-2 text-xs">
          <div className="flex justify-between items-center gap-2 text-slate-600">
            <span>Roll Number:</span>
            <span className="font-bold text-slate-900 text-sm">{student.rollNumber}</span>
          </div>
          {student.name && (
            <div className="flex justify-between items-center gap-2 text-slate-600">
              <span>Student Name:</span>
              <span className="font-semibold text-slate-800 truncate max-w-[180px] sm:max-w-[200px]">{student.name}</span>
            </div>
          )}
          <div className="flex justify-between items-center gap-2 text-slate-600 pt-1 border-t border-slate-200">
            <span>Current Status:</span>
            <span
              className={`font-bold text-xs px-2 py-0.5 rounded-full shrink-0 ${
                isAbsent
                  ? 'bg-rose-100 text-rose-700 border border-rose-200'
                  : 'bg-emerald-100 text-emerald-700 border border-emerald-200'
              }`}
            >
              {isAbsent ? 'Absent (Ab)' : 'Present (P)'}
            </span>
          </div>
        </div>

        <p className="text-xs text-slate-600 leading-relaxed">
          {isAbsent
            ? `Are you sure you want to unmark Roll #${student.rollNumber}? The student's Absent status will be removed and reset to Unmarked.`
            : `Are you sure you want to unmark Roll #${student.rollNumber}? The student's Present status will be removed and reset to Unmarked.`}
        </p>
      </div>

      <div className="flex flex-col-reverse sm:flex-row items-center justify-end gap-2 px-5 sm:px-6 pb-5 sm:pb-6 pt-3 border-t border-slate-100 shrink-0">
        <button
          type="button"
          onClick={onCancel}
          className="w-full sm:w-auto px-4 py-2.5 rounded-xl text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 transition-colors cursor-pointer"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={onConfirm}
          className="w-full sm:w-auto px-4 py-2.5 rounded-xl text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 active:bg-rose-800 shadow-xs transition-colors cursor-pointer"
        >
          Confirm
        </button>
      </div>
    </Modal>
  )
}
