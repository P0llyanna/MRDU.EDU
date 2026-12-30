import React, { useState, useMemo } from 'react'
import {
  FileSpreadsheet,
  Download,
  Search,
  Filter,
  CheckCircle2,
  Clock,
  Check,
  RotateCcw,
  Loader2,
  Copy,
  ClipboardList,
} from 'lucide-react'
import type { Student, Task } from '../types'
import { formatDateDDMMYYYY } from '../utils/date'
import { downloadTaskCSV } from '../utils/csvExport'
import { copyFormTaskTSV, downloadFormTaskExcel } from '../utils/excelExport'
import { sortStudentsByRollNumberGridOrder } from '../utils/rollNumber'

interface TaskExcelSheetProps {
  task: Task
  students: Student[]
  onToggleStudent: (student: Student) => void
  updatingStudentId: string | null
  selectedDate?: string
  gridMode?: 'view' | 'edit'
  className?: string | null
}

type FilterType = 'all' | 'submitted' | 'pending'

export const TaskExcelSheet: React.FC<TaskExcelSheetProps> = ({
  task,
  students,
  onToggleStudent,
  updatingStudentId,
  selectedDate,
  gridMode = 'view',
  className,
}) => {
  const isFormTask = task.responseType === 'form'
  const [searchQuery, setSearchQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<FilterType>('all')
  const [isExporting, setIsExporting] = useState(false)
  const [exportSuccess, setExportSuccess] = useState(false)
  const [copyStatus, setCopyStatus] = useState<'idle' | 'copied' | 'error'>('idle')

  // Filtered rows based on search and status
  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    const list = students.filter((student) => {
      if (q) {
        const matchesRoll = student.rollNumber
          .toString()
          .toLowerCase()
          .includes(q)
        const matchesName = (student.name || '').toLowerCase().includes(q)
        if (!matchesRoll && !matchesName) return false
      }

      if (statusFilter === 'submitted') return student.submitted
      if (statusFilter === 'pending') return !student.submitted

      return true
    })
    return sortStudentsByRollNumberGridOrder(list)
  }, [students, searchQuery, statusFilter])

  // Stats calculation
  const totalCount = students.length
  const submittedCount = useMemo(
    () => students.filter((s) => s.submitted).length,
    [students]
  )
  const pendingCount = totalCount - submittedCount
  const completionRate =
    totalCount > 0 ? ((submittedCount / totalCount) * 100).toFixed(1) : '0.0'

  // Handle CSV / Excel Download
  const handleDownload = async () => {
    try {
      setIsExporting(true)
      if (isFormTask) {
        await downloadFormTaskExcel({
          taskName: task.name,
          task,
          className,
          filter: statusFilter,
          students: filteredStudents,
        })
      } else {
        downloadTaskCSV(task.name, filteredStudents)
      }
      setExportSuccess(true)
      setTimeout(() => setExportSuccess(false), 2500)
    } catch (err) {
      console.error('Error downloading export:', err)
      alert(isFormTask ? 'Failed to generate Excel file. Please try again.' : 'Failed to generate CSV export. Please try again.')
    } finally {
      setIsExporting(false)
    }
  }

  // Handle Copy to Clipboard (TSV for Excel / Google Sheets)
  const handleCopy = async () => {
    try {
      await copyFormTaskTSV(filteredStudents, task)
      setCopyStatus('copied')
      setTimeout(() => setCopyStatus('idle'), 2500)
    } catch (err) {
      console.error('Failed to copy Excel data:', err)
      setCopyStatus('error')
      setTimeout(() => setCopyStatus('idle'), 3000)
    }
  }

  return (
    <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm overflow-hidden flex flex-col space-y-0">
      {/* 1. Spreadsheet Header Bar */}
      <div className="p-4 sm:p-5 border-b border-slate-200 bg-gradient-to-r from-slate-50 via-white to-emerald-50/20 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        {/* Title and Badge */}
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
              UN Excel
            </span>
            {isFormTask && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                <ClipboardList className="w-3 h-3 text-emerald-600" />
                Form Responses
              </span>
            )}
            <span className="text-xs text-slate-400 font-mono">
              {totalCount} rows • Sheet view
            </span>
          </div>
          <h3
            className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight"
            title={task.name}
          >
            {task.name}
          </h3>
          {task.description && (
            <div className="text-xs text-slate-600 max-w-2xl whitespace-pre-wrap break-words [overflow-wrap:anywhere] leading-relaxed mt-1 select-text">
              {task.description}
            </div>
          )}
        </div>

        {/* Action Controls & Download CSV Button */}
        <div className="flex flex-wrap items-center gap-3">
          {/* Quick Metrics Chips */}
          <div className="hidden sm:flex items-center gap-2 bg-slate-100/90 px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700">
            <span className="flex items-center gap-1 text-emerald-700">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
              {submittedCount} Submitted
            </span>
            <span className="text-slate-300">|</span>
            <span className="flex items-center gap-1 text-slate-500">
              <Clock className="w-3.5 h-3.5 text-slate-400" />
              {pendingCount} Pending
            </span>
            <span className="text-slate-300">|</span>
            <span className="font-mono text-emerald-600">
              {completionRate}%
            </span>
          </div>

          {/* Copy Excel Data Button (Form Tasks) */}
          {isFormTask && (
            <button
              type="button"
              onClick={handleCopy}
              className={`
                inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer active:scale-95
                ${
                  copyStatus === 'copied'
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                    : copyStatus === 'error'
                    ? 'bg-rose-50 text-rose-700 border-rose-300'
                    : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-300'
                }
              `}
              title="Copy currently displayed rows for Excel / Google Sheets"
            >
              {copyStatus === 'copied' ? (
                <>
                  <Check className="w-3.5 h-3.5 stroke-[3] text-emerald-600" />
                  <span>Copied!</span>
                </>
              ) : copyStatus === 'error' ? (
                <span>Copy failed</span>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy</span>
                </>
              )}
            </button>
          )}

          {/* Download CSV / Excel Button */}
          <button
            type="button"
            onClick={handleDownload}
            disabled={isExporting}
            className={`
              inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all shadow-xs cursor-pointer active:scale-95
              ${
                exportSuccess
                  ? 'bg-emerald-700 text-white'
                  : 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-emerald-500/20'
              }
              disabled:opacity-60 disabled:cursor-not-allowed
            `}
            title={
              isFormTask
                ? `Download ${task.name} (${statusFilter}) as .xlsx`
                : `Download ${task.name}.csv`
            }
          >
            {exportSuccess ? (
              <>
                <Check className="w-4 h-4 stroke-[3]" />
                <span>Downloaded!</span>
              </>
            ) : isExporting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>{isFormTask ? 'Generating Excel...' : 'Generating CSV...'}</span>
              </>
            ) : (
              <>
                <Download className="w-4 h-4 stroke-[2.5]" />
                <span>
                  {isFormTask
                    ? `Download Excel (${statusFilter === 'all' ? 'All' : statusFilter === 'submitted' ? 'Submitted' : 'Pending'})`
                    : 'Download CSV'}
                </span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* 2. Spreadsheet Toolbar (Formula/Search/Filter Bar) */}
      <div className="px-4 sm:px-5 py-3 bg-slate-50/80 border-b border-slate-200 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        {/* Search */}
        <div className="relative flex-1 max-w-xs">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search roll number or name..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-3 py-1.5 text-xs rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500 font-medium text-slate-800"
          />
        </div>

        {/* Filter buttons */}
        <div className="flex items-center rounded-xl bg-white p-1 border border-slate-200 text-xs font-semibold self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setStatusFilter('all')}
            className={`px-3 py-1 rounded-lg transition-colors cursor-pointer ${
              statusFilter === 'all'
                ? 'bg-green-100 text-green-800 border border-green-300 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            All ({totalCount})
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter('submitted')}
            className={`px-3 py-1 rounded-lg transition-colors cursor-pointer ${
              statusFilter === 'submitted'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Submitted ({submittedCount})
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter('pending')}
            className={`px-3 py-1 rounded-lg transition-colors cursor-pointer ${
              statusFilter === 'pending'
                ? 'bg-green-100 text-green-800 border border-green-300 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Pending ({pendingCount})
          </button>
        </div>
      </div>

      {/* 3. Excel Spreadsheet Grid */}
      <div className="overflow-x-auto min-h-[340px] max-h-[620px] overflow-y-auto">
        <table className="w-full text-left border-collapse select-text">
          {/* Table Header Row (Spreadsheet column headers) */}
          <thead className="bg-slate-100/90 sticky top-0 z-10 border-b border-slate-300">
            <tr>
              {/* Row Index Column Header */}
              <th
                scope="col"
                className="w-14 sm:w-16 px-3 py-2.5 text-[11px] font-mono font-bold text-slate-400 bg-slate-100 border-r border-slate-300 text-center select-none"
              >
                #
              </th>
              {/* Column A: Roll Number */}
              <th
                scope="col"
                className="px-4 sm:px-6 py-2.5 text-xs font-bold text-slate-700 border-r border-slate-300 min-w-[140px] text-right"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-mono text-slate-400 font-bold bg-white px-1.5 py-0.5 rounded border border-slate-200">
                    A
                  </span>
                  <span>Roll Number</span>
                </div>
              </th>
              {/* Column B: Student Name */}
              <th
                scope="col"
                className="px-4 sm:px-6 py-2.5 text-xs font-bold text-slate-700 border-r border-slate-300 min-w-[180px]"
              >
                <div className="flex items-center gap-1.5">
                  <span className="text-[10px] font-mono text-slate-400 font-bold bg-white px-1.5 py-0.5 rounded border border-slate-200">
                    B
                  </span>
                  <span>Student Name</span>
                </div>
              </th>
              {/* Column C: Submitted On */}
              <th
                scope="col"
                className="px-4 sm:px-6 py-2.5 text-xs font-bold text-slate-700 border-r border-slate-300 min-w-[160px]"
              >
                <div className="flex items-center gap-1.5">
                  <span className="text-[10px] font-mono text-slate-400 font-bold bg-white px-1.5 py-0.5 rounded border border-slate-200">
                    C
                  </span>
                  <span>Submitted On</span>
                </div>
              </th>
              {/* Status Header */}
              <th
                scope="col"
                className="px-4 sm:px-6 py-2.5 text-xs font-bold text-slate-700 border-r border-slate-300 min-w-[130px]"
              >
                Submission Status
              </th>
              {isFormTask ? (
                /* Column D: Student Response (Form Tasks) */
                <th
                  scope="col"
                  className="px-4 sm:px-6 py-2.5 text-xs font-bold text-slate-700 min-w-[280px]"
                >
                  <div className="flex items-center gap-1.5">
                    <span className="text-[10px] font-mono text-slate-400 font-bold bg-white px-1.5 py-0.5 rounded border border-slate-200">
                      D
                    </span>
                    <span>Student Response</span>
                  </div>
                </th>
              ) : (
                /* Action Column (Grid Tasks) */
                <th
                  scope="col"
                  className="px-4 sm:px-6 py-2.5 text-xs font-bold text-slate-700 text-right min-w-[130px]"
                >
                  Quick Action
                </th>
              )}
            </tr>
          </thead>

          {/* Table Body (Data rows) */}
          <tbody className="divide-y divide-slate-200/70 font-sans text-xs">
            {filteredStudents.length === 0 ? (
              <tr>
                <td
                  colSpan={6}
                  className="py-16 text-center text-slate-400 bg-white"
                >
                  <Filter className="w-8 h-8 mx-auto mb-2 text-slate-300" />
                  <p className="text-sm font-semibold text-slate-600">
                    No matching roll numbers found
                  </p>
                  <p className="text-xs text-slate-400 mt-1">
                    Try adjusting your search query or status filter.
                  </p>
                </td>
              </tr>
            ) : (
              filteredStudents.map((student, idx) => {
                const isSubmitted = student.submitted
                const formattedDate = formatDateDDMMYYYY(
                  student.submissionDate,
                  '—'
                )
                const isRowUpdating = updatingStudentId === student.id

                return (
                  <tr
                    key={student.rollNumber}
                    className={`
                      transition-colors duration-150 group
                      ${
                        isSubmitted
                          ? 'bg-emerald-50/25 hover:bg-emerald-50/60'
                          : idx % 2 === 0
                          ? 'bg-white hover:bg-slate-50'
                          : 'bg-slate-50/40 hover:bg-slate-100/60'
                      }
                      ${isRowUpdating ? 'opacity-60 cursor-wait' : ''}
                    `}
                  >
                    {/* Row Index (Excel Row Number) */}
                    <td className="px-3 py-2.5 text-[11px] font-mono text-slate-400 bg-slate-50/70 border-r border-slate-200 text-center select-none group-hover:text-slate-600 group-hover:bg-slate-100">
                      {idx + 1}
                    </td>

                    {/* Column A: Roll Number */}
                    <td className="px-4 sm:px-6 py-2.5 border-r border-slate-200 font-bold text-slate-900 font-mono tracking-tight text-sm text-right">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`w-2 h-2 rounded-full shrink-0 ${
                            isSubmitted ? 'bg-emerald-500' : 'bg-slate-300'
                          }`}
                        />
                        <span className="w-full text-right">{student.rollNumber}</span>
                      </div>
                    </td>

                    {/* Column B: Student Name */}
                    <td className="px-4 sm:px-6 py-2.5 border-r border-slate-200 text-xs">
                      {student.name?.trim() ? (
                        <span className="font-semibold text-slate-800">{student.name.trim()}</span>
                      ) : (
                        <span className="text-slate-400 select-none">—</span>
                      )}
                    </td>

                    {/* Column C: Submitted On (DD/MM/YYYY) */}
                    <td className="px-4 sm:px-6 py-2.5 border-r border-slate-200 font-mono text-xs">
                      {isSubmitted ? (
                        <span className="font-semibold text-slate-800 bg-emerald-100/70 text-emerald-900 px-2 py-0.5 rounded border border-emerald-200/80">
                          {formattedDate}
                        </span>
                      ) : (
                        <span className="text-slate-400 font-normal select-none">
                          —
                        </span>
                      )}
                    </td>

                    {/* Status Badge */}
                    <td className="px-4 sm:px-6 py-2.5 border-r border-slate-200">
                      {isSubmitted ? (
                        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-100 text-emerald-800 border border-emerald-200">
                          <Check className="w-3 h-3 stroke-[2.5]" />
                          Submitted
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-500 border border-slate-200">
                          <Clock className="w-3 h-3" />
                          Pending
                        </span>
                      )}
                    </td>

                    {/* Student Response (Form Tasks) OR Quick Action (Grid Tasks) */}
                    {isFormTask ? (
                      <td className="px-4 sm:px-6 py-2.5 text-xs text-slate-800 align-top max-w-xl">
                        {isSubmitted && Array.isArray(task.formSchema) && task.formSchema.length > 0 && student.formAnswers ? (
                          <div className="space-y-1">
                            {student.formEvaluation && student.formEvaluation.gradedCount > 0 && (
                              <div className="inline-flex items-center px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-800 font-bold text-[11px] mb-1">
                                Score: {student.formEvaluation.totalScore}/{student.formEvaluation.maxScore}
                              </div>
                            )}
                            {task.formSchema.map((q) => {
                              const ans = student.formAnswers?.[q.id]
                              const qEval = student.formEvaluation?.results?.[q.id]
                              const val =
                                q.type === 'text'
                                  ? ans?.textAnswer || '—'
                                  : ans?.selectedOptionLabels?.join(', ') || '—'
                              const conds = Object.values(ans?.conditionalTexts || {})
                              return (
                                <div key={q.id} className="text-[11px] leading-snug">
                                  <span className="font-semibold text-slate-600">{q.prompt}: </span>
                                  <span className="text-slate-900">{val}</span>
                                  {qEval && (
                                    <span className={`ml-1 font-bold ${qEval.isCorrect ? 'text-emerald-700' : 'text-rose-600'}`}>
                                      ({qEval.isCorrect ? 'Correct' : 'Incorrect'})
                                    </span>
                                  )}
                                  {conds.map((c, idx) => (
                                    <div key={idx} className="text-slate-500 pl-2">
                                      ↳ {c.promptLabel}: {c.text}
                                    </div>
                                  ))}
                                </div>
                              )
                            })}
                          </div>
                        ) : isSubmitted && student.responseText ? (
                          <div className="whitespace-pre-wrap break-words [overflow-wrap:anywhere] leading-relaxed">
                            {student.responseText}
                          </div>
                        ) : (
                          <span className="text-slate-400 select-none">—</span>
                        )}
                      </td>
                    ) : (
                      <td className="px-4 sm:px-6 py-2.5 text-right">
                        {gridMode === 'view' ? (
                          <span
                            className={`
                              inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold select-none
                              ${
                                isSubmitted
                                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                  : 'bg-slate-100 text-slate-400 border border-slate-200'
                              }
                            `}
                            title="View Mode is read-only. Switch to Edit Mode to check or uncheck."
                          >
                            {isSubmitted ? (
                              <>
                                <Check className="w-3 h-3 text-emerald-600" />
                                <span>Submitted</span>
                              </>
                            ) : (
                              <>
                                <Clock className="w-3 h-3 text-slate-400" />
                                <span>Pending</span>
                              </>
                            )}
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onToggleStudent(student)}
                            disabled={isRowUpdating}
                            className={`
                              inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer shadow-2xs
                              ${
                                isSubmitted
                                  ? 'bg-rose-50 text-rose-700 hover:bg-rose-100 border border-rose-200'
                                  : 'bg-emerald-600 text-white hover:bg-emerald-700'
                              }
                              disabled:opacity-50 disabled:cursor-wait
                            `}
                            title={isSubmitted ? 'Click to unmark submission' : 'Click to mark as submitted'}
                          >
                            {isRowUpdating ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : isSubmitted ? (
                              <>
                                <RotateCcw className="w-3 h-3" />
                                <span>Unmark</span>
                              </>
                            ) : (
                              <>
                                <Check className="w-3 h-3" />
                                <span>Mark Submitted</span>
                              </>
                            )}
                          </button>
                        )}
                      </td>
                    )}
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </div>

      {/* 4. Spreadsheet Footer Bar */}
      <div className="p-3.5 px-5 bg-slate-50 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between text-xs text-slate-500 gap-2">
        <div className="flex items-center gap-3">
          <span className="font-medium">
            Showing {filteredStudents.length} of {totalCount} records
          </span>
          <span className="text-slate-300">•</span>
          <span className="text-slate-400">
            Task: <strong className="text-slate-700">{task.name}</strong>
          </span>
        </div>
        <div className="flex items-center gap-3 text-[11px]">
          <span className="text-slate-500 font-medium">
            {selectedDate
              ? `Submissions recorded with date: ${formatDateDDMMYYYY(selectedDate)}`
              : "Clicking a roll number records submission automatically"}
          </span>
        </div>
      </div>
    </div>
  )
}
