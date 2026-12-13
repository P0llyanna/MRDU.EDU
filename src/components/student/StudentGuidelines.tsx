import React, { useState } from 'react'
import { Info, HelpCircle, X, Check } from 'lucide-react'
import { Modal } from '../ui/Modal'

interface StudentGuidelinesProps {
  rollNumber: string
  sectionName: string
}

export const StudentGuidelines: React.FC<StudentGuidelinesProps> = ({
  rollNumber,
  sectionName,
}) => {
  const [showRulesModal, setShowRulesModal] = useState(false)
  const [showHelpModal, setShowHelpModal] = useState(false)

  return (
    <>
      <section
        className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 flex flex-col md:flex-row items-start md:items-center justify-between gap-3.5 sm:gap-4 select-none"
        data-purpose="submission-guidelines"
      >
        <div className="flex items-start sm:items-center space-x-3 sm:space-x-3.5 min-w-0">
          <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-slate-100 text-slate-600 flex items-center justify-center shrink-0">
            <Info className="w-4 h-4 sm:w-5 sm:h-5 text-emerald-600" />
          </div>
          <div className="min-w-0">
            <h4 className="text-xs sm:text-sm font-bold text-slate-800">
              Format Instructions &amp; Class Guidelines
            </h4>
            <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
              Files must be named{' '}
              <code className="bg-slate-100 px-1 py-0.5 rounded text-[11px] font-mono font-semibold text-slate-700 break-all sm:break-normal">
                {rollNumber}_Subject_AssgnX.pdf
              </code>{' '}
              or shared via verified cloud link before the due date.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0 w-full md:w-auto">
          <button
            type="button"
            onClick={() => setShowRulesModal(true)}
            className="px-3 sm:px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 rounded-lg transition-colors border border-slate-200 cursor-pointer whitespace-nowrap"
          >
            View Portal Rules
          </button>
          <button
            type="button"
            onClick={() => setShowHelpModal(true)}
            className="px-3 sm:px-3.5 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            Ask CR Representative
          </button>
        </div>
      </section>

      {/* Rules Modal */}
      <Modal
        isOpen={showRulesModal}
        onClose={() => setShowRulesModal(false)}
        maxWidthClass="max-w-md"
        backdropClassName="bg-slate-900/40 backdrop-blur-xs"
        panelClassName="rounded-2xl"
      >
        <div className="flex items-center justify-between gap-3 px-5 sm:px-6 pt-5 sm:pt-6 pb-3 border-b border-slate-100 shrink-0">
          <h3 className="text-base font-bold text-slate-900 flex items-center gap-2 min-w-0">
            <Info className="w-5 h-5 text-emerald-600 shrink-0" />
            <span className="truncate">Academic Submission Rules</span>
          </h3>
          <button
            type="button"
            onClick={() => setShowRulesModal(false)}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 shrink-0 cursor-pointer"
            aria-label="Close rules dialog"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="modal-scroll-body px-5 sm:px-6 py-4">
          <ul className="text-xs text-slate-600 space-y-2.5 leading-relaxed">
            <li className="flex items-start gap-2">
              <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <span>Submissions recorded by the Class Representative (CR) reflect in real time.</span>
            </li>
            <li className="flex items-start gap-2">
              <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <span>All assignments must follow the standard naming format: <code className="bg-slate-100 px-1 font-mono break-all">RollNo_Subject_AssgnX.pdf</code>.</span>
            </li>
            <li className="flex items-start gap-2">
              <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <span>Overdue assignments require explicit faculty permission before CR validation.</span>
            </li>
          </ul>
        </div>
        <div className="px-5 sm:px-6 pb-5 sm:pb-6 pt-3 border-t border-slate-100 text-right shrink-0">
          <button
            type="button"
            onClick={() => setShowRulesModal(false)}
            className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold rounded-xl cursor-pointer"
          >
            Close
          </button>
        </div>
      </Modal>

      {/* Help Modal */}
      <Modal
        isOpen={showHelpModal}
        onClose={() => setShowHelpModal(false)}
        maxWidthClass="max-w-md"
        backdropClassName="bg-slate-900/40 backdrop-blur-xs"
        panelClassName="rounded-2xl"
      >
        <div className="flex items-center justify-between gap-3 px-5 sm:px-6 pt-5 sm:pt-6 pb-3 border-b border-slate-100 shrink-0">
          <h3 className="text-base font-bold text-slate-900 flex items-center gap-2 min-w-0">
            <HelpCircle className="w-5 h-5 text-emerald-600 shrink-0" />
            <span className="truncate">Contact Class Representative</span>
          </h3>
          <button
            type="button"
            onClick={() => setShowHelpModal(false)}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 shrink-0 cursor-pointer"
            aria-label="Close help dialog"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="modal-scroll-body px-5 sm:px-6 py-4 space-y-4">
          <p className="text-xs text-slate-600 leading-relaxed">
            Your class representative manages assignment logs and submissions for section <strong>{sectionName}</strong>. If your submission has not been recorded, verify your file submission with your CR during regular lab or class hours.
          </p>
          <div className="p-3 bg-emerald-50 rounded-xl border border-emerald-200 text-xs text-emerald-800">
            CR Desk Status: <strong className="font-semibold">Active &amp; Online</strong>
          </div>
        </div>
        <div className="px-5 sm:px-6 pb-5 sm:pb-6 pt-3 border-t border-slate-100 text-right shrink-0">
          <button
            type="button"
            onClick={() => setShowHelpModal(false)}
            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-xl cursor-pointer"
          >
            Understood
          </button>
        </div>
      </Modal>
    </>
  )
}
