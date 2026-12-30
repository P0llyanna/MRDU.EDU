import React from 'react'
import { Search, LogOut, User } from 'lucide-react'
import mrLogo from '../../assets/MRlogo.png'
import type { StudentInfo } from '../../types/student'
import type { AppNotification } from '../../types/notifications'
import { NotificationBell } from '../NotificationBell'

interface StudentHeaderProps {
  student: StudentInfo
  searchQuery: string
  onSearchChange: (query: string) => void
  onSignOut: () => void
  notifications: AppNotification[]
  unreadCount: number
  isLoadingNotifications?: boolean
  onMarkNotificationRead: (id: string) => void | Promise<void>
  onMarkAllNotificationsRead: () => void | Promise<void>
  onSelectNotification: (notification: AppNotification) => void
  onRefreshNotifications?: () => void
}

export const StudentHeader: React.FC<StudentHeaderProps> = ({
  student,
  searchQuery,
  onSearchChange,
  onSignOut,
  notifications,
  unreadCount,
  isLoadingNotifications = false,
  onMarkNotificationRead,
  onMarkAllNotificationsRead,
  onSelectNotification,
  onRefreshNotifications,
}) => {
  return (
    <header
      className="bg-white border-b border-slate-200 sticky top-0 z-40 px-3 sm:px-6 py-2 sm:py-2.5 flex items-center justify-between gap-2 sm:gap-4 shadow-xs select-none"
      data-purpose="application-header"
    >
      {/* Brand / Title Section */}
      <div className="flex items-center gap-2.5 sm:gap-3.5 min-w-0">
        <img
          src={mrLogo}
          alt="Malla Reddy University Logo"
          className="w-8 h-8 sm:w-10 sm:h-10 object-contain rounded-lg sm:rounded-xl shadow-xs shrink-0"
        />
        <div className="min-w-0">
          <h1 className="text-[13px] sm:text-base font-bold text-slate-900 leading-tight truncate whitespace-nowrap">
            Student Academic Portal
          </h1>
          <p className="hidden sm:block text-xs text-slate-500 font-medium truncate">
            {student.departmentName} Department • Assignment &amp; Submission Manager
          </p>
        </div>
      </div>

      {/* Right Header Elements: Search, Profile & Controls */}
      <div className="flex items-center gap-1.5 sm:gap-2 lg:gap-3 shrink-0">
        {/* Search Input in Header (Quick Find) */}
        <div className="relative hidden md:block md:w-44 lg:w-64">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search tasks, subjects..."
            className="w-full pl-9 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-700 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 transition-colors"
          />
        </div>

        {/* Notification Bell positioned immediately beside the search bar */}
        <NotificationBell
          notifications={notifications}
          unreadCount={unreadCount}
          isLoading={isLoadingNotifications}
          onMarkAsRead={onMarkNotificationRead}
          onMarkAllRead={onMarkAllNotificationsRead}
          onSelectNotification={onSelectNotification}
          onRefresh={onRefreshNotifications}
          emptySubtitle="New task alerts and due-date reminders from the last 3 days will appear here."
        />

        {/* Student Profile Pill - Displays Name (when assigned), Roll Number, and Class/Section from Database */}
        <div
          className="hidden md:flex items-center space-x-2.5 bg-slate-50 hover:bg-slate-100/80 px-2.5 lg:px-3.5 py-1.5 rounded-full border border-slate-200 transition-colors cursor-default"
          title={
            student.name?.trim()
              ? `${student.name.trim()} • ${student.rollNumber} • ${student.sectionName}`
              : `${student.rollNumber} • ${student.sectionName}`
          }
        >
          <div className="w-7 h-7 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center border border-emerald-200 shrink-0">
            <User className="w-4 h-4" />
          </div>
          <div className="text-left leading-tight">
            {student.name?.trim() ? (
              <>
                <div className="text-xs font-bold text-slate-900 truncate max-w-[150px]">
                  {student.name.trim()}
                </div>
                <div className="text-[11px] font-semibold text-slate-500 font-mono">
                  {student.rollNumber} • {student.sectionName}
                </div>
              </>
            ) : (
              <>
                <div className="text-xs font-bold text-slate-900 font-mono">
                  {student.rollNumber}
                </div>
                <div className="text-[11px] font-semibold text-slate-500">
                  {student.sectionName}
                </div>
              </>
            )}
          </div>
        </div>

        {/* Sign Out Button */}
        <button
          type="button"
          onClick={onSignOut}
          aria-label="Sign Out"
          className="inline-flex items-center justify-center px-2 sm:px-3 py-1.5 border border-red-200 text-xs font-semibold rounded-lg text-red-600 bg-red-50/50 hover:bg-red-100 hover:text-red-700 transition-colors cursor-pointer shrink-0 whitespace-nowrap"
          title="Sign Out"
        >
          <LogOut className="w-3.5 h-3.5 sm:mr-1.5 shrink-0" />
          <span className="hidden sm:inline">Sign Out</span>
        </button>
      </div>
    </header>
  )
}
