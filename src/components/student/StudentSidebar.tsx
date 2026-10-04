import React from 'react'
import { LayoutDashboard, Clock, History, HelpCircle } from 'lucide-react'
import type { StudentInfo, StudentSubjectData, StudentDashboardStats } from '../../types/student'

interface StudentSidebarProps {
  student: StudentInfo
  subjects: StudentSubjectData[]
  stats: StudentDashboardStats
  activeFilter: string
  onSelectFilter: (filter: string) => void
  onSelectSubject: (subjectId: string) => void
}

export const StudentSidebar: React.FC<StudentSidebarProps> = ({
  student,
  subjects,
  stats,
  activeFilter,
  onSelectFilter,
  onSelectSubject,
}) => {
  return (
    <aside
      className="w-72 bg-white border-r border-slate-200 flex flex-col justify-between shrink-0 overflow-y-auto select-none"
      data-purpose="student-navigation-sidebar"
    >
      <div className="p-4 space-y-5">
        {/* Student Identity Card */}
        <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200/90 shadow-2xs space-y-2">
          <div className="text-[10px] font-bold tracking-wider text-slate-400 uppercase">
            Student Identity
          </div>

          <div className="space-y-0.5">
            <div className="text-sm font-bold text-slate-900 leading-snug">
              {student.departmentName}
            </div>
            <div className="text-xs font-semibold text-slate-600 leading-snug">
              {student.sectionName || student.className}
            </div>
          </div>

          <div className="pt-2 border-t border-slate-200 flex items-center justify-between text-xs">
            <span className="text-slate-500 font-medium">Roll Number:</span>
            <span className="font-mono text-xs font-bold text-slate-900 bg-white px-2 py-0.5 rounded border border-slate-200 shadow-2xs">
              {student.rollNumber}
            </span>
          </div>
        </div>

        {/* Primary Navigation */}
        <nav className="space-y-1" data-purpose="primary-navigation">
          {/* Active 'My Dashboard' pill */}
          <button
            type="button"
            onClick={() => onSelectFilter('all')}
            className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-semibold transition-colors cursor-pointer ${
              activeFilter === 'all'
                ? 'text-white bg-emerald-600 shadow-sm'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <div className="flex items-center space-x-2.5">
              <LayoutDashboard className="w-4 h-4" />
              <span>My Dashboard</span>
            </div>
            <span
              className={`text-xs px-2 py-0.5 rounded-full font-bold ${
                activeFilter === 'all' ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
              }`}
            >
              {stats.totalSubjects}
            </span>
          </button>

          {/* Upcoming Deadlines */}
          <button
            type="button"
            onClick={() => onSelectFilter('due-soon')}
            className={`w-full flex items-center justify-between px-3.5 py-2 rounded-xl text-sm font-medium transition-colors cursor-pointer ${
              activeFilter === 'due-soon'
                ? 'text-amber-800 bg-amber-100/90 font-semibold'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <div className="flex items-center space-x-2.5">
              <Clock className="w-4 h-4 text-amber-500" />
              <span>Upcoming Deadlines</span>
            </div>
            <span className="bg-amber-100 text-amber-800 text-[11px] font-bold px-2 py-0.5 rounded-full border border-amber-200">
              {stats.urgentCount} Urgent
            </span>
          </button>

          {/* Submission History */}
          <button
            type="button"
            onClick={() => onSelectFilter('submitted')}
            className={`w-full flex items-center justify-between px-3.5 py-2 rounded-xl text-sm font-medium transition-colors cursor-pointer ${
              activeFilter === 'submitted'
                ? 'text-emerald-800 bg-emerald-100/90 font-semibold'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <div className="flex items-center space-x-2.5">
              <History className="w-4 h-4 text-emerald-600" />
              <span>Submission History</span>
            </div>
            <span className="text-xs text-slate-500 font-mono font-bold">
              {stats.submittedCount}
            </span>
          </button>
        </nav>

        {/* Subjects List Navigation with Progress indicators */}
        <div className="pt-2">
          <div className="flex items-center justify-between px-1 mb-2">
            <h2 className="text-[11px] font-bold tracking-wider text-slate-400 uppercase">
              Department Subjects ({subjects.length})
            </h2>
          </div>

          {subjects.length === 0 ? (
            <div className="text-xs text-slate-400 italic px-2 py-2">
              No subjects registered yet
            </div>
          ) : (
            <ul className="space-y-1 text-xs">
              {subjects.map((subj) => {
                const isComplete =
                  subj.totalCount > 0 && subj.submittedCount === subj.totalCount
                const isPartial = subj.submittedCount > 0 && !isComplete
                const isZero = subj.submittedCount === 0

                let dotColor = 'bg-emerald-500'
                let badgeClass = 'text-emerald-700 bg-emerald-50'

                if (isZero && subj.totalCount > 0) {
                  dotColor = 'bg-rose-500'
                  badgeClass = 'text-rose-700 bg-rose-50'
                } else if (isPartial) {
                  dotColor = 'bg-amber-500'
                  badgeClass = 'text-amber-700 bg-amber-50'
                }

                const displayCode = subj.code || subj.name

                return (
                  <li key={subj.id}>
                    <button
                      type="button"
                      onClick={() => onSelectSubject(subj.id)}
                      className="w-full group flex items-center justify-between px-3 py-2 rounded-lg text-slate-700 hover:bg-slate-50 transition-colors text-left cursor-pointer"
                    >
                      <div className="flex items-center space-x-2 min-w-0">
                        <span className={`w-2 h-2 rounded-full shrink-0 ${dotColor}`} />
                        <span className="font-bold text-slate-800 group-hover:text-emerald-600 truncate">
                          {displayCode}
                        </span>
                      </div>
                      <span className={`text-[11px] font-semibold px-1.5 py-0.5 rounded shrink-0 ${badgeClass}`}>
                        {subj.submittedCount}/{subj.totalCount} Done
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      </div>

      {/* Sidebar Support / CR Help Card Footer */}
      <div className="p-3.5 border-t border-slate-200 bg-slate-50/70 m-3 rounded-xl flex items-center justify-between text-xs">
        <div className="flex items-center space-x-2">
          <span className="flex h-2 w-2 relative">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
            <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
          </span>
          <span className="text-slate-600 font-medium">CR Desk Active</span>
        </div>
        <div className="flex items-center gap-1 text-emerald-600 font-semibold text-xs">
          <HelpCircle className="w-3.5 h-3.5" />
          <span>Section {student.sectionName}</span>
        </div>
      </div>
    </aside>
  )
}
