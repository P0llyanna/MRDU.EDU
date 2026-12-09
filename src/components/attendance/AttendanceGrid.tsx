import React, { useEffect, useMemo, useState } from 'react'
import { Search, Filter, Copy, Check, AlertCircle } from 'lucide-react'
import type { AttendanceFilter, AttendanceSessionType, AttendanceStatus, AttendanceStudent } from '../../types/attendance'
import { getGridRollNumber, matchesRollNumberSearch, sortStudentsByRollNumberGridOrder } from '../../utils/rollNumber'
import { copyTextToClipboard } from '../../utils/clipboardRollNumbers'
import { formatAttendanceForClipboard } from '../../utils/clipboardAttendance'

interface AttendanceGridProps {
  students: AttendanceStudent[]
  statusMap: Record<string, AttendanceStatus>
  isReadOnly: boolean
  onTileClick?: (student: AttendanceStudent) => void
  classNameLabel?: string
  attendanceDate?: string
  sessionType?: AttendanceSessionType
}

export const AttendanceGrid: React.FC<AttendanceGridProps> = ({
  students,
  statusMap,
  isReadOnly,
  onTileClick,
  classNameLabel,
  attendanceDate,
  sessionType,
}) => {
  const [filter, setFilter] = useState<AttendanceFilter>('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [hoveredStudentId, setHoveredStudentId] = useState<string | null>(null)
  const [copyFeedback, setCopyFeedback] = useState<'idle' | 'copied' | 'error'>('idle')

  useEffect(() => {
    if (copyFeedback === 'idle') return
    const timer = setTimeout(() => setCopyFeedback('idle'), 2500)
    return () => clearTimeout(timer)
  }, [copyFeedback])

  const handleCopyAttendance = async () => {
    if (!attendanceDate || !sessionType) return
    const text = formatAttendanceForClipboard({
      className: classNameLabel,
      attendanceDate,
      sessionType,
      students,
      statusMap,
    })
    const ok = await copyTextToClipboard(text)
    setCopyFeedback(ok ? 'copied' : 'error')
  }

  const sortedStudents = useMemo(
    () => sortStudentsByRollNumberGridOrder(students),
    [students]
  )

  const counts = useMemo(() => {
    let present = 0
    let absent = 0
    for (const s of sortedStudents) {
      const st = statusMap[s.id] ?? 'absent'
      if (st === 'present') present++
      else absent++
    }
    return {
      total: sortedStudents.length,
      present,
      absent,
    }
  }, [sortedStudents, statusMap])

  const filteredStudents = useMemo(() => {
    return sortedStudents.filter((student) => {
      if (searchQuery.trim() !== '') {
        const rollMatch = matchesRollNumberSearch(student.rollNumber, searchQuery)
        const nameMatch = (student.name || '').toLowerCase().includes(searchQuery.trim().toLowerCase())
        if (!rollMatch && !nameMatch) return false
      }
      const st = statusMap[student.id] ?? 'absent'
      if (filter === 'present') return st === 'present'
      if (filter === 'absent') return st === 'absent'
      return true
    })
  }, [sortedStudents, statusMap, filter, searchQuery])

  return (
    <div className="space-y-4">
      {/* Counts & Legend Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-slate-50/80 p-3.5 rounded-2xl border border-slate-200/80">
        <div className="flex flex-wrap items-center gap-2 sm:gap-3 text-xs">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-white border border-slate-200 font-bold text-slate-800">
            Total: {counts.total}
          </span>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-emerald-50 border border-emerald-200 font-bold text-emerald-700">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block" />
            Present (P): {counts.present}
          </span>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-rose-50 border border-rose-200 font-bold text-rose-700">
            <span className="w-2.5 h-2.5 rounded-full bg-rose-500 inline-block" />
            Absent (Ab): {counts.absent}
          </span>
        </div>

        {/* Search & Filter Controls */}
        <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2.5">
          <div className="relative w-full sm:w-auto">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              placeholder="Search roll # or name..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-8 pr-3 py-2 sm:py-1.5 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 w-full sm:w-48"
            />
          </div>

          <div className="flex items-center rounded-xl bg-slate-200/70 p-1 border border-slate-200 text-xs font-semibold w-full sm:w-auto">
            <button
              type="button"
              onClick={() => setFilter('all')}
              className={`flex-1 sm:flex-none px-2.5 py-1.5 sm:py-1 rounded-lg transition-colors cursor-pointer text-center ${
                filter === 'all' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              All ({counts.total})
            </button>
            <button
              type="button"
              onClick={() => setFilter('present')}
              className={`flex-1 sm:flex-none px-2.5 py-1.5 sm:py-1 rounded-lg transition-colors cursor-pointer text-center ${
                filter === 'present' ? 'bg-emerald-600 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Present ({counts.present})
            </button>
            <button
              type="button"
              onClick={() => setFilter('absent')}
              className={`flex-1 sm:flex-none px-2.5 py-1.5 sm:py-1 rounded-lg transition-colors cursor-pointer text-center ${
                filter === 'absent' ? 'bg-rose-600 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Absent ({counts.absent})
            </button>
          </div>

          {attendanceDate && sessionType && (
            <button
              type="button"
              onClick={handleCopyAttendance}
              disabled={students.length === 0}
              aria-label="Copy Attendance"
              title="Copy formatted attendance summary to clipboard"
              className={`w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3 py-2 sm:py-1.5 rounded-xl border text-xs font-semibold transition-all cursor-pointer shrink-0 disabled:opacity-50 disabled:cursor-not-allowed ${
                copyFeedback === 'copied'
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-700'
                  : copyFeedback === 'error'
                  ? 'bg-rose-50 border-rose-300 text-rose-700'
                  : 'bg-white hover:bg-slate-50 border-slate-200 hover:border-slate-300 text-slate-700 shadow-2xs'
              }`}
            >
              {copyFeedback === 'copied' ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>Copied!</span>
                </>
              ) : copyFeedback === 'error' ? (
                <>
                  <AlertCircle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                  <span>Copy Failed</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                  <span>Copy Attendance</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>

      {/* Clipboard Feedback Toast */}
      {copyFeedback !== 'idle' && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-4 left-4 right-4 sm:left-auto sm:bottom-6 sm:right-6 sm:max-w-sm z-50 px-4 py-3 rounded-2xl shadow-xl border flex items-center gap-2.5 text-xs font-semibold animate-in fade-in slide-in-from-bottom-4 duration-200 ${
            copyFeedback === 'copied'
              ? 'bg-emerald-950 text-white border-emerald-700'
              : 'bg-rose-950 text-white border-rose-700'
          }`}
        >
          {copyFeedback === 'copied' ? (
            <>
              <Check className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>Attendance summary copied to clipboard.</span>
            </>
          ) : (
            <>
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
              <span>Unable to access clipboard. Please allow clipboard permissions and try again.</span>
            </>
          )}
        </div>
      )}

      {/* Roll Number Grid */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 sm:gap-2 text-xs text-slate-500 border-b border-slate-100 pb-3 mb-4 sm:mb-5">
          <span>
            Showing <strong>{filteredStudents.length}</strong> of <strong>{counts.total}</strong> students
            {classNameLabel ? (
              <>
                {' '}in <strong>{classNameLabel}</strong>
              </>
            ) : null}
          </span>
          <span className="text-[11px] font-medium text-slate-400">
            {isReadOnly ? 'Read-only view' : 'Click roll tiles to mark attendance'}
          </span>
        </div>

        {filteredStudents.length === 0 ? (
          <div className="py-10 text-center text-slate-400">
            <Filter className="w-8 h-8 mx-auto mb-2 text-slate-300" />
            <p className="text-xs font-medium">No students match the selected filter.</p>
          </div>
        ) : (
          <div className="flex flex-wrap gap-3 sm:gap-5 justify-center sm:justify-start">
            {filteredStudents.map((student) => {
              const status = statusMap[student.id] ?? 'absent'
              const gridRoll = getGridRollNumber(student.rollNumber, student.entryType)
              const isPresent = status === 'present'
              const isAbsent = !isPresent

              return (
                <div
                  key={student.id}
                  className="relative flex items-center justify-center"
                  onMouseEnter={() => setHoveredStudentId(student.id)}
                  onMouseLeave={() => setHoveredStudentId(null)}
                >
                  <button
                    type="button"
                    disabled={isReadOnly}
                    onClick={() => {
                      if (!isReadOnly && onTileClick) {
                        onTileClick(student)
                      }
                    }}
                    aria-label={`Roll ${gridRoll} (${student.rollNumber}), ${
                      isPresent ? 'Present' : 'Absent'
                    }`}
                    className={`
                      w-16 h-16 sm:w-20 sm:h-20 rounded-full font-bold transition-all duration-150
                      flex flex-col items-center justify-center text-center select-none border-2 relative
                      ${isReadOnly ? 'cursor-default' : 'cursor-pointer active:scale-95'}
                      ${
                        isPresent
                          ? 'bg-emerald-500 text-white border-emerald-600 shadow-md shadow-emerald-500/25 hover:bg-emerald-600'
                          : 'bg-rose-500 text-white border-rose-600 shadow-md shadow-rose-500/25 hover:bg-rose-600'
                      }
                    `}
                  >
                    <span className="text-sm sm:text-base font-black tracking-tight leading-none">
                      {gridRoll}
                    </span>
                    {isAbsent ? (
                      <span className="mt-1 text-[11px] font-black tracking-wide leading-none bg-rose-700/60 px-1.5 py-0.5 rounded-full">
                        Ab
                      </span>
                    ) : (
                      <span className="mt-1 text-[11px] font-black tracking-wide leading-none bg-emerald-700/50 px-1.5 py-0.5 rounded-full">
                        P
                      </span>
                    )}
                  </button>

                  {hoveredStudentId === student.id && (
                    <div
                      role="tooltip"
                      className="hidden sm:block absolute bottom-full mb-2.5 z-30 pointer-events-none w-52 p-2.5 bg-slate-900 text-white text-xs rounded-xl shadow-xl border border-slate-800"
                    >
                      <div className="font-bold text-slate-100 flex items-center justify-between pb-1 border-b border-slate-800 mb-1.5">
                        <span>Roll #{gridRoll}</span>
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase ${
                            isPresent
                              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                              : 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                          }`}
                        >
                          {isPresent ? 'Present (P)' : 'Absent (Ab)'}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-300 space-y-0.5">
                        <div className="flex justify-between font-mono text-[10px] text-slate-400">
                          <span>Full ID:</span>
                          <span className="text-slate-200 font-semibold">{student.rollNumber}</span>
                        </div>
                        {student.name && (
                          <div className="flex justify-between text-[10px] text-slate-400">
                            <span>Name:</span>
                            <span className="text-slate-200 font-medium truncate max-w-[120px]">{student.name}</span>
                          </div>
                        )}
                      </div>
                      <div className="absolute top-full left-1/2 -translate-x-1/2 -mt-1 border-4 border-transparent border-t-slate-900" />
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
