import React from 'react'
import { Link } from 'react-router-dom'
import { GraduationCap, RotateCcw, Database, ArrowLeft } from 'lucide-react'
import type { ClassConfig } from '../types'

interface HeaderProps {
  classConfig: ClassConfig | null
  onResetClass?: () => void
  isResetting?: boolean
}

export const Header: React.FC<HeaderProps> = ({
  classConfig,
  onResetClass,
  isResetting = false,
}) => {
  return (
    <header className="border-b border-slate-200 bg-white/80 backdrop-blur-md sticky top-0 z-20">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Link
            to="/"
            className="flex items-center gap-3 hover:opacity-90 transition-opacity"
            title="Return to Landing Page"
          >
            <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shadow-md shadow-emerald-600/20">
              <GraduationCap className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-slate-900 tracking-tight flex items-center gap-2">
                CR Task Tracker
                <span className="hidden sm:inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                  <Database className="w-3 h-3 text-emerald-600" />
                  Supabase Connected
                </span>
              </h1>
              <p className="text-xs text-slate-500">
                Student Assignment & Task Tracking Dashboard
              </p>
            </div>
          </Link>
        </div>

        <div className="flex items-center gap-3">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100 border border-slate-200 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Landing Page</span>
          </Link>


        {classConfig && (
          <div className="flex items-center gap-3">
            <div className="hidden sm:flex flex-col items-end text-right">
              <span className="text-xs font-semibold text-slate-600 uppercase tracking-wider">
                Configured Class
              </span>
              <span className="text-xs font-medium text-slate-900 bg-slate-100 px-2 py-0.5 rounded-md border border-slate-200">
                Roll #{classConfig.startingRollNumber} – #{classConfig.endingRollNumber}
              </span>
            </div>

            {onResetClass && (
              <button
                type="button"
                onClick={onResetClass}
                disabled={isResetting}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg text-slate-600 hover:text-rose-600 hover:bg-rose-50 border border-slate-200 hover:border-rose-200 transition-colors cursor-pointer disabled:opacity-50"
                title="Reset or reconfigure class roll numbers"
              >
                <RotateCcw className={`w-3.5 h-3.5 ${isResetting ? 'animate-spin' : ''}`} />
                <span className="hidden sm:inline">Reconfigure Class</span>
              </button>
            )}
          </div>
        )}
        </div>
      </div>
    </header>
  )
}

