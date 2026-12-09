import React from 'react'
import { Eye, Pencil, LayoutGrid, FileSpreadsheet } from 'lucide-react'

export interface ViewEditModeBarProps {
  taskViewMode?: 'grid' | 'excel'
  onTaskViewModeChange?: (mode: 'grid' | 'excel') => void
  gridMode: 'view' | 'edit'
  onModeChange: (mode: 'view' | 'edit') => void
  uncheckWithoutConfirmation: boolean
  onToggleUncheckWithoutConfirmation: (enabled: boolean) => void
  isSticky?: boolean
  className?: string
}

/**
 * Reorganized, professional Roll Number Grid Header.
 * Visually groups layout format (Grid vs Excel) and interaction modes (View vs Edit),
 * with Edit Mode options placed logically and without layout shifting.
 * Stays accessible while scrolling by sticking directly below the dashboard header.
 */
export const ViewEditModeBar: React.FC<ViewEditModeBarProps> = ({
  taskViewMode = 'grid',
  onTaskViewModeChange,
  gridMode,
  onModeChange,
  uncheckWithoutConfirmation,
  onToggleUncheckWithoutConfirmation,
  isSticky = true,
  className = '',
}) => {
  const containerClasses = isSticky
    ? `sticky top-16 z-20 !mt-0 pt-3 pb-2 sm:pt-3.5 sm:pb-2.5 bg-slate-50/95 backdrop-blur-md transition-all ${className}`
    : `py-1 transition-all ${className}`

  return (
    <div className={containerClasses}>
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm px-3.5 sm:px-6 py-2.5 sm:py-3 flex flex-col md:flex-row md:items-center justify-between gap-2.5 sm:gap-4 transition-all">
      {/* Group 1: Display Layout (Grid View vs Excel View) */}
      <div className="flex items-center gap-2.5 shrink-0 w-full sm:w-auto">
        <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider hidden sm:inline select-none">
          Layout
        </span>
        <div className="inline-flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200 text-xs font-semibold w-full sm:w-auto">
          <button
            type="button"
            onClick={() => onTaskViewModeChange && onTaskViewModeChange('grid')}
            className={`flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3 sm:px-3.5 py-1.5 rounded-lg transition-all cursor-pointer ${
              taskViewMode === 'grid'
                ? 'bg-white text-slate-900 shadow-xs font-bold'
                : 'text-slate-600 hover:text-slate-900'
            }`}
            aria-pressed={taskViewMode === 'grid'}
          >
            <LayoutGrid className="w-3.5 h-3.5 shrink-0" />
            <span>Grid View</span>
          </button>
          <button
            type="button"
            onClick={() => onTaskViewModeChange && onTaskViewModeChange('excel')}
            className={`flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3 sm:px-3.5 py-1.5 rounded-lg transition-all cursor-pointer ${
              taskViewMode === 'excel'
                ? 'bg-emerald-600 text-white shadow-xs font-bold'
                : 'text-slate-600 hover:text-slate-900'
            }`}
            aria-pressed={taskViewMode === 'excel'}
          >
            <FileSpreadsheet className="w-3.5 h-3.5 shrink-0" />
            <span>Excel View</span>
          </button>
        </div>
      </div>

      {/* Group 2: Mode Switcher & Edit Mode Options */}
      <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 self-stretch md:self-auto justify-between md:justify-end flex-1">
        {/* Contextual Status / Edit-Mode Option Toggle */}
        <div className="flex items-center min-h-[34px]">
          {gridMode === 'edit' ? (
            <label
              htmlFor="uncheck-without-confirmation-toggle"
              className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer select-none transition-all ${
                uncheckWithoutConfirmation
                  ? 'bg-amber-50 border-amber-300 text-amber-900 shadow-2xs ring-1 ring-amber-300/60'
                  : 'bg-white hover:bg-slate-50 border-slate-300/80 text-slate-700'
              }`}
            >
              <input
                id="uncheck-without-confirmation-toggle"
                type="checkbox"
                checked={uncheckWithoutConfirmation}
                onChange={(e) => onToggleUncheckWithoutConfirmation(e.target.checked)}
                className="w-4 h-4 rounded text-amber-600 focus:ring-amber-500 border-slate-300 cursor-pointer"
              />
              <span className="font-semibold text-slate-800">Uncheck without confirmation</span>
              {uncheckWithoutConfirmation && (
                <span className="text-[10px] uppercase font-black px-1.5 py-0.5 rounded bg-amber-200 text-amber-900">
                  ON
                </span>
              )}
            </label>
          ) : (
            <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100/90 border border-slate-200/80 text-xs font-semibold text-slate-600 shadow-2xs select-none">
                <Eye className="w-3.5 h-3.5 text-slate-400" />
                <span>Read-only</span>
              </span>
              <span className="text-slate-400 text-xs hidden lg:inline">
                Roll numbers cannot be modified
              </span>
            </div>
          )}
        </div>

        {/* View Mode / Edit Mode Segmented Control */}
        <div className="inline-flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200 text-xs font-semibold w-full sm:w-auto">
          <button
            type="button"
            onClick={() => onModeChange('view')}
            className={`flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3 sm:px-3.5 py-1.5 rounded-lg transition-all cursor-pointer ${
              gridMode === 'view'
                ? 'bg-white text-slate-900 shadow-xs font-bold'
                : 'text-slate-600 hover:text-slate-900'
            }`}
            aria-pressed={gridMode === 'view'}
          >
            <Eye className="w-3.5 h-3.5 shrink-0" />
            <span>View Mode</span>
          </button>
          <button
            type="button"
            onClick={() => onModeChange('edit')}
            className={`flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3 sm:px-3.5 py-1.5 rounded-lg transition-all cursor-pointer ${
              gridMode === 'edit'
                ? 'bg-emerald-600 text-white shadow-xs font-bold'
                : 'text-slate-600 hover:text-slate-900'
            }`}
            aria-pressed={gridMode === 'edit'}
          >
            <Pencil className="w-3.5 h-3.5 shrink-0" />
            <span>Edit Mode</span>
          </button>
        </div>
      </div>
    </div>
  </div>
  )
}

export const RollNumberGridHeader = ViewEditModeBar
