import React, { useEffect, useMemo, useState } from 'react'
import {
  ArrowLeft,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  FileSpreadsheet,
  Filter,
  Loader2,
  Search,
  Users,
  Check,
  Award,
  ShieldCheck,
} from 'lucide-react'
import { taskApiService } from '../../services/api/taskApiService'
import { formatDateDDMMYYYY } from '../../utils/date'
import {
  copyAdminCombinedTaskTSV,
  downloadAdminCombinedTaskExcel,
  type ExcelFilterType,
} from '../../utils/excelExport'
import { TaskFacultyAccessModal } from './TaskFacultyAccessModal'
import { FormShareLinkBox } from '../FormShareLinkBox'
import type { AdminTaskReportData, AdminTaskReportStudent, FormQuestion } from '../../types'

interface AdminTaskReportViewProps {
  taskId: string
  onBack: () => void
  isAdmin?: boolean
  backLabel?: string
}

export const AdminTaskReportView: React.FC<AdminTaskReportViewProps> = ({
  taskId,
  onBack,
  isAdmin = true,
  backLabel,
}) => {
  const [report, setReport] = useState<AdminTaskReportData | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [selectedSectionId, setSelectedSectionId] = useState<string>('all')
  const [statusFilter, setStatusFilter] = useState<ExcelFilterType>('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [isExporting, setIsExporting] = useState(false)
  const [copyStatus, setCopyStatus] = useState<'idle' | 'copied'>('idle')
  const [isFacultyAccessOpen, setIsFacultyAccessOpen] = useState(false)

  useEffect(() => {
    let active = true
    setIsLoading(true)
    setError(null)
    taskApiService
      .getAdminTaskReport(taskId)
      .then((data) => {
        if (!active) return
        setReport(data)
        setSelectedSectionId('all')
      })
      .catch((err) => {
        if (!active) return
        setError(err instanceof Error ? err.message : 'Failed to load task report.')
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })
    return () => {
      active = false
    }
  }, [taskId])

  const activeSection = useMemo(() => {
    if (!report || selectedSectionId === 'all') return null
    return report.sections.find((s) => s.classId === selectedSectionId) || null
  }, [report, selectedSectionId])

  const displayedStudents: AdminTaskReportStudent[] = useMemo(() => {
    if (!report) return []
    const base =
      selectedSectionId === 'all'
        ? report.sections.flatMap((s) => s.students)
        : activeSection?.students || []

    const q = searchQuery.trim().toLowerCase()
    return base.filter((st) => {
      if (statusFilter === 'submitted' && !st.submitted) return false
      if (statusFilter === 'pending' && st.submitted) return false
      if (q) {
        const matchesRoll = st.rollNumber.toLowerCase().includes(q)
        const matchesName = (st.name || '').toLowerCase().includes(q)
        const matchesSec = st.className.toLowerCase().includes(q)
        if (!matchesRoll && !matchesName && !matchesSec) return false
      }
      return true
    })
  }, [report, selectedSectionId, activeSection, statusFilter, searchQuery])

  const currentStats = useMemo(() => {
    if (!report) return { total: 0, submitted: 0, pending: 0, pct: 0 }
    if (activeSection) {
      return {
        total: activeSection.totalStudents,
        submitted: activeSection.submittedCount,
        pending: activeSection.pendingCount,
        pct: activeSection.completionPercentage,
      }
    }
    return {
      total: report.summary.totalStudents,
      submitted: report.summary.submittedCount,
      pending: report.summary.pendingCount,
      pct: report.summary.completionPercentage,
    }
  }, [report, activeSection])

  const formQuestions: FormQuestion[] = useMemo(() => {
    const schema = report?.task.formSchema
    return Array.isArray(schema) ? schema : []
  }, [report])

  const handleDownloadExcel = async () => {
    if (!report) return
    try {
      setIsExporting(true)
      const sectionLabel = activeSection ? activeSection.className : 'All_Sections'
      await downloadAdminCombinedTaskExcel({
        task: report.task,
        sectionLabel,
        filter: statusFilter,
        sections: activeSection ? [activeSection] : report.sections,
        searchQuery,
      })
    } finally {
      setIsExporting(false)
    }
  }

  const handleCopyTSV = async () => {
    if (!report) return
    await copyAdminCombinedTaskTSV(report.task, displayedStudents)
    setCopyStatus('copied')
    setTimeout(() => setCopyStatus('idle'), 2500)
  }

  if (isLoading) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-12 flex flex-col items-center justify-center gap-3">
        <Loader2 className="w-7 h-7 text-emerald-600 animate-spin" />
        <p className="text-sm font-medium text-slate-600">Loading combined section report...</p>
      </div>
    )
  }

  if (error || !report) {
    return (
      <div className="bg-white rounded-2xl border border-rose-200 p-6 space-y-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Tasks</span>
        </button>
        <p className="text-sm font-medium text-rose-700">{error || 'Report unavailable.'}</p>
      </div>
    )
  }

  const isFormTask = report.task.responseType === 'form'

  return (
    <div className="space-y-5">
      {/* Header & Metadata */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 hover:text-emerald-800 cursor-pointer mb-1"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>{backLabel || (isAdmin ? 'Back to Admin Tasks' : 'Back to Shared Reports')}</span>
            </button>

            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-xl font-bold text-slate-900">{report.task.name}</h2>
              <span
                className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                  isFormTask
                    ? 'bg-purple-50 text-purple-700 border-purple-200'
                    : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                }`}
              >
                {isFormTask ? 'Form Task' : 'Grid Task'}
              </span>
            </div>

            {report.task.description && (
              <p className="text-sm text-slate-600 max-w-3xl">{report.task.description}</p>
            )}

            <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 pt-1">
              {report.departmentName && (
                <span className="inline-flex items-center gap-1 font-medium">
                  <Building2 className="w-3.5 h-3.5 text-slate-400" />
                  {report.departmentName}
                </span>
              )}
              {report.yearName && (
                <span className="inline-flex items-center gap-1 font-medium">
                  <Users className="w-3.5 h-3.5 text-slate-400" />
                  {report.yearName}
                </span>
              )}
              <span className="inline-flex items-center gap-1 font-medium">
                <Calendar className="w-3.5 h-3.5 text-slate-400" />
                Deadline: {report.task.dueDate ? formatDateDDMMYYYY(report.task.dueDate, '—') : 'No deadline'}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isAdmin && (
              <button
                type="button"
                onClick={() => setIsFacultyAccessOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-xs font-semibold text-emerald-800 cursor-pointer"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>
                  Faculty Access
                  {Array.isArray(report.grantedFacultyIds) && report.grantedFacultyIds.length > 0
                    ? ` (${report.grantedFacultyIds.length})`
                    : ''}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={handleCopyTSV}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
            >
              {copyStatus === 'copied' ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                  <span className="text-emerald-700">Copied TSV</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy Sheet</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleDownloadExcel}
              disabled={isExporting}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-sm cursor-pointer disabled:opacity-60"
            >
              {isExporting ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Download className="w-3.5 h-3.5" />
              )}
              <span>
                Download {selectedSectionId === 'all' ? 'Combined ' : ''}Excel (.xlsx)
              </span>
            </button>
          </div>
        </div>

        {/* Shareable Form Link (Admin-only for Form tasks) */}
        {isAdmin && isFormTask && (
          <FormShareLinkBox
            task={report.task}
            canManageLifecycle={true}
            onTokenUpdated={(shareToken, revoked) => {
              setReport((prev) =>
                prev
                  ? {
                      ...prev,
                      task: {
                        ...prev.task,
                        shareToken,
                        shareTokenRevoked: revoked,
                      },
                    }
                  : prev
              )
            }}
          />
        )}

        {/* Summary KPIs */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
          <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3.5">
            <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
              Total Students
            </p>
            <p className="text-2xl font-bold text-slate-900 mt-0.5">{currentStats.total}</p>
          </div>
          <div className="rounded-xl bg-emerald-50/70 border border-emerald-200/80 p-3.5">
            <p className="text-[11px] font-semibold text-emerald-700 uppercase tracking-wider">
              Submitted
            </p>
            <p className="text-2xl font-bold text-emerald-800 mt-0.5">{currentStats.submitted}</p>
          </div>
          <div className="rounded-xl bg-amber-50/70 border border-amber-200/80 p-3.5">
            <p className="text-[11px] font-semibold text-amber-700 uppercase tracking-wider">
              Pending
            </p>
            <p className="text-2xl font-bold text-amber-800 mt-0.5">{currentStats.pending}</p>
          </div>
          <div className="rounded-xl bg-white border border-slate-200 p-3.5">
            <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
              Completion
            </p>
            <p className="text-2xl font-bold text-slate-900 mt-0.5">{currentStats.pct}%</p>
          </div>
        </div>
      </div>

      {/* Section Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setSelectedSectionId('all')}
          className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer border ${
            selectedSectionId === 'all'
              ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
              : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
          }`}
        >
          All Sections ({report.summary.submittedCount}/{report.summary.totalStudents})
        </button>

        {report.sections.map((sec) => (
          <button
            key={sec.classId}
            type="button"
            onClick={() => setSelectedSectionId(sec.classId)}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer border ${
              selectedSectionId === sec.classId
                ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
            }`}
          >
            {sec.className} ({sec.submittedCount}/{sec.totalStudents})
          </button>
        ))}
      </div>

      {/* Filter Bar + Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-200 bg-slate-50/60 flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[220px] max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search roll number, name, or section..."
              className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          <div className="flex items-center gap-1.5">
            <Filter className="w-3.5 h-3.5 text-slate-400 mr-1" />
            {(['all', 'submitted', 'pending'] as ExcelFilterType[]).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setStatusFilter(f)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize cursor-pointer ${
                  statusFilter === f
                    ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                    : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
                }`}
              >
                {f}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-bold text-slate-600 uppercase tracking-wider">
                {selectedSectionId === 'all' && <th className="py-3 px-4">Section</th>}
                <th className="py-3 px-4">Roll Number</th>
                <th className="py-3 px-4">Student Name</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Submitted On</th>
                {isFormTask && <th className="py-3 px-4 min-w-[260px]">Form Responses</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {displayedStudents.length === 0 ? (
                <tr>
                  <td
                    colSpan={selectedSectionId === 'all' ? (isFormTask ? 6 : 5) : isFormTask ? 5 : 4}
                    className="py-10 text-center text-slate-500"
                  >
                    <FileSpreadsheet className="w-6 h-6 mx-auto mb-2 text-slate-300" />
                    No matching student records found.
                  </td>
                </tr>
              ) : (
                displayedStudents.map((st) => (
                  <tr key={`${st.classId}:${st.rollNumber}`} className="hover:bg-slate-50/70">
                    {selectedSectionId === 'all' && (
                      <td className="py-3 px-4 font-semibold text-slate-700">{st.className}</td>
                    )}
                    <td className="py-3 px-4 font-mono font-semibold text-slate-900">
                      {st.rollNumber}
                    </td>
                    <td className="py-3 px-4 text-slate-700">{st.name || '—'}</td>
                    <td className="py-3 px-4">
                      {st.submitted ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-semibold">
                          <CheckCircle2 className="w-3 h-3" />
                          Submitted
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200 font-semibold">
                          <Clock className="w-3 h-3" />
                          Pending
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-slate-600">
                      {st.submitted && st.submissionDate
                        ? formatDateDDMMYYYY(st.submissionDate, '—')
                        : '—'}
                    </td>
                    {isFormTask && (
                      <td className="py-3 px-4 text-slate-700">
                        {!st.submitted ? (
                          <span className="text-slate-400">—</span>
                        ) : formQuestions.length > 0 && st.formAnswers ? (
                          <div className="space-y-1.5">
                            {st.formEvaluation && st.formEvaluation.gradedCount > 0 && (
                              <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-800 font-bold text-[11px]">
                                <Award className="w-3 h-3" />
                                Score: {st.formEvaluation.totalScore}/{st.formEvaluation.maxScore}
                              </div>
                            )}
                            {formQuestions.map((q) => {
                              const ans = st.formAnswers?.[q.id]
                              const qEval = st.formEvaluation?.results?.[q.id]
                              const answerDisplay =
                                q.type === 'text'
                                  ? ans?.textAnswer || '—'
                                  : ans?.selectedOptionLabels?.join(', ') || '—'
                              const condEntries = Object.values(ans?.conditionalTexts || {})
                              return (
                                <div key={q.id} className="text-[11px] leading-snug">
                                  <span className="font-semibold text-slate-600">{q.prompt}: </span>
                                  <span className="text-slate-900">{answerDisplay}</span>
                                  {qEval && (
                                    <span
                                      className={`ml-1.5 font-bold ${
                                        qEval.isCorrect ? 'text-emerald-700' : 'text-rose-600'
                                      }`}
                                    >
                                      ({qEval.isCorrect ? 'Correct' : 'Incorrect'})
                                    </span>
                                  )}
                                  {condEntries.map((ce, idx) => (
                                    <div key={idx} className="text-slate-500 pl-2">
                                      ↳ {ce.promptLabel}: {ce.text}
                                    </div>
                                  ))}
                                </div>
                              )
                            })}
                          </div>
                        ) : (
                          <span>{st.responseText || '—'}</span>
                        )}
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {isAdmin && (
        <TaskFacultyAccessModal
          isOpen={isFacultyAccessOpen}
          onClose={() => setIsFacultyAccessOpen(false)}
          taskId={report.task.id}
          taskName={report.task.name}
          initialFacultyIds={report.grantedFacultyIds}
          onSaved={(savedIds) => {
            setReport((prev) => (prev ? { ...prev, grantedFacultyIds: savedIds } : prev))
          }}
        />
      )}
    </div>
  )
}
