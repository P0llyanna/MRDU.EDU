import React from 'react'
import { Eye, Pencil } from 'lucide-react'

interface ViewEditModeBarProps {
  gridMode: 'view' | 'edit'
  onModeChange: (mode: 'view' | 'edit') => void
  uncheckWithoutConfirmation: boolean
  onToggleUncheckWithoutConfirmation: (enabled: boolean) => void
}

export const ViewEditModeBar: React.FC<ViewEditModeBarProps> = ({
  gridMode,
  onModeChange,
  uncheckWithoutConfirmation,
  onToggleUncheckWithoutConfirmation,
}) => {
  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs px-5 sm:px-6 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      {/* Left Side: Uncheck without confirmation when in Edit Mode, or Read-only badge in View Mode */}
      <div className="flex items-center gap-3">
        {gridMode === 'edit' ? (
          <label
            htmlFor="uncheck-without-confirmation-toggle"
            className={`inline-flex items-center gap-2.5 px-3 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer select-none transition-all ${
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
            <span className="font-bold">Uncheck without confirmation</span>
            {uncheckWithoutConfirmation && (
              <span className="text-[10px] uppercase font-black px-1.5 py-0.5 rounded bg-amber-200 text-amber-900">
                ON
              </span>
            )}
          </label>
        ) : (
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-200 text-xs font-semibold text-slate-700 shadow-2xs">
              <Eye className="w-3.5 h-3.5 text-slate-500" />
              View Mode
            </span>
            <span className="text-slate-400 text-xs hidden sm:inline">
              Read-only: roll numbers cannot be modified
            </span>
          </div>
        )}
      </div>

      {/* Right Side: Mode Switcher (View Mode vs Edit Mode) */}
      <div className="flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200 text-xs font-semibold self-start sm:self-auto">
        <button
          type="button"
          onClick={() => onModeChange('view')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg transition-all cursor-pointer ${
            gridMode === 'view'
              ? 'bg-white text-slate-900 shadow-xs font-bold'
              : 'text-slate-600 hover:text-slate-900'
          }`}
          aria-pressed={gridMode === 'view'}
        >
          <Eye className="w-3.5 h-3.5" />
          View Mode
        </button>
        <button
          type="button"
          onClick={() => onModeChange('edit')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg transition-all cursor-pointer ${
            gridMode === 'edit'
              ? 'bg-emerald-600 text-white shadow-xs font-bold'
              : 'text-slate-600 hover:text-slate-900'
          }`}
          aria-pressed={gridMode === 'edit'}
        >
          <Pencil className="w-3.5 h-3.5" />
          Edit Mode
        </button>
      </div>
    </div>
  )
}
