import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react'
import { createPortal } from 'react-dom'
import { Calendar, ChevronLeft, ChevronRight } from 'lucide-react'
import { formatDateDDMMYYYY, getCurrentDateFormatted } from '../../utils/date'

interface CustomDatePickerProps {
  id?: string
  value: string
  onChange: (dateStr: string) => void
  disabled?: boolean
  required?: boolean
  placeholder?: string
  className?: string
  align?: 'left' | 'right'
  'aria-label'?: string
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

export const CustomDatePicker: React.FC<CustomDatePickerProps> = ({
  id,
  value,
  onChange,
  disabled = false,
  required = false,
  placeholder = 'Select date',
  className = '',
  align = 'left',
  'aria-label': ariaLabel,
}) => {
  const [isOpen, setIsOpen] = useState(false)
  const [openUpward, setOpenUpward] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const popoverRef = useRef<HTMLDivElement>(null)
  const [popoverPos, setPopoverPos] = useState<{ top: number; left: number; maxHeight: number }>({
    top: 0,
    left: 0,
    maxHeight: 360,
  })

  const [viewYear, setViewYear] = useState<number>(() => {
    if (value && /^\d{4}-\d{2}-\d{2}/.test(value)) {
      return parseInt(value.slice(0, 4), 10)
    }
    return new Date().getFullYear()
  })

  const [viewMonth, setViewMonth] = useState<number>(() => {
    if (value && /^\d{4}-\d{2}-\d{2}/.test(value)) {
      return parseInt(value.slice(5, 7), 10) - 1
    }
    return new Date().getMonth()
  })

  const todayStr = useMemo(() => getCurrentDateFormatted(), [])

  // Sync calendar view month/year when value changes externally
  useEffect(() => {
    if (value && /^\d{4}-\d{2}-\d{2}/.test(value)) {
      setViewYear(parseInt(value.slice(0, 4), 10))
      setViewMonth(parseInt(value.slice(5, 7), 10) - 1)
    }
  }, [value])

  const updatePosition = useCallback(() => {
    if (!triggerRef.current) return
    const rect = triggerRef.current.getBoundingClientRect()
    const viewportW = window.innerWidth
    const viewportH = window.visualViewport?.height ?? window.innerHeight
    const popoverW = Math.min(256, viewportW - 16)
    const estimatedH = 330

    let left = align === 'right' ? rect.right - popoverW : rect.left
    left = Math.max(8, Math.min(left, viewportW - popoverW - 8))

    const spaceBelow = viewportH - rect.bottom - 8
    const spaceAbove = rect.top - 8
    const shouldFlipUp = spaceBelow < estimatedH && spaceAbove > spaceBelow
    setOpenUpward(shouldFlipUp)

    const top = shouldFlipUp
      ? Math.max(8, rect.top - Math.min(estimatedH, spaceAbove) - 8)
      : Math.min(rect.bottom + 8, Math.max(8, viewportH - estimatedH - 8))

    const maxHeight = Math.max(220, shouldFlipUp ? spaceAbove : spaceBelow)
    setPopoverPos({ top, left, maxHeight })
  }, [align])

  // Close calendar on outside click or Escape key, and keep position synced on resize/scroll
  useEffect(() => {
    if (!isOpen) return

    updatePosition()

    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node
      const inContainer = containerRef.current?.contains(target)
      const inPopover = popoverRef.current?.contains(target)
      if (!inContainer && !inPopover) {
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
    window.addEventListener('resize', updatePosition)
    window.addEventListener('scroll', updatePosition, true)
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
      document.removeEventListener('keydown', handleKeyDown)
      window.removeEventListener('resize', updatePosition)
      window.removeEventListener('scroll', updatePosition, true)
    }
  }, [isOpen, updatePosition])

  const handleToggle = () => {
    if (disabled) return
    if (!isOpen) {
      updatePosition()
    }
    setIsOpen((prev) => !prev)
  }

  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1)
      setViewMonth(11)
    } else {
      setViewMonth((m) => m - 1)
    }
  }

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1)
      setViewMonth(0)
    } else {
      setViewMonth((m) => m + 1)
    }
  }

  const handleSelectDate = (dateStr: string) => {
    onChange(dateStr)
    setIsOpen(false)
  }

  const calendarCells = useMemo(() => {
    const firstDayOfMonth = new Date(viewYear, viewMonth, 1).getDay()
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate()
    const prevMonthDays = new Date(viewYear, viewMonth, 0).getDate()

    const cells: Array<{ day: number; isCurrentMonth: boolean; dateStr: string }> = []

    for (let i = firstDayOfMonth - 1; i >= 0; i--) {
      cells.push({ day: prevMonthDays - i, isCurrentMonth: false, dateStr: '' })
    }

    for (let d = 1; d <= daysInMonth; d++) {
      const mStr = String(viewMonth + 1).padStart(2, '0')
      const dStr = String(d).padStart(2, '0')
      cells.push({ day: d, isCurrentMonth: true, dateStr: `${viewYear}-${mStr}-${dStr}` })
    }

    const totalCells = cells.length <= 35 ? 35 : 42
    let nextDay = 1
    while (cells.length < totalCells) {
      cells.push({ day: nextDay++, isCurrentMonth: false, dateStr: '' })
    }

    return cells
  }, [viewYear, viewMonth])

  const displayLabel = value && /^\d{4}-\d{2}-\d{2}/.test(value)
    ? formatDateDDMMYYYY(value)
    : placeholder

  return (
    <div ref={containerRef} className={`relative w-full ${className}`}>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        disabled={disabled}
        onClick={handleToggle}
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        aria-label={ariaLabel}
        className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 bg-slate-50 hover:bg-slate-100/80 border border-slate-200 rounded-xl text-xs font-semibold text-left transition-all focus:outline-none focus:ring-2 focus:ring-emerald-500 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer ${
          isOpen ? 'ring-2 ring-emerald-500 border-emerald-500 bg-white' : ''
        } ${value ? 'text-slate-800' : 'text-slate-400'}`}
      >
        <span className="flex items-center gap-2 min-w-0">
          <Calendar className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
          <span className="font-mono truncate">{displayLabel}</span>
        </span>
      </button>

      {isOpen &&
        createPortal(
          <div
            ref={popoverRef}
            style={{
              position: 'fixed',
              top: `${popoverPos.top}px`,
              left: `${popoverPos.left}px`,
              maxHeight: `${popoverPos.maxHeight}px`,
            }}
            data-open-upward={openUpward}
            className="z-[70] bg-white rounded-2xl border border-slate-200 shadow-xl shadow-slate-900/10 p-3.5 w-64 max-w-[calc(100vw-1rem)] overflow-y-auto overscroll-contain select-none animate-in fade-in zoom-in-95 duration-100"
            role="dialog"
            aria-label="Date Picker Calendar"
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

              const isSelected = item.dateStr === value
              const isToday = item.dateStr === todayStr

              return (
                <button
                  key={index}
                  type="button"
                  onClick={() => handleSelectDate(item.dateStr)}
                  className={`w-8 h-8 rounded-lg text-xs font-mono flex items-center justify-center transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-emerald-600 text-white font-bold shadow-xs hover:bg-emerald-700'
                      : isToday
                        ? 'border border-emerald-500 text-emerald-700 font-bold bg-emerald-50/60 hover:bg-emerald-100/80'
                        : 'text-slate-700 hover:bg-slate-100 font-medium'
                  }`}
                >
                  {item.day}
                </button>
              )
            })}
          </div>

          {/* Footer Quick Actions */}
          <div className="flex items-center justify-between pt-2.5 mt-2.5 border-t border-slate-100 text-[11px]">
            <button
              type="button"
              onClick={() => handleSelectDate(todayStr)}
              className="font-semibold text-emerald-600 hover:text-emerald-700 px-2 py-1 rounded-lg hover:bg-emerald-50 transition-colors cursor-pointer"
            >
              Today
            </button>
            {!required && value ? (
              <button
                type="button"
                onClick={() => handleSelectDate('')}
                className="font-medium text-slate-500 hover:text-slate-700 px-2 py-1 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
              >
                Clear
              </button>
            ) : (
              <span className="text-[10px] text-slate-400 font-mono">
                {value ? formatDateDDMMYYYY(value) : ''}
              </span>
            )}
          </div>
        </div>,
        document.body
      )}
    </div>
  )
}
