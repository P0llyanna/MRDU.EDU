import React from 'react'
import { Users, CheckCircle2, Clock } from 'lucide-react'
import type { DashboardSummary as DashboardSummaryType } from '../types'

interface DashboardSummaryProps {
  summary: DashboardSummaryType
}

export const DashboardSummary: React.FC<DashboardSummaryProps> = ({ summary }) => {
  const submissionPercentage =
    summary.totalStudents > 0
      ? Math.round((summary.submittedCount / summary.totalStudents) * 100)
      : 0

  return (
    <div className="space-y-4">
      {/* 3 Summary Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {/* Total Students */}
        <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Total Students
            </p>
            <p className="text-3xl font-extrabold text-slate-900 mt-1 tracking-tight">
              {summary.totalStudents}
            </p>
          </div>
          <div className="w-12 h-12 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center border border-blue-100">
            <Users className="w-6 h-6" />
          </div>
        </div>

        {/* Submitted */}
        <div className="bg-white rounded-2xl p-5 border border-emerald-200/80 shadow-sm bg-gradient-to-br from-white to-emerald-50/30 flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
              Submitted
            </p>
            <p className="text-3xl font-extrabold text-emerald-600 mt-1 tracking-tight">
              {summary.submittedCount}
            </p>
          </div>
          <div className="w-12 h-12 rounded-xl bg-emerald-500 text-white flex items-center justify-center shadow-md shadow-emerald-500/20">
            <CheckCircle2 className="w-6 h-6" />
          </div>
        </div>

        {/* Not Submitted */}
        <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Not Submitted
            </p>
            <p className="text-3xl font-extrabold text-slate-700 mt-1 tracking-tight">
              {summary.notSubmittedCount}
            </p>
          </div>
          <div className="w-12 h-12 rounded-xl bg-slate-100 text-slate-600 flex items-center justify-center border border-slate-200">
            <Clock className="w-6 h-6" />
          </div>
        </div>
      </div>

      {/* Progress Bar */}
      <div className="bg-white rounded-xl p-3.5 border border-slate-200/80 shadow-sm flex items-center gap-4">
        <span className="text-xs font-medium text-slate-500 whitespace-nowrap">
          Submission Rate:
        </span>
        <div className="w-full bg-slate-100 rounded-full h-2.5 overflow-hidden">
          <div
            className="bg-emerald-500 h-2.5 rounded-full transition-all duration-500 ease-out"
            style={{ width: `${submissionPercentage}%` }}
          />
        </div>
        <span className="text-xs font-bold text-emerald-700 whitespace-nowrap">
          {submissionPercentage}% ({summary.submittedCount}/{summary.totalStudents})
        </span>
      </div>
    </div>
  )
}
