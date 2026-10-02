import React, { useState, useEffect, useRef, useMemo } from 'react'
import { Calendar, Check, AlertTriangle, ChevronLeft, ChevronRight } from 'lucide-react'
import { formatDateDDMMYYYY, getCurrentDateFormatted } from '../utils/date'

interface StatusLegendProps {
  selectedDate: string
  onDateChange: (newDate: string) => void
  isUncheckEnabled: boolean
  onToggleUncheck: (enabled: boolean) => void
}

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
]

const WEEKDAY_NAMES = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa']

export const StatusLegend: React.FC<StatusLegendProps> = ({
  selectedDate,
  onDateChange,
  isUncheckEnabled,
  onToggleUncheck,
}) => {
  const [isOpen, setIsOpen] = useState(false)
  const calendarRef = useRef<HTMLDivElement>(null)

  // Derive initial view month and year from selectedDate or today
  const [viewYear, setViewYear] = useState<number>(() => {
    if (selectedDate && /^\d{4}-\d{2}-\d{2}/.test(selectedDate)) {
      return parseInt(selectedDate.slice(0, 4), 10)
    }
    return new Date().getFullYear()
  })

  const [viewMonth, setViewMonth] = useState<number>(() => {
    if (selectedDate && /^\d{4}-\d{2}-\d{2}/.test(selectedDate)) {
      return parseInt(selectedDate.slice(5, 7), 10) - 1
    }
    return new Date().getMonth()
  })

  const todayStr = useMemo(() => getCurrentDateFormatted(), [])

  // Sync view when selectedDate changes externally
  useEffect(() => {
    if (selectedDate && /^\d{4}-\d{2}-\d{2}/.test(selectedDate)) {
      setViewYear(parseInt(selectedDate.slice(0, 4), 10))
      setViewMonth(parseInt(selectedDate.slice(5, 7), 10) - 1)
    }
  }, [selectedDate])

  // Close calendar when clicking outside or pressing Escape
  useEffect(() => {
    if (!isOpen) return

    const handleClickOutside = (e: MouseEvent) => {
      if (calendarRef.current && !calendarRef.current.contains(e.target as Node)) {
        setIsOpen(false)
      }
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false)
      }
    }

    document.addEventListener('mousedown', handleClickOutside)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [isOpen])

  const handlePrevMonth = (e: React.MouseEvent) => {
    e.stopPropagation()
    if (viewMonth === 0) {
      setViewMonth(11)
      setViewYear((prev) => prev - 1)
    } else {
      setViewMonth((prev) => prev - 1)
    }
  }

  const handleNextMonth = (e: React.MouseEvent) => {
    e.stopPropagation()
    if (viewMonth === 11) {
      setViewMonth(0)
      setViewYear((prev) => prev + 1)
    } else {
      setViewMonth((prev) => prev + 1)
    }
  }

  const handleSelectDate = (dateStr: string) => {
    onDateChange(dateStr)
    setIsOpen(false)
  }

  const handleSelectToday = (e: React.MouseEvent) => {
    e.stopPropagation()
    const now = new Date()
    setViewYear(now.getFullYear())
    setViewMonth(now.getMonth())
    onDateChange(todayStr)
    setIsOpen(false)
  }

  // Generate calendar grid cells (exact 35 or 42 cells for consistent dimensions)
  const calendarCells = useMemo(() => {
    const firstDayIndex = new Date(viewYear, viewMonth, 1).getDay() // 0 = Sunday
    const daysInCurrentMonth = new Date(viewYear, viewMonth + 1, 0).getDate()
    const daysInPrevMonth = new Date(viewYear, viewMonth, 0).getDate()

    const cells: Array<{
      day: number
      dateStr: string
      isCurrentMonth: boolean
    }> = []

    // Previous month trailing days (disabled / dimmed)
    for (let i = firstDayIndex - 1; i >= 0; i--) {
      const day = daysInPrevMonth - i
      const prevM = viewMonth === 0 ? 11 : viewMonth - 1
      const prevY = viewMonth === 0 ? viewYear - 1 : viewYear
      const dateStr = `${prevY}-${String(prevM + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`
      cells.push({ day, dateStr, isCurrentMonth: false })
    }

    // Current month days
    for (let d = 1; d <= daysInCurrentMonth; d++) {
      const dateStr = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`
      cells.push({ day: d, dateStr, isCurrentMonth: true })
    }

    // Next month leading days (fill to 35 or 42 cells)
    const totalRequired = cells.length > 35 ? 42 : 35
    const remaining = totalRequired - cells.length
    for (let n = 1; n <= remaining; n++) {
      const nextM = viewMonth === 11 ? 0 : viewMonth + 1
      const nextY = viewMonth === 11 ? viewYear + 1 : viewYear
      const dateStr = `${nextY}-${String(nextM + 1).padStart(2, '0')}-${String(n).padStart(2, '0')}`
      cells.push({ day: n, dateStr, isCurrentMonth: false })
    }

    return cells
  }, [viewYear, viewMonth])

  return (
    <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/80 shadow-xs space-y-3.5 animate-in fade-in duration-150">
      {/* Top Legend Labels */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
        <div className="flex items-center gap-4 sm:gap-6">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Legend:
          </span>
          <div className="flex items-center gap-2">
            <div className="w-5 h-5 rounded-md bg-emerald-500 border border-emerald-600 shadow-2xs flex items-center justify-center text-white">
              <Check className="w-3.5 h-3.5 stroke-[3]" />
            </div>
            <span className="text-xs font-semibold text-slate-800">
              Submitted
            </span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-5 h-5 rounded-md border-2 border-slate-300 bg-white shadow-2xs" />
            <span className="text-xs font-semibold text-slate-700">
              Not Submitted
            </span>
          </div>
        </div>

        <div className="text-[11px] text-slate-400 font-medium">
          {isUncheckEnabled ? (
            <span className="inline-flex items-center gap-1 text-amber-700 font-semibold bg-amber-50 px-2 py-0.5 rounded-md border border-amber-200">
              <AlertTriangle className="w-3 h-3 text-amber-600" />
              Uncheck mode is ACTIVE: Click green roll # to uncheck
            </span>
          ) : (
            <span>Click white roll # to submit • Green roll # is protected</span>
          )}
        </div>
      </div>

      {/* Bottom Controls: Submission Date Selector & Enable Uncheck Toggle */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-0.5">
        {/* Submission Date Filter / Selector */}
        <div className="flex items-center gap-2.5 flex-wrap">
          <label
            htmlFor="submission-date-input"
            className="text-xs font-bold text-slate-700 flex items-center gap-1.5 whitespace-nowrap"
          >
            <Calendar className="w-4 h-4 text-emerald-600" />
            <span>Submission Date:</span>
          </label>
          <div ref={calendarRef} className="relative inline-flex items-center">
            <button
              id="submission-date-input"
              type="button"
              onClick={() => setIsOpen((prev) => !prev)}
              aria-haspopup="dialog"
              aria-expanded={isOpen}
              className="px-3 py-1.5 text-xs font-bold text-slate-800 bg-slate-50 hover:bg-slate-100/90 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 cursor-pointer transition-all shadow-2xs font-mono inline-flex items-center gap-2"
              title="Click to select submission date"
            >
              <span>{selectedDate}</span>
              <Calendar className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
            </button>
            <input type="hidden" name="submission-date" value={selectedDate} />

            {/* Styled Calendar Popover matching Website Theme */}
            {isOpen && (
              <div
                className="absolute top-full left-0 mt-2 z-50 bg-white rounded-2xl border border-slate-200 shadow-xl shadow-slate-900/10 p-3.5 w-64 select-none animate-in fade-in zoom-in-95 duration-100"
                role="dialog"
                aria-label="Submission Date Calendar"
              >
                {/* Month / Year Navigation Header */}
                <div className="flex items-center justify-between pb-2.5 mb-2 border-b border-slate-100">
                  <button
                    type="button"
                    onClick={handlePrevMonth}
                    className="p-1 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer"
                    aria-label="Previous month"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>

                  <span className="text-xs font-bold text-slate-800 font-sans tracking-tight">
                    {MONTH_NAMES[viewMonth]} {viewYear}
                  </span>

                  <button
                    type="button"
                    onClick={handleNextMonth}
                    className="p-1 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer"
                    aria-label="Next month"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>

                {/* Weekday Labels Header */}
                <div className="grid grid-cols-7 text-center mb-1">
                  {WEEKDAY_NAMES.map((name) => (
                    <span
                      key={name}
                      className="text-[10px] font-bold text-slate-400 uppercase tracking-wider py-0.5"
                    >
                      {name}
                    </span>
                  ))}
                </div>

                {/* Days Grid */}
                <div className="grid grid-cols-7 gap-1">
                  {calendarCells.map((item, index) => {
                    if (!item.isCurrentMonth) {
                      return (
                        <div
                          key={index}
                          className="w-8 h-8 flex items-center justify-center text-xs font-mono text-slate-300 pointer-events-none select-none"
                        >
                          {item.day}
                        </div>
                      )
                    }

                    const isSelected = item.dateStr === selectedDate
                    const isToday = item.dateStr === todayStr

                    return (
                      <button
                        key={index}
                        type="button"
                        onClick={() => handleSelectDate(item.dateStr)}
                        className={`
                          w-8 h-8 rounded-lg text-xs font-mono flex items-center justify-center transition-colors cursor-pointer
                          ${
                            isSelected
                              ? 'bg-emerald-600 text-white font-bold shadow-xs hover:bg-emerald-700'
                              : isToday
                              ? 'border border-emerald-500 text-emerald-700 font-bold bg-emerald-50/60 hover:bg-emerald-100/80'
                              : 'text-slate-700 hover:bg-emerald-50 hover:text-emerald-700 font-medium'
                          }
                        `}
                        title={item.dateStr}
                      >
                        {item.day}
                      </button>
                    )
                  })}
                </div>

                {/* Today's Date Indicator & Jump Action */}
                <div className="flex items-center justify-between pt-2 mt-2 border-t border-slate-100 text-[11px]">
                  <span className="text-slate-400 font-medium">
                    Today:{' '}
                    <span className="font-mono text-slate-600 font-semibold">
                      {formatDateDDMMYYYY(todayStr)}
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={handleSelectToday}
                    className="font-bold text-emerald-600 hover:text-emerald-700 hover:underline cursor-pointer"
                  >
                    Select Today
                  </button>
                </div>
              </div>
            )}
          </div>
          <span className="text-xs font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-lg font-mono">
            {formatDateDDMMYYYY(selectedDate)}
          </span>
        </div>

        {/* Enable Uncheck Opt-In Control */}
        <div className="flex items-center">
          <label
            htmlFor="enable-uncheck-toggle"
            className={`
              inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-bold cursor-pointer select-none transition-all
              ${
                isUncheckEnabled
                  ? 'bg-amber-50 border-amber-400 text-amber-900 shadow-xs ring-2 ring-amber-300/40'
                  : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700'
              }
            `}
          >
            <input
              id="enable-uncheck-toggle"
              type="checkbox"
              checked={isUncheckEnabled}
              onChange={(e) => onToggleUncheck(e.target.checked)}
              className="w-4 h-4 rounded text-amber-600 focus:ring-amber-500 border-slate-300 cursor-pointer"
            />
            <span>Enable Uncheck</span>
            {isUncheckEnabled && (
              <span className="text-[10px] uppercase font-black px-1.5 py-0.5 rounded bg-amber-200 text-amber-900">
                ON
              </span>
            )}
          </label>
        </div>
      </div>
    </div>
  )
}
