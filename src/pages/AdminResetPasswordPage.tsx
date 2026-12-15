import React, { useState, useEffect } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import { authService } from '../services/authService'
import { supabase } from '../services/supabase'
import mrLogo from '../assets/MRlogo.png'
import {
  Lock,
  Eye,
  EyeOff,
  AlertCircle,
  CheckCircle2,
  Loader2,
  ShieldCheck,
  ArrowLeft,
} from 'lucide-react'

type RecoveryStatus = 'verifying' | 'valid' | 'invalid' | 'success'

function parseUrlAuthError(): string | null {
  if (typeof window === 'undefined') return null
  const searchParams = new URLSearchParams(window.location.search)
  const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''))

  const errorCode = searchParams.get('error_code') || hashParams.get('error_code')
  const error = searchParams.get('error') || hashParams.get('error')
  const errorDesc =
    searchParams.get('error_description') || hashParams.get('error_description')

  if (!error && !errorCode && !errorDesc) {
    return null
  }

  if (errorCode === 'otp_expired' || errorDesc?.toLowerCase().includes('expired')) {
    return 'This password reset link has expired or has already been used. Please request a new recovery link.'
  }

  return 'This password reset link is invalid or has expired. Please request a new recovery link.'
}

export const AdminResetPasswordPage: React.FC = () => {
  const navigate = useNavigate()
  const { isLoading: authLoading, isPasswordRecovery, recoveryUserId, user, signOut } = useAuth()

  const [initialUrlError] = useState<string | null>(() => parseUrlAuthError())
  const [status, setStatus] = useState<RecoveryStatus>(() =>
    initialUrlError ? 'invalid' : 'verifying'
  )
  const [statusError, setStatusError] = useState<string | null>(() => initialUrlError)
  const [signOutWarning, setSignOutWarning] = useState<string | null>(null)

  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showNewPassword, setShowNewPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)

  const [formError, setFormError] = useState<string | null>(null)
  const [isUpdating, setIsUpdating] = useState(false)

  useEffect(() => {
    if (initialUrlError) return
    let isMounted = true

    const verifyRecovery = async () => {
      const hasRecoveryParams =
        typeof window !== 'undefined' &&
        (window.location.hash.includes('type=recovery') ||
          window.location.hash.includes('access_token=') ||
          window.location.search.includes('code=') ||
          window.location.search.includes('type=recovery'))

      if (authLoading && hasRecoveryParams) {
        return
      }

      const isAdmin = await authService.verifyAdminSession()
      if (!isMounted) return

      const hasVerifiedRecoverySession =
        isPasswordRecovery && Boolean(recoveryUserId) && (!user || user.id === recoveryUserId)

      if (isAdmin && hasVerifiedRecoverySession) {
        setStatusError(null)
        setStatus('valid')
        return
      }

      if (!authLoading) {
        setStatusError(
          'Your password recovery session is invalid, expired, or has already been used. Please request a new reset link.'
        )
        setStatus('invalid')
      }
    }

    verifyRecovery()

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (event, session) => {
      if (!isMounted) return
      if (event === 'PASSWORD_RECOVERY' && session?.user) {
        const isAdmin = await authService.verifyAdminSession()
        if (!isMounted) return
        if (isAdmin) {
          setStatusError(null)
          setStatus('valid')
        } else {
          setStatusError('This recovery link is not authorized for administrator access.')
          setStatus('invalid')
        }
      }
    })

    return () => {
      isMounted = false
      subscription.unsubscribe()
    }
  }, [authLoading, isPasswordRecovery, recoveryUserId, user, initialUrlError])

  useEffect(() => {
    if (status !== 'success' || signOutWarning) return
    const timer = window.setTimeout(() => {
      navigate('/admin', { replace: true })
    }, 2500)
    return () => window.clearTimeout(timer)
  }, [status, signOutWarning, navigate])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setFormError(null)

    if (!newPassword || !confirmPassword) {
      setFormError('Please fill in both password fields.')
      return
    }

    if (newPassword.length < 8) {
      setFormError('Password must be at least 8 characters long.')
      return
    }

    if (newPassword !== confirmPassword) {
      setFormError('Passwords do not match.')
      return
    }

    setIsUpdating(true)
    try {
      const result = await authService.completeAdminPasswordReset(newPassword, recoveryUserId)
      if (!result.signedOut) {
        setSignOutWarning(
          'Your administrator password has been updated, but the temporary recovery session could not be signed out automatically. Please sign out manually or close this browser tab before signing in again.'
        )
      }
      setStatus('success')
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Failed to update password. Please request a new reset link.'
      setFormError(msg)
    } finally {
      setIsUpdating(false)
    }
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
              MRDU.EDU Admin
            </span>
            <span className="text-xs text-slate-500 block">Restricted Administrator Portal</span>
          </div>
        </Link>
        <h2 className="mt-6 text-center text-2xl font-extrabold text-slate-900">
          Reset Your Password
        </h2>
        <p className="mt-2 text-center text-xs text-slate-500">
          Create a new password for your administrator account.
        </p>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md px-4">
        <div className="bg-white py-8 px-6 sm:px-10 rounded-3xl border border-slate-200/80 shadow-sm space-y-6">
          {status === 'verifying' && (
            <div className="py-8 flex flex-col items-center justify-center text-center space-y-3">
              <Loader2 className="w-8 h-8 text-emerald-600 animate-spin" />
              <p className="text-sm font-semibold text-slate-800">
                Verifying recovery session...
              </p>
              <p className="text-xs text-slate-500">
                Please wait while we validate your password reset link.
              </p>
            </div>
          )}

          {status === 'invalid' && (
            <div className="space-y-5 text-center">
              <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
                <AlertCircle className="w-6 h-6" />
              </div>
              <div className="space-y-1.5">
                <h3 className="text-base font-bold text-slate-900">
                  Invalid or Expired Recovery Link
                </h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  {statusError ||
                    'This password reset link is invalid, expired, or has already been used.'}
                </p>
              </div>
              <Link
                to="/admin"
                className="w-full inline-flex justify-center items-center gap-2 py-3 px-4 rounded-xl text-sm font-semibold text-green-800 bg-green-100 hover:bg-green-200 active:bg-green-300 border border-green-300 shadow-sm transition-all"
              >
                <ArrowLeft className="w-4 h-4 text-green-700" />
                <span>Return to Admin Login</span>
              </Link>
            </div>
          )}

          {status === 'success' && (
            <div className="space-y-5 text-center">
              <div
                className={`w-12 h-12 rounded-2xl flex items-center justify-center mx-auto ${
                  signOutWarning
                    ? 'bg-amber-50 text-amber-600'
                    : 'bg-emerald-50 text-emerald-600'
                }`}
              >
                {signOutWarning ? (
                  <AlertCircle className="w-6 h-6" />
                ) : (
                  <CheckCircle2 className="w-6 h-6" />
                )}
              </div>
              <div className="space-y-1.5">
                <h3 className="text-base font-bold text-slate-900">
                  {signOutWarning
                    ? 'Password Updated — Manual Cleanup Needed'
                    : 'Password Updated Successfully'}
                </h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  {signOutWarning ||
                    'Your administrator password has been updated. Redirecting you to the Admin Login page...'}
                </p>
              </div>
              {signOutWarning ? (
                <button
                  type="button"
                  onClick={async () => {
                    await signOut()
                    navigate('/admin', { replace: true })
                  }}
                  className="w-full inline-flex justify-center items-center gap-2 py-3 px-4 rounded-xl text-sm font-semibold text-green-800 bg-green-100 hover:bg-green-200 active:bg-green-300 border border-green-300 shadow-sm transition-all cursor-pointer"
                >
                  <span>Sign Out &amp; Go to Admin Login</span>
                </button>
              ) : (
                <Link
                  to="/admin"
                  className="w-full inline-flex justify-center items-center gap-2 py-3 px-4 rounded-xl text-sm font-semibold text-green-800 bg-green-100 hover:bg-green-200 active:bg-green-300 border border-green-300 shadow-sm transition-all"
                >
                  <span>Go to Admin Login</span>
                </Link>
              )}
            </div>
          )}

          {status === 'valid' && (
            <>
              {formError && (
                <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 flex items-start gap-3 text-xs leading-relaxed">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{formError}</span>
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label
                    htmlFor="newAdminPassword"
                    className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1"
                  >
                    New Password
                  </label>
                  <div className="relative rounded-xl shadow-sm">
                    <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                      <Lock className="w-4 h-4" />
                    </div>
                    <input
                      id="newAdminPassword"
                      type={showNewPassword ? 'text' : 'password'}
                      required
                      minLength={8}
                      autoComplete="new-password"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="Minimum 8 characters"
                      className="block w-full pl-10 pr-10 py-2.5 bg-slate-50/50 border border-slate-200 rounded-xl text-sm placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900 focus:border-transparent transition-all"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewPassword((prev) => !prev)}
                      aria-label={showNewPassword ? 'Hide new password' : 'Show new password'}
                      className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-slate-400 hover:text-slate-600 cursor-pointer"
                    >
                      {showNewPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="confirmAdminPassword"
                    className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1"
                  >
                    Confirm New Password
                  </label>
                  <div className="relative rounded-xl shadow-sm">
                    <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                      <Lock className="w-4 h-4" />
                    </div>
                    <input
                      id="confirmAdminPassword"
                      type={showConfirmPassword ? 'text' : 'password'}
                      required
                      minLength={8}
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter new password"
                      className="block w-full pl-10 pr-10 py-2.5 bg-slate-50/50 border border-slate-200 rounded-xl text-sm placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900 focus:border-transparent transition-all"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword((prev) => !prev)}
                      aria-label={
                        showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'
                      }
                      className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-slate-400 hover:text-slate-600 cursor-pointer"
                    >
                      {showConfirmPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                <div className="text-[11px] text-slate-500 space-y-1 pt-0.5">
                  <p className={newPassword.length >= 8 ? 'text-emerald-700 font-medium' : ''}>
                    • At least 8 characters
                  </p>
                  <p
                    className={
                      confirmPassword.length > 0 && newPassword === confirmPassword
                        ? 'text-emerald-700 font-medium'
                        : ''
                    }
                  >
                    • Both passwords match
                  </p>
                </div>

                <button
                  type="submit"
                  disabled={isUpdating}
                  className="w-full flex justify-center items-center gap-2 py-3 px-4 rounded-xl text-sm font-semibold text-green-800 bg-green-100 hover:bg-green-200 active:bg-green-300 border border-green-300 shadow-sm transition-all cursor-pointer mt-2 disabled:opacity-50"
                >
                  {isUpdating ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin text-emerald-400" />
                      <span>Updating Password...</span>
                    </>
                  ) : (
                    <>
                      <ShieldCheck className="w-4 h-4 text-emerald-400" />
                      <span>Update Password</span>
                    </>
                  )}
                </button>
              </form>

              <div className="pt-3 border-t border-slate-100 text-center">
                <Link
                  to="/admin"
                  className="text-xs font-medium text-slate-500 hover:text-slate-800 transition-colors"
                >
                  ← Back to Admin Login
                </Link>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
