import React, { useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import { authService } from '../services/authService'
import { supabase } from '../services/supabase'
import { Lock, ShieldCheck, AlertCircle, Loader2, CheckCircle2, ArrowRight } from 'lucide-react'
import mrLogo from '../assets/MRlogo.png'

export const ChangePasswordPage: React.FC = () => {
  const navigate = useNavigate()
  const { user, profile, refreshProfile } = useAuth()

  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [isSuccess, setIsSuccess] = useState(false)

  const isForced = profile?.must_change_password === true

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMessage(null)

    if (!isForced && !currentPassword) {
      setErrorMessage('Please enter your current password.')
      return
    }

    if (!newPassword || !confirmPassword) {
      setErrorMessage('Please fill in both password fields.')
      return
    }

    if (newPassword.length < 6) {
      setErrorMessage('Password must be at least 6 characters long.')
      return
    }

    if (newPassword !== confirmPassword) {
      setErrorMessage('Passwords do not match.')
      return
    }

    try {
      setIsLoading(true)

      // 1. Update password using Supabase Auth (verify current password for voluntary changes)
      await authService.updatePassword(newPassword, isForced ? undefined : currentPassword)

      // 2. Resolve active user ID directly from context or active auth session
      const activeUserId = user?.id || (await authService.getUserProfile(user?.id || ''))?.id
      if (activeUserId) {
        // Clear must_change_password flag in cr_profiles
        await authService.clearMustChangePassword(activeUserId)
      }

      // 3. Keep Auth user_metadata in sync
      try {
        await supabase.auth.updateUser({
          data: { must_change_password: false }
        })
      } catch (metaErr) {
        console.warn('Could not update auth metadata flag:', metaErr)
      }

      // 4. Refresh in-memory profile state
      await refreshProfile()

      setIsSuccess(true)
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to update password.'
      setErrorMessage(msg)
    } finally {
      setIsLoading(false)
    }
  }

  const handleProceed = () => {
    navigate('/cr-dashboard', { replace: true })
  }

  if (isSuccess) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white rounded-3xl border border-slate-200 shadow-sm p-8 text-center space-y-4">
          <div className="w-14 h-14 bg-emerald-50 text-emerald-600 rounded-2xl flex items-center justify-center mx-auto shadow-sm">
            <CheckCircle2 className="w-8 h-8" />
          </div>
          <h2 className="text-xl font-bold text-slate-900">Password Changed Successfully!</h2>
          <p className="text-sm text-slate-600 leading-relaxed">
            Your new password has been securely updated in Supabase Auth. Your temporary credentials have been retired.
          </p>
          <div className="pt-3">
            <button
              type="button"
              onClick={handleProceed}
              className="inline-flex items-center justify-center gap-2 px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white rounded-xl text-sm font-semibold shadow-sm transition-all cursor-pointer"
            >
              <span>Continue to Dashboard</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center py-12 sm:px-6 lg:px-8 font-sans selection:bg-emerald-500 selection:text-white">
      <div className="sm:mx-auto sm:w-full sm:max-w-md">
        <Link to="/" className="flex items-center justify-center gap-3 group">
          <img
            src={mrLogo}
            alt="Malla Reddy University Logo"
            className="w-14 h-14 object-contain rounded-2xl shadow-md group-hover:scale-105 transition-transform"
          />
          <div>
            <span className="font-extrabold text-xl tracking-tight text-slate-900 block">
              Password Security
            </span>
            <span className="text-xs text-slate-500 block">
              {isForced ? 'First-Login Password Setup' : 'Account Settings'}
            </span>
          </div>
        </Link>
        <h2 className="mt-6 text-center text-2xl font-extrabold text-slate-900">
          {isForced ? 'Set Your Personal Password' : 'Change Your Password'}
        </h2>
        <p className="mt-2 text-center text-xs text-slate-500 max-w-sm mx-auto">
          {isForced
            ? 'Your account was initialized with a temporary password by an administrator. You can set a secure personal password now, or defer for later.'
            : 'Enter and confirm your new password below.'}
        </p>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md px-4">
        <div className="bg-white py-8 px-6 sm:px-10 rounded-3xl border border-slate-200/80 shadow-sm space-y-6">
          {/* Privacy & Security Guarantee Note */}
          <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 flex items-start gap-2.5 text-[11px] text-slate-600 leading-relaxed">
            <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            <span>
              <strong>Zero-Knowledge Privacy:</strong> Passwords are cryptographically managed by Supabase Auth. Administrators cannot retrieve or inspect your personal password.
            </span>
          </div>

          {errorMessage && (
            <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 flex items-start gap-3 text-xs leading-relaxed">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMessage}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {!isForced && (
              <div>
                <label
                  htmlFor="currentPassword"
                  className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1"
                >
                  Current Password
                </label>
                <div className="relative rounded-xl shadow-sm">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                    <Lock className="w-4 h-4" />
                  </div>
                  <input
                    id="currentPassword"
                    type="password"
                    required
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="Enter current password"
                    className="block w-full pl-10 pr-3.5 py-2.5 bg-slate-50/50 border border-slate-200 rounded-xl text-sm placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent transition-all"
                  />
                </div>
              </div>
            )}

            <div>
              <label
                htmlFor="newPassword"
                className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1"
              >
                New Password
              </label>
              <div className="relative rounded-xl shadow-sm">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                  <Lock className="w-4 h-4" />
                </div>
                <input
                  id="newPassword"
                  type="password"
                  required
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Minimum 6 characters"
                  className="block w-full pl-10 pr-3.5 py-2.5 bg-slate-50/50 border border-slate-200 rounded-xl text-sm placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent transition-all"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="confirmPassword"
                className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1"
              >
                Confirm New Password
              </label>
              <div className="relative rounded-xl shadow-sm">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                  <Lock className="w-4 h-4" />
                </div>
                <input
                  id="confirmPassword"
                  type="password"
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter new password"
                  className="block w-full pl-10 pr-3.5 py-2.5 bg-slate-50/50 border border-slate-200 rounded-xl text-sm placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent transition-all"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="w-full flex justify-center items-center gap-2 py-3 px-4 border border-transparent rounded-xl shadow-sm text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-emerald-500 transition-all cursor-pointer disabled:opacity-50 mt-2"
            >
              {isLoading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Updating Password...</span>
                </>
              ) : (
                <>
                  <span>Save New Password</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>

          {!isForced && (
            <div className="pt-3 border-t border-slate-100 text-center">
              <Link
                to="/cr-dashboard"
                className="text-xs font-medium text-slate-500 hover:text-slate-800 transition-colors"
              >
                Return to Dashboard
              </Link>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
