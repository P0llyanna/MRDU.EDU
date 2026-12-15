import React from 'react'
import { Link } from 'react-router-dom'
import {
  LayoutDashboard,
  GraduationCap,
  Plus,
  Edit2,
  Trash2,
  X,
  ArrowLeft,
  Calendar,
  ChevronRight,
  Sparkles,
} from 'lucide-react'
import type { Department, AcademicYear } from '../../types'
import { EXAMPLE_ACADEMIC_YEARS } from '../../services/academicYearService'
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock'

interface DepartmentSidebarProps {
  department: Department
  years: AcademicYear[]
  selectedYearId: string | null // null indicates Overview or Faculty
  activeSection?: 'overview' | 'faculty'
  facultyCount?: number
  onSelectOverview: () => void
  onSelectFaculty: () => void
  onSelectYear: (yearId: string) => void
  onOpenAddYear: () => void
  onQuickAddExampleYear: (yearName: string) => void
  onOpenRenameYear: (year: AcademicYear) => void
  onOpenDeleteYear: (year: AcademicYear) => void
  isMobileOpen?: boolean
  onCloseMobile?: () => void
}

export const DepartmentSidebar: React.FC<DepartmentSidebarProps> = ({
  department,
  years,
  selectedYearId,
  activeSection = 'overview',
  facultyCount = 0,
  onSelectOverview,
  onSelectFaculty,
  onSelectYear,
  onOpenAddYear,
  onQuickAddExampleYear,
  onOpenRenameYear,
  onOpenDeleteYear,
  isMobileOpen = false,
  onCloseMobile,
}) => {
  const isOverviewActive = selectedYearId === null && activeSection === 'overview'
  const isFacultyActive = selectedYearId === null && activeSection === 'faculty'
  useBodyScrollLock(isMobileOpen)

  // Compute which example years have not yet been added
  const existingNamesLower = new Set(years.map((y) => y.name.trim().toLowerCase()))
  const availableExampleYears = EXAMPLE_ACADEMIC_YEARS.filter(
    (ex) => !existingNamesLower.has(ex.toLowerCase())
  )

  const handleOverviewClick = () => {
    onSelectOverview()
    if (onCloseMobile) onCloseMobile()
  }

  const handleFacultyClick = () => {
    onSelectFaculty()
    if (onCloseMobile) onCloseMobile()
  }

  const handleYearClick = (yearId: string) => {
    onSelectYear(yearId)
    if (onCloseMobile) onCloseMobile()
  }

  return (
    <>
      {/* Mobile Backdrop Overlay */}
      {isMobileOpen && (
        <div
          onClick={onCloseMobile}
          className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs z-30 lg:hidden animate-in fade-in duration-200"
          aria-hidden="true"
        />
      )}

      {/* Main Structural Sidebar */}
      <aside
        className={`
          w-72 min-w-[288px] max-w-[288px] h-screen h-[100dvh]
          bg-white border-r border-slate-200 flex flex-col shrink-0 select-none
          transition-transform duration-200 ease-in-out z-40
          ${
            isMobileOpen
              ? 'fixed inset-y-0 left-0 translate-x-0 shadow-2xl lg:shadow-none'
              : 'fixed lg:static inset-y-0 left-0 -translate-x-full lg:translate-x-0'
          }
        `}
      >
        {/* Top Header: Department Identity & Back to Admin */}
        <div className="shrink-0 p-4 border-b border-slate-100 space-y-3">
          {/* Mobile Close Button Row */}
          <div className="flex lg:hidden items-center justify-between">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
              Department Menu
            </span>
            <button
              type="button"
              onClick={onCloseMobile}
              className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
              aria-label="Close menu"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Return to Admin Dashboard Link */}
          <Link
            to="/admin"
            className="group flex items-center gap-2 text-xs font-semibold text-slate-500 hover:text-slate-900 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5 transition-transform group-hover:-translate-x-0.5" />
            <span>Back to Admin Dashboard</span>
          </Link>

          {/* Department Branding Card */}
          <div className="flex items-center gap-3 p-2.5 rounded-xl bg-slate-50 border border-slate-200/80">
            <div className="w-10 h-10 rounded-lg bg-green-100 text-green-800 border border-green-300 flex items-center justify-center font-black text-xs tracking-wider shrink-0 shadow-xs">
              {department.code || department.name.slice(0, 3).toUpperCase()}
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="text-sm font-bold text-slate-900 truncate" title={department.name}>
                {department.name}
              </h2>
              <div className="flex items-center gap-1.5 mt-0.5">
                <span className="text-[10px] font-mono font-bold text-slate-600 bg-white px-1.5 py-0.5 rounded border border-slate-200">
                  {department.code || 'NO-CODE'}
                </span>
                <span className="text-[10px] text-slate-400">Department</span>
              </div>
            </div>
          </div>
        </div>

        {/* Navigation Content Area (Scrollable) */}
        <div className="flex-1 overflow-y-auto p-3 space-y-4">
          {/* Section 1: Overview Item */}
          <div className="space-y-1">
            <button
              type="button"
              onClick={handleOverviewClick}
              className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                isOverviewActive
                  ? 'bg-green-100 text-green-800 border border-green-300 shadow-xs'
                  : 'text-slate-700 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <LayoutDashboard className={`w-4 h-4 ${isOverviewActive ? 'text-green-700' : 'text-slate-400'}`} />
                <span>Overview</span>
              </div>
              <ChevronRight
                className={`w-3.5 h-3.5 transition-transform ${
                  isOverviewActive ? 'text-green-700 translate-x-0.5' : 'text-slate-300 opacity-0 group-hover:opacity-100'
                }`}
              />
            </button>

            <button
              type="button"
              onClick={handleFacultyClick}
              className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                isFacultyActive
                  ? 'bg-green-100 text-green-800 border border-green-300 shadow-xs'
                  : 'text-slate-700 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <GraduationCap className={`w-4 h-4 ${isFacultyActive ? 'text-green-700' : 'text-slate-400'}`} />
                <span>Faculty</span>
              </div>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                  isFacultyActive ? 'bg-green-200 text-green-900' : 'bg-slate-100 text-slate-600 border border-slate-200'
                }`}
              >
                {facultyCount}
              </span>
            </button>
          </div>

          {/* Section 2: Academic Years Management */}
          <div className="space-y-2">
            <div className="flex items-center justify-between px-2 pt-2">
              <div className="flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-slate-400" />
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Academic Years
                </span>
                <span className="px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 text-slate-600 border border-slate-200">
                  {years.length}
                </span>
              </div>
              <button
                type="button"
                onClick={onOpenAddYear}
                className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 hover:text-emerald-800 hover:bg-emerald-50 px-2 py-0.5 rounded-md transition-colors cursor-pointer"
                title="Add new academic year"
              >
                <Plus className="w-3 h-3" />
                <span>Add</span>
              </button>
            </div>

            {/* List of Configured Years */}
            {years.length === 0 ? (
              <div className="p-3.5 rounded-xl border border-dashed border-slate-200 bg-slate-50/50 text-center space-y-2">
                <p className="text-[11px] text-slate-500 leading-relaxed">
                  No academic years configured yet.
                </p>
                <button
                  type="button"
                  onClick={onOpenAddYear}
                  className="w-full inline-flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded-lg text-xs font-semibold bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 hover:border-slate-300 transition-colors shadow-2xs cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Add Year Manually</span>
                </button>
              </div>
            ) : (
              <div className="space-y-1">
                {years.map((year) => {
                  const isYearActive = selectedYearId === year.id
                  return (
                    <div
                      key={year.id}
                      onClick={() => handleYearClick(year.id)}
                      className={`group relative flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                        isYearActive
                          ? 'bg-emerald-50 text-emerald-950 border border-emerald-200 font-bold'
                          : 'text-slate-700 hover:text-slate-900 hover:bg-slate-100 border border-transparent'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0 pr-1">
                        <GraduationCap
                          className={`w-4 h-4 shrink-0 ${
                            isYearActive ? 'text-emerald-700' : 'text-slate-400 group-hover:text-slate-600'
                          }`}
                        />
                        <span className="truncate">{year.name}</span>
                      </div>

                      {/* Action buttons (Rename & Delete) */}
                      <div
                        className="flex items-center gap-0.5 shrink-0 opacity-80 group-hover:opacity-100"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => onOpenRenameYear(year)}
                          className="p-1 text-slate-400 hover:text-emerald-700 hover:bg-emerald-100/60 rounded transition-colors cursor-pointer"
                          title={`Rename ${year.name}`}
                          aria-label={`Rename ${year.name}`}
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenDeleteYear(year)}
                          className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-100/60 rounded transition-colors cursor-pointer"
                          title={`Remove ${year.name}`}
                          aria-label={`Remove ${year.name}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}

            {/* Quick Add Example Years Chips (Only show if any example year is not yet added) */}
            {availableExampleYears.length > 0 && (
              <div className="pt-2">
                <div className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-slate-400 px-2 mb-1.5">
                  <Sparkles className="w-3 h-3 text-amber-500" />
                  <span>Quick Add Examples</span>
                </div>
                <div className="flex flex-wrap gap-1 px-1">
                  {availableExampleYears.map((example) => (
                    <button
                      key={example}
                      type="button"
                      onClick={() => onQuickAddExampleYear(example)}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 hover:text-emerald-800 bg-slate-50 hover:bg-emerald-50 border border-slate-200 hover:border-emerald-300 rounded-lg px-2 py-1 transition-all cursor-pointer"
                      title={`Click to add "${example}" for this department`}
                    >
                      <Plus className="w-2.5 h-2.5 text-emerald-600" />
                      <span>{example}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Bottom Sidebar Footer */}
        <div className="shrink-0 p-3.5 border-t border-slate-100 bg-slate-50/50">
          <button
            type="button"
            onClick={onOpenAddYear}
            className="w-full flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl text-xs font-bold text-slate-800 bg-white border border-slate-200 hover:border-emerald-500 hover:text-emerald-700 hover:bg-emerald-50/30 transition-all shadow-2xs cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5 text-emerald-600" />
            <span>+ Add Academic Year</span>
          </button>
        </div>
      </aside>
    </>
  )
}
