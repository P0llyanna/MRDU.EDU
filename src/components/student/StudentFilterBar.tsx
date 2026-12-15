import React from 'react'
import type { StudentDashboardStats } from '../../types/student'

interface StudentFilterBarProps {
  stats?: StudentDashboardStats
  activeFilter: string
  onFilterChange: (filter: string) => void
}

export const StudentFilterBar: React.FC<StudentFilterBarProps> = ({
  activeFilter,
  onFilterChange,
}) => {
  return (
    <section
      className="bg-white p-3 sm:p-3.5 rounded-xl border border-slate-200 flex flex-col sm:flex-row sm:flex-wrap sm:items-center sm:justify-between gap-2.5 sm:gap-3 text-xs select-none"
      data-purpose="task-filter-bar"
    >
      {/* Filter Tabs - Order: [ All ] [ Pending ] [ Due Soon ] [ Overdue ] [ Submitted ] */}
      <div className="flex items-center flex-wrap gap-1.5 sm:gap-2">
        {/* 1. All */}
        <button
          type="button"
          onClick={() => onFilterChange('all')}
          className={`px-3 sm:px-3.5 py-1.5 rounded-lg font-semibold shadow-2xs transition-colors cursor-pointer whitespace-nowrap ${
            activeFilter === 'all'
              ? 'bg-emerald-600 text-white'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          All
        </button>

        {/* 2. Pending */}
        <button
          type="button"
          onClick={() => onFilterChange('pending')}
          className={`px-3 sm:px-3.5 py-1.5 rounded-lg font-semibold transition-colors cursor-pointer whitespace-nowrap ${
            activeFilter === 'pending'
              ? 'bg-green-100 text-green-800 border border-green-300'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          Pending
        </button>

        {/* 3. Due Soon */}
        <button
          type="button"
          onClick={() => onFilterChange('due-soon')}
          className={`px-3 sm:px-3.5 py-1.5 rounded-lg font-semibold transition-colors cursor-pointer whitespace-nowrap ${
            activeFilter === 'due-soon'
              ? 'bg-amber-600 text-white'
              : 'text-amber-800 bg-amber-50 border border-amber-200 hover:bg-amber-100'
          }`}
        >
          Due Soon
        </button>

        {/* 4. Overdue - Highlighted in red/rose to distinguish from other filters */}
        <button
          type="button"
          onClick={() => onFilterChange('overdue')}
          className={`px-3 sm:px-3.5 py-1.5 rounded-lg font-semibold transition-all cursor-pointer whitespace-nowrap ${
            activeFilter === 'overdue'
              ? 'bg-rose-600 text-white font-bold shadow-xs ring-2 ring-rose-300 ring-offset-1'
              : 'text-rose-700 bg-rose-50 border border-rose-200 hover:bg-rose-100'
          }`}
        >
          Overdue
        </button>

        {/* 5. Submitted */}
        <button
          type="button"
          onClick={() => onFilterChange('submitted')}
          className={`px-3 sm:px-3.5 py-1.5 rounded-lg font-semibold transition-colors cursor-pointer whitespace-nowrap ${
            activeFilter === 'submitted'
              ? 'bg-emerald-700 text-white'
              : 'text-emerald-800 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100'
          }`}
        >
          Submitted
        </button>
      </div>

      {/* Color Indicator Legend */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[11px] text-slate-600 py-0.5">
        <span className="font-semibold text-slate-400 uppercase text-[10px] tracking-wider whitespace-nowrap">
          Legend:
        </span>
        <span className="inline-flex items-center space-x-1.5 whitespace-nowrap">
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 shrink-0" />
          <span>Submitted</span>
        </span>
        <span className="inline-flex items-center space-x-1.5 whitespace-nowrap">
          <span className="w-2.5 h-2.5 rounded-full bg-amber-400 shrink-0" />
          <span>Due Soon</span>
        </span>
        <span className="inline-flex items-center space-x-1.5 whitespace-nowrap">
          <span className="w-2.5 h-2.5 rounded-full bg-rose-500 shrink-0" />
          <span>Overdue</span>
        </span>
        <span className="inline-flex items-center space-x-1.5 whitespace-nowrap">
          <span className="w-2.5 h-2.5 rounded-sm bg-slate-300 shrink-0" />
          <span>Pending</span>
        </span>
      </div>
    </section>
  )
}
