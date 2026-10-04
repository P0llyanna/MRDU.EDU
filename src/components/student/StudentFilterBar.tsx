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
      className="bg-white p-3.5 rounded-xl border border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs select-none"
      data-purpose="task-filter-bar"
    >
      {/* Filter Tabs - Order: [ All ] [ Pending ] [ Due Soon ] [ Overdue ] [ Submitted ] */}
      <div className="flex items-center flex-wrap gap-1.5 sm:gap-2">
        {/* 1. All */}
        <button
          type="button"
          onClick={() => onFilterChange('all')}
          className={`px-3.5 py-1.5 rounded-lg font-semibold shadow-2xs transition-colors cursor-pointer ${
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
          className={`px-3.5 py-1.5 rounded-lg font-semibold transition-colors cursor-pointer ${
            activeFilter === 'pending'
              ? 'bg-slate-800 text-white'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          Pending
        </button>

        {/* 3. Due Soon */}
        <button
          type="button"
          onClick={() => onFilterChange('due-soon')}
          className={`px-3.5 py-1.5 rounded-lg font-semibold transition-colors cursor-pointer ${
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
          className={`px-3.5 py-1.5 rounded-lg font-semibold transition-all cursor-pointer ${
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
          className={`px-3.5 py-1.5 rounded-lg font-semibold transition-colors cursor-pointer ${
            activeFilter === 'submitted'
              ? 'bg-emerald-700 text-white'
              : 'text-emerald-800 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100'
          }`}
        >
          Submitted
        </button>
      </div>

      {/* Color Indicator Legend */}
      <div className="flex items-center space-x-3 text-[11px] text-slate-600 overflow-x-auto py-1">
        <span className="font-semibold text-slate-400 uppercase text-[10px] tracking-wider">
          Legend:
        </span>
        <span className="inline-flex items-center space-x-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
          <span>Submitted</span>
        </span>
        <span className="inline-flex items-center space-x-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-amber-400" />
          <span>Due Soon</span>
        </span>
        <span className="inline-flex items-center space-x-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-rose-500" />
          <span>Overdue</span>
        </span>
        <span className="inline-flex items-center space-x-1.5">
          <span className="w-2.5 h-2.5 rounded-sm bg-slate-300" />
          <span>Pending</span>
        </span>
      </div>
    </section>
  )
}
