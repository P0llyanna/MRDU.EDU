import React from 'react'
import { GraduationCap, Search, LogOut, User } from 'lucide-react'
import type { StudentInfo } from '../../types/student'

interface StudentHeaderProps {
  student: StudentInfo
  searchQuery: string
  onSearchChange: (query: string) => void
  onSignOut: () => void
}

export const StudentHeader: React.FC<StudentHeaderProps> = ({
  student,
  searchQuery,
  onSearchChange,
  onSignOut,
}) => {
  return (
    <header
      className="bg-white border-b border-slate-200 sticky top-0 z-40 px-4 sm:px-6 py-2.5 flex items-center justify-between shadow-xs select-none"
      data-purpose="application-header"
    >
      {/* Brand / Title Section */}
      <div className="flex items-center space-x-3.5">
        <div className="w-10 h-10 rounded-xl bg-emerald-600 flex items-center justify-center text-white shadow-sm ring-2 ring-emerald-100 shrink-0">
          <GraduationCap className="w-6 h-6" />
        </div>
        <div>
          <div className="flex items-center space-x-2">
            <h1 className="text-base font-bold text-slate-900 leading-tight">
              Student Academic Portal
            </h1>
            {student.departmentName && (
              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
                {student.departmentName} Active
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 font-medium">
            {student.departmentName} Department • Assignment &amp; Submission Manager
          </p>
        </div>
      </div>

      {/* Right Header Elements: Search, Profile & Controls */}
      <div className="flex items-center space-x-3">
        {/* Search Input in Header (Quick Find) */}
        <div className="relative hidden md:block w-64">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search tasks, subjects..."
            className="w-full pl-9 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-700 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 transition-colors"
          />
        </div>

        {/* Student Profile Pill - Displays Roll Number and Class/Section from Database */}
        <div
          className="flex items-center space-x-2.5 bg-slate-50 hover:bg-slate-100/80 px-3.5 py-1.5 rounded-full border border-slate-200 transition-colors cursor-default"
          title={`${student.rollNumber} • ${student.sectionName}`}
        >
          <div className="w-7 h-7 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center border border-emerald-200 shrink-0">
            <User className="w-4 h-4" />
          </div>
          <div className="text-left leading-tight">
            <div className="text-xs font-bold text-slate-900 font-mono">
              {student.rollNumber}
            </div>
            <div className="text-[11px] font-semibold text-slate-500">
              {student.sectionName}
            </div>
          </div>
        </div>

        {/* Sign Out Button */}
        <button
          type="button"
          onClick={onSignOut}
          className="inline-flex items-center px-3 py-1.5 border border-red-200 text-xs font-semibold rounded-lg text-red-600 bg-red-50/50 hover:bg-red-100 hover:text-red-700 transition-colors cursor-pointer"
          title="Sign Out"
        >
          <LogOut className="w-3.5 h-3.5 mr-1.5" />
          <span>Sign Out</span>
        </button>
      </div>
    </header>
  )
}
