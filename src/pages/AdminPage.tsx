import React, { useState, useEffect, useCallback } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import { authService } from '../services/authService'
import type { CRProfile } from '../types/auth'
import {
  Shield,
  UserPlus,
  Users,
  KeyRound,
  RotateCcw,
  CheckCircle2,
  Clock,
  Search,
  LogOut,
  AlertCircle,
  Loader2,
  X,
  Lock,
  User,
  BookOpen,
  ShieldAlert,
  Edit3,
  Hash,
  Trash2,
} from 'lucide-react'

export const AdminPage: React.FC = () => {
  const { user, profile, role, isAdminDev, adminLogin, adminLogout, signOut, isLoading: authLoading } = useAuth()

  // Login form state (dev/test admin login)
  const [adminUsername, setAdminUsername] = useState('')
  const [adminPassword, setAdminPassword] = useState('')
  const [loginError, setLoginError] = useState<string | null>(null)

  // Admin Dashboard State
  const [crList, setCrList] = useState<CRProfile[]>([])
  const [searchQuery, setSearchQuery] = useState('')
  const [isLoadingList, setIsLoadingList] = useState(false)
  const [listError, setListError] = useState<string | null>(null)

  // Add User Modal State
  const [isAddModalOpen, setIsAddModalOpen] = useState(false)
  const [isSubmittingUser, setIsSubmittingUser] = useState(false)
  const [addError, setAddError] = useState<string | null>(null)
  const [newUserData, setNewUserData] = useState({
    name: '',
    username: '',
    password: '',
    className: '',
    startingRollNo: '1',
    endingRollNo: '60',
    leStartingRollNo: '',
    leEndingRollNo: '',
    role: 'cr' as const,
  })
  const [createdConfirmation, setCreatedConfirmation] = useState<{
    username: string
  } | null>(null)

  // Edit CR Modal State
  const [editTargetUser, setEditTargetUser] = useState<CRProfile | null>(null)
  const [editUserData, setEditUserData] = useState({
    name: '',
    username: '',
    className: '',
    startingRollNo: '1',
    endingRollNo: '60',
    leStartingRollNo: '',
    leEndingRollNo: '',
  })
  const [isSubmittingEdit, setIsSubmittingEdit] = useState(false)
  const [editError, setEditError] = useState<string | null>(null)
  const [editSuccessMsg, setEditSuccessMsg] = useState<string | null>(null)

  // Reset Temporary Password Modal State
  const [resetTargetUser, setResetTargetUser] = useState<CRProfile | null>(null)
  const [newTempPassword, setNewTempPassword] = useState('')
  const [isResettingPassword, setIsResettingPassword] = useState(false)
  const [resetError, setResetError] = useState<string | null>(null)
  const [resetSuccessMsg, setResetSuccessMsg] = useState<string | null>(null)

  // Delete CR Modal State
  const [deleteTargetUser, setDeleteTargetUser] = useState<CRProfile | null>(null)
  const [isDeletingUser, setIsDeletingUser] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const [dashboardAlert, setDashboardAlert] = useState<{ type: 'success' | 'error'; message: string } | null>(null)

  // Load CR users list
  const loadCRUsers = useCallback(async () => {
    try {
      setIsLoadingList(true)
      setListError(null)
      const data = await authService.getCRProfiles()
      setCrList(data)
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to fetch CR accounts.'
      setListError(msg)
    } finally {
      setIsLoadingList(false)
    }
  }, [])

  useEffect(() => {
    if (isAdminDev) {
      loadCRUsers()
    }
  }, [isAdminDev, loadCRUsers])

  // Handle dev admin login
  const handleAdminLogin = (e: React.FormEvent) => {
    e.preventDefault()
    setLoginError(null)
    const success = adminLogin(adminUsername, adminPassword)
    if (!success) {
      setLoginError('Invalid Administrator credentials. Use admin / admin123 for development testing.')
    }
  }

  // Handle Add CR User
  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault()
    setAddError(null)

    if (!newUserData.name.trim()) {
      setAddError('Please enter the full name.')
      return
    }
    if (!newUserData.username.trim()) {
      setAddError('Please enter a username.')
      return
    }
    const start = parseInt(newUserData.startingRollNo, 10)
    const end = parseInt(newUserData.endingRollNo, 10)
    if (isNaN(start) || start <= 0) {
      setAddError('First roll number must be a positive integer.')
      return
    }
    if (isNaN(end) || end <= 0) {
      setAddError('Last roll number must be a positive integer.')
      return
    }
    if (start > end) {
      setAddError('First roll number cannot be greater than last roll number.')
      return
    }
    if (end - start + 1 > 1000) {
      setAddError('Class strength cannot exceed 1000 students.')
      return
    }

    let leStart: number | null = null
    let leEnd: number | null = null
    const hasLeStart = newUserData.leStartingRollNo.trim() !== ''
    const hasLeEnd = newUserData.leEndingRollNo.trim() !== ''

    if (hasLeStart || hasLeEnd) {
      if (!hasLeStart || !hasLeEnd) {
        setAddError('Both LE First and Last roll numbers must be provided if specifying an LE range.')
        return
      }
      leStart = parseInt(newUserData.leStartingRollNo, 10)
      leEnd = parseInt(newUserData.leEndingRollNo, 10)
      if (isNaN(leStart) || leStart <= 0) {
        setAddError('LE First Roll Number must be a positive integer.')
        return
      }
      if (isNaN(leEnd) || leEnd <= 0) {
        setAddError('LE Last Roll Number must be a positive integer.')
        return
      }
      if (leStart > leEnd) {
        setAddError('LE First Roll Number cannot be greater than LE Last Roll Number.')
        return
      }
    }

    if (!newUserData.password || newUserData.password.length < 6) {
      setAddError('Initial temporary password must be at least 6 characters.')
      return
    }

    try {
      setIsSubmittingUser(true)

      // Invoke secure Edge Function (service role key remains strictly server-side)
      await authService.createCRUserViaEdgeFunction({
        name: newUserData.name.trim(),
        username: newUserData.username.trim().toLowerCase(),
        password: newUserData.password,
        class_name: newUserData.className.trim() || undefined,
        starting_roll_no: start,
        ending_roll_no: end,
        le_starting_roll_no: leStart,
        le_ending_roll_no: leEnd,
        role: 'cr',
      })

      const createdUserUsername = newUserData.username.trim().toLowerCase()

      // Reset form and never store password
      setNewUserData({
        name: '',
        username: '',
        password: '',
        className: '',
        startingRollNo: '1',
        endingRollNo: '60',
        leStartingRollNo: '',
        leEndingRollNo: '',
        role: 'cr',
      })

      // Show confirmation dialog without retaining the password
      setCreatedConfirmation({
        username: createdUserUsername,
      })

      // Refresh table
      await loadCRUsers()
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to create CR user.'
      setAddError(msg)
    } finally {
      setIsSubmittingUser(false)
    }
  }

  // Open Edit User modal
  const handleOpenEditUser = (cr: CRProfile) => {
    setEditTargetUser(cr)
    setEditUserData({
      name: cr.name || '',
      username: cr.username || '',
      className: cr.class_name || '',
      startingRollNo: (cr.starting_roll_no ?? 1).toString(),
      endingRollNo: (cr.ending_roll_no ?? 60).toString(),
      leStartingRollNo: cr.le_starting_roll_no != null ? cr.le_starting_roll_no.toString() : '',
      leEndingRollNo: cr.le_ending_roll_no != null ? cr.le_ending_roll_no.toString() : '',
    })
    setEditError(null)
    setEditSuccessMsg(null)
  }

  // Handle Update CR User
  const handleUpdateUser = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editTargetUser) return
    setEditError(null)
    setEditSuccessMsg(null)

    if (!editUserData.name.trim()) {
      setEditError('Please enter the full name.')
      return
    }
    if (!editUserData.username.trim()) {
      setEditError('Please enter a username.')
      return
    }
    const start = parseInt(editUserData.startingRollNo, 10)
    const end = parseInt(editUserData.endingRollNo, 10)
    if (isNaN(start) || start <= 0) {
      setEditError('First roll number must be a positive integer.')
      return
    }
    if (isNaN(end) || end <= 0) {
      setEditError('Last roll number must be a positive integer.')
      return
    }
    if (start > end) {
      setEditError('First roll number cannot be greater than last roll number.')
      return
    }
    if (end - start + 1 > 1000) {
      setEditError('Class strength cannot exceed 1000 students.')
      return
    }

    let leStart: number | null = null
    let leEnd: number | null = null
    const hasLeStart = editUserData.leStartingRollNo.trim() !== ''
    const hasLeEnd = editUserData.leEndingRollNo.trim() !== ''

    if (hasLeStart || hasLeEnd) {
      if (!hasLeStart || !hasLeEnd) {
        setEditError('Both LE First and Last roll numbers must be provided if specifying an LE range.')
        return
      }
      leStart = parseInt(editUserData.leStartingRollNo, 10)
      leEnd = parseInt(editUserData.leEndingRollNo, 10)
      if (isNaN(leStart) || leStart <= 0) {
        setEditError('LE First Roll Number must be a positive integer.')
        return
      }
      if (isNaN(leEnd) || leEnd <= 0) {
        setEditError('LE Last Roll Number must be a positive integer.')
        return
      }
      if (leStart > leEnd) {
        setEditError('LE First Roll Number cannot be greater than LE Last Roll Number.')
        return
      }
    }

    try {
      setIsSubmittingEdit(true)
      await authService.updateCRUserViaEdgeFunction({
        userId: editTargetUser.id,
        name: editUserData.name.trim(),
        username: editUserData.username.trim().toLowerCase(),
        class_name: editUserData.className.trim() || null,
        starting_roll_no: start,
        ending_roll_no: end,
        le_starting_roll_no: leStart,
        le_ending_roll_no: leEnd,
      })

      setEditSuccessMsg('Changes saved successfully')
      setEditTargetUser((prev) =>
        prev
          ? {
              ...prev,
              name: editUserData.name.trim(),
              username: editUserData.username.trim().toLowerCase(),
              class_name: editUserData.className.trim() || null,
              starting_roll_no: start,
              ending_roll_no: end,
              le_starting_roll_no: leStart,
              le_ending_roll_no: leEnd,
            }
          : null
      )
      // Refresh list in background; keep configuration popup open without auto-closing
      await loadCRUsers()
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to update CR account.'
      setEditError(msg)
    } finally {
      setIsSubmittingEdit(false)
    }
  }

  // Handle Delete CR User
  const handleConfirmDeleteUser = async () => {
    if (!deleteTargetUser) return
    try {
      setIsDeletingUser(true)
      setDeleteError(null)

      await authService.deleteCRUserViaEdgeFunction(deleteTargetUser.id)

      const deletedUsername = deleteTargetUser.username
      // Immediately remove from list state
      setCrList((prev) => prev.filter((u) => u.id !== deleteTargetUser.id))
      setDeleteTargetUser(null)

      setDashboardAlert({
        type: 'success',
        message: `CR account "@${deletedUsername}" was deleted successfully.`,
      })

      // Refresh data
      await loadCRUsers()
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to delete CR account.'
      setDeleteError(msg)
    } finally {
      setIsDeletingUser(false)
    }
  }

  // Handle Reset Temporary Password for a user
  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!resetTargetUser) return
    setResetError(null)

    if (!newTempPassword || newTempPassword.length < 6) {
      setResetError('New temporary password must be at least 6 characters.')
      return
    }

    try {
      setIsResettingPassword(true)
      await authService.resetCRPasswordViaEdgeFunction(resetTargetUser.id, newTempPassword)

      setResetSuccessMsg(
        `Temporary password for "${resetTargetUser.username}" reset successfully. User will be required to change it on next login.`
      )
      setNewTempPassword('')
      setTimeout(() => {
        setResetTargetUser(null)
        setResetSuccessMsg(null)
      }, 3000)

      await loadCRUsers()
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to reset temporary password.'
      setResetError(msg)
    } finally {
      setIsResettingPassword(false)
    }
  }

  // Filtered CR list
  const filteredCrs = crList.filter((cr) => {
    const q = searchQuery.toLowerCase()
    return (
      cr.name.toLowerCase().includes(q) ||
      cr.username.toLowerCase().includes(q) ||
      (cr.class_name && cr.class_name.toLowerCase().includes(q))
    )
  })

  // Auth Loading state
  if (authLoading) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-4">
        <Loader2 className="w-10 h-10 text-emerald-600 animate-spin mb-3" />
        <p className="text-slate-600 font-medium text-sm">Verifying administrator access...</p>
      </div>
    )
  }

  // Scenario 5: Authenticated CR attempting to access Admin portal
  // CRs must NEVER see the Admin login form or be treated as unauthenticated Admins
  if (user && role === 'cr') {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4 font-sans selection:bg-emerald-500 selection:text-white">
        <div className="max-w-md w-full bg-white rounded-3xl border border-slate-200 shadow-sm p-8 text-center space-y-4">
          <div className="w-14 h-14 bg-rose-50 text-rose-600 rounded-2xl flex items-center justify-center mx-auto shadow-sm">
            <ShieldAlert className="w-8 h-8" />
          </div>
          <h2 className="text-xl font-bold text-slate-900">Access Restricted</h2>
          <p className="text-sm text-slate-600 leading-relaxed">
            You are currently authenticated as a Class Representative (<strong className="text-slate-800">@{profile?.username || 'user'}</strong>). The Administrator Portal is strictly restricted to institution administrators.
          </p>
          <div className="pt-3 flex flex-col sm:flex-row items-center justify-center gap-3">
            <Link
              to={profile?.must_change_password ? '/change-password' : '/cr-dashboard'}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-semibold shadow-sm transition-all"
            >
              Go to CR Dashboard
            </Link>
            <button
              type="button"
              onClick={async () => {
                await signOut()
              }}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-medium transition-colors cursor-pointer"
            >
              Sign Out
            </button>
          </div>
        </div>
      </div>
    )
  }

  // 1. IF NOT LOGGED IN AS ADMIN: RENDER ADMIN LOGIN
  if (!isAdminDev) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col justify-center py-12 sm:px-6 lg:px-8 font-sans selection:bg-emerald-500 selection:text-white">
        <div className="sm:mx-auto sm:w-full sm:max-w-md">
          <Link to="/" className="flex items-center justify-center gap-3 group">
            <div className="w-12 h-12 rounded-2xl bg-slate-900 text-white flex items-center justify-center shadow-lg shadow-slate-900/25 group-hover:scale-105 transition-transform">
              <Shield className="w-7 h-7 text-emerald-400" />
            </div>
            <div>
              <span className="font-extrabold text-xl tracking-tight text-slate-900 block">
                CR Tracker Admin
              </span>
              <span className="text-xs text-slate-500 block">Restricted Administrator Portal</span>
            </div>
          </Link>
          <h2 className="mt-6 text-center text-2xl font-extrabold text-slate-900">
            Administrator Authentication
          </h2>
          <p className="mt-2 text-center text-xs text-slate-500">
            Sign in to manage Class Representatives and configure institution access.
          </p>
        </div>

        <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md px-4">
          <div className="bg-white py-8 px-6 sm:px-10 rounded-3xl border border-slate-200/80 shadow-sm space-y-6">
            {/* Dev Login Quick Helper */}
            <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200/80 text-[11px] text-amber-800 leading-relaxed">
              <span className="font-bold block mb-0.5">Development / Testing Credentials:</span>
              Username: <code className="bg-amber-100/80 px-1 py-0.5 rounded text-amber-900 font-bold">admin</code>
              {' • '}
              Password: <code className="bg-amber-100/80 px-1 py-0.5 rounded text-amber-900 font-bold">admin123</code>
            </div>

            {loginError && (
              <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 flex items-start gap-3 text-xs leading-relaxed">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{loginError}</span>
              </div>
            )}

            <form onSubmit={handleAdminLogin} className="space-y-4">
              <div>
                <label
                  htmlFor="adminUsername"
                  className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1"
                >
                  Admin Username
                </label>
                <div className="relative rounded-xl shadow-sm">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                    <User className="w-4 h-4" />
                  </div>
                  <input
                    id="adminUsername"
                    type="text"
                    required
                    value={adminUsername}
                    onChange={(e) => setAdminUsername(e.target.value)}
                    placeholder="admin"
                    className="block w-full pl-10 pr-3.5 py-2.5 bg-slate-50/50 border border-slate-200 rounded-xl text-sm placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900 focus:border-transparent transition-all"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="adminPassword"
                  className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1"
                >
                  Admin Password
                </label>
                <div className="relative rounded-xl shadow-sm">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                    <Lock className="w-4 h-4" />
                  </div>
                  <input
                    id="adminPassword"
                    type="password"
                    required
                    value={adminPassword}
                    onChange={(e) => setAdminPassword(e.target.value)}
                    placeholder="••••••••"
                    className="block w-full pl-10 pr-3.5 py-2.5 bg-slate-50/50 border border-slate-200 rounded-xl text-sm placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900 focus:border-transparent transition-all"
                  />
                </div>
              </div>

              <button
                type="submit"
                className="w-full flex justify-center items-center gap-2 py-3 px-4 rounded-xl text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 active:bg-black shadow-sm transition-all cursor-pointer mt-2"
              >
                <Shield className="w-4 h-4 text-emerald-400" />
                <span>Admin Sign In</span>
              </button>
            </form>

            <div className="pt-3 border-t border-slate-100 text-center">
              <Link
                to="/"
                className="text-xs font-medium text-slate-500 hover:text-slate-800 transition-colors"
              >
                ← Return to Landing Page
              </Link>
            </div>
          </div>
        </div>
      </div>
    )
  }

  // 2. LOGGED IN AS ADMIN: RENDER ADMIN DASHBOARD
  const pendingPasswordCount = crList.filter((cr) => cr.must_change_password).length

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 flex flex-col font-sans selection:bg-emerald-500 selection:text-white">
      {/* Admin Header */}
      <header className="border-b border-slate-200 bg-white/90 backdrop-blur-md sticky top-0 z-20">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-slate-900 text-white flex items-center justify-center shadow-md">
              <Shield className="w-6 h-6 text-emerald-400" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-bold text-slate-900 tracking-tight">
                  Admin Dashboard
                </h1>
                <span className="text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200">
                  Dev Mode
                </span>
              </div>
              <p className="text-xs text-slate-500">
                Class Representative Management & Security
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <Link
              to="/"
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100 border border-slate-200 transition-colors"
            >
              <span>Landing Page</span>
            </Link>

            <button
              type="button"
              onClick={adminLogout}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg text-rose-600 hover:bg-rose-50 border border-rose-200 transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        {/* Important Supabase Password Privacy Notice Banner */}
        <div className="bg-emerald-50/70 border border-emerald-200/80 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-xs">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-xs">
              <KeyRound className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-emerald-950">
                Supabase Auth Cryptographic Password Privacy
              </h3>
              <p className="text-xs text-emerald-800/90 mt-0.5 leading-relaxed">
                Passwords are securely managed by Supabase Auth. For security reasons, administrators cannot view users' existing passwords. Initial temporary passwords must be changed by the CR on their first login.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setAddError(null)
              setIsAddModalOpen(true)
            }}
            className="inline-flex items-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white rounded-xl text-xs font-semibold shadow-sm transition-all shrink-0 cursor-pointer"
          >
            <UserPlus className="w-4 h-4" />
            <span>+ Add CR</span>
          </button>
        </div>

        {/* Stats Row */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-slate-100 text-slate-800 flex items-center justify-center">
              <Users className="w-6 h-6" />
            </div>
            <div>
              <span className="text-2xl font-extrabold text-slate-900 block leading-tight">
                {crList.length}
              </span>
              <span className="text-xs font-medium text-slate-500">
                Total Class Representatives
              </span>
            </div>
          </div>

          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
              <Clock className="w-6 h-6" />
            </div>
            <div>
              <span className="text-2xl font-extrabold text-slate-900 block leading-tight">
                {pendingPasswordCount}
              </span>
              <span className="text-xs font-medium text-slate-500">
                Temporary Passwords Pending Change
              </span>
            </div>
          </div>

          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <div>
              <span className="text-2xl font-extrabold text-slate-900 block leading-tight">
                {crList.length - pendingPasswordCount}
              </span>
              <span className="text-xs font-medium text-slate-500">
                Active Users with Custom Passwords
              </span>
            </div>
          </div>
        </div>

        {/* User Management Section */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="p-4 sm:p-6 border-b border-slate-100 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Class Representatives & Accounts
              </h2>
              <p className="text-xs text-slate-500">
                View status, assign classes, and administer initial passwords.
              </p>
            </div>

            <div className="flex items-center gap-3">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Search name, username, class..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-9 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-700 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent w-full sm:w-64"
                />
              </div>

              <button
                type="button"
                onClick={loadCRUsers}
                disabled={isLoadingList}
                className="p-2 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-lg border border-slate-200 transition-colors cursor-pointer disabled:opacity-50"
                title="Refresh list"
              >
                <RotateCcw className={`w-3.5 h-3.5 ${isLoadingList ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </div>

          {dashboardAlert && (
            <div className={`p-3.5 m-4 rounded-xl border text-xs flex items-center justify-between animate-in fade-in duration-150 ${
              dashboardAlert.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-rose-50 border-rose-200 text-rose-700'
            }`}>
              <div className="flex items-center gap-2">
                {dashboardAlert.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                )}
                <span>{dashboardAlert.message}</span>
              </div>
              <button
                type="button"
                onClick={() => setDashboardAlert(null)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer p-0.5"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {listError && (
            <div className="p-4 m-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs">
              {listError}
            </div>
          )}

          {/* Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/75 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  <th className="py-3 px-4 sm:px-6">Name & Username</th>
                  <th className="py-3 px-4">Class</th>
                  <th className="py-3 px-4">Roll Range</th>
                  <th className="py-3 px-4">Role</th>
                  <th className="py-3 px-4">Password Status</th>
                  <th className="py-3 px-4">Created Date</th>
                  <th className="py-3 px-4 sm:px-6 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {isLoadingList && crList.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-slate-500">
                      <Loader2 className="w-6 h-6 animate-spin text-emerald-600 mx-auto mb-2" />
                      Loading CR accounts...
                    </td>
                  </tr>
                ) : filteredCrs.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-slate-400">
                      {searchQuery
                        ? 'No accounts matching your search.'
                        : 'No Class Representatives created yet. Click "+ Add New CR" above to create one.'}
                    </td>
                  </tr>
                ) : (
                  filteredCrs.map((cr) => (
                    <tr key={cr.id} className="hover:bg-slate-50/50 transition-colors">
                      <td className="py-3 px-4 sm:px-6">
                        <div className="font-semibold text-slate-900">{cr.name}</div>
                        <div className="text-slate-400 font-mono text-[11px]">@{cr.username}</div>
                      </td>
                      <td className="py-3 px-4">
                        {cr.class_name ? (
                          <span className="inline-flex items-center gap-1 font-medium text-slate-700 bg-slate-100 px-2 py-0.5 rounded-md text-[11px]">
                            <BookOpen className="w-3 h-3 text-slate-500" />
                            {cr.class_name}
                          </span>
                        ) : (
                          <span className="text-slate-400 italic">Unassigned</span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <div className="space-y-1">
                          <span className="inline-flex items-center gap-1 font-mono font-bold text-slate-800 bg-slate-50 border border-slate-200 px-2 py-0.5 rounded-md text-[11px]">
                            <Hash className="w-3 h-3 text-slate-400" />
                            {cr.starting_roll_no ?? 1} → {cr.ending_roll_no ?? 60}
                          </span>
                          {cr.le_starting_roll_no && cr.le_ending_roll_no && (
                            <div>
                              <span className="inline-flex items-center gap-1 font-mono font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md text-[10px]">
                                LE: {cr.le_starting_roll_no} → {cr.le_ending_roll_no}
                              </span>
                            </div>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <span className="uppercase text-[10px] font-bold px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200">
                          {cr.role}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        {cr.must_change_password ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-amber-50 text-amber-700 border border-amber-200">
                            <Clock className="w-3 h-3 text-amber-500" />
                            <span>Temporary (Pending Change)</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
                            <CheckCircle2 className="w-3 h-3 text-emerald-500" />
                            <span>Password Active</span>
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-slate-500 text-[11px]">
                        {cr.created_at ? new Date(cr.created_at).toLocaleDateString() : '—'}
                      </td>
                      <td className="py-3 px-4 sm:px-6 text-right space-x-2">
                        <button
                          type="button"
                          onClick={() => handleOpenEditUser(cr)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 hover:text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors cursor-pointer"
                          title="Configure username, class, and roll range"
                        >
                          <Edit3 className="w-3 h-3" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setResetTargetUser(cr)
                            setNewTempPassword('')
                            setResetError(null)
                            setResetSuccessMsg(null)
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:text-slate-900 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg transition-colors cursor-pointer"
                          title="Reset temporary password"
                        >
                          <KeyRound className="w-3 h-3" />
                          <span>Reset Password</span>
                        </button>
                        {cr.role !== 'admin' && (
                          <button
                            type="button"
                            onClick={() => {
                              setDeleteTargetUser(cr)
                              setDeleteError(null)
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-rose-700 hover:text-rose-800 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg transition-colors cursor-pointer"
                            title="Delete CR account"
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>Delete</span>
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </main>

      {/* ADD CR MODAL */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-slate-200 shadow-xl max-w-lg w-full p-6 sm:p-8 space-y-6 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center">
                  <UserPlus className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Add Class Representative
                  </h3>
                  <p className="text-xs text-slate-500">
                    Provision a secure CR account via Supabase Edge Function
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsAddModalOpen(false)}
                className="text-slate-400 hover:text-slate-700 p-1 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {addError && (
              <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{addError}</span>
              </div>
            )}

            <form onSubmit={handleCreateUser} className="space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Alex Morgan"
                  value={newUserData.name}
                  onChange={(e) =>
                    setNewUserData((prev) => ({ ...prev, name: e.target.value }))
                  }
                  className="block w-full px-3.5 py-2.5 bg-slate-50/50 border border-slate-200 rounded-xl text-sm placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent transition-all"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                  Username
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. cr_alex"
                  value={newUserData.username}
                  onChange={(e) =>
                    setNewUserData((prev) => ({ ...prev, username: e.target.value }))
                  }
                  className="block w-full px-3.5 py-2.5 bg-slate-50/50 border border-slate-200 rounded-xl text-sm placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent transition-all"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                  Assigned Class <span className="text-slate-400 font-normal">(e.g. CSE B)</span>
                </label>
                <input
                  type="text"
                  placeholder="e.g. CSE B"
                  value={newUserData.className}
                  onChange={(e) =>
                    setNewUserData((prev) => ({ ...prev, className: e.target.value }))
                  }
                  className="block w-full px-3.5 py-2.5 bg-slate-50/50 border border-slate-200 rounded-xl text-sm placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent transition-all"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                    First Roll Number
                  </label>
                  <input
                    type="number"
                    min={1}
                    required
                    placeholder="1"
                    value={newUserData.startingRollNo}
                    onChange={(e) =>
                      setNewUserData((prev) => ({ ...prev, startingRollNo: e.target.value }))
                    }
                    className="block w-full px-3.5 py-2.5 bg-slate-50/50 border border-slate-200 rounded-xl text-sm placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 font-mono transition-all"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                    Last Roll Number
                  </label>
                  <input
                    type="number"
                    min={1}
                    required
                    placeholder="60"
                    value={newUserData.endingRollNo}
                    onChange={(e) =>
                      setNewUserData((prev) => ({ ...prev, endingRollNo: e.target.value }))
                    }
                    className="block w-full px-3.5 py-2.5 bg-slate-50/50 border border-slate-200 rounded-xl text-sm placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 font-mono transition-all"
                  />
                </div>
              </div>

              {/* Lateral Entry (LE) Roll Number Fields */}
              <div className="p-3.5 bg-slate-50 border border-slate-200/80 rounded-xl space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-700">
                    Lateral Entry (LE) Roll Numbers
                  </span>
                  <span className="text-[11px] text-slate-400 font-medium">Optional</span>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      LE First Roll Number
                    </label>
                    <input
                      type="number"
                      min={1}
                      placeholder="e.g. 6"
                      value={newUserData.leStartingRollNo}
                      onChange={(e) =>
                        setNewUserData((prev) => ({ ...prev, leStartingRollNo: e.target.value }))
                      }
                      className="block w-full px-3.5 py-2 bg-white border border-slate-200 rounded-xl text-xs placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 font-mono transition-all"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      LE Last Roll Number
                    </label>
                    <input
                      type="number"
                      min={1}
                      placeholder="e.g. 9"
                      value={newUserData.leEndingRollNo}
                      onChange={(e) =>
                        setNewUserData((prev) => ({ ...prev, leEndingRollNo: e.target.value }))
                      }
                      className="block w-full px-3.5 py-2 bg-white border border-slate-200 rounded-xl text-xs placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 font-mono transition-all"
                    />
                  </div>
                </div>
                <p className="text-[11px] text-slate-500">
                  Generates LE roll numbers (e.g. 6 to 9 creates LE6, LE7, LE8, LE9) appended at the bottom of the grid.
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                  Initial Temporary Password
                </label>
                <input
                  type="password"
                  required
                  placeholder="Minimum 6 characters"
                  value={newUserData.password}
                  onChange={(e) =>
                    setNewUserData((prev) => ({ ...prev, password: e.target.value }))
                  }
                  className="block w-full px-3.5 py-2.5 bg-slate-50/50 border border-slate-200 rounded-xl text-sm placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent transition-all"
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  Provide this password to the CR. They will be forced to change it on their first login.
                </p>
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-600 hover:text-slate-800 border border-slate-200 rounded-xl transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingUser}
                  className="inline-flex items-center gap-2 px-5 py-2 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white rounded-xl text-xs font-semibold shadow-sm transition-all cursor-pointer disabled:opacity-50"
                >
                  {isSubmittingUser ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Creating CR Account...</span>
                    </>
                  ) : (
                    <span>Create CR Account</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* EDIT CR MODAL */}
      {editTargetUser && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-slate-200 shadow-xl max-w-lg w-full p-6 sm:p-8 space-y-6 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center">
                  <Edit3 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Edit CR
                  </h3>
                  <p className="text-xs text-slate-500">
                    Configure username, class, and roll number range
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setEditTargetUser(null)
                  setEditSuccessMsg(null)
                  setEditError(null)
                }}
                className="text-slate-400 hover:text-slate-700 p-1 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleUpdateUser} className="space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Alex Morgan"
                  value={editUserData.name}
                  onChange={(e) =>
                    setEditUserData((prev) => ({ ...prev, name: e.target.value }))
                  }
                  className="block w-full px-3.5 py-2.5 bg-slate-50/50 border border-slate-200 rounded-xl text-sm placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent transition-all"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                  Username
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. cr_alex"
                  value={editUserData.username}
                  onChange={(e) =>
                    setEditUserData((prev) => ({ ...prev, username: e.target.value }))
                  }
                  className="block w-full px-3.5 py-2.5 bg-slate-50/50 border border-slate-200 rounded-xl text-sm placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent transition-all"
                />
                <p className="text-[11px] text-slate-400 mt-1">
                  CR will use this username to sign in.
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                  Assigned Class / Section
                </label>
                <input
                  type="text"
                  placeholder="e.g. CSE B"
                  value={editUserData.className}
                  onChange={(e) =>
                    setEditUserData((prev) => ({ ...prev, className: e.target.value }))
                  }
                  className="block w-full px-3.5 py-2.5 bg-slate-50/50 border border-slate-200 rounded-xl text-sm placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent transition-all"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                    First Roll Number
                  </label>
                  <input
                    type="number"
                    min={1}
                    required
                    placeholder="1"
                    value={editUserData.startingRollNo}
                    onChange={(e) =>
                      setEditUserData((prev) => ({ ...prev, startingRollNo: e.target.value }))
                    }
                    className="block w-full px-3.5 py-2.5 bg-slate-50/50 border border-slate-200 rounded-xl text-sm placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 font-mono transition-all"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                    Last Roll Number
                  </label>
                  <input
                    type="number"
                    min={1}
                    required
                    placeholder="60"
                    value={editUserData.endingRollNo}
                    onChange={(e) =>
                      setEditUserData((prev) => ({ ...prev, endingRollNo: e.target.value }))
                    }
                    className="block w-full px-3.5 py-2.5 bg-slate-50/50 border border-slate-200 rounded-xl text-sm placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 font-mono transition-all"
                  />
                </div>
              </div>

              {/* Lateral Entry (LE) Roll Number Fields */}
              <div className="p-3.5 bg-slate-50 border border-slate-200/80 rounded-xl space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-700">
                    Lateral Entry (LE) Roll Numbers
                  </span>
                  <span className="text-[11px] text-slate-400 font-medium">Optional</span>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      LE First Roll Number
                    </label>
                    <input
                      type="number"
                      min={1}
                      placeholder="e.g. 6"
                      value={editUserData.leStartingRollNo}
                      onChange={(e) =>
                        setEditUserData((prev) => ({ ...prev, leStartingRollNo: e.target.value }))
                      }
                      className="block w-full px-3.5 py-2 bg-white border border-slate-200 rounded-xl text-xs placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 font-mono transition-all"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      LE Last Roll Number
                    </label>
                    <input
                      type="number"
                      min={1}
                      placeholder="e.g. 9"
                      value={editUserData.leEndingRollNo}
                      onChange={(e) =>
                        setEditUserData((prev) => ({ ...prev, leEndingRollNo: e.target.value }))
                      }
                      className="block w-full px-3.5 py-2 bg-white border border-slate-200 rounded-xl text-xs placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 font-mono transition-all"
                    />
                  </div>
                </div>
                <p className="text-[11px] text-slate-500">
                  Generates LE roll numbers (e.g. 6 to 9 creates LE6, LE7, LE8, LE9) appended at the bottom of the grid.
                </p>
              </div>

              {/* Reserved status area: guarantees zero layout jump and stable modal dimensions */}
              <div className="h-10 flex items-center">
                {editSuccessMsg ? (
                  <div className="w-full px-3.5 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
                    <span className="font-semibold">{editSuccessMsg}</span>
                  </div>
                ) : editError ? (
                  <div className="w-full px-3.5 py-2 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                    <span className="font-semibold">{editError}</span>
                  </div>
                ) : null}
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setEditTargetUser(null)
                    setEditSuccessMsg(null)
                    setEditError(null)
                  }}
                  className="px-4 py-2 text-xs font-medium text-slate-600 hover:text-slate-800 border border-slate-200 rounded-xl transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingEdit}
                  className="inline-flex items-center gap-2 px-5 py-2 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white rounded-xl text-xs font-semibold shadow-sm transition-all cursor-pointer disabled:opacity-50"
                >
                  {isSubmittingEdit ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Saving Changes...</span>
                    </>
                  ) : (
                    <span>Save Changes</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DELETE CR CONFIRMATION MODAL */}
      {deleteTargetUser && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-slate-200 shadow-xl max-w-md w-full p-6 sm:p-8 space-y-5 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center">
                  <Trash2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Delete CR Account?
                  </h3>
                  <p className="text-xs text-slate-500 font-mono">
                    @{deleteTargetUser.username}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (!isDeletingUser) {
                    setDeleteTargetUser(null)
                    setDeleteError(null)
                  }
                }}
                disabled={isDeletingUser}
                className="text-slate-400 hover:text-slate-700 p-1 rounded-lg disabled:opacity-50 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3">
              <p className="text-xs text-slate-600 leading-relaxed">
                Are you sure you want to delete this CR account for{' '}
                <span className="font-semibold text-slate-900">{deleteTargetUser.name}</span>{' '}
                (<span className="font-mono text-slate-700">@{deleteTargetUser.username}</span>)?
              </p>

              <div className="p-3.5 bg-rose-50/80 border border-rose-200 rounded-2xl text-xs text-rose-800 space-y-1">
                <div className="flex items-center gap-1.5 font-semibold text-rose-900">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>This action cannot be undone.</span>
                </div>
                <p className="text-[11px] text-rose-700 leading-normal pl-5.5">
                  The authentication account and Class Representative profile will be permanently deleted.
                </p>
              </div>

              {deleteError && (
                <div className="p-3 rounded-xl bg-rose-100 border border-rose-300 text-rose-800 text-xs">
                  {deleteError}
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => {
                  setDeleteTargetUser(null)
                  setDeleteError(null)
                }}
                disabled={isDeletingUser}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-800 hover:bg-slate-100 border border-slate-200 rounded-xl transition-colors cursor-pointer flex-1 disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteUser}
                disabled={isDeletingUser}
                className="inline-flex items-center justify-center gap-2 px-5 py-2 bg-rose-600 hover:bg-rose-700 active:bg-rose-800 text-white rounded-xl text-xs font-semibold shadow-sm transition-all cursor-pointer flex-1 disabled:opacity-50"
              >
                {isDeletingUser ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Deleting...</span>
                  </>
                ) : (
                  <>
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CREATION CONFIRMATION DIALOG */}
      {createdConfirmation && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-slate-200 shadow-xl max-w-md w-full p-6 sm:p-8 space-y-4 animate-in fade-in zoom-in-95 duration-150">
            <div className="w-12 h-12 bg-emerald-50 text-emerald-600 rounded-2xl flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-7 h-7" />
            </div>
            <div className="text-center space-y-1">
              <h3 className="text-lg font-bold text-slate-900">
                CR Account Created Successfully
              </h3>
              <p className="text-xs text-slate-500 font-mono">
                Username: @{createdConfirmation.username}
              </p>
            </div>
            <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200/80 text-xs text-slate-600 leading-relaxed space-y-2">
              <p>
                The user should sign in using their temporary password and change it after their first login.
              </p>
              <p className="text-slate-500 font-medium text-[11px]">
                🛡️ For privacy and security, passwords are managed by Supabase Auth and will not be displayed or retrievable later.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setCreatedConfirmation(null)
                setIsAddModalOpen(false)
              }}
              className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-semibold transition-all cursor-pointer"
            >
              Done
            </button>
          </div>
        </div>
      )}

      {/* RESET TEMPORARY PASSWORD MODAL */}
      {resetTargetUser && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-slate-200 shadow-xl max-w-md w-full p-6 sm:p-8 space-y-5 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center">
                  <KeyRound className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Reset Temporary Password</h3>
                  <p className="text-xs text-slate-500">For @{resetTargetUser.username}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setResetTargetUser(null)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {resetSuccessMsg ? (
              <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs">
                {resetSuccessMsg}
              </div>
            ) : (
              <form onSubmit={handleResetPassword} className="space-y-4">
                {resetError && (
                  <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs">
                    {resetError}
                  </div>
                )}

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                    New Temporary Password
                  </label>
                  <input
                    type="password"
                    required
                    placeholder="Minimum 6 characters"
                    value={newTempPassword}
                    onChange={(e) => setNewTempPassword(e.target.value)}
                    className="block w-full px-3.5 py-2.5 bg-slate-50/50 border border-slate-200 rounded-xl text-sm placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent transition-all"
                  />
                  <p className="text-[11px] text-slate-500 mt-1">
                    This will set <span className="font-mono text-slate-700">must_change_password = true</span>.
                  </p>
                </div>

                <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setResetTargetUser(null)}
                    className="px-3.5 py-2 text-xs font-medium text-slate-600 hover:text-slate-800 border border-slate-200 rounded-xl"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isResettingPassword}
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-semibold shadow-sm transition-all cursor-pointer disabled:opacity-50"
                  >
                    {isResettingPassword ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Updating...</span>
                      </>
                    ) : (
                      <span>Apply Temporary Password</span>
                    )}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
