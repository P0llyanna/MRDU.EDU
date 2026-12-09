import React from 'react'
import { BookOpen, CheckCircle2, ClipboardList, AlertTriangle } from 'lucide-react'
import type { StudentDashboardStats } from '../../types/student'

interface StudentStatsProps {
  stats: StudentDashboardStats
}

export const StudentStats: React.FC<StudentStatsProps> = ({ stats }) => {
  return (
    <section
      className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4"
      data-purpose="summary-metric-cards"
    >
      {/* Metric 1: Total Subjects */}
      <div className="bg-white rounded-2xl p-3.5 sm:p-5 border border-slate-200/90 shadow-2xs hover:shadow-xs transition-all flex items-center justify-between gap-2 h-full">
        <div className="min-w-0">
          <div className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-purple-600 leading-tight">
            Total Subjects
          </div>
          <div className="text-2xl sm:text-3xl font-extrabold text-slate-900 mt-1">
            {stats.totalSubjects}
          </div>
          <div className="text-[10px] sm:text-[11px] text-slate-400 mt-0.5 leading-tight">
            Registered Subjects
          </div>
        </div>
        <div className="w-9 h-9 sm:w-12 sm:h-12 rounded-xl bg-purple-50 text-purple-600 border border-purple-100 flex items-center justify-center shrink-0">
          <BookOpen className="w-4 h-4 sm:w-6 sm:h-6" />
        </div>
      </div>

      {/* Metric 2: Submitted Tasks */}
      <div className="bg-white rounded-2xl p-3.5 sm:p-5 border border-slate-200/90 shadow-2xs hover:shadow-xs transition-all flex items-center justify-between gap-2 h-full">
        <div className="min-w-0">
          <div className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-emerald-600 leading-tight">
            Submitted Tasks
          </div>
          <div className="text-2xl sm:text-3xl font-extrabold text-slate-900 mt-1">
            {stats.submittedCount}{' '}
            <span className="text-sm sm:text-lg font-semibold text-slate-400">
              / {stats.totalAssignments}
            </span>
          </div>
          <div className="text-[10px] sm:text-[11px] text-emerald-600 font-medium mt-0.5 leading-tight">
            {stats.completionPercentage}% Completed
          </div>
        </div>
        <div className="w-9 h-9 sm:w-12 sm:h-12 rounded-xl bg-emerald-50 text-emerald-600 border border-emerald-100 flex items-center justify-center shrink-0">
          <CheckCircle2 className="w-4 h-4 sm:w-6 sm:h-6" />
        </div>
      </div>

      {/* Metric 3: Pending Tasks */}
      <div className="bg-white rounded-2xl p-3.5 sm:p-5 border border-slate-200/90 shadow-2xs hover:shadow-xs transition-all flex items-center justify-between gap-2 h-full">
        <div className="min-w-0">
          <div className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-slate-500 leading-tight">
            Pending Tasks
          </div>
          <div className="text-2xl sm:text-3xl font-extrabold text-slate-900 mt-1">
            {stats.pendingCount}
          </div>
          <div className="text-[10px] sm:text-[11px] text-slate-400 mt-0.5 leading-tight">
            Requires Submission
          </div>
        </div>
        <div className="w-9 h-9 sm:w-12 sm:h-12 rounded-xl bg-slate-100 text-slate-600 border border-slate-200 flex items-center justify-center shrink-0">
          <ClipboardList className="w-4 h-4 sm:w-6 sm:h-6" />
        </div>
      </div>

      {/* Metric 4: Urgent Deadlines */}
      <div className="bg-white rounded-2xl p-3.5 sm:p-5 border border-amber-200/80 shadow-2xs hover:shadow-xs transition-all flex items-center justify-between gap-2 h-full">
        <div className="min-w-0">
          <div className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-amber-600 leading-tight">
            Urgent (≤ 3 Days)
          </div>
          <div className="text-2xl sm:text-3xl font-extrabold text-amber-600 mt-1">
            {stats.urgentCount}
          </div>
          <div className="text-[10px] sm:text-[11px] text-amber-700/80 font-medium mt-0.5 leading-tight">
            {stats.overdueCount > 0 ? `${stats.overdueCount} Overdue • ` : ''}
            Immediate attention
          </div>
        </div>
        <div className="w-9 h-9 sm:w-12 sm:h-12 rounded-xl bg-amber-50 text-amber-600 border border-amber-200 flex items-center justify-center shrink-0">
          <AlertTriangle className="w-4 h-4 sm:w-6 sm:h-6" />
        </div>
      </div>
    </section>
  )
}
