import React, { useState, useMemo, useRef } from 'react'
import {
  X,
  Upload,
  FileText,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  Loader2,
  Users,
} from 'lucide-react'
import type { DepartmentStudent } from '../../types'

interface BulkStudentNamesModalProps {
  isOpen: boolean
  departmentName: string
  yearName: string
  students: DepartmentStudent[]
  onClose: () => void
  onApply: (
    entries: Array<{ studentId: string; name: string }>
  ) => Promise<{ updated: DepartmentStudent[]; failed: Array<{ studentId: string; error: string }> }>
}

type ParsedRowStatus = 'new' | 'overwrite' | 'unchanged' | 'unmatched' | 'duplicate' | 'invalid'

interface ParsedBulkRow {
  lineNumber: number
  rawLine: string
  rollNumber: string
  newName: string
  status: ParsedRowStatus
  student?: DepartmentStudent
  reason?: string
}

function parseLine(raw: string): { rollNumber: string; name: string } | null {
  const trimmed = raw.trim()
  if (!trimmed) return null

  // Support Tab-separated (Excel/Sheets paste), Comma-separated (CSV), Pipe, or " - "
  if (trimmed.includes('\t')) {
    const [roll, ...rest] = trimmed.split('\t')
    return { rollNumber: roll.replace(/^"|"$/g, '').trim(), name: rest.join(' ').replace(/^"|"$/g, '').trim() }
  }
  if (trimmed.includes(',')) {
    const idx = trimmed.indexOf(',')
    const roll = trimmed.slice(0, idx).replace(/^"|"$/g, '').trim()
    const name = trimmed.slice(idx + 1).replace(/^"|"$/g, '').trim()
    return { rollNumber: roll, name }
  }
  if (trimmed.includes('|')) {
    const [roll, ...rest] = trimmed.split('|')
    return { rollNumber: roll.trim(), name: rest.join(' ').trim() }
  }
  const dashMatch = trimmed.match(/^([A-Za-z0-9_-]+)\s+-\s+(.+)$/)
  if (dashMatch) {
    return { rollNumber: dashMatch[1].trim(), name: dashMatch[2].trim() }
  }
  // Whitespace-separated fallback: first token is roll number, rest is name
  const wsMatch = trimmed.match(/^([A-Za-z0-9_-]+)\s+(.+)$/)
  if (wsMatch) {
    return { rollNumber: wsMatch[1].trim(), name: wsMatch[2].trim() }
  }
  return { rollNumber: trimmed, name: '' }
}

function isHeaderRow(roll: string, name: string): boolean {
  const r = roll.toLowerCase().replace(/[^a-z]/g, '')
  const n = name.toLowerCase().replace(/[^a-z]/g, '')
  return (r === 'rollnumber' || r === 'rollno' || r === 'roll') && (n === 'name' || n === 'studentname' || n === '')
}

export const BulkStudentNamesModal: React.FC<BulkStudentNamesModalProps> = ({
  isOpen,
  departmentName,
  yearName,
  students,
  onClose,
  onApply,
}) => {
  const [rawText, setRawText] = useState('')
  const [allowOverwrites, setAllowOverwrites] = useState(false)
  const [isApplying, setIsApplying] = useState(false)
  const [applyError, setApplyError] = useState<string | null>(null)
  const [applyResult, setApplyResult] = useState<{
    successCount: number
    failedCount: number
    skippedOverwrites: number
    unmatchedCount: number
  } | null>(null)
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  const studentByRoll = useMemo(() => {
    const map = new Map<string, DepartmentStudent>()
    for (const s of students) {
      map.set(s.rollNumber.trim().toUpperCase(), s)
    }
    return map
  }, [students])

  const parsedRows = useMemo<ParsedBulkRow[]>(() => {
    if (!rawText.trim()) return []
    const lines = rawText.split(/\r?\n/)
    const seenRolls = new Set<string>()
    const rows: ParsedBulkRow[] = []

    lines.forEach((line, idx) => {
      if (!line.trim()) return
      const parsed = parseLine(line)
      if (!parsed) return

      if (rows.length === 0 && isHeaderRow(parsed.rollNumber, parsed.name)) {
        return
      }

      const rollUpper = parsed.rollNumber.toUpperCase()
      const cleanName = parsed.name.trim()

      if (!rollUpper || !cleanName) {
        rows.push({
          lineNumber: idx + 1,
          rawLine: line,
          rollNumber: parsed.rollNumber,
          newName: cleanName,
          status: 'invalid',
          reason: !rollUpper ? 'Missing roll number' : 'Missing student name',
        })
        return
      }

      if (seenRolls.has(rollUpper)) {
        rows.push({
          lineNumber: idx + 1,
          rawLine: line,
          rollNumber: parsed.rollNumber,
          newName: cleanName,
          status: 'duplicate',
          reason: 'Duplicate roll number in input',
        })
        return
      }
      seenRolls.add(rollUpper)

      const matched = studentByRoll.get(rollUpper)
      if (!matched) {
        rows.push({
          lineNumber: idx + 1,
          rawLine: line,
          rollNumber: parsed.rollNumber,
          newName: cleanName,
          status: 'unmatched',
          reason: 'Roll number not found in this year',
        })
        return
      }

      const currentName = (matched.name || '').trim()
      if (!currentName) {
        rows.push({
          lineNumber: idx + 1,
          rawLine: line,
          rollNumber: matched.rollNumber,
          newName: cleanName,
          status: 'new',
          student: matched,
        })
      } else if (currentName === cleanName) {
        rows.push({
          lineNumber: idx + 1,
          rawLine: line,
          rollNumber: matched.rollNumber,
          newName: cleanName,
          status: 'unchanged',
          student: matched,
        })
      } else {
        rows.push({
          lineNumber: idx + 1,
          rawLine: line,
          rollNumber: matched.rollNumber,
          newName: cleanName,
          status: 'overwrite',
          student: matched,
        })
      }
    })

    return rows
  }, [rawText, studentByRoll])

  const summary = useMemo(() => {
    let newCount = 0
    let overwriteCount = 0
    let unchangedCount = 0
    let unmatchedCount = 0
    let errorCount = 0

    for (const r of parsedRows) {
      if (r.status === 'new') newCount++
      else if (r.status === 'overwrite') overwriteCount++
      else if (r.status === 'unchanged') unchangedCount++
      else if (r.status === 'unmatched') unmatchedCount++
      else errorCount++
    }

    const applicableCount = newCount + (allowOverwrites ? overwriteCount : 0)
    return {
      total: parsedRows.length,
      newCount,
      overwriteCount,
      unchangedCount,
      unmatchedCount,
      errorCount,
      applicableCount,
    }
  }, [parsedRows, allowOverwrites])

  if (!isOpen) return null

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setRawText(reader.result)
        setApplyResult(null)
        setApplyError(null)
      }
    }
    reader.readAsText(file)
    e.target.value = ''
  }

  const handleApply = async () => {
    const entries = parsedRows
      .filter(
        (r) =>
          r.student &&
          (r.status === 'new' || (allowOverwrites && r.status === 'overwrite'))
      )
      .map((r) => ({
        studentId: r.student!.id,
        name: r.newName,
      }))

    if (entries.length === 0) return

    try {
      setIsApplying(true)
      setApplyError(null)
      const res = await onApply(entries)
      setApplyResult({
        successCount: res.updated.length,
        failedCount: res.failed.length,
        skippedOverwrites: allowOverwrites ? 0 : summary.overwriteCount,
        unmatchedCount: summary.unmatchedCount + summary.errorCount,
      })
    } catch (err: unknown) {
      setApplyError(err instanceof Error ? err.message : 'Failed to apply bulk student names.')
    } finally {
      setIsApplying(false)
    }
  }

  const handleResetAndClose = () => {
    if (isApplying) return
    setRawText('')
    setAllowOverwrites(false)
    setApplyError(null)
    setApplyResult(null)
    onClose()
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center modal-backdrop bg-slate-900/60 backdrop-blur-xs p-3 sm:p-4">
      <div className="bg-white rounded-2xl sm:rounded-3xl max-w-3xl w-full shadow-2xl border border-slate-200 modal-panel flex flex-col max-h-[90vh] overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
              <Users className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-slate-900 truncate">
                Bulk Assign Student Names
              </h3>
              <p className="text-[11px] text-slate-500 truncate">
                {departmentName} • {yearName} ({students.length} students in roster)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleResetAndClose}
            disabled={isApplying}
            className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg disabled:opacity-40 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="p-5 space-y-4 overflow-y-auto flex-1">
          {applyError && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{applyError}</span>
            </div>
          )}

          {applyResult && (
            <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs space-y-1">
              <div className="font-bold flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                <span>Bulk Name Assignment Complete</span>
              </div>
              <p className="text-emerald-800">
                Updated <strong>{applyResult.successCount}</strong> student name(s).
                {applyResult.failedCount > 0 && (
                  <> Failed: <strong>{applyResult.failedCount}</strong>.</>
                )}
                {applyResult.skippedOverwrites > 0 && (
                  <> Skipped <strong>{applyResult.skippedOverwrites}</strong> existing name(s) (overwrite disabled).</>
                )}
                {applyResult.unmatchedCount > 0 && (
                  <> Unmatched/invalid lines: <strong>{applyResult.unmatchedCount}</strong>.</>
                )}
              </p>
            </div>
          )}

          {/* Input Area */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5 text-emerald-600" />
                <span>Paste Roll Number &amp; Name List</span>
              </label>
              <div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".csv,.txt,.tsv"
                  onChange={handleFileUpload}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isApplying}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 transition-colors cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Upload CSV / TXT</span>
                </button>
              </div>
            </div>

            <textarea
              value={rawText}
              onChange={(e) => {
                setRawText(e.target.value)
                setApplyResult(null)
                setApplyError(null)
              }}
              rows={5}
              disabled={isApplying}
              placeholder={`25EU05R0001, Rahul Sharma\n25EU05R0002, Priya Reddy\n25EU05R0003\tArjun Kumar`}
              className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:bg-white transition-all"
            />
            <p className="text-[11px] text-slate-500">
              Supports comma-separated (CSV), tab-separated (copied from Excel/Sheets), pipe, or dash. Exact roll numbers are matched preserving leading zeros.
            </p>
          </div>

          {/* Preview Section */}
          {parsedRows.length > 0 && (
            <div className="space-y-3">
              {/* Summary & Overwrite Toggle */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-slate-50 p-3 rounded-xl border border-slate-200">
                <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                  <span className="px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 font-bold">
                    New: {summary.newCount}
                  </span>
                  {summary.overwriteCount > 0 && (
                    <span className="px-2 py-0.5 rounded-md bg-amber-100 text-amber-800 font-bold">
                      Overwrite: {summary.overwriteCount}
                    </span>
                  )}
                  {summary.unchangedCount > 0 && (
                    <span className="px-2 py-0.5 rounded-md bg-slate-200 text-slate-700 font-semibold">
                      Unchanged: {summary.unchangedCount}
                    </span>
                  )}
                  {(summary.unmatchedCount > 0 || summary.errorCount > 0) && (
                    <span className="px-2 py-0.5 rounded-md bg-rose-100 text-rose-700 font-bold">
                      Unmatched / Invalid: {summary.unmatchedCount + summary.errorCount}
                    </span>
                  )}
                </div>

                {summary.overwriteCount > 0 && (
                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-amber-900 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={allowOverwrites}
                      onChange={(e) => setAllowOverwrites(e.target.checked)}
                      className="rounded border-amber-400 text-amber-600 focus:ring-amber-500"
                    />
                    <span>Overwrite {summary.overwriteCount} existing name(s)</span>
                  </label>
                )}
              </div>

              {summary.overwriteCount > 0 && !allowOverwrites && (
                <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-[11px] flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600" />
                  <span>
                    {summary.overwriteCount} student(s) already have names assigned. Check &ldquo;Overwrite existing name(s)&rdquo; above if you want to replace them.
                  </span>
                </div>
              )}

              {/* Preview Table */}
              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <div className="max-h-56 overflow-y-auto overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500 sticky top-0">
                      <tr>
                        <th className="py-2 px-3">Roll Number</th>
                        <th className="py-2 px-3">Current Name</th>
                        <th className="py-2 px-3">New Name</th>
                        <th className="py-2 px-3">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {parsedRows.map((row) => (
                        <tr
                          key={`${row.lineNumber}-${row.rollNumber}`}
                          className={
                            row.status === 'overwrite'
                              ? 'bg-amber-50/40'
                              : row.status === 'unmatched' || row.status === 'invalid' || row.status === 'duplicate'
                              ? 'bg-rose-50/40'
                              : ''
                          }
                        >
                          <td className="py-2 px-3 font-mono font-bold text-slate-900 whitespace-nowrap">
                            {row.rollNumber || '—'}
                          </td>
                          <td className="py-2 px-3 text-slate-500">
                            {row.student?.name?.trim() || '—'}
                          </td>
                          <td className="py-2 px-3 font-semibold text-slate-900">
                            {row.newName || '—'}
                          </td>
                          <td className="py-2 px-3 whitespace-nowrap">
                            {row.status === 'new' && (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                                Will Assign
                              </span>
                            )}
                            {row.status === 'overwrite' && (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800">
                                {allowOverwrites ? 'Will Overwrite' : 'Skipped (Exists)'}
                              </span>
                            )}
                            {row.status === 'unchanged' && (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 text-slate-600">
                                Unchanged
                              </span>
                            )}
                            {(row.status === 'unmatched' || row.status === 'duplicate' || row.status === 'invalid') && (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-700" title={row.reason}>
                                {row.reason}
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-slate-100 bg-slate-50/70 flex items-center justify-end gap-2 shrink-0">
          <button
            type="button"
            onClick={handleResetAndClose}
            disabled={isApplying}
            className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:text-slate-900 hover:bg-slate-200/70 transition-colors cursor-pointer disabled:opacity-40"
          >
            {applyResult ? 'Close' : 'Cancel'}
          </button>
          <button
            type="button"
            onClick={handleApply}
            disabled={isApplying || summary.applicableCount === 0}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-green-800 bg-green-100 hover:bg-green-200 active:bg-green-300 border border-green-300 transition-colors shadow-xs disabled:opacity-50 cursor-pointer"
          >
            {isApplying ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Saving...</span>
              </>
            ) : (
              <span>
                Apply {summary.applicableCount > 0 ? `(${summary.applicableCount})` : 'Names'}
              </span>
            )}
          </button>
        </div>
      </div>
    </div>
  )
}
