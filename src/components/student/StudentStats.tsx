import React from 'react'
import { BookOpen, CheckCircle2, ClipboardList, AlertTriangle } from 'lucide-react'
import type { StudentDashboardStats } from '../../types/student'

interface StudentStatsProps {
  stats: StudentDashboardStats
}

export const StudentStats: React.FC<StudentStatsProps> = ({ stats }) => {
  return (
    <section
      className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
      data-purpose="summary-metric-cards"
    >
      {/* Metric 1: Total Subjects */}
      <div className="bg-white rounded-2xl p-5 border border-slate-200/90 shadow-2xs hover:shadow-xs transition-all flex items-center justify-between">
        <div>
          <div className="text-[11px] font-bold uppercase tracking-wider text-purple-600">
            Total Subjects
          </div>
          <div className="text-3xl font-extrabold text-slate-900 mt-1">
            {stats.totalSubjects}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">
            Registered Subjects
          </div>
        </div>
        <div className="w-12 h-12 rounded-xl bg-purple-50 text-purple-600 border border-purple-100 flex items-center justify-center shrink-0">
          <BookOpen className="w-6 h-6" />
        </div>
      </div>

      {/* Metric 2: Submitted Tasks */}
      <div className="bg-white rounded-2xl p-5 border border-slate-200/90 shadow-2xs hover:shadow-xs transition-all flex items-center justify-between">
        <div>
          <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-600">
            Submitted Tasks
          </div>
          <div className="text-3xl font-extrabold text-slate-900 mt-1">
            {stats.submittedCount}{' '}
            <span className="text-lg font-semibold text-slate-400">
              / {stats.totalAssignments}
            </span>
          </div>
          <div className="text-[11px] text-emerald-600 font-medium mt-0.5">
            {stats.completionPercentage}% Completed
          </div>
        </div>
        <div className="w-12 h-12 rounded-xl bg-emerald-50 text-emerald-600 border border-emerald-100 flex items-center justify-center shrink-0">
          <CheckCircle2 className="w-6 h-6" />
        </div>
      </div>

      {/* Metric 3: Pending Tasks */}
      <div className="bg-white rounded-2xl p-5 border border-slate-200/90 shadow-2xs hover:shadow-xs transition-all flex items-center justify-between">
        <div>
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Pending Tasks
          </div>
          <div className="text-3xl font-extrabold text-slate-900 mt-1">
            {stats.pendingCount}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">
            Requires Submission
          </div>
        </div>
        <div className="w-12 h-12 rounded-xl bg-slate-100 text-slate-600 border border-slate-200 flex items-center justify-center shrink-0">
          <ClipboardList className="w-6 h-6" />
        </div>
      </div>

      {/* Metric 4: Urgent Deadlines */}
      <div className="bg-white rounded-2xl p-5 border border-amber-200/80 shadow-2xs hover:shadow-xs transition-all flex items-center justify-between">
        <div>
          <div className="text-[11px] font-bold uppercase tracking-wider text-amber-600">
            Urgent (≤ 3 Days)
          </div>
          <div className="text-3xl font-extrabold text-amber-600 mt-1">
            {stats.urgentCount}
          </div>
          <div className="text-[11px] text-amber-700/80 font-medium mt-0.5">
            {stats.overdueCount > 0 ? `${stats.overdueCount} Overdue • ` : ''}
            Immediate attention
          </div>
        </div>
        <div className="w-12 h-12 rounded-xl bg-amber-50 text-amber-600 border border-amber-200 flex items-center justify-center shrink-0">
          <AlertTriangle className="w-6 h-6" />
        </div>
      </div>
    </section>
  )
}
