import React from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { LogOut, User, Menu } from 'lucide-react'
import mrLogo from '../assets/MRlogo.png'
import { useAuth } from '../contexts/AuthContext'
import { NotificationBell } from './NotificationBell'
import type { AppNotification } from '../types/notifications'

interface HeaderProps {
  onToggleMobileSidebar?: () => void
  onOpenProfile?: () => void
  notifications?: AppNotification[]
  unreadCount?: number
  isLoadingNotifications?: boolean
  onMarkNotificationRead?: (id: string) => void | Promise<void>
  onMarkAllNotificationsRead?: () => void | Promise<void>
  onSelectNotification?: (notification: AppNotification) => void
  onRefreshNotifications?: () => void
}

export const Header: React.FC<HeaderProps> = ({
  onToggleMobileSidebar,
  onOpenProfile,
  notifications,
  unreadCount = 0,
  isLoadingNotifications = false,
  onMarkNotificationRead,
  onMarkAllNotificationsRead,
  onSelectNotification,
  onRefreshNotifications,
}) => {
  const navigate = useNavigate()
  const { user, profile, signOut } = useAuth()

  const handleSignOut = async () => {
    await signOut()
    navigate('/', { replace: true })
  }

  const roleLabel = (profile?.role || 'CR').toUpperCase()
  const rawName = profile?.name?.trim() || ''
  const rawClass = profile?.class_name?.trim() || ''
  const baseLabel = rawName || rawClass || user?.email?.split('@')[0] || ''
  const displayIdentity = baseLabel
    ? baseLabel.toUpperCase().endsWith(roleLabel)
      ? baseLabel
      : rawClass && !baseLabel.toUpperCase().includes(rawClass.toUpperCase())
        ? `${rawClass} ${roleLabel}`
        : `${baseLabel} ${roleLabel}`
    : roleLabel

  return (
    <header className="border-b border-slate-200 bg-white/95 backdrop-blur-md sticky top-0 z-30 shrink-0 shadow-xs">
      <div className="w-full px-2.5 sm:px-6 lg:px-8 h-14 sm:h-16 flex items-center justify-between gap-2">
        {/* Brand & Mobile Hamburger */}
        <div className="flex items-center gap-1 sm:gap-3 min-w-0 shrink-0">
          {onToggleMobileSidebar && (
            <button
              type="button"
              onClick={onToggleMobileSidebar}
              className="md:hidden p-1.5 sm:p-2 -ml-0.5 sm:-ml-1 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer shrink-0"
              aria-label="Toggle navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>
          )}

          <Link
            to="/"
            className="flex items-center gap-1.5 sm:gap-3 hover:opacity-90 transition-opacity min-w-0"
            title="Return to Landing Page"
          >
            <img
              src={mrLogo}
              alt="Malla Reddy University Logo"
              className="w-7 h-7 sm:w-10 sm:h-10 object-contain rounded-lg sm:rounded-xl shadow-xs shrink-0"
            />
            <div className="min-w-0">
              <h1 className="text-xs sm:text-base font-bold text-slate-900 tracking-tight whitespace-nowrap">
                MRDU.EDU
              </h1>
              <p className="text-[11px] text-slate-500 hidden sm:block">
                Class Representative Management Dashboard
              </p>
            </div>
          </Link>
        </div>

        {/* Right Navigation Controls */}
        <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0 shrink">

          {user && (
            <>
              {notifications && onMarkNotificationRead && onMarkAllNotificationsRead && onSelectNotification && (
                <NotificationBell
                  notifications={notifications}
                  unreadCount={unreadCount}
                  isLoading={isLoadingNotifications}
                  onMarkAsRead={onMarkNotificationRead}
                  onMarkAllRead={onMarkAllNotificationsRead}
                  onSelectNotification={onSelectNotification}
                  onRefresh={onRefreshNotifications}
                  emptySubtitle="Pending submission alerts and completion updates from the last 3 days will appear here."
                />
              )}

              {/* Non-editable User Profile Status Element */}
              <button
                type="button"
                onClick={onOpenProfile}
                className="flex items-center gap-1.5 sm:gap-2 text-[11px] sm:text-xs text-slate-700 bg-slate-50 hover:bg-slate-100 active:bg-slate-200/80 px-2 sm:px-3 py-1 sm:py-1.5 rounded-xl border border-slate-200 hover:border-slate-300 transition-all cursor-pointer shadow-2xs group min-w-0 max-w-full"
                title="Click to view account status & details"
              >
                <div className="w-5 h-5 sm:w-6 sm:h-6 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center font-bold text-xs group-hover:scale-105 transition-transform shrink-0">
                  <User className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                </div>
                <span className="font-bold text-slate-800 group-hover:text-emerald-700 transition-colors whitespace-nowrap truncate max-w-[84px] min-[375px]:max-w-[128px] sm:max-w-none">
                  {displayIdentity}
                </span>
              </button>

              {/* Sign Out Button */}
              <button
                type="button"
                onClick={handleSignOut}
                className="inline-flex items-center gap-1.5 px-2 sm:px-3 py-1.5 text-xs font-semibold rounded-xl text-rose-600 hover:bg-rose-50 border border-rose-200 transition-colors cursor-pointer shrink-0"
                title="Sign Out"
                aria-label="Sign Out"
              >
                <LogOut className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline">Sign Out</span>
              </button>
            </>
          )}

          {!user && (
            <Link
              to="/sign-in"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white transition-colors"
            >
              Sign In
            </Link>
          )}
        </div>
      </div>
    </header>
  )
}
