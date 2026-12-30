import React from 'react'
import { Routes, Route, Navigate } from 'react-router-dom'
import { AuthProvider, useAuth } from './contexts/AuthContext'
import { LandingPage } from './pages/LandingPage'
import { DashboardPage } from './pages/DashboardPage'
import { SignInPage } from './pages/SignInPage'
import { ChangePasswordPage } from './pages/ChangePasswordPage'
import { AdminPage } from './pages/AdminPage'
import { AdminResetPasswordPage } from './pages/AdminResetPasswordPage'
import { DepartmentDashboardPage } from './pages/DepartmentDashboardPage'
import { FacultyDashboardPage } from './pages/FacultyDashboardPage'
import { ProtectedRoute } from './components/ProtectedRoute'
import { StudentDashboardPage } from './pages/StudentDashboardPage'
import { TaskDashboardPage } from './pages/TaskDashboardPage'
import { FormBuilderPage } from './pages/FormBuilderPage'
import { studentService } from './services/studentService'
import { Loader2 } from 'lucide-react'
import { Analytics } from "@vercel/analytics/react"
import { SpeedInsights } from "@vercel/speed-insights/react"

// Smart router for /dashboard to route authenticated users
const DashboardRedirect: React.FC = () => {
  const { user, role, isLoading, isAdminDev } = useAuth()
  const studentSession = studentService.getStudentSession()

  if (isLoading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <Loader2 className="w-8 h-8 text-emerald-600 animate-spin" />
      </div>
    )
  }

  if (isAdminDev || role === 'admin') {
    return <Navigate to="/admin" replace />
  }

  if (role === 'faculty') {
    return <Navigate to="/faculty-dashboard" replace />
  }

  if (studentSession?.rollNumber) {
    return (
      <Navigate
        to={`/student-dashboard?roll=${encodeURIComponent(studentSession.rollNumber)}`}
        replace
      />
    )
  }

  if (!user) {
    return <Navigate to="/sign-in" replace />
  }

  if (role === 'cr') {
    return <Navigate to="/cr-dashboard" replace />
  }

  return <Navigate to="/sign-in" replace />
}

export const AppRoutes: React.FC = () => {
  return (
    <Routes>
      {/* Public Landing Page */}
      <Route path="/" element={<LandingPage />} />

      {/* Role-based Authentication (Student or CR) */}
      <Route path="/sign-in" element={<SignInPage />} />

      {/* Dynamic Student Academic Portal Dashboard */}
      <Route path="/student-dashboard" element={<StudentDashboardPage />} />

      {/* Dedicated Task Dashboard */}
      <Route path="/task/:taskId" element={<TaskDashboardPage />} />

      {/* Public Entry Route for Shareable Form Task Links */}
      <Route path="/forms/:shareToken" element={<TaskDashboardPage />} />

      {/* Forced / Voluntary Password Change */}
      <Route
        path="/change-password"
        element={
          <ProtectedRoute allowedRoles={['cr']} requirePasswordChangeCheck={false}>
            <ChangePasswordPage />
          </ProtectedRoute>
        }
      />

      {/* Dedicated Admin Portal */}
      <Route path="/admin" element={<AdminPage />} />
      <Route path="/admin/reset-password" element={<AdminResetPasswordPage />} />
      <Route path="/admin/departments/:departmentId" element={<DepartmentDashboardPage />} />
      <Route path="/admin/department/:departmentId" element={<DepartmentDashboardPage />} />

      {/* Protected Faculty Dashboard */}
      <Route
        path="/faculty-dashboard"
        element={
          <ProtectedRoute allowedRoles={['faculty']}>
            <FacultyDashboardPage />
          </ProtectedRoute>
        }
      />

      {/* Protected CR Dashboard */}
      <Route
        path="/cr-dashboard"
        element={
          <ProtectedRoute allowedRoles={['cr']} requirePasswordChangeCheck={true}>
            <DashboardPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/cr/subjects/:subjectId"
        element={
          <ProtectedRoute allowedRoles={['cr']} requirePasswordChangeCheck={true}>
            <DashboardPage />
          </ProtectedRoute>
        }
      />

      {/* Dedicated Form Builder Page */}
      <Route
        path="/form-builder"
        element={
          <ProtectedRoute allowedRoles={['cr', 'faculty', 'admin']}>
            <FormBuilderPage />
          </ProtectedRoute>
        }
      />

      {/* Legacy / Alias /dashboard routing */}
      <Route path="/dashboard" element={<DashboardRedirect />} />

      {/* Catch-all fallback */}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}

export const App: React.FC = () => {
  return (
    <AuthProvider>
      <AppRoutes />
      <Analytics />
      <SpeedInsights />
    </AuthProvider>
  )
}

export default App
