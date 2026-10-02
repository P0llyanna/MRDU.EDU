import React from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { GraduationCap, LogOut, User, Menu } from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'

interface HeaderProps {
  onToggleMobileSidebar?: () => void
  onOpenProfile?: () => void
  isRealtimeConnected?: boolean
}

export const Header: React.FC<HeaderProps> = ({
  onToggleMobileSidebar,
  onOpenProfile,
  isRealtimeConnected,
}) => {
  const navigate = useNavigate()
  const { user, profile, signOut } = useAuth()

  const handleSignOut = async () => {
    await signOut()
    navigate('/', { replace: true })
  }

  return (
    <header className="border-b border-slate-200 bg-white/90 backdrop-blur-md sticky top-0 z-20 shrink-0">
      <div className="w-full px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
        {/* Brand & Mobile Hamburger */}
        <div className="flex items-center gap-2 sm:gap-3">
          {onToggleMobileSidebar && (
            <button
              type="button"
              onClick={onToggleMobileSidebar}
              className="md:hidden p-2 -ml-1 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer"
              aria-label="Toggle navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>
          )}

          <Link
            to="/"
            className="flex items-center gap-2.5 sm:gap-3 hover:opacity-90 transition-opacity"
            title="Return to Landing Page"
          >
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shadow-md shadow-emerald-600/20">
              <GraduationCap className="w-5 h-5 sm:w-6 sm:h-6" />
            </div>
            <div>
              <h1 className="text-sm sm:text-base font-bold text-slate-900 tracking-tight">
                CR Task Tracker
              </h1>
              <p className="text-[11px] text-slate-500 hidden sm:block">
                Class Representative Management Dashboard
              </p>
            </div>
          </Link>
        </div>

        {/* Right Navigation Controls */}
        <div className="flex items-center gap-2.5">
          {isRealtimeConnected !== undefined && (
            <div
              className={`hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border ${
                isRealtimeConnected
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-amber-50 text-amber-700 border-amber-200'
              }`}
              title={
                isRealtimeConnected
                  ? 'Realtime sync active: Changes are broadcast instantly across all connected sessions'
                  : 'Reconnecting to Realtime...'
              }
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  isRealtimeConnected
                    ? 'bg-emerald-500 animate-pulse'
                    : 'bg-amber-500 animate-ping'
                }`}
              />
              <span>{isRealtimeConnected ? 'Live Sync' : 'Reconnecting...'}</span>
            </div>
          )}

          {user && (
            <>
              {/* Non-editable User Profile Status Element */}
              <button
                type="button"
                onClick={onOpenProfile}
                className="flex items-center gap-2 text-xs text-slate-700 bg-slate-50 hover:bg-slate-100 active:bg-slate-200/80 px-3 py-1.5 rounded-xl border border-slate-200 hover:border-slate-300 transition-all cursor-pointer shadow-2xs group"
                title="Click to view account status & details"
              >
                <div className="w-6 h-6 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center font-bold text-xs group-hover:scale-105 transition-transform">
                  <User className="w-3.5 h-3.5" />
                </div>
                <span className="font-bold text-slate-800 group-hover:text-emerald-700 transition-colors">
                  {profile?.name || user.email?.split('@')[0]}
                </span>
                <span className="text-[10px] uppercase font-bold text-emerald-700 bg-emerald-100/80 px-1.5 py-0.5 rounded">
                  {profile?.role || 'CR'}
                </span>
              </button>

              {/* Sign Out Button */}
              <button
                type="button"
                onClick={handleSignOut}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl text-rose-600 hover:bg-rose-50 border border-rose-200 transition-colors cursor-pointer"
                title="Sign Out"
              >
                <LogOut className="w-3.5 h-3.5" />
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
