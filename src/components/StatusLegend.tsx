import React from 'react'
import { Info } from 'lucide-react'

export const StatusLegend: React.FC = () => {
  return (
    <div className="bg-white rounded-xl p-4 border border-slate-200/80 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div className="flex items-center gap-6">
        <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
          Legend:
        </span>
        <div className="flex items-center gap-2">
          <div className="w-5 h-5 rounded-full border-2 border-slate-300 bg-white shadow-xs" />
          <span className="text-xs font-medium text-slate-700">
            White = Not Submitted
          </span>
        </div>
        <div className="flex items-center gap-2">
          <div className="w-5 h-5 rounded-full bg-emerald-500 border border-emerald-600 shadow-xs" />
          <span className="text-xs font-medium text-slate-700">
            Green = Submitted
          </span>
        </div>
      </div>

      <div className="flex items-center gap-1.5 text-xs text-slate-500">
        <Info className="w-3.5 h-3.5 text-emerald-600 flex-shrink-0" />
        <span>Click any roll circle to toggle status or view details</span>
      </div>
    </div>
  )
}
