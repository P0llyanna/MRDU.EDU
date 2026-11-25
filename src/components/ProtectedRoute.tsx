import React from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import { Loader2, ShieldAlert } from 'lucide-react'
import type { UserRole } from '../types/auth'

interface ProtectedRouteProps {
  children: React.ReactNode
  allowedRoles?: UserRole[]
  requirePasswordChangeCheck?: boolean
}

export const ProtectedRoute: React.FC<ProtectedRouteProps> = ({
  children,
  allowedRoles,
  requirePasswordChangeCheck = true,
}) => {
  const { user, profile, role, isLoading, isAdminDev } = useAuth()
  const location = useLocation()

  if (isLoading || (user && !profile && !isAdminDev)) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-4">
        <Loader2 className="w-10 h-10 text-emerald-600 animate-spin mb-3" />
        <p className="text-slate-600 font-medium text-sm">Verifying session...</p>
      </div>
    )
  }

  // 1. Dedicated CR Route Guard
  if (allowedRoles && allowedRoles.includes('cr') && !allowedRoles.includes('admin') && !allowedRoles.includes('faculty')) {
    // If logged in as admin, redirect to admin portal
    if (isAdminDev || role === 'admin') {
      return <Navigate to="/admin" replace />
    }
    if (role === 'faculty') {
      return <Navigate to="/faculty-dashboard" replace />
    }

    // Unauthenticated user attempting to access CR route -> send to /sign-in
    if (!user || role !== 'cr') {
      return <Navigate to="/sign-in?role=cr" state={{ from: location }} replace />
    }

    // Enforce mandatory first-login / admin-reset password change
    if (requirePasswordChangeCheck && profile?.must_change_password === true) {
      return <Navigate to="/change-password" replace />
    }

    return <>{children}</>
  }

  // 2. Dedicated Faculty Route Guard
  if (allowedRoles && allowedRoles.includes('faculty') && !allowedRoles.includes('admin') && !allowedRoles.includes('cr')) {
    if (isAdminDev || role === 'admin') {
      return <Navigate to="/admin" replace />
    }
    if (role === 'cr') {
      return <Navigate to="/cr-dashboard" replace />
    }

    if (role !== 'faculty') {
      return <Navigate to="/sign-in?role=faculty" state={{ from: location }} replace />
    }

    return <>{children}</>
  }

  // 3. Dedicated Admin Route Guard
  if (allowedRoles && allowedRoles.includes('admin') && !allowedRoles.includes('cr') && !allowedRoles.includes('faculty')) {
    // If authenticated as CR, display access restricted and do not send to admin login
    if (user && role === 'cr') {
      return (
        <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
          <div className="max-w-md w-full bg-white rounded-3xl border border-slate-200 shadow-sm p-8 text-center space-y-4">
            <div className="w-14 h-14 bg-rose-50 text-rose-600 rounded-2xl flex items-center justify-center mx-auto shadow-sm">
              <ShieldAlert className="w-8 h-8" />
            </div>
            <h2 className="text-xl font-bold text-slate-900">Access Restricted</h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              You are currently signed in as a Class Representative (<strong className="text-slate-800">@{profile?.username || 'user'}</strong>). The Administrator Portal is restricted to institution administrators.
            </p>
            <div className="pt-3">
              <a
                href={profile?.must_change_password ? '/change-password' : '/cr-dashboard'}
                className="inline-flex items-center justify-center px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-semibold shadow-sm transition-all"
              >
                Go to CR Dashboard
              </a>
            </div>
          </div>
        </div>
      )
    }

    if (role === 'faculty') {
      return (
        <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
          <div className="max-w-md w-full bg-white rounded-3xl border border-slate-200 shadow-sm p-8 text-center space-y-4">
            <div className="w-14 h-14 bg-rose-50 text-rose-600 rounded-2xl flex items-center justify-center mx-auto shadow-sm">
              <ShieldAlert className="w-8 h-8" />
            </div>
            <h2 className="text-xl font-bold text-slate-900">Access Restricted</h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              You are currently signed in as a Faculty member (<strong className="text-slate-800">@{profile?.username || 'faculty'}</strong>). The Administrator Portal is restricted to institution administrators.
            </p>
            <div className="pt-3">
              <a
                href="/faculty-dashboard"
                className="inline-flex items-center justify-center px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-semibold shadow-sm transition-all"
              >
                Go to Faculty Dashboard
              </a>
            </div>
          </div>
        </div>
      )
    }

    if (!isAdminDev && role !== 'admin') {
      return <Navigate to="/admin" state={{ from: location }} replace />
    }

    return <>{children}</>
  }

  // 4. Fallback / Multi-role routes
  if (!user && !isAdminDev && role !== 'faculty') {
    return <Navigate to="/sign-in" state={{ from: location }} replace />
  }

  if (allowedRoles && role && !allowedRoles.includes(role)) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white rounded-2xl border border-slate-200 shadow-sm p-6 text-center space-y-4">
          <div className="w-12 h-12 bg-rose-50 text-rose-600 rounded-xl flex items-center justify-center mx-auto">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <h2 className="text-lg font-bold text-slate-900">Access Restricted</h2>
          <p className="text-sm text-slate-600">
            Your account ({profile?.username || 'user'}) is registered as a <span className="font-semibold uppercase">{role}</span> and does not have permission to view this page.
          </p>
          <div className="pt-2">
            <a
              href={role === 'admin' ? '/admin' : '/cr-dashboard'}
              className="inline-flex items-center justify-center px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-semibold shadow-sm transition-all"
            >
              Go to Your Dashboard
            </a>
          </div>
        </div>
      </div>
    )
  }

  return <>{children}</>
}
