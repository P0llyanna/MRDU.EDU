import React, { useState, useEffect } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import { studentService } from '../services/studentService'
import mrLogo from '../assets/MRlogo.png'
import {
  Lock,
  User,
  ArrowRight,
  ArrowLeft,
  AlertCircle,
  Loader2,
  ShieldCheck,
  BookOpen,
  GraduationCap,
} from 'lucide-react'

type AuthMode = 'select' | 'student' | 'cr' | 'faculty'

export const SignInPage: React.FC = () => {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const { signIn, facultySignIn, signOut, user, profile, role, isAdminDev, isLoading: isAuthLoading } = useAuth()

  // Initialize mode from URL param or default to role selection
  const roleParam = searchParams.get('role')
  const redirectParam = searchParams.get('redirect')
  const safeRedirectPath =
    redirectParam && redirectParam.startsWith('/') && !redirectParam.startsWith('//')
      ? redirectParam
      : null

  const [authMode, setAuthMode] = useState<AuthMode>(() => {
    if (roleParam === 'student') return 'student'
    if (roleParam === 'faculty') return 'faculty'
    if (roleParam === 'cr') return 'cr'
    if (safeRedirectPath?.startsWith('/forms/')) return 'student'
    return 'select'
  })

  // CR Login Form State
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [isCrLoading, setIsCrLoading] = useState(false)
  const [crErrorMessage, setCrErrorMessage] = useState<string | null>(null)

  // Faculty Login Form State
  const [facultyUsername, setFacultyUsername] = useState('')
  const [facultyPassword, setFacultyPassword] = useState('')
  const [isFacultyLoading, setIsFacultyLoading] = useState(false)
  const [facultyErrorMessage, setFacultyErrorMessage] = useState<string | null>(null)

  // Student Login Form State
  const [rollNumber, setRollNumber] = useState('')
  const [isStudentLoading, setIsStudentLoading] = useState(false)
  const [studentErrorMessage, setStudentErrorMessage] = useState<string | null>(null)

  // Redirect if CR/Admin/Faculty is already authenticated (unless completing a shared form link)
  useEffect(() => {
    if (!isAuthLoading) {
      if (safeRedirectPath?.startsWith('/forms/')) return
      if (isAdminDev || role === 'admin') {
        navigate('/admin', { replace: true })
      } else if (role === 'faculty') {
        navigate('/faculty-dashboard', { replace: true })
      } else if (user && role === 'cr') {
        navigate('/cr-dashboard', { replace: true })
      }
    }
  }, [user, profile, role, isAdminDev, isAuthLoading, navigate, safeRedirectPath])

  const handleSelectMode = (mode: AuthMode) => {
    setAuthMode(mode)
    setCrErrorMessage(null)
    setFacultyErrorMessage(null)
    setStudentErrorMessage(null)
    if (mode === 'select') {
      searchParams.delete('role')
      setSearchParams(searchParams, { replace: true })
    } else {
      const nextParams: Record<string, string> = { role: mode }
      if (safeRedirectPath) nextParams.redirect = safeRedirectPath
      setSearchParams(nextParams, { replace: true })
    }
  }

  // Handle Student Roll Number Sign In
  const handleStudentSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setStudentErrorMessage(null)

    const cleanRoll = rollNumber.trim().toUpperCase()
    if (!cleanRoll) {
      setStudentErrorMessage('Please enter your complete roll number.')
      return
    }
    if (/^\d+$/.test(cleanRoll) || !/^[A-Z0-9]*[A-Z]\d+$/.test(cleanRoll)) {
      setStudentErrorMessage('Please enter your complete roll number (e.g. 25EU05R0001). Partial or digit-only roll numbers are not accepted.')
      return
    }

    try {
      setIsStudentLoading(true)
      const data = await studentService.getStudentDashboardData(cleanRoll)

      // Store student session in localStorage
      studentService.setStudentSession({
        rollNumber: data.student.rollNumber,
        name: data.student.name,
        className: data.student.className,
        departmentName: data.student.departmentName,
        lastActive: new Date().toISOString(),
      })

      // Redirect directly to requested shareable form if present, otherwise student dashboard
      if (safeRedirectPath) {
        navigate(safeRedirectPath, { replace: true })
      } else {
        navigate(`/student-dashboard?roll=${encodeURIComponent(data.student.rollNumber)}`, {
          replace: true,
        })
      }
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Student not found. Please check your roll number and try again.'
      setStudentErrorMessage(msg)
    } finally {
      setIsStudentLoading(false)
    }
  }

  // Handle Faculty Sign In
  const handleFacultySubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setFacultyErrorMessage(null)

    if (!facultyUsername.trim() || !facultyPassword) {
      setFacultyErrorMessage('Please enter both username and password.')
      return
    }

    try {
      setIsFacultyLoading(true)
      const fac = await facultySignIn(facultyUsername.trim(), facultyPassword)
      if (!fac) {
        throw new Error('Unable to retrieve faculty profile. Please try again.')
      }

      navigate('/faculty-dashboard', { replace: true })
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Invalid username or password.'
      setFacultyErrorMessage(msg)
    } finally {
      setIsFacultyLoading(false)
    }
  }

  // Handle CR Sign In
  const handleCrSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setCrErrorMessage(null)

    if (!username.trim() || !password) {
      setCrErrorMessage('Please enter both username and password.')
      return
    }

    try {
      setIsCrLoading(true)
      const userProfile = await signIn(username, password)

      if (!userProfile) {
        await signOut()
        throw new Error(
          'Unable to retrieve CR account profile. Please check your network connection or contact an administrator.'
        )
      }

      // Verify that account is a CR (portal is exclusively for CRs)
      if (userProfile.role !== 'cr') {
        await signOut()
        throw new Error('Access denied: This portal is exclusively for Class Representatives.')
      }

      navigate('/cr-dashboard', { replace: true })
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Invalid username or password.'
      setCrErrorMessage(msg)
    } finally {
      setIsCrLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center py-12 sm:px-6 lg:px-8 font-sans selection:bg-emerald-500 selection:text-white">
      {/* Top Header Logo */}
      <div className="sm:mx-auto sm:w-full sm:max-w-md text-center">
        <Link to="/" className="inline-flex items-center justify-center gap-3 group">
          <img
            src={mrLogo}
            alt="Malla Reddy University Logo"
            className="w-14 h-14 object-contain rounded-2xl shadow-md group-hover:scale-105 transition-transform"
          />
          <div className="text-left">
            <span className="font-extrabold text-xl tracking-tight text-slate-900 block leading-tight">
              Academic Portal
            </span>
            <span className="text-xs text-slate-500 block">Assignment &amp; Task Manager</span>
          </div>
        </Link>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md px-4">
        {/* ============================================================== */}
        {/* MODE 1: ROLE SELECTION SCREEN (Student vs CR)                  */}
        {/* ============================================================== */}
        {authMode === 'select' && (
          <div className="bg-white py-8 px-6 sm:px-8 rounded-3xl border border-slate-200/80 shadow-sm space-y-6">
            <div className="text-center space-y-1">
              <h2 className="text-xl font-extrabold text-slate-900">
                Welcome to Academic Portal
              </h2>
              <p className="text-xs text-slate-500">
                Please select your role to proceed to the appropriate portal.
              </p>
            </div>

            <div className="space-y-4 pt-2">
              {/* Option 1: Student Sign In */}
              <button
                type="button"
                onClick={() => handleSelectMode('student')}
                className="w-full group text-left p-4 rounded-2xl border-2 border-slate-200 hover:border-emerald-500 bg-white hover:bg-emerald-50/30 transition-all duration-200 cursor-pointer shadow-xs"
              >
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-3.5">
                    <div className="w-11 h-11 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center group-hover:scale-105 transition-transform">
                      <BookOpen className="w-6 h-6" />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-slate-900 group-hover:text-emerald-700">
                        Sign In as Student
                      </h3>
                      <p className="text-xs text-slate-500 mt-0.5 leading-snug">
                        Use your Roll Number to track tasks &amp; deadlines
                      </p>
                    </div>
                  </div>
                  <ArrowRight className="w-5 h-5 text-slate-400 group-hover:text-emerald-600 transition-colors mt-2" />
                </div>
              </button>

              {/* Option 2: Faculty Sign In */}
              <button
                type="button"
                onClick={() => handleSelectMode('faculty')}
                className="w-full group text-left p-4 rounded-2xl border-2 border-slate-200 hover:border-emerald-500 bg-white hover:bg-emerald-50/30 transition-all duration-200 cursor-pointer shadow-xs"
              >
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-3.5">
                    <div className="w-11 h-11 rounded-xl bg-teal-100 text-teal-700 flex items-center justify-center group-hover:scale-105 transition-transform">
                      <GraduationCap className="w-6 h-6" />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-slate-900 group-hover:text-emerald-700">
                        Sign In as Faculty
                      </h3>
                      <p className="text-xs text-slate-500 mt-0.5 leading-snug">
                        Faculty credentials to access assigned coursework &amp; classes
                      </p>
                    </div>
                  </div>
                  <ArrowRight className="w-5 h-5 text-slate-400 group-hover:text-emerald-600 transition-colors mt-2" />
                </div>
              </button>

              {/* Option 3: CR Sign In */}
              <button
                type="button"
                onClick={() => handleSelectMode('cr')}
                className="w-full group text-left p-4 rounded-2xl border-2 border-slate-200 hover:border-emerald-500 bg-white hover:bg-emerald-50/30 transition-all duration-200 cursor-pointer shadow-xs"
              >
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-3.5">
                    <div className="w-11 h-11 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center group-hover:scale-105 transition-transform">
                      <ShieldCheck className="w-6 h-6" />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-slate-900 group-hover:text-emerald-700">
                        Sign In as CR
                      </h3>
                      <p className="text-xs text-slate-500 mt-0.5 leading-snug">
                        Class Representative login with username &amp; password
                      </p>
                    </div>
                  </div>
                  <ArrowRight className="w-5 h-5 text-slate-400 group-hover:text-emerald-600 transition-colors mt-2" />
                </div>
              </button>
            </div>
          </div>
        )}

        {/* ============================================================== */}
        {/* MODE 2: STUDENT SIGN IN (Roll Number Entry)                    */}
        {/* ============================================================== */}
        {authMode === 'student' && (
          <div className="bg-white py-8 px-6 sm:px-8 rounded-3xl border border-slate-200/80 shadow-sm space-y-6">
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => handleSelectMode('select')}
                className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-slate-800 transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Change Role</span>
              </button>
              <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                Student Access
              </span>
            </div>

            <div className="text-center space-y-1">
              <h2 className="text-xl font-extrabold text-slate-900">
                Student Sign In
              </h2>
              <p className="text-xs text-slate-500">
                Enter your university roll number to view your coursework dashboard.
              </p>
            </div>

            {studentErrorMessage && (
              <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 flex items-start gap-3 text-xs leading-relaxed">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{studentErrorMessage}</span>
              </div>
            )}

            <form onSubmit={handleStudentSubmit} className="space-y-5">
              <div>
                <label
                  htmlFor="rollNumber"
                  className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5"
                >
                  Roll Number
                </label>
                <div className="relative rounded-xl shadow-sm">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                    <User className="w-4 h-4" />
                  </div>
                  <input
                    id="rollNumber"
                    type="text"
                    required
                    autoFocus
                    value={rollNumber}
                    onChange={(e) => setRollNumber(e.target.value)}
                    placeholder="e.g. 25EU05R0001"
                    className="block w-full pl-10 pr-3 py-2.5 bg-slate-50/50 border border-slate-200 rounded-xl text-sm placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent font-mono transition-all uppercase"
                  />
                </div>
                <p className="text-[11px] text-slate-400 mt-1.5">
                  Enter your complete assigned roll number (e.g. 25EU05R0001).
                </p>
              </div>

              <button
                type="submit"
                disabled={isStudentLoading}
                className="w-full flex justify-center items-center gap-2 py-3 px-4 border border-transparent rounded-xl shadow-sm text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-emerald-500 transition-all cursor-pointer disabled:opacity-50"
              >
                {isStudentLoading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Verifying Roll Number...</span>
                  </>
                ) : (
                  <>
                    <span>Continue to Dashboard</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </form>

            <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs">
              <button
                type="button"
                onClick={() => handleSelectMode('faculty')}
                className="font-semibold text-teal-600 hover:text-teal-700 transition-colors cursor-pointer"
              >
                Sign In as Faculty →
              </button>
              <button
                type="button"
                onClick={() => handleSelectMode('cr')}
                className="font-semibold text-emerald-600 hover:text-emerald-700 transition-colors cursor-pointer"
              >
                Sign In as CR →
              </button>
            </div>
          </div>
        )}

        {/* ============================================================== */}
        {/* MODE 3: FACULTY SIGN IN (Username + Password)                  */}
        {/* ============================================================== */}
        {authMode === 'faculty' && (
          <div className="bg-white py-8 px-6 sm:px-8 rounded-3xl border border-slate-200/80 shadow-sm space-y-6">
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => handleSelectMode('select')}
                className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-slate-800 transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Change Role</span>
              </button>
              <span className="text-[10px] font-bold uppercase tracking-wider text-teal-700 bg-teal-50 px-2.5 py-0.5 rounded-full border border-teal-200">
                Faculty Portal
              </span>
            </div>

            <div className="text-center space-y-1">
              <h2 className="text-xl font-extrabold text-slate-900">
                Faculty Sign In
              </h2>
              <p className="text-xs text-slate-500">
                Enter your credentials to access assigned coursework &amp; classes.
              </p>
            </div>

            {facultyErrorMessage && (
              <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 flex items-start gap-3 text-xs leading-relaxed">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{facultyErrorMessage}</span>
              </div>
            )}

            <form onSubmit={handleFacultySubmit} className="space-y-5">
              <div>
                <label
                  htmlFor="facultyUsername"
                  className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5"
                >
                  Faculty Username
                </label>
                <div className="relative rounded-xl shadow-sm">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                    <User className="w-4 h-4" />
                  </div>
                  <input
                    id="facultyUsername"
                    type="text"
                    autoComplete="username"
                    required
                    value={facultyUsername}
                    onChange={(e) => setFacultyUsername(e.target.value)}
                    placeholder="e.g. prof_sharma"
                    className="block w-full pl-10 pr-3 py-2.5 bg-slate-50/50 border border-slate-200 rounded-xl text-sm placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-transparent transition-all"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label
                    htmlFor="facultyPassword"
                    className="block text-xs font-bold uppercase tracking-wider text-slate-700"
                  >
                    Password
                  </label>
                </div>
                <div className="relative rounded-xl shadow-sm">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                    <Lock className="w-4 h-4" />
                  </div>
                  <input
                    id="facultyPassword"
                    type="password"
                    autoComplete="current-password"
                    required
                    value={facultyPassword}
                    onChange={(e) => setFacultyPassword(e.target.value)}
                    placeholder="••••••••"
                    className="block w-full pl-10 pr-3 py-2.5 bg-slate-50/50 border border-slate-200 rounded-xl text-sm placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-transparent transition-all"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={isFacultyLoading}
                className="w-full flex justify-center items-center gap-2 py-3 px-4 border border-transparent rounded-xl shadow-sm text-sm font-semibold text-white bg-teal-600 hover:bg-teal-700 active:bg-teal-800 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-teal-500 transition-all cursor-pointer disabled:opacity-50"
              >
                {isFacultyLoading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Signing In...</span>
                  </>
                ) : (
                  <>
                    <span>Sign In as Faculty</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </form>

            <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs">
              <button
                type="button"
                onClick={() => handleSelectMode('student')}
                className="font-semibold text-slate-600 hover:text-emerald-700 transition-colors cursor-pointer"
              >
                ← Student Sign In
              </button>
              <button
                type="button"
                onClick={() => handleSelectMode('cr')}
                className="font-semibold text-slate-600 hover:text-emerald-700 transition-colors cursor-pointer"
              >
                CR Sign In →
              </button>
            </div>
          </div>
        )}

        {/* ============================================================== */}
        {/* MODE 4: CR SIGN IN (Username + Password)                       */}
        {/* ============================================================== */}
        {authMode === 'cr' && (
          <div className="bg-white py-8 px-6 sm:px-8 rounded-3xl border border-slate-200/80 shadow-sm space-y-6">
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => handleSelectMode('select')}
                className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-slate-800 transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Change Role</span>
              </button>
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-600 bg-slate-100 px-2 py-0.5 rounded-full border border-slate-200">
                CR Portal
              </span>
            </div>

            <div className="text-center space-y-1">
              <h2 className="text-xl font-extrabold text-slate-900">
                Class Representative Sign In
              </h2>
              <p className="text-xs text-slate-500">
                Enter your CR credentials to access task management.
              </p>
            </div>

            {crErrorMessage && (
              <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 flex items-start gap-3 text-xs leading-relaxed">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{crErrorMessage}</span>
              </div>
            )}

            <form onSubmit={handleCrSubmit} className="space-y-5">
              <div>
                <label
                  htmlFor="username"
                  className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5"
                >
                  Username
                </label>
                <div className="relative rounded-xl shadow-sm">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                    <User className="w-4 h-4" />
                  </div>
                  <input
                    id="username"
                    type="text"
                    autoComplete="username"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="Username"
                    className="block w-full pl-10 pr-3 py-2.5 bg-slate-50/50 border border-slate-200 rounded-xl text-sm placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent transition-all"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label
                    htmlFor="password"
                    className="block text-xs font-bold uppercase tracking-wider text-slate-700"
                  >
                    Password
                  </label>
                </div>
                <div className="relative rounded-xl shadow-sm">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                    <Lock className="w-4 h-4" />
                  </div>
                  <input
                    id="password"
                    type="password"
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="block w-full pl-10 pr-3 py-2.5 bg-slate-50/50 border border-slate-200 rounded-xl text-sm placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent transition-all"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={isCrLoading}
                className="w-full flex justify-center items-center gap-2 py-3 px-4 border border-transparent rounded-xl shadow-sm text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-emerald-500 transition-all cursor-pointer disabled:opacity-50"
              >
                {isCrLoading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Signing In...</span>
                  </>
                ) : (
                  <>
                    <span>Sign In</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </form>

            <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs">
              <button
                type="button"
                onClick={() => handleSelectMode('student')}
                className="font-semibold text-slate-600 hover:text-emerald-700 transition-colors cursor-pointer"
              >
                ← Student Sign In
              </button>
              <button
                type="button"
                onClick={() => handleSelectMode('faculty')}
                className="font-semibold text-teal-600 hover:text-teal-700 transition-colors cursor-pointer"
              >
                Sign In as Faculty →
              </button>
            </div>
          </div>
        )}

        <div className="mt-6 text-center">
          <Link
            to="/"
            className="text-xs font-medium text-slate-500 hover:text-slate-800 transition-colors"
          >
            ← Return to Landing Page
          </Link>
        </div>
      </div>
    </div>
  )
}

export default SignInPage
