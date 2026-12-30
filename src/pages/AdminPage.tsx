import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import { authService } from '../services/authService'
import { useBodyScrollLock } from '../hooks/useBodyScrollLock'
import mrLogo from '../assets/MRlogo.png'
import {
  adminService,
  type MigrationResult,
  type MigrationSummary,
} from '../services/adminService'
import { departmentClassService } from '../services/departmentClassService'
import { taskApiService } from '../services/api/taskApiService'
import {
  AdminCreateTaskModal,
  type AdminTaskDraftPayload,
} from '../components/admin/AdminCreateTaskModal'
import {
  createDraftId,
  loadFormBuilderDraft,
  saveFormBuilderDraft,
  type FormBuilderDraft,
} from '../utils/formBuilderDraft'
import { AdminTaskReportView } from '../components/admin/AdminTaskReportView'
import { TaskFacultyAccessModal } from '../components/admin/TaskFacultyAccessModal'
import { formatDateDDMMYYYY } from '../utils/date'
import type { CRProfile } from '../types/auth'
import type {
  AdminTaskListItem,
  Department,
  DepartmentClass,
  Subject,
  FacultyProfile,
  FacultyAssignment,
  AcademicYear,
} from '../types'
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
  Building2,
  Plus,
  ChevronRight,
  Database,
  UploadCloud,
  RefreshCw,
  GraduationCap,
  UserX,
  UserCheck,
  EyeOff,
  Eye,
  Layers,
  Calendar,
  Mail,
  ArrowLeft,
  ClipboardList,
  BarChart3,
  ShieldCheck,
} from 'lucide-react'

import {
  validateRollNumberConfig,
  getRollNumberPreview,
  padRollNumber,
} from '../utils/rollNumber'

type AdminTab = 'crs' | 'departments' | 'faculty' | 'tasks'

interface RollNumbersPreviewProps {
  deptCode: string
  startingRollNo: string
  endingRollNo: string
  leDeptCode?: string
  leStartingRollNo?: string
  leEndingRollNo?: string
}

const RollNumbersPreview: React.FC<RollNumbersPreviewProps> = ({
  deptCode,
  startingRollNo,
  endingRollNo,
  leDeptCode,
  leStartingRollNo,
  leEndingRollNo,
}) => {
  const result = useMemo(() => {
    return validateRollNumberConfig({
      deptCode,
      startingRollNo,
      endingRollNo,
      leDeptCode,
      leStartingRollNo,
      leEndingRollNo,
    })
  }, [deptCode, startingRollNo, endingRollNo, leDeptCode, leStartingRollNo, leEndingRollNo])

  const cleanDept = (deptCode || '').trim().toUpperCase()
  const cleanLeDept = (leDeptCode || '').trim().toUpperCase()

  const regularRolls = useMemo(() => {
    if (!result.isValid || !cleanDept) return []
    return result.generatedRolls.filter((r) => r.startsWith(cleanDept))
  }, [result, cleanDept])

  const leRolls = useMemo(() => {
    if (!result.isValid || !cleanLeDept) return []
    return result.generatedRolls.filter((r) => r.startsWith(cleanLeDept))
  }, [result, cleanLeDept])

  const regularPreview = useMemo(() => getRollNumberPreview(regularRolls, 3), [regularRolls])
  const lePreview = useMemo(() => getRollNumberPreview(leRolls, 3), [leRolls])

  if (!deptCode && !startingRollNo && !endingRollNo) {
    return (
      <div className="p-3.5 bg-slate-50 border border-dashed border-slate-200 rounded-xl text-xs text-slate-500">
        Enter department code and roll ranges above to preview generated roll numbers.
      </div>
    )
  }

  if (!result.isValid) {
    return (
      <div className="p-3.5 bg-amber-50/60 border border-amber-200 rounded-xl text-xs text-amber-800 flex items-start gap-2">
        <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
        <div>
          <span className="font-semibold">Configuration Incomplete / Invalid:</span>{' '}
          {result.error}
        </div>
      </div>
    )
  }

  return (
    <div className="p-4 bg-slate-50/90 border border-slate-200 rounded-2xl space-y-3">
      <div className="flex items-center justify-between">
        <span className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
          <Hash className="w-3.5 h-3.5 text-emerald-600" />
          Generated Roll Numbers Preview
        </span>
        <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
          Total: {result.totalCount} Students
        </span>
      </div>

      <div className="space-y-2">
        {/* Regular Students */}
        <div>
          <div className="flex items-center justify-between text-[11px] mb-1">
            <span className="font-bold text-slate-700">Regular Students ({result.regularCount})</span>
            <span className="text-[10px] text-slate-500">Grid: last 3 digits</span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px]">
            {regularPreview.items.map((roll, idx) =>
              roll === '...' ? (
                <span key={idx} className="px-2 py-0.5 text-slate-400 font-bold select-none">
                  ...
                </span>
              ) : (
                <span
                  key={idx}
                  className="px-2 py-0.5 bg-white border border-slate-200 rounded-md text-slate-800 font-semibold shadow-2xs"
                >
                  {roll}
                </span>
              )
            )}
          </div>
        </div>

        {/* Lateral Entry Students */}
        {cleanLeDept && result.leCount > 0 && (
          <div className="pt-2 border-t border-slate-200/60">
            <div className="flex items-center justify-between text-[11px] mb-1">
              <span className="font-bold text-emerald-800">
                Lateral Entry Students ({result.leCount})
              </span>
              <span className="text-[10px] text-emerald-700">Grid: L + last 3 digits</span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px]">
              {lePreview.items.map((roll, idx) =>
                roll === '...' ? (
                  <span key={idx} className="px-2 py-0.5 text-slate-400 font-bold select-none">
                    ...
                  </span>
                ) : (
                  <span
                    key={idx}
                    className="px-2 py-0.5 bg-emerald-50 border border-emerald-200 rounded-md text-emerald-900 font-semibold shadow-2xs"
                  >
                    {roll}
                  </span>
                )
              )}
            </div>
          </div>
        )}
      </div>

      <div className="text-[11px] text-slate-600 font-medium pt-1 border-t border-slate-200/60">
        Summary: <span className="font-bold text-slate-900">{result.regularCount} Regular</span>
        {result.leCount > 0 && (
          <>
            {' '}+ <span className="font-bold text-emerald-700">{result.leCount} Lateral Entry</span>
          </>
        )}{' '}
        = <span className="font-extrabold text-slate-900">{result.totalCount} Students</span>
      </div>
    </div>
  )
}

export const AdminPage: React.FC = () => {
  const navigate = useNavigate()
  const { user, profile, role, isAdminDev, adminLogin, adminLogout, signOut, isLoading: authLoading } = useAuth()

  // Navigation tab
  const [searchParams, setSearchParams] = useSearchParams()
  const urlAdminTab = searchParams.get('tab') as AdminTab | null
  const urlAdminTaskId = searchParams.get('task')
  const [activeTab, setActiveTab] = useState<AdminTab>(() =>
    urlAdminTab && ['crs', 'departments', 'faculty', 'tasks'].includes(urlAdminTab)
      ? urlAdminTab
      : 'crs'
  )

  // Login form state (dev/test admin login)
  const [adminUsername, setAdminUsername] = useState('')
  const [adminPassword, setAdminPassword] = useState('')
  const [loginError, setLoginError] = useState<string | null>(null)

  // Forgot password state
  const [isForgotPasswordMode, setIsForgotPasswordMode] = useState(false)
  const [forgotEmail, setForgotEmail] = useState('')
  const [isSendingReset, setIsSendingReset] = useState(false)
  const [forgotError, setForgotError] = useState<string | null>(null)
  const [forgotSuccess, setForgotSuccess] = useState<string | null>(null)

  // CR Users State
  const [crList, setCrList] = useState<CRProfile[]>([])
  const [searchQuery, setSearchQuery] = useState('')
  const [isLoadingList, setIsLoadingList] = useState(false)
  const [listError, setListError] = useState<string | null>(null)

  // Departments & Classes State
  const [departments, setDepartments] = useState<Department[]>([])
  const [departmentClasses, setDepartmentClasses] = useState<DepartmentClass[]>([])
  const [isLoadingDepts, setIsLoadingDepts] = useState(false)
  const [deptError, setDeptError] = useState<string | null>(null)

  // Faculty State
  const [facultyList, setFacultyList] = useState<FacultyProfile[]>([])
  const [isLoadingFaculty, setIsLoadingFaculty] = useState(false)
  const [facultyError, setFacultyError] = useState<string | null>(null)
  const [facultySearchQuery, setFacultySearchQuery] = useState('')
  const [facultyDeptFilter, setFacultyDeptFilter] = useState<string>('all')
  const [facultyStatusFilter, setFacultyStatusFilter] = useState<'all' | 'active' | 'deactivated'>('all')
  const [togglingFacultyId, setTogglingFacultyId] = useState<string | null>(null)

  // Admin Tasks State
  const [adminTasks, setAdminTasks] = useState<AdminTaskListItem[]>([])
  const [isLoadingAdminTasks, setIsLoadingAdminTasks] = useState(false)
  const [adminTaskSearch, setAdminTaskSearch] = useState('')
  const [selectedAdminTaskId, setSelectedAdminTaskId] = useState<string | null>(() => urlAdminTaskId)
  const pushedTaskReportRef = useRef(0)

  useEffect(() => {
    const onPopState = () => {
      if (pushedTaskReportRef.current > 0) {
        pushedTaskReportRef.current -= 1
      }
    }
    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [])

  useEffect(() => {
    if (urlAdminTaskId) {
      setActiveTab('tasks')
      setSelectedAdminTaskId(urlAdminTaskId)
    } else {
      setSelectedAdminTaskId(null)
      if (urlAdminTab && ['crs', 'departments', 'faculty', 'tasks'].includes(urlAdminTab)) {
        setActiveTab(urlAdminTab)
      }
    }
  }, [urlAdminTab, urlAdminTaskId])

  const openAdminTaskReport = (taskId: string) => {
    setActiveTab('tasks')
    setSelectedAdminTaskId(taskId)
    pushedTaskReportRef.current += 1
    setSearchParams({ tab: 'tasks', task: taskId })
  }

  const closeAdminTaskReport = () => {
    setSelectedAdminTaskId(null)
    if (pushedTaskReportRef.current > 0) {
      navigate(-1)
    } else {
      setSearchParams({ tab: 'tasks' }, { replace: true })
    }
  }
  const [isCreateTaskModalOpen, setIsCreateTaskModalOpen] = useState(false)
  const [resumedAdminTaskDraft, setResumedAdminTaskDraft] = useState<FormBuilderDraft | null>(null)
  const [deletingAdminTaskId, setDeletingAdminTaskId] = useState<string | null>(null)
  const [facultyAccessTask, setFacultyAccessTask] = useState<AdminTaskListItem | null>(null)

  useEffect(() => {
    const draft = loadFormBuilderDraft()
    if (draft?.role === 'admin' && draft.reopenModalOnReturn) {
      setResumedAdminTaskDraft(draft)
      setIsCreateTaskModalOpen(true)
      saveFormBuilderDraft({ ...draft, reopenModalOnReturn: false })
    }

    try {
      const rawSuccess = sessionStorage.getItem('seer_form_builder_success')
      if (rawSuccess) {
        const parsed = JSON.parse(rawSuccess) as { role?: string; message?: string }
        if (parsed.role === 'admin' && parsed.message) {
          setDashboardAlert({ type: 'success', message: parsed.message })
          sessionStorage.removeItem('seer_form_builder_success')
        }
      }
    } catch {
      // ignore
    }
  }, [])

  const handleSwitchAdminTaskToForm = (payload: AdminTaskDraftPayload) => {
    const existingDraft = loadFormBuilderDraft()
    saveFormBuilderDraft({
      id: existingDraft?.role === 'admin' ? existingDraft.id : createDraftId(),
      role: 'admin',
      returnPath: `${window.location.pathname}${window.location.search}`,
      name: payload.name,
      description: payload.description,
      dueDate: payload.dueDate,
      assignedTo: payload.assignedTo,
      subjectId: payload.subjectId,
      subjectLabel: payload.subjectLabel,
      departmentId: payload.departmentId,
      departmentName: payload.departmentName,
      yearId: payload.yearId,
      yearName: payload.yearName,
      classIds: payload.classIds,
      classTargets: payload.classTargets,
      isAllClasses: payload.isAllClasses,
      facultyAccessIds: payload.facultyAccessIds,
      formInstructions: existingDraft?.role === 'admin' ? existingDraft.formInstructions : '',
      formQuestions: existingDraft?.role === 'admin' ? existingDraft.formQuestions : [],
      reopenModalOnReturn: false,
      updatedAt: Date.now(),
    })
    setIsCreateTaskModalOpen(false)
    navigate('/form-builder')
  }

  // Toast / Alert banner
  const [dashboardAlert, setDashboardAlert] = useState<{ type: 'success' | 'error'; message: string } | null>(null)

  // Migration & Supabase sync state
  const [migrationSummary, setMigrationSummary] = useState<MigrationSummary>(() =>
    adminService.checkLocalAdminData()
  )
  const [isMigrating, setIsMigrating] = useState(false)
  const [migrationProgress, setMigrationProgress] = useState<string>('')
  const [migrationResult, setMigrationResult] = useState<MigrationResult | null>(null)
  const [isMigrationModalOpen, setIsMigrationModalOpen] = useState(false)

  const handleRunMigration = async () => {
    try {
      setIsMigrating(true)
      setMigrationProgress('Initializing migration and preserving backup...')
      const res = await adminService.migrateAllLocalAdminDataToSupabase({
        archiveLocalAfterSuccess: true,
        onProgress: (step) => setMigrationProgress(step),
      })
      setMigrationResult(res)
      setIsMigrationModalOpen(true)
      setMigrationSummary(adminService.checkLocalAdminData())
      // Immediate refresh of authoritative data from Supabase
      await loadAllData()
      if (res.success) {
        setDashboardAlert({
          type: 'success',
          message: 'All local admin records successfully persisted in Supabase database!',
        })
      } else {
        setDashboardAlert({
          type: 'error',
          message: `Migration finished with ${res.errors.length} issue(s). Click "Cloud Database Sync" to review.`,
        })
      }
    } catch (err: any) {
      setDashboardAlert({
        type: 'error',
        message: `Migration failed: ${err.message || 'Unknown error'}`,
      })
    } finally {
      setIsMigrating(false)
      setMigrationProgress('')
    }
  }

  // ----------------------------------------------------
  // Modals State
  // ----------------------------------------------------

  // 1. Add CR Modal
  const [isAddModalOpen, setIsAddModalOpen] = useState(false)
  const [isSubmittingUser, setIsSubmittingUser] = useState(false)
  const [addError, setAddError] = useState<string | null>(null)
  const [newUserData, setNewUserData] = useState({
    name: '',
    departmentId: '',
    classId: '',
    className: '',
    username: '',
    password: '',
    role: 'cr' as const,
  })
  const [createdConfirmation, setCreatedConfirmation] = useState<{
    username: string
  } | null>(null)

  // 2. Edit CR Modal
  const [editTargetUser, setEditTargetUser] = useState<CRProfile | null>(null)
  const [editUserData, setEditUserData] = useState({
    name: '',
    departmentId: '',
    classId: '',
    className: '',
    username: '',
  })
  const [isSubmittingEdit, setIsSubmittingEdit] = useState(false)
  const [editError, setEditError] = useState<string | null>(null)
  const [editSuccessMsg, setEditSuccessMsg] = useState<string | null>(null)

  // 2b. Edit Roll Number Configuration Modal
  const [editRollTargetUser, setEditRollTargetUser] = useState<CRProfile | null>(null)
  const [rollConfigData, setRollConfigData] = useState({
    deptCode: '',
    startingRollNo: '',
    endingRollNo: '',
    leDeptCode: '',
    leStartingRollNo: '',
    leEndingRollNo: '',
  })
  const [isSubmittingRollConfig, setIsSubmittingRollConfig] = useState(false)
  const [rollConfigError, setRollConfigError] = useState<string | null>(null)
  const [rollConfigSuccessMsg, setRollConfigSuccessMsg] = useState<string | null>(null)

  // 3. Reset Temporary Password Modal
  const [resetTargetUser, setResetTargetUser] = useState<CRProfile | null>(null)
  const [newTempPassword, setNewTempPassword] = useState('')
  const [isResettingPassword, setIsResettingPassword] = useState(false)
  const [resetError, setResetError] = useState<string | null>(null)
  const [resetSuccessMsg, setResetSuccessMsg] = useState<string | null>(null)

  // 4. Delete CR Modal
  const [deleteTargetUser, setDeleteTargetUser] = useState<CRProfile | null>(null)
  const [isDeletingUser, setIsDeletingUser] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)

  // 5. Create Department Modal
  const [isCreateDeptModalOpen, setIsCreateDeptModalOpen] = useState(false)
  const [newDeptName, setNewDeptName] = useState('')
  const [newDeptCode, setNewDeptCode] = useState('')
  const [isSubmittingDept, setIsSubmittingDept] = useState(false)
  const [createDeptError, setCreateDeptError] = useState<string | null>(null)

  // 6. Edit Department Modal
  const [editTargetDept, setEditTargetDept] = useState<Department | null>(null)
  const [editDeptName, setEditDeptName] = useState('')
  const [editDeptCode, setEditDeptCode] = useState('')
  const [isSubmittingEditDept, setIsSubmittingEditDept] = useState(false)
  const [editDeptError, setEditDeptError] = useState<string | null>(null)

  // 7. Delete Department Modal
  const [deleteTargetDept, setDeleteTargetDept] = useState<Department | null>(null)
  const [isDeletingDept, setIsDeletingDept] = useState(false)
  const [deleteDeptError, setDeleteDeptError] = useState<string | null>(null)

  // 8. Faculty Account Management State
  const [isAddFacultyModalOpen, setIsAddFacultyModalOpen] = useState(false)
  const [editTargetFaculty, setEditTargetFaculty] = useState<FacultyProfile | null>(null)
  const [isSubmittingFaculty, setIsSubmittingFaculty] = useState(false)
  const [facultyFormError, setFacultyFormError] = useState<string | null>(null)

  // Faculty Form Inputs
  const [facultyFormName, setFacultyFormName] = useState('')
  const [facultyFormUsername, setFacultyFormUsername] = useState('')
  const [facultyFormPassword, setFacultyFormPassword] = useState('')
  const [facultyFormShowPassword, setFacultyFormShowPassword] = useState(false)
  const [selectedDeptIds, setSelectedDeptIds] = useState<string[]>([])
  const [selectedYearIds, setSelectedYearIds] = useState<{ deptId: string; yearId: string }[]>([])
  const [selectedSubjIds, setSelectedSubjIds] = useState<{ deptId: string; yearId: string; subjectId: string }[]>([])

  // Dependent Options Caches
  const [academicYearsMap, setAcademicYearsMap] = useState<Record<string, AcademicYear[]>>({})
  const [subjectsMap, setSubjectsMap] = useState<Record<string, Subject[]>>({})
  const [loadingDeptYears, setLoadingDeptYears] = useState<Record<string, boolean>>({})
  const [loadingYearDetails, setLoadingYearDetails] = useState<Record<string, boolean>>({})

  // 9. Reset Faculty Password Modal
  const [resetTargetFaculty, setResetTargetFaculty] = useState<FacultyProfile | null>(null)
  const [resetFacultyPasswordInput, setResetFacultyPasswordInput] = useState('')
  const [isResettingFacultyPassword, setIsResettingFacultyPassword] = useState(false)

  const [resetFacultyPasswordError, setResetFacultyPasswordError] = useState<string | null>(null)

  // 10. Delete Faculty Confirmation Modal
  const [deleteTargetFaculty, setDeleteTargetFaculty] = useState<FacultyProfile | null>(null)
  const [isDeletingFaculty, setIsDeletingFaculty] = useState(false)
  const [deleteFacultyError, setDeleteFacultyError] = useState<string | null>(null)

  useBodyScrollLock(
    Boolean(
      isAddModalOpen ||
        createdConfirmation ||
        editTargetUser ||
        editRollTargetUser ||
        isCreateDeptModalOpen ||
        editTargetDept ||
        deleteTargetDept ||
        isAddFacultyModalOpen ||
        resetTargetFaculty ||
        deleteTargetFaculty ||
        deleteTargetUser ||
        resetTargetUser ||
        isMigrationModalOpen
    )
  )

  // ----------------------------------------------------
  // Data Fetching
  // ----------------------------------------------------

  const loadCRUsers = useCallback(async () => {
    try {
      setIsLoadingList(true)
      setListError(null)
      const data = await adminService.getCRProfiles()
      setCrList(data.filter((profile) => profile.role?.toLowerCase() !== 'admin'))
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to fetch CR accounts.'
      setListError(msg)
    } finally {
      setIsLoadingList(false)
    }
  }, [])

  const loadDepartmentsAndSections = useCallback(async () => {
    try {
      setIsLoadingDepts(true)
      setDeptError(null)
      const deptData = await adminService.getDepartments()
      setDepartments(deptData)
      if (deptData.length > 0) {
        const classLists = await Promise.all(
          deptData.map((d) => departmentClassService.getAllClassesForDepartment(d.id).catch(() => []))
        )
        setDepartmentClasses(classLists.flat())
      } else {
        setDepartmentClasses([])
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to fetch departments.'
      setDeptError(msg)
    } finally {
      setIsLoadingDepts(false)
    }
  }, [])

  const loadFaculty = useCallback(async () => {
    try {
      setIsLoadingFaculty(true)
      setFacultyError(null)
      const data = await adminService.getFacultyList()
      setFacultyList(data)
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to fetch faculty accounts.'
      setFacultyError(msg)
    } finally {
      setIsLoadingFaculty(false)
    }
  }, [])

  const filteredFaculty = useMemo(() => {
    return facultyList.filter((fac) => {
      if (facultyDeptFilter !== 'all' && !fac.departmentIds.includes(facultyDeptFilter)) {
        return false
      }
      if (facultyStatusFilter === 'active' && !fac.isActive) {
        return false
      }
      if (facultyStatusFilter === 'deactivated' && fac.isActive) {
        return false
      }
      if (facultySearchQuery.trim()) {
        const q = facultySearchQuery.toLowerCase().trim()
        if (
          !fac.name.toLowerCase().includes(q) &&
          !fac.username.toLowerCase().includes(q)
        ) {
          return false
        }
      }
      return true
    })
  }, [facultyList, facultyDeptFilter, facultyStatusFilter, facultySearchQuery])

  const loadAdminTasks = useCallback(async () => {
    try {
      setIsLoadingAdminTasks(true)
      const list = await taskApiService.getAdminTasks()
      setAdminTasks(list)
    } catch (err) {
      console.error('Failed to load admin tasks:', err)
    } finally {
      setIsLoadingAdminTasks(false)
    }
  }, [])

  const loadAllData = useCallback(async () => {
    await Promise.all([loadCRUsers(), loadDepartmentsAndSections(), loadFaculty(), loadAdminTasks()])
    setMigrationSummary(adminService.checkLocalAdminData())
  }, [loadCRUsers, loadDepartmentsAndSections, loadFaculty, loadAdminTasks])

  useEffect(() => {
    if (isAdminDev || role === 'admin') {
      loadAllData()
    }
  }, [isAdminDev, role, loadAllData])

  // Handle admin login
  const [isLoggingIn, setIsLoggingIn] = useState(false)
  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoginError(null)
    setIsLoggingIn(true)
    try {
      const success = await adminLogin(adminUsername, adminPassword)
      if (!success) {
        setLoginError('Invalid Administrator credentials.')
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Invalid Administrator credentials.'
      setLoginError(msg)
    } finally {
      setIsLoggingIn(false)
    }
  }

  const handleForgotPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setForgotError(null)
    setForgotSuccess(null)

    const cleanEmail = forgotEmail.trim().toLowerCase()
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setForgotError('Please enter a valid email address.')
      return
    }

    setIsSendingReset(true)
    try {
      await authService.requestAdminPasswordReset(cleanEmail)
      setForgotSuccess('If this email is registered, a password reset link has been sent.')
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Unable to send password reset email right now. Please try again later.'
      setForgotError(msg)
    } finally {
      setIsSendingReset(false)
    }
  }

  // ----------------------------------------------------
  // Department Actions
  // ----------------------------------------------------

  const handleOpenCreateDept = () => {
    setNewDeptName('')
    setNewDeptCode('')
    setCreateDeptError(null)
    setIsCreateDeptModalOpen(true)
  }

  const handleCreateDepartment = async (e: React.FormEvent) => {
    e.preventDefault()
    setCreateDeptError(null)

    const cleanName = newDeptName.trim()
    if (!cleanName) {
      setCreateDeptError('Department name is required.')
      return
    }

    // Prevent duplicate department name (case-insensitive)
    const duplicateName = departments.some(
      (d) => d.name.trim().toLowerCase() === cleanName.toLowerCase()
    )
    if (duplicateName) {
      setCreateDeptError(`A department with the name "${cleanName}" already exists.`)
      return
    }

    // Prevent duplicate department code (case-insensitive) if provided
    const cleanCode = newDeptCode.trim().toUpperCase() || null
    if (cleanCode) {
      const duplicateCode = departments.some(
        (d) => (d.code && d.code.trim().toUpperCase() === cleanCode) ||
               (d.name.trim().toUpperCase() === cleanCode)
      )
      if (duplicateCode) {
        setCreateDeptError(`A department with the short code "${cleanCode}" already exists.`)
        return
      }
    }

    try {
      setIsSubmittingDept(true)
      const res = await adminService.createDepartment(cleanName, cleanCode)
      setDepartments((prev) => [...prev, res.department].sort((a, b) => a.name.localeCompare(b.name)))
      setIsCreateDeptModalOpen(false)
      setDashboardAlert({
        type: 'success',
        message: `Department "${res.department.name}" created successfully.`,
      })
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to create department.'
      setCreateDeptError(msg)
    } finally {
      setIsSubmittingDept(false)
    }
  }

  const handleOpenEditDept = (dept: Department) => {
    setEditTargetDept(dept)
    setEditDeptName(dept.name)
    setEditDeptCode(dept.code || '')
    setEditDeptError(null)
  }

  const handleUpdateDepartment = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editTargetDept) return
    setEditDeptError(null)

    const cleanName = editDeptName.trim()
    if (!cleanName) {
      setEditDeptError('Department name is required.')
      return
    }

    // Prevent duplicate department name against other departments (case-insensitive)
    const duplicateName = departments.some(
      (d) => d.id !== editTargetDept.id && d.name.trim().toLowerCase() === cleanName.toLowerCase()
    )
    if (duplicateName) {
      setEditDeptError(`A department with the name "${cleanName}" already exists.`)
      return
    }

    // Prevent duplicate short code against other departments (case-insensitive) if provided
    const cleanCode = editDeptCode.trim().toUpperCase() || null
    if (cleanCode) {
      const duplicateCode = departments.some(
        (d) => d.id !== editTargetDept.id && (
          (d.code && d.code.trim().toUpperCase() === cleanCode) ||
          (d.name.trim().toUpperCase() === cleanCode)
        )
      )
      if (duplicateCode) {
        setEditDeptError(`A department with the short code "${cleanCode}" already exists.`)
        return
      }
    }

    try {
      setIsSubmittingEditDept(true)
      const res = await adminService.updateDepartment(
        editTargetDept.id,
        {
          name: cleanName,
          code: cleanCode,
          sectionCount: editTargetDept.sectionCount,
        }
      )
      setDepartments((prev) =>
        prev.map((d) => (d.id === editTargetDept.id ? res.department : d)).sort((a, b) => a.name.localeCompare(b.name))
      )
      // Refresh sections & CRs
      await Promise.all([loadDepartmentsAndSections(), loadCRUsers()])
      setEditTargetDept(null)
      setDashboardAlert({
        type: 'success',
        message: `Department "${res.department.name}" updated successfully.`,
      })
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to update department.'
      setEditDeptError(msg)
    } finally {
      setIsSubmittingEditDept(false)
    }
  }

  const handleDeleteDepartment = async () => {
    if (!deleteTargetDept) return
    try {
      setIsDeletingDept(true)
      setDeleteDeptError(null)
      await adminService.deleteDepartment(deleteTargetDept.id)
      setDepartments((prev) => prev.filter((d) => d.id !== deleteTargetDept.id))
      setDepartmentClasses((prev) => prev.filter((c) => c.departmentId !== deleteTargetDept.id))
      const deptName = deleteTargetDept.name
      setDeleteTargetDept(null)
      setDashboardAlert({
        type: 'success',
        message: `Department "${deptName}" deleted successfully.`,
      })
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to delete department.'
      setDeleteDeptError(msg)
    } finally {
      setIsDeletingDept(false)
    }
  }

  // ----------------------------------------------------
  // Faculty Actions & Dependent Options
  // ----------------------------------------------------

  const loadOptionsForYear = useCallback(async (deptId: string, yearId: string) => {
    if (!deptId || !yearId) return
    const key = `${deptId}:${yearId}`
    setLoadingYearDetails((prev) => ({ ...prev, [key]: true }))
    try {
      const subjs = await adminService.getSubjectsForYear(deptId, yearId)
      setSubjectsMap((prev) => ({ ...prev, [key]: subjs }))
    } catch (err) {
      console.error(`Failed to load subjects for ${key}:`, err)
    } finally {
      setLoadingYearDetails((prev) => ({ ...prev, [key]: false }))
    }
  }, [])

  const loadOptionsForDept = useCallback(async (deptId: string) => {
    if (!deptId) return
    setLoadingDeptYears((prev) => ({ ...prev, [deptId]: true }))
    try {
      const years = await adminService.getYearsByDepartment(deptId)
      setAcademicYearsMap((prev) => ({ ...prev, [deptId]: years }))

      // Normalize any legacy yearId (e.g. year name) to the canonical academic_years.id
      if (years.length > 0) {
        const yearIdMap = new Map<string, string>()
        for (const yr of years) {
          yearIdMap.set(yr.id, yr.id)
          if (yr.name) {
            yearIdMap.set(yr.name.trim().toLowerCase(), yr.id)
          }
        }
        setSelectedYearIds((prev) => {
          let changed = false
          const next = prev.map((entry) => {
            if (entry.deptId !== deptId) return entry
            const canonical = yearIdMap.get(entry.yearId) || yearIdMap.get(entry.yearId.trim().toLowerCase())
            if (canonical && canonical !== entry.yearId) {
              changed = true
              return { ...entry, yearId: canonical }
            }
            return entry
          })
          return changed ? next : prev
        })
        setSelectedSubjIds((prev) => {
          let changed = false
          const next = prev.map((entry) => {
            if (entry.deptId !== deptId) return entry
            const canonical = yearIdMap.get(entry.yearId) || yearIdMap.get(entry.yearId.trim().toLowerCase())
            if (canonical && canonical !== entry.yearId) {
              changed = true
              return { ...entry, yearId: canonical }
            }
            return entry
          })
          return changed ? next : prev
        })
      }
    } catch (err) {
      console.error(`Failed to load academic years for department ${deptId}:`, err)
    } finally {
      setLoadingDeptYears((prev) => ({ ...prev, [deptId]: false }))
    }
  }, [])

  // Ensure subjects are loaded after normalized year selections commit
  useEffect(() => {
    if (!isAddFacultyModalOpen) return
    for (const { deptId, yearId } of selectedYearIds) {
      const years = academicYearsMap[deptId]
      if (!years || !years.some((y) => y.id === yearId)) continue
      const key = `${deptId}:${yearId}`
      if (subjectsMap[key] === undefined && !loadingYearDetails[key]) {
        loadOptionsForYear(deptId, yearId)
      }
    }
  }, [
    isAddFacultyModalOpen,
    selectedYearIds,
    academicYearsMap,
    subjectsMap,
    loadingYearDetails,
    loadOptionsForYear,
  ])

  const handleOpenAddFaculty = useCallback(() => {
    setFacultyFormName('')
    setFacultyFormUsername('')
    setFacultyFormPassword('')
    setFacultyFormShowPassword(false)
    setSelectedDeptIds([])
    setSelectedYearIds([])
    setSelectedSubjIds([])
    setFacultyFormError(null)
    setEditTargetFaculty(null)
    setIsAddFacultyModalOpen(true)
  }, [])

  const handleOpenEditFaculty = useCallback(
    (faculty: FacultyProfile) => {
      setEditTargetFaculty(faculty)
      setFacultyFormName(faculty.name)
      setFacultyFormUsername(faculty.username)
      setFacultyFormPassword('')
      setFacultyFormShowPassword(false)

      const deptSet = new Set<string>(faculty.departmentIds || [])
      const yList: { deptId: string; yearId: string }[] = []
      const sList: { deptId: string; yearId: string; subjectId: string }[] = []

      // 1. Read structured yearIds if returned by admin-api / faculty-api
      for (const y of (faculty.yearIds || []) as unknown as Array<{ deptId?: string; departmentId?: string; yearId?: string } | string>) {
        if (typeof y === 'object' && y !== null) {
          const dId = y.deptId || y.departmentId
          const yId = y.yearId
          if (dId && yId) {
            deptSet.add(dId)
            if (!yList.some((item) => item.deptId === dId && item.yearId === yId)) {
              yList.push({ deptId: dId, yearId: yId })
            }
          }
        }
      }

      // 2. Read structured subjectIds if returned by admin-api / faculty-api
      for (const s of (faculty.subjectIds || []) as unknown as Array<{ deptId?: string; departmentId?: string; yearId?: string; subjectId?: string } | string>) {
        if (typeof s === 'object' && s !== null) {
          const dId = s.deptId || s.departmentId
          const yId = s.yearId
          const sId = s.subjectId
          if (dId && yId && sId) {
            deptSet.add(dId)
            if (!yList.some((item) => item.deptId === dId && item.yearId === yId)) {
              yList.push({ deptId: dId, yearId: yId })
            }
            if (!sList.some((item) => item.deptId === dId && item.yearId === yId && item.subjectId === sId)) {
              sList.push({ deptId: dId, yearId: yId, subjectId: sId })
            }
          }
        }
      }

      // 3. Also read unified assignments array
      for (const a of faculty.assignments || []) {
        if (a.departmentId) {
          deptSet.add(a.departmentId)
        }
        if (a.departmentId && a.yearId) {
          if (!yList.some((y) => y.deptId === a.departmentId && y.yearId === a.yearId)) {
            yList.push({ deptId: a.departmentId, yearId: a.yearId })
          }
          if (a.subjectId) {
            if (!sList.some((s) => s.deptId === a.departmentId && s.yearId === a.yearId && s.subjectId === a.subjectId)) {
              sList.push({ deptId: a.departmentId, yearId: a.yearId, subjectId: a.subjectId })
            }
          }
        }
      }

      const nextDeptIds = Array.from(deptSet)
      setSelectedDeptIds(nextDeptIds)
      setSelectedYearIds(yList)
      setSelectedSubjIds(sList)
      setFacultyFormError(null)
      setIsAddFacultyModalOpen(true)

      // Preload options for all assigned departments and years
      for (const deptId of nextDeptIds) {
        loadOptionsForDept(deptId)
        const deptYears = yList.filter((y) => y.deptId === deptId)
        for (const y of deptYears) {
          loadOptionsForYear(deptId, y.yearId)
        }
      }
    },
    [loadOptionsForDept, loadOptionsForYear]
  )

  const handleToggleDept = (deptId: string) => {
    setSelectedDeptIds((prev) => {
      const isSelected = prev.includes(deptId)
      if (isSelected) {
        setSelectedYearIds((yPrev) => yPrev.filter((y) => y.deptId !== deptId))
        setSelectedSubjIds((sPrev) => sPrev.filter((s) => s.deptId !== deptId))
        return prev.filter((id) => id !== deptId)
      } else {
        loadOptionsForDept(deptId)
        return [...prev, deptId]
      }
    })
  }

  const handleToggleYear = (deptId: string, yearId: string) => {
    setSelectedYearIds((prev) => {
      const exists = prev.some((y) => y.deptId === deptId && y.yearId === yearId)
      if (exists) {
        setSelectedSubjIds((sPrev) => sPrev.filter((s) => !(s.deptId === deptId && s.yearId === yearId)))
        return prev.filter((y) => !(y.deptId === deptId && y.yearId === yearId))
      } else {
        loadOptionsForYear(deptId, yearId)
        return [...prev, { deptId, yearId }]
      }
    })
  }

  const handleToggleSubject = (deptId: string, yearId: string, subjectId: string) => {
    setSelectedSubjIds((prev) => {
      const exists = prev.some((s) => s.deptId === deptId && s.yearId === yearId && s.subjectId === subjectId)
      if (exists) {
        return prev.filter((s) => !(s.deptId === deptId && s.yearId === yearId && s.subjectId === subjectId))
      } else {
        return [...prev, { deptId, yearId, subjectId }]
      }
    })
  }

  const handleSelectAllSubjects = (deptId: string, yearId: string, subjs: Subject[]) => {
    setSelectedSubjIds((prev) => {
      const existing = prev.filter((s) => !(s.deptId === deptId && s.yearId === yearId))
      const toAdd = subjs.map((s) => ({ deptId, yearId, subjectId: s.id }))
      return [...existing, ...toAdd]
    })
  }

  const handleClearSubjects = (deptId: string, yearId: string) => {
    setSelectedSubjIds((prev) => prev.filter((s) => !(s.deptId === deptId && s.yearId === yearId)))
  }

  const handleSaveFaculty = async (e: React.FormEvent) => {
    e.preventDefault()
    if (isSubmittingFaculty) return
    setFacultyFormError(null)

    const cleanName = facultyFormName.trim()
    const cleanUsername = facultyFormUsername.trim().toLowerCase()
    const password = facultyFormPassword

    if (!cleanName) {
      setFacultyFormError('Faculty name cannot be empty.')
      return
    }
    if (!cleanUsername) {
      setFacultyFormError('Username cannot be empty.')
      return
    }
    if (!/^[a-z0-9_.-]{2,50}$/.test(cleanUsername)) {
      setFacultyFormError(
        'Username must be 2-50 characters with only lowercase letters, numbers, underscores, hyphens, or dots.'
      )
      return
    }

    const duplicateUsername = facultyList.some(
      (f) => f.id !== editTargetFaculty?.id && f.username.toLowerCase() === cleanUsername
    )
    if (duplicateUsername) {
      setFacultyFormError(`Username "@${cleanUsername}" is already taken by another faculty member.`)
      return
    }

    if (!editTargetFaculty) {
      if (!password || password.length < 6) {
        setFacultyFormError('Initial password must be at least 6 characters long.')
        return
      }
    }

    if (selectedDeptIds.length === 0) {
      setFacultyFormError('Please assign at least one department to the faculty member.')
      return
    }

    // Build unified assignments array
    const assignments: FacultyAssignment[] = []

    for (const deptId of selectedDeptIds) {
      const deptYears = selectedYearIds.filter((y) => y.deptId === deptId)
      if (deptYears.length === 0) {
        assignments.push({ departmentId: deptId, yearId: '' })
        continue
      }

      for (const y of deptYears) {
        const ySubjs = selectedSubjIds.filter((s) => s.deptId === deptId && s.yearId === y.yearId)

        for (const s of ySubjs) {
          assignments.push({
            departmentId: deptId,
            yearId: y.yearId,
            subjectId: s.subjectId,
          })
        }

        if (ySubjs.length === 0) {
          assignments.push({
            departmentId: deptId,
            yearId: y.yearId,
          })
        }
      }
    }

    try {
      setIsSubmittingFaculty(true)
      if (editTargetFaculty) {
        const updated = await adminService.updateFaculty(editTargetFaculty.id, {
          name: cleanName,
          username: cleanUsername,
          departmentIds: selectedDeptIds,
          assignments,
        })
        await loadFaculty()
        setIsAddFacultyModalOpen(false)
        setEditTargetFaculty(null)
        setDashboardAlert({
          type: 'success',
          message: `Faculty account "@${updated.username}" updated successfully.`,
        })
      } else {
        const created = await adminService.createFaculty({
          name: cleanName,
          username: cleanUsername,
          password,
          departmentIds: selectedDeptIds,
          assignments,
        })
        await loadFaculty()
        setIsAddFacultyModalOpen(false)
        setDashboardAlert({
          type: 'success',
          message: `Faculty account "@${created.username}" created successfully.`,
        })
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to save faculty account.'
      setFacultyFormError(msg)
    } finally {
      setIsSubmittingFaculty(false)
    }
  }

  const handleToggleFacultyStatus = async (faculty: FacultyProfile) => {
    try {
      setTogglingFacultyId(faculty.id)
      const updated = await adminService.toggleFacultyStatus(faculty.id)
      await loadFaculty()
      setDashboardAlert({
        type: 'success',
        message: `Faculty account "@${updated.username}" is now ${updated.isActive ? 'Active' : 'Deactivated'}.`,
      })
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to toggle faculty status.'
      setDashboardAlert({
        type: 'error',
        message: msg,
      })
    } finally {
      setTogglingFacultyId(null)
    }
  }

  const handleResetFacultyPassword = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!resetTargetFaculty) return
    setResetFacultyPasswordError(null)

    if (!resetFacultyPasswordInput || resetFacultyPasswordInput.length < 6) {
      setResetFacultyPasswordError('New password must be at least 6 characters long.')
      return
    }

    try {
      setIsResettingFacultyPassword(true)
      await adminService.resetFacultyPassword(resetTargetFaculty.id, resetFacultyPasswordInput)
      const username = resetTargetFaculty.username
      setResetTargetFaculty(null)
      setResetFacultyPasswordInput('')
      await loadFaculty()
      setDashboardAlert({
        type: 'success',
        message: `Password for @${username} has been reset successfully.`,
      })
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to reset faculty password.'
      setResetFacultyPasswordError(msg)
    } finally {
      setIsResettingFacultyPassword(false)
    }
  }

  const handleDeleteFaculty = async () => {
    if (!deleteTargetFaculty) return
    try {
      setIsDeletingFaculty(true)
      setDeleteFacultyError(null)
      await adminService.deleteFaculty(deleteTargetFaculty.id)
      await loadFaculty()
      const username = deleteTargetFaculty.username
      setDeleteTargetFaculty(null)
      setDashboardAlert({
        type: 'success',
        message: `Faculty account "@${username}" deleted successfully.`,
      })
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to delete faculty account.'
      setDeleteFacultyError(msg)
    } finally {
      setIsDeletingFaculty(false)
    }
  }

  // ----------------------------------------------------
  // CR User Actions: Add User (Department -> Class -> Username)
  // ----------------------------------------------------

  const isClassAssignedToCR = useCallback(
    (cls: DepartmentClass, excludeCrId?: string) => {
      const clsNameLower = cls.name.trim().toLowerCase()
      return crList.some(
        (cr) =>
          cr.id !== excludeCrId &&
          ((cr.class_id && cr.class_id === cls.id) ||
            (cr.department_id === cls.departmentId &&
              cr.class_name &&
              cr.class_name.trim().toLowerCase() === clsNameLower) ||
            cr.username.trim().toLowerCase() === clsNameLower)
      )
    },
    [crList]
  )

  const handleOpenAddUser = () => {
    setAddError(null)
    const initialDeptId = departments[0]?.id || ''
    const availableClasses = departmentClasses.filter((c) => c.departmentId === initialDeptId)
    const unassignedCls = availableClasses.find((cls) => !isClassAssignedToCR(cls))
    const initialCls = unassignedCls || availableClasses[0]

    setNewUserData({
      name: '',
      departmentId: initialDeptId,
      classId: initialCls?.id || '',
      className: initialCls?.name || '',
      username: initialCls?.name || '',
      password: '',
      role: 'cr',
    })
    setIsAddModalOpen(true)
  }

  const handleDepartmentChangeInAddUser = (deptId: string) => {
    const deptClasses = departmentClasses.filter((c) => c.departmentId === deptId)
    const unassignedCls = deptClasses.find((cls) => !isClassAssignedToCR(cls))
    const selectedCls = unassignedCls || deptClasses[0]

    setNewUserData((prev) => ({
      ...prev,
      departmentId: deptId,
      classId: selectedCls?.id || '',
      className: selectedCls?.name || '',
      username: selectedCls?.name || '',
    }))
  }

  const handleClassChangeInAddUser = (clsId: string) => {
    const cls = departmentClasses.find((c) => c.id === clsId)
    setNewUserData((prev) => ({
      ...prev,
      classId: clsId,
      className: cls?.name || '',
      username: cls?.name || '',
    }))
  }

  // Check if selected class in Add User modal is already assigned
  const isSelectedAddClassAssigned = useMemo(() => {
    if (!newUserData.classId && !newUserData.username) return false
    const selectedCls = departmentClasses.find((c) => c.id === newUserData.classId)
    if (selectedCls) return isClassAssignedToCR(selectedCls)
    return crList.some(
      (cr) =>
        newUserData.username && cr.username.toLowerCase() === newUserData.username.toLowerCase()
    )
  }, [newUserData.classId, newUserData.username, departmentClasses, crList, isClassAssignedToCR])

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault()
    setAddError(null)

    if (!newUserData.name.trim()) {
      setAddError('Please enter the full name.')
      return
    }
    if (!newUserData.departmentId) {
      setAddError('Please select a Department.')
      return
    }
    if (!newUserData.classId || !newUserData.className) {
      setAddError('Please select an available Class.')
      return
    }

    // Uniqueness check
    if (isSelectedAddClassAssigned) {
      setAddError('This class already has a user assigned.')
      return
    }

    if (!newUserData.password || newUserData.password.length < 6) {
      setAddError('Initial temporary password must be at least 6 characters.')
      return
    }

    try {
      setIsSubmittingUser(true)

      // Automatic username derived from class (e.g. CSE-B, CSEH)
      const derivedUsername = newUserData.className.trim()

      await adminService.createCRUser({
        name: newUserData.name.trim(),
        username: derivedUsername,
        password: newUserData.password,
        class_name: newUserData.className.trim(),
        class_id: newUserData.classId,
        department_id: newUserData.departmentId,
        role: 'cr',
      })

      // Reset form
      setNewUserData({
        name: '',
        departmentId: '',
        classId: '',
        className: '',
        username: '',
        password: '',
        role: 'cr',
      })

      setCreatedConfirmation({
        username: derivedUsername,
      })

      await loadCRUsers()
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to create CR user.'
      setAddError(msg)
    } finally {
      setIsSubmittingUser(false)
    }
  }

  // ----------------------------------------------------
  // Edit CR Actions
  // ----------------------------------------------------

  const handleOpenEditUser = (cr: CRProfile) => {
    setEditTargetUser(cr)
    const initialDeptId = cr.department_id || (departments.find((d) => d.name === cr.department_name)?.id ?? '')
    const matchedCls = departmentClasses.find(
      (c) =>
        (cr.class_id && c.id === cr.class_id) ||
        (c.departmentId === initialDeptId &&
          cr.class_name &&
          c.name.trim().toLowerCase() === cr.class_name.trim().toLowerCase())
    )
    setEditUserData({
      name: cr.name || '',
      departmentId: initialDeptId,
      classId: matchedCls?.id || '',
      className: matchedCls?.name || cr.class_name || '',
      username: matchedCls?.name || cr.class_name || cr.username || '',
    })
    setEditError(null)
    setEditSuccessMsg(null)
  }

  const handleDepartmentChangeInEditUser = (deptId: string) => {
    const deptClasses = departmentClasses.filter((c) => c.departmentId === deptId)
    const currentOrUnassigned =
      deptClasses.find((cls) => cls.id === editUserData.classId) ||
      deptClasses.find((cls) => !isClassAssignedToCR(cls, editTargetUser?.id)) ||
      deptClasses[0]

    setEditUserData((prev) => ({
      ...prev,
      departmentId: deptId,
      classId: currentOrUnassigned?.id || '',
      className: currentOrUnassigned?.name || '',
      username: currentOrUnassigned?.name || '',
    }))
  }

  const handleClassChangeInEditUser = (clsId: string) => {
    const cls = departmentClasses.find((c) => c.id === clsId)
    setEditUserData((prev) => ({
      ...prev,
      classId: clsId,
      className: cls?.name || '',
      username: cls?.name || '', // username = class
    }))
  }

  const isSelectedEditClassAssigned = useMemo(() => {
    if (!editTargetUser || (!editUserData.classId && !editUserData.username)) return false
    const selectedCls = departmentClasses.find((c) => c.id === editUserData.classId)
    if (selectedCls) return isClassAssignedToCR(selectedCls, editTargetUser.id)
    return crList.some(
      (cr) =>
        cr.id !== editTargetUser.id &&
        editUserData.username &&
        cr.username.toLowerCase() === editUserData.username.toLowerCase()
    )
  }, [editTargetUser, editUserData.classId, editUserData.username, departmentClasses, crList, isClassAssignedToCR])

  const handleUpdateUser = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editTargetUser) return
    setEditError(null)
    setEditSuccessMsg(null)

    if (!editUserData.name.trim()) {
      setEditError('Please enter the full name.')
      return
    }
    if (isSelectedEditClassAssigned) {
      setEditError('This class already has a user assigned.')
      return
    }

    try {
      setIsSubmittingEdit(true)
      const finalUsername = editUserData.className.trim() || editUserData.username.trim()
      const classChanged =
        (editUserData.className || '').trim().toLowerCase() !==
        (editTargetUser.class_name || '').trim().toLowerCase()

      await adminService.updateCRUser({
        userId: editTargetUser.id,
        name: editUserData.name.trim(),
        username: finalUsername,
        class_name: editUserData.className.trim() || null,
        class_id: editUserData.classId || null,
        department_id: editUserData.departmentId || null,
        ...(classChanged
          ? {
              dept_code: null,
              starting_roll_no: null,
              ending_roll_no: null,
              le_dept_code: null,
              le_starting_roll_no: null,
              le_ending_roll_no: null,
              resetSubmissions: true,
            }
          : {}),
      })

      if (classChanged) {
        await adminService.resetClassRollSubmissions(editTargetUser.id)
      }

      setEditSuccessMsg('Changes saved successfully.')
      await loadCRUsers()
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to update CR account.'
      setEditError(msg)
    } finally {
      setIsSubmittingEdit(false)
    }
  }

  // ----------------------------------------------------
  // Edit Roll Number Configuration Actions
  // ----------------------------------------------------

  const handleOpenRollConfig = (cr: CRProfile) => {
    setEditRollTargetUser(cr)
    setRollConfigData({
      deptCode: cr.dept_code || '',
      startingRollNo: cr.starting_roll_no != null ? String(cr.starting_roll_no) : '',
      endingRollNo: cr.ending_roll_no != null ? String(cr.ending_roll_no) : '',
      leDeptCode: cr.le_dept_code || '',
      leStartingRollNo: cr.le_starting_roll_no != null ? String(cr.le_starting_roll_no) : '',
      leEndingRollNo: cr.le_ending_roll_no != null ? String(cr.le_ending_roll_no) : '',
    })
    setRollConfigError(null)
    setRollConfigSuccessMsg(null)
  }

  const handleSaveRollConfig = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editRollTargetUser) return
    setRollConfigError(null)
    setRollConfigSuccessMsg(null)

    const valResult = validateRollNumberConfig(rollConfigData)
    if (!valResult.isValid) {
      setRollConfigError(valResult.error || 'Invalid roll number configuration.')
      return
    }

    try {
      setIsSubmittingRollConfig(true)

      // 1. Update CR user via edge function, requesting submission reset
      await adminService.updateCRUser({
        userId: editRollTargetUser.id,
        name: editRollTargetUser.name,
        username: editRollTargetUser.username,
        class_name: editRollTargetUser.class_name,
        department_id: editRollTargetUser.department_id,
        section_id: editRollTargetUser.section_id,
        dept_code: rollConfigData.deptCode.trim().toUpperCase(),
        starting_roll_no: rollConfigData.startingRollNo.trim(),
        ending_roll_no: rollConfigData.endingRollNo.trim(),
        le_dept_code: rollConfigData.leDeptCode.trim().toUpperCase() || null,
        le_starting_roll_no: rollConfigData.leStartingRollNo.trim() || null,
        le_ending_roll_no: rollConfigData.leEndingRollNo.trim() || null,
        resetSubmissions: true,
      })

      // 2. Also directly execute DB reset for this CR's task submissions
      await adminService.resetClassRollSubmissions(editRollTargetUser.id)

      setRollConfigSuccessMsg('Roll number configuration updated and student submissions reset.')
      await loadCRUsers()
      setTimeout(() => {
        setEditRollTargetUser(null)
        setRollConfigSuccessMsg(null)
      }, 1200)
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to update roll number configuration.'
      setRollConfigError(msg)
    } finally {
      setIsSubmittingRollConfig(false)
    }
  }

  // Delete CR User
  const handleConfirmDeleteUser = async () => {
    if (!deleteTargetUser) return
    try {
      setIsDeletingUser(true)
      setDeleteError(null)

      await adminService.deleteCRUser(deleteTargetUser.id)

      const deletedUsername = deleteTargetUser.username
      setCrList((prev) => prev.filter((u) => u.id !== deleteTargetUser.id))
      setDeleteTargetUser(null)

      setDashboardAlert({
        type: 'success',
        message: `CR account "@${deletedUsername}" was deleted successfully.`,
      })

      await loadCRUsers()
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to delete CR account.'
      setDeleteError(msg)
    } finally {
      setIsDeletingUser(false)
    }
  }

  // Reset Password for User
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
      await adminService.resetCRPassword(resetTargetUser.id, newTempPassword)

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

  // Filtered CRs
  const filteredCrs = crList.filter((cr) => {
    const q = searchQuery.toLowerCase()
    return (
      cr.name.toLowerCase().includes(q) ||
      cr.username.toLowerCase().includes(q) ||
      (cr.class_name && cr.class_name.toLowerCase().includes(q)) ||
      (cr.department_name && cr.department_name.toLowerCase().includes(q))
    )
  })

  // Auth Loading
  if (authLoading) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-4">
        <Loader2 className="w-10 h-10 text-emerald-600 animate-spin mb-3" />
        <p className="text-slate-600 font-medium text-sm">Verifying administrator access...</p>
      </div>
    )
  }

  // CR trying to view Admin Portal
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

  // Faculty trying to view Admin Portal
  if (user && role === 'faculty') {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4 font-sans selection:bg-emerald-500 selection:text-white">
        <div className="max-w-md w-full bg-white rounded-3xl border border-slate-200 shadow-sm p-8 text-center space-y-4">
          <div className="w-14 h-14 bg-rose-50 text-rose-600 rounded-2xl flex items-center justify-center mx-auto shadow-sm">
            <ShieldAlert className="w-8 h-8" />
          </div>
          <h2 className="text-xl font-bold text-slate-900">Access Restricted</h2>
          <p className="text-sm text-slate-600 leading-relaxed">
            You are currently authenticated as a Faculty member (<strong className="text-slate-800">@{profile?.username || 'user'}</strong>). The Administrator Portal is strictly restricted to institution administrators.
          </p>
          <div className="pt-3 flex flex-col sm:flex-row items-center justify-center gap-3">
            <Link
              to="/faculty-dashboard"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-semibold shadow-sm transition-all"
            >
              Go to Faculty Dashboard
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

  // Admin Login Screen
  if (!isAdminDev && role !== 'admin') {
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
            {isForgotPasswordMode ? 'Reset Administrator Password' : 'Administrator Authentication'}
          </h2>
          <p className="mt-2 text-center text-xs text-slate-500">
            {isForgotPasswordMode
              ? 'Enter your registered recovery email to receive a password reset link.'
              : 'Sign in to manage Departments, Classes, Faculty, and Class Representatives.'}
          </p>
        </div>

        <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md px-4">
          <div className="bg-white py-8 px-6 sm:px-10 rounded-3xl border border-slate-200/80 shadow-sm space-y-6">
            {isForgotPasswordMode ? (
              <>
                {forgotError && (
                  <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 flex items-start gap-3 text-xs leading-relaxed">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{forgotError}</span>
                  </div>
                )}

                {forgotSuccess && (
                  <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 flex items-start gap-3 text-xs leading-relaxed">
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
                    <span>{forgotSuccess}</span>
                  </div>
                )}

                <form onSubmit={handleForgotPasswordSubmit} className="space-y-4">
                  <div>
                    <label
                      htmlFor="forgotRecoveryEmail"
                      className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1"
                    >
                      Recovery Email Address
                    </label>
                    <div className="relative rounded-xl shadow-sm">
                      <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                        <Mail className="w-4 h-4" />
                      </div>
                      <input
                        id="forgotRecoveryEmail"
                        type="email"
                        required
                        autoComplete="email"
                        value={forgotEmail}
                        onChange={(e) => setForgotEmail(e.target.value)}
                        placeholder="Enter registered recovery email"
                        className="block w-full pl-10 pr-3.5 py-2.5 bg-slate-50/50 border border-slate-200 rounded-xl text-sm placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900 focus:border-transparent transition-all"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={isSendingReset}
                    className="w-full flex justify-center items-center gap-2 py-3 px-4 rounded-xl text-sm font-semibold text-green-800 bg-green-100 hover:bg-green-200 active:bg-green-300 border border-green-300 shadow-sm transition-all cursor-pointer mt-2 disabled:opacity-50"
                  >
                    {isSendingReset ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin text-emerald-400" />
                        <span>Sending Reset Link...</span>
                      </>
                    ) : (
                      <>
                        <Mail className="w-4 h-4 text-emerald-400" />
                        <span>Send Reset Link</span>
                      </>
                    )}
                  </button>
                </form>

                <div className="pt-3 border-t border-slate-100 text-center">
                  <button
                    type="button"
                    onClick={() => {
                      setIsForgotPasswordMode(false)
                      setForgotError(null)
                      setForgotSuccess(null)
                    }}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 transition-colors cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Back to Admin Sign In</span>
                  </button>
                </div>
              </>
            ) : (
              <>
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
                      Admin Email / Username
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
                        placeholder="admin@seer.app or admin"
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
                    <div className="flex justify-end mt-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setIsForgotPasswordMode(true)
                          setForgotError(null)
                          setForgotSuccess(null)
                          setLoginError(null)
                        }}
                        className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 hover:underline transition-colors cursor-pointer"
                      >
                        Forgot Password?
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={isLoggingIn}
                    className="w-full flex justify-center items-center gap-2 py-3 px-4 rounded-xl text-sm font-semibold text-green-800 bg-green-100 hover:bg-green-200 active:bg-green-300 border border-green-300 shadow-sm transition-all cursor-pointer mt-2 disabled:opacity-50"
                  >
                    {isLoggingIn ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin text-emerald-400" />
                        <span>Signing in...</span>
                      </>
                    ) : (
                      <>
                        <Shield className="w-4 h-4 text-emerald-400" />
                        <span>Admin Sign In</span>
                      </>
                    )}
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
              </>
            )}
          </div>
        </div>
      </div>
    )
  }

  // Logged In Admin Dashboard
  const pendingPasswordCount = crList.filter((cr) => cr.must_change_password).length

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 flex flex-col font-sans selection:bg-emerald-500 selection:text-white">
      {/* Admin Header */}
      <header className="border-b border-slate-200 bg-white/90 backdrop-blur-md sticky top-0 z-20">
        <div className="w-full px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <img
              src={mrLogo}
              alt="Malla Reddy University Logo"
              className="w-10 h-10 object-contain rounded-xl shadow-xs shrink-0"
            />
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
                Department, Class, Faculty & CR Management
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
      <main className="flex-1 w-full px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        {/* Navigation Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('crs')}
              className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-2 ${
                activeTab === 'crs'
                  ? 'bg-green-100 text-green-800 border border-green-300 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              <Users className="w-4 h-4" />
              <span>Class Representatives</span>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] ${
                  activeTab === 'crs' ? 'bg-green-200 text-green-900' : 'bg-slate-200 text-slate-700'
                }`}
              >
                {crList.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('departments')}
              className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-2 ${
                activeTab === 'departments'
                  ? 'bg-green-100 text-green-800 border border-green-300 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              <Building2 className="w-4 h-4" />
              <span>Departments & Classes</span>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] ${
                  activeTab === 'departments' ? 'bg-green-200 text-green-900' : 'bg-slate-200 text-slate-700'
                }`}
              >
                {departments.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('faculty')}
              className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-2 ${
                activeTab === 'faculty'
                  ? 'bg-green-100 text-green-800 border border-green-300 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              <GraduationCap className="w-4 h-4" />
              <span>Faculty</span>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] ${
                  activeTab === 'faculty' ? 'bg-green-200 text-green-900' : 'bg-slate-200 text-slate-700'
                }`}
              >
                {facultyList.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab('tasks')
                setSelectedAdminTaskId(null)
              }}
              className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-2 ${
                activeTab === 'tasks'
                  ? 'bg-green-100 text-green-800 border border-green-300 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              <ClipboardList className="w-4 h-4" />
              <span>Tasks</span>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] ${
                  activeTab === 'tasks' ? 'bg-green-200 text-green-900' : 'bg-slate-200 text-slate-700'
                }`}
              >
                {adminTasks.length}
              </span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            {activeTab === 'tasks' && !selectedAdminTaskId && (
              <button
                type="button"
                onClick={() => setIsCreateTaskModalOpen(true)}
                className="inline-flex items-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white rounded-xl text-xs font-semibold shadow-sm transition-all cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Create Task</span>
              </button>
            )}
            {activeTab === 'crs' && (
              <button
                type="button"
                onClick={handleOpenAddUser}
                className="inline-flex items-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white rounded-xl text-xs font-semibold shadow-sm transition-all cursor-pointer"
              >
                <UserPlus className="w-4 h-4" />
                <span>Add CR</span>
              </button>
            )}

            {activeTab === 'departments' && (
              <button
                type="button"
                onClick={handleOpenCreateDept}
                className="inline-flex items-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white rounded-xl text-xs font-semibold shadow-sm transition-all cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Create Department</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setIsMigrationModalOpen(true)}
              className="inline-flex items-center gap-2 px-3 py-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-xl text-xs font-semibold shadow-xs transition-all cursor-pointer"
              title="Cloud Database Sync & Local Storage Migration"
            >
              <Database className="w-3.5 h-3.5" />
              <span>Database Sync</span>
              {migrationSummary.hasLocalData && (
                <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
              )}
            </button>
          </div>
        </div>

        {/* Legacy Local Data Migration Banner */}
        {migrationSummary.hasLocalData && (
          <div className="p-4 rounded-2xl bg-gradient-to-r from-amber-500/10 via-indigo-500/10 to-emerald-500/10 border border-amber-300/40 text-slate-800 shadow-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 animate-in fade-in duration-200">
            <div className="flex items-start gap-3">
              <div className="p-2.5 bg-amber-500/20 text-amber-700 rounded-xl shrink-0 mt-0.5 sm:mt-0">
                <UploadCloud className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-xs font-bold text-slate-900 flex items-center gap-2">
                  <span>Browser Local Storage Detected</span>
                  <span className="px-2 py-0.5 rounded-full text-[10px] bg-amber-200 text-amber-900 font-semibold">
                    {Object.values(migrationSummary.counts).reduce((a, b) => a + b, 0)} local records
                  </span>
                </h4>
                <p className="text-[11px] text-slate-600 mt-0.5">
                  Admin records (faculty, classes, years, students) are saved in this browser's localStorage. Migrate them to Supabase to make them permanently available across all browsers and the deployed Vercel app.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0 w-full sm:w-auto justify-end">
              <button
                type="button"
                onClick={() => setIsMigrationModalOpen(true)}
                className="px-3 py-1.5 text-xs font-semibold text-slate-700 hover:text-slate-900 hover:bg-white/60 rounded-xl transition-all cursor-pointer border border-slate-200"
              >
                Review Records
              </button>
              <button
                type="button"
                onClick={handleRunMigration}
                disabled={isMigrating}
                className="inline-flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-indigo-600 to-indigo-700 hover:from-indigo-700 hover:to-indigo-800 text-white rounded-xl text-xs font-bold shadow-sm transition-all cursor-pointer disabled:opacity-50"
              >
                {isMigrating ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>{migrationProgress || 'Migrating...'}</span>
                  </>
                ) : (
                  <>
                    <UploadCloud className="w-3.5 h-3.5" />
                    <span>Migrate to Supabase</span>
                  </>
                )}
              </button>
            </div>
          </div>
        )}

        {/* Global Dashboard Alert */}
        {dashboardAlert && (
          <div
            className={`p-3.5 rounded-xl border text-xs flex items-center justify-between animate-in fade-in duration-150 ${
              dashboardAlert.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-rose-50 border-rose-200 text-rose-700'
            }`}
          >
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

        {/* ==================================================== */}
        {/* TAB 1: CLASS REPRESENTATIVES (ACCOUNTS TABLE) */}
        {/* ==================================================== */}
        {activeTab === 'crs' && (
          <div className="space-y-6">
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

            {/* User Management Table */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
              <div className="p-4 sm:p-6 border-b border-slate-100 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4">
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    Class Representatives & Accounts
                  </h2>
                  <p className="text-xs text-slate-500">
                    Username strictly corresponds to assigned class.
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

              {listError && (
                <div className="p-4 m-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs">
                  {listError}
                </div>
              )}

              {/* Requirement 15: Table displaying Username, Department, Class */}
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-100 bg-slate-50/75 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                      <th className="py-3 px-4 sm:px-6">Name</th>
                      <th className="py-3 px-4 font-mono">Username</th>
                      <th className="py-3 px-4">Department</th>
                      <th className="py-3 px-4">Class</th>
                      <th className="py-3 px-4">Roll Range</th>
                      <th className="py-3 px-4">Password Status</th>
                      <th className="py-3 px-4 sm:px-6 text-right whitespace-nowrap">Actions</th>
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
                            : 'No Class Representatives created yet. Click "Add CR" above to create one.'}
                        </td>
                      </tr>
                    ) : (
                      filteredCrs.map((cr) => (
                        <tr key={cr.id} className="hover:bg-slate-50/50 transition-colors">
                          <td className="py-3 px-4 sm:px-6">
                            <div className="font-semibold text-slate-900">{cr.name}</div>
                          </td>
                          <td className="py-3 px-4">
                            <span className="font-mono text-emerald-700 font-bold bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200/60 text-[11px]">
                              @{cr.username}
                            </span>
                          </td>
                          <td className="py-3 px-4">
                            {cr.department_name ? (
                              <span className="inline-flex items-center gap-1 font-semibold text-slate-800 bg-slate-100 px-2.5 py-0.5 rounded-md text-[11px]">
                                <Building2 className="w-3 h-3 text-slate-500" />
                                {cr.department_name}
                              </span>
                            ) : (
                              <span className="text-slate-400 italic">Unassigned</span>
                            )}
                          </td>
                          <td className="py-3 px-4">
                            {cr.class_name ? (
                              <span className="inline-flex items-center gap-1 font-bold text-emerald-800 bg-emerald-50 px-2.5 py-0.5 rounded-md text-[11px] border border-emerald-200/60">
                                <BookOpen className="w-3 h-3 text-emerald-600" />
                                {cr.class_name}
                              </span>
                            ) : (
                              <span className="text-slate-400 italic">Unassigned</span>
                            )}
                          </td>
                          <td className="py-3 px-4">
                            {cr.allocated_student_count != null ? (
                              <span className="inline-flex items-center gap-1 font-mono font-bold text-slate-800 bg-slate-50 border border-slate-200 px-2 py-0.5 rounded-md text-[11px]">
                                <Users className="w-3 h-3 text-emerald-600" />
                                {cr.allocated_student_count} students
                              </span>
                            ) : cr.dept_code || cr.starting_roll_no ? (
                              <div className="space-y-1">
                                <span className="inline-flex items-center gap-1 font-mono font-bold text-slate-800 bg-slate-50 border border-slate-200 px-2 py-0.5 rounded-md text-[11px]">
                                  <Hash className="w-3 h-3 text-slate-400" />
                                  {cr.dept_code
                                    ? `${cr.dept_code}${padRollNumber(cr.starting_roll_no ?? '', 3)} → ${padRollNumber(cr.ending_roll_no ?? '', 3)}`
                                    : `${cr.starting_roll_no ?? 1} → ${cr.ending_roll_no ?? 60}`}
                                </span>
                                {cr.le_dept_code && cr.le_starting_roll_no && cr.le_ending_roll_no && (
                                  <div>
                                    <span className="inline-flex items-center gap-1 font-mono font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md text-[10px]">
                                      Lateral Entry: {cr.le_dept_code}{padRollNumber(cr.le_starting_roll_no ?? '', 3)} → {cr.le_dept_code}{padRollNumber(cr.le_ending_roll_no ?? '', 3)}
                                    </span>
                                  </div>
                                )}
                              </div>
                            ) : (
                              <span className="text-slate-400 italic text-[11px]">0 students</span>
                            )}
                          </td>
                          <td className="py-3 px-4">
                            {cr.must_change_password ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-amber-50 text-amber-700 border border-amber-200">
                                <Clock className="w-3 h-3 text-amber-500" />
                                <span>Temporary</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
                                <CheckCircle2 className="w-3 h-3 text-emerald-500" />
                                <span>Active</span>
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4 sm:px-6 text-right whitespace-nowrap">
                            <div className="flex items-center justify-end gap-2 flex-nowrap shrink-0">
                              {!cr.class_id && (
                                <button
                                  type="button"
                                  onClick={() => handleOpenRollConfig(cr)}
                                  className="h-7 inline-flex items-center justify-center gap-1.5 px-2.5 text-[11px] font-semibold text-sky-700 hover:text-sky-800 bg-sky-50 hover:bg-sky-100 border border-sky-200 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
                                  title="Edit Roll Number Configuration"
                                >
                                  <Hash className="w-3.5 h-3.5 shrink-0" />
                                  <span>Roll Numbers</span>
                                </button>
                              )}

                              <button
                                type="button"
                                onClick={() => handleOpenEditUser(cr)}
                                className="h-7 inline-flex items-center justify-center gap-1.5 px-2.5 text-[11px] font-semibold text-emerald-700 hover:text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
                                title="Edit user department, class, and roll range"
                              >
                                <Edit3 className="w-3.5 h-3.5 shrink-0" />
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
                                className="h-7 inline-flex items-center justify-center gap-1.5 px-2.5 text-[11px] font-semibold text-amber-700 hover:text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
                                title="Reset temporary password"
                              >
                                <KeyRound className="w-3.5 h-3.5 shrink-0" />
                                <span>Reset Key</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => {
                                  setDeleteTargetUser(cr)
                                  setDeleteError(null)
                                }}
                                className="h-7 inline-flex items-center justify-center gap-1.5 px-2.5 text-[11px] font-semibold text-rose-700 hover:text-rose-800 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
                                title="Delete account"
                              >
                                <Trash2 className="w-3.5 h-3.5 shrink-0" />
                                <span>Delete</span>
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ==================================================== */}
        {/* TAB 2: DEPARTMENTS & SECTIONS */}
        {/* ==================================================== */}
        {activeTab === 'departments' && (
          <div className="space-y-6">
            <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
              <div className="p-4 sm:p-6 border-b border-slate-100 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4">
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    Departments & Classes
                  </h2>
                  <p className="text-xs text-slate-500">
                    Create and manage academic departments, classes, and associated subjects.
                  </p>
                </div>

                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={loadDepartmentsAndSections}
                    disabled={isLoadingDepts}
                    className="p-2 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-lg border border-slate-200 transition-colors cursor-pointer disabled:opacity-50"
                    title="Refresh departments"
                  >
                    <RotateCcw className={`w-3.5 h-3.5 ${isLoadingDepts ? 'animate-spin' : ''}`} />
                  </button>

                  <button
                    type="button"
                    onClick={handleOpenCreateDept}
                    className="inline-flex items-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white rounded-xl text-xs font-semibold shadow-sm transition-all cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Create Department</span>
                  </button>
                </div>
              </div>

              {deptError && (
                <div className="p-4 m-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs">
                  {deptError}
                </div>
              )}

              <div className="p-4 sm:p-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                {isLoadingDepts && departments.length === 0 ? (
                  <div className="col-span-full py-12 text-center text-slate-500">
                    <Loader2 className="w-6 h-6 animate-spin text-emerald-600 mx-auto mb-2" />
                    Loading departments...
                  </div>
                ) : departments.length === 0 ? (
                  <div className="col-span-full py-12 text-center text-slate-400">
                    No departments created yet. Click "Create Department" to create one.
                  </div>
                ) : (
                  departments.map((dept) => (
                    <div
                      key={dept.id}
                      onClick={() => navigate(`/admin/departments/${dept.id}`)}
                      className="group bg-white border border-slate-200 hover:border-emerald-400 hover:shadow-md rounded-2xl p-4 sm:p-5 shadow-xs transition-all flex items-center justify-between gap-3.5 cursor-pointer"
                      title={`Open ${dept.name} Dashboard`}
                    >
                      {/* Logo / Badge and Department Name / Code */}
                      <div className="flex items-center gap-3.5 min-w-0 flex-1">
                        <div className="w-11 h-11 rounded-xl bg-green-100 group-hover:bg-green-200 text-green-800 border border-green-300 flex items-center justify-center font-black text-xs sm:text-sm tracking-wide shrink-0 shadow-xs transition-colors">
                          {dept.code || dept.name.slice(0, 3).toUpperCase()}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <h3 className="text-sm sm:text-base font-bold text-slate-900 group-hover:text-emerald-950 truncate transition-colors" title={dept.name}>
                              {dept.name}
                            </h3>
                            <ChevronRight className="w-4 h-4 text-slate-300 group-hover:text-emerald-600 transition-all group-hover:translate-x-0.5 shrink-0" />
                          </div>
                          {dept.code && (
                            <span className="inline-block mt-0.5 text-[11px] font-mono font-bold text-slate-600 bg-slate-100 px-2 py-0.5 rounded-md border border-slate-200/80">
                              {dept.code}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Action buttons: Edit & Delete */}
                      <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            handleOpenEditDept(dept)
                          }}
                          className="p-1.5 text-slate-400 hover:text-emerald-700 hover:bg-emerald-50 rounded-lg transition-colors cursor-pointer"
                          title={`Edit ${dept.name}`}
                          aria-label={`Edit ${dept.name}`}
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            setDeleteTargetDept(dept)
                            setDeleteDeptError(null)
                          }}
                          className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                          title={`Delete ${dept.name}`}
                          aria-label={`Delete ${dept.name}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

        {/* ==================================================== */}
        {/* TAB 4: ADMIN TASKS & COMBINED REPORTS */}
        {/* ==================================================== */}
        {activeTab === 'tasks' && (
          selectedAdminTaskId ? (
            <AdminTaskReportView
              taskId={selectedAdminTaskId}
              onBack={closeAdminTaskReport}
            />
          ) : (
            <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
              <div className="p-4 sm:p-6 border-b border-slate-100 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-base font-bold text-slate-900">Department & Section Tasks</h2>
                    <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800">
                      {adminTasks.length} Total
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Create tasks across departments, academic years, and sections, and inspect combined submission reports.
                  </p>
                </div>

                <div className="flex items-center gap-2.5">
                  <div className="relative min-w-[200px]">
                    <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={adminTaskSearch}
                      onChange={(e) => setAdminTaskSearch(e.target.value)}
                      placeholder="Search tasks..."
                      className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={loadAdminTasks}
                    className="p-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
                    title="Refresh tasks"
                  >
                    <RefreshCw className={`w-4 h-4 ${isLoadingAdminTasks ? 'animate-spin' : ''}`} />
                  </button>
                </div>
              </div>

              {isLoadingAdminTasks && adminTasks.length === 0 ? (
                <div className="p-12 flex items-center justify-center gap-2 text-sm text-slate-500">
                  <Loader2 className="w-5 h-5 animate-spin text-emerald-600" />
                  <span>Loading tasks...</span>
                </div>
              ) : adminTasks.length === 0 ? (
                <div className="p-12 text-center space-y-3">
                  <ClipboardList className="w-10 h-10 text-slate-300 mx-auto" />
                  <p className="text-sm font-semibold text-slate-700">No Admin tasks created yet</p>
                  <p className="text-xs text-slate-500 max-w-md mx-auto">
                    Click &quot;Create Task&quot; to publish a Grid or Form task for specific departments, years, and sections.
                  </p>
                  <button
                    type="button"
                    onClick={() => setIsCreateTaskModalOpen(true)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Create First Task</span>
                  </button>
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {adminTasks
                    .filter((t) => {
                      const q = adminTaskSearch.trim().toLowerCase()
                      if (!q) return true
                      return (
                        t.name.toLowerCase().includes(q) ||
                        (t.departmentName || '').toLowerCase().includes(q) ||
                        (t.yearName || '').toLowerCase().includes(q) ||
                        t.assignedClasses.some((c) => c.name.toLowerCase().includes(q))
                      )
                    })
                    .map((task) => {
                      const isForm = task.responseType === 'form'
                      const pct =
                        task.totalStudents > 0
                          ? Math.round((task.submittedCount / task.totalStudents) * 100)
                          : 0
                      return (
                        <div
                          key={task.id}
                          className="p-4 sm:p-5 hover:bg-slate-50/70 transition-colors flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                        >
                          <div className="space-y-1.5 min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={() => openAdminTaskReport(task.id)}
                                className="text-sm font-bold text-slate-900 hover:text-emerald-700 text-left cursor-pointer"
                              >
                                {task.name}
                              </button>
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                                  isForm
                                    ? 'bg-purple-50 text-purple-700 border-purple-200'
                                    : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                }`}
                              >
                                {isForm ? 'Form' : 'Grid'}
                              </span>
                            </div>

                            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                              {task.departmentName && (
                                <span className="font-semibold text-slate-700">{task.departmentName}</span>
                              )}
                              {task.yearName && <span>• {task.yearName}</span>}
                              {task.dueDate && (
                                <span>• Due {formatDateDDMMYYYY(task.dueDate, '—')}</span>
                              )}
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                              {task.assignedClasses.map((cls) => (
                                <span
                                  key={cls.id}
                                  className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[11px] font-semibold"
                                >
                                  {cls.name}
                                </span>
                              ))}
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-3 shrink-0">
                            <div className="text-right">
                              <p className="text-xs font-bold text-slate-900">
                                {task.submittedCount} / {task.totalStudents} Submitted
                              </p>
                              <p className="text-[11px] text-slate-500">{pct}% completed</p>
                            </div>

                            <button
                              type="button"
                              onClick={() => setFacultyAccessTask(task)}
                              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-emerald-50 text-slate-700 hover:text-emerald-800 border border-slate-200 hover:border-emerald-200 text-xs font-semibold cursor-pointer"
                              title="Manage faculty access to combined Excel report"
                            >
                              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                              <span>
                                Faculty Access
                                {Array.isArray(task.grantedFacultyIds) && task.grantedFacultyIds.length > 0
                                  ? ` (${task.grantedFacultyIds.length})`
                                  : ''}
                              </span>
                            </button>

                            <button
                              type="button"
                              onClick={() => openAdminTaskReport(task.id)}
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-xs font-semibold cursor-pointer"
                            >
                              <BarChart3 className="w-3.5 h-3.5" />
                              <span>View Report</span>
                            </button>

                            <button
                              type="button"
                              disabled={deletingAdminTaskId === task.id}
                              onClick={async () => {
                                if (!window.confirm(`Delete task "${task.name}" across all assigned sections?`)) return
                                try {
                                  setDeletingAdminTaskId(task.id)
                                  await taskApiService.deleteTask(task.id)
                                  await loadAdminTasks()
                                  setDashboardAlert({
                                    type: 'success',
                                    message: `Task "${task.name}" deleted.`,
                                  })
                                } catch (err: any) {
                                  setDashboardAlert({
                                    type: 'error',
                                    message: err?.message || 'Failed to delete task.',
                                  })
                                } finally {
                                  setDeletingAdminTaskId(null)
                                }
                              }}
                              className="p-2 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer disabled:opacity-50"
                              title="Delete task"
                            >
                              {deletingAdminTaskId === task.id ? (
                                <Loader2 className="w-4 h-4 animate-spin" />
                              ) : (
                                <Trash2 className="w-4 h-4" />
                              )}
                            </button>
                          </div>
                        </div>
                      )
                    })}
                </div>
              )}
            </div>
          )
        )}

        {/* ==================================================== */}
        {/* TAB 3: FACULTY */}
        {/* ==================================================== */}
        {activeTab === 'faculty' && (
          <div className="space-y-6">
            <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
              <div className="p-4 sm:p-6 border-b border-slate-100 flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-base font-bold text-slate-900">Faculty Accounts</h2>
                    <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800">
                      {facultyList.length} Total
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Manage faculty members, credentials, and departmental, academic year, and subject assignments.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  {/* Search Bar */}
                  <div className="relative min-w-[200px] flex-1 sm:flex-initial">
                    <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      placeholder="Search name or @username..."
                      value={facultySearchQuery}
                      onChange={(e) => setFacultySearchQuery(e.target.value)}
                      className="w-full pl-8 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-700 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-all"
                    />
                    {facultySearchQuery && (
                      <button
                        type="button"
                        onClick={() => setFacultySearchQuery('')}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  {/* Department Filter */}
                  <select
                    value={facultyDeptFilter}
                    onChange={(e) => setFacultyDeptFilter(e.target.value)}
                    className="text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5 text-slate-700 font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-500 cursor-pointer"
                  >
                    <option value="all">All Departments</option>
                    {departments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name} {d.code ? `(${d.code})` : ''}
                      </option>
                    ))}
                  </select>

                  {/* Status Filter */}
                  <select
                    value={facultyStatusFilter}
                    onChange={(e) => setFacultyStatusFilter(e.target.value as 'all' | 'active' | 'deactivated')}
                    className="text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5 text-slate-700 font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-500 cursor-pointer"
                  >
                    <option value="all">All Statuses</option>
                    <option value="active">Active Only</option>
                    <option value="deactivated">Deactivated Only</option>
                  </select>

                  {/* Refresh Button */}
                  <button
                    type="button"
                    onClick={loadFaculty}
                    disabled={isLoadingFaculty}
                    className="p-2 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-lg border border-slate-200 transition-colors cursor-pointer disabled:opacity-50"
                    title="Refresh faculty accounts"
                  >
                    <RotateCcw className={`w-3.5 h-3.5 ${isLoadingFaculty ? 'animate-spin' : ''}`} />
                  </button>

                  {/* Add Faculty Button */}
                  <button
                    type="button"
                    onClick={handleOpenAddFaculty}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white rounded-lg text-xs font-semibold shadow-xs transition-all cursor-pointer"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>Add Faculty</span>
                  </button>
                </div>
              </div>

              {facultyError && (
                <div className="p-4 m-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                  <span>{facultyError}</span>
                </div>
              )}

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-100 bg-slate-50/75 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                      <th className="py-3 px-4 sm:px-6">Faculty Member</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4">Assigned Departments</th>
                      <th className="py-3 px-4">Assigned Subjects</th>
                      <th className="py-3 px-4 sm:px-6 text-right whitespace-nowrap">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {isLoadingFaculty && facultyList.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-12 text-center text-slate-500">
                          <Loader2 className="w-6 h-6 animate-spin text-emerald-600 mx-auto mb-2" />
                          Loading faculty accounts...
                        </td>
                      </tr>
                    ) : filteredFaculty.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-12 text-center text-slate-400">
                          <div className="max-w-sm mx-auto space-y-2">
                            <GraduationCap className="w-8 h-8 text-slate-300 mx-auto" />
                            <p className="font-semibold text-slate-700">No faculty accounts found</p>
                            <p className="text-xs text-slate-500">
                              {facultySearchQuery || facultyDeptFilter !== 'all' || facultyStatusFilter !== 'all'
                                ? 'No faculty members match your filter criteria.'
                                : 'Get started by creating your first faculty account.'}
                            </p>
                            <button
                              type="button"
                              onClick={handleOpenAddFaculty}
                              className="mt-2 inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold shadow-xs transition-all cursor-pointer"
                            >
                              <UserPlus className="w-3.5 h-3.5" />
                              <span>Add Faculty</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    ) : (
                      filteredFaculty.map((fac) => {
                        const assignedDepts = departments.filter((d) => fac.departmentIds.includes(d.id))
                        const subjectCount = fac.subjectIds.length

                        return (
                          <tr key={fac.id} className="hover:bg-slate-50/50 transition-colors">
                            {/* Faculty Name & Username */}
                            <td className="py-3 px-4 sm:px-6">
                              <div className="flex items-center gap-3">
                                <div className="w-9 h-9 rounded-xl bg-emerald-50 border border-emerald-100 text-emerald-700 flex items-center justify-center font-bold text-xs shrink-0">
                                  {fac.name.charAt(0).toUpperCase()}
                                </div>
                                <div className="min-w-0">
                                  <div className="font-semibold text-slate-900 truncate">{fac.name}</div>
                                  <div className="font-mono text-[11px] text-slate-500 truncate flex items-center gap-1">
                                    <span>@{fac.username}</span>
                                    {fac.mustChangePassword && (
                                      <span className="text-[10px] text-amber-600 font-sans font-semibold bg-amber-50 border border-amber-200 px-1.5 py-0.2 rounded">
                                        Must change pwd
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </div>
                            </td>

                            {/* Status Badge */}
                            <td className="py-3 px-4 whitespace-nowrap">
                              {fac.isActive ? (
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                                  Active
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-rose-50 text-rose-700 border border-rose-200">
                                  <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                                  Deactivated
                                </span>
                              )}
                            </td>

                            {/* Assigned Departments */}
                            <td className="py-3 px-4">
                              <div className="flex flex-wrap gap-1 max-w-xs">
                                {assignedDepts.length > 0 ? (
                                  assignedDepts.map((d) => (
                                    <span
                                      key={d.id}
                                      className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-100 text-slate-800 border border-slate-200"
                                      title={d.name}
                                    >
                                      {d.code || d.name}
                                    </span>
                                  ))
                                ) : (
                                  <span className="text-slate-400 italic text-[11px]">No departments</span>
                                )}
                              </div>
                            </td>

                            {/* Assigned Subjects */}
                            <td className="py-3 px-4">
                              <div className="flex items-center gap-1.5">
                                <span
                                  className={`px-2 py-0.5 rounded-md text-[11px] font-bold ${
                                    subjectCount > 0
                                      ? 'bg-blue-50 text-blue-700 border border-blue-200'
                                      : 'bg-slate-100 text-slate-500'
                                  }`}
                                >
                                  {subjectCount} {subjectCount === 1 ? 'Subject' : 'Subjects'}
                                </span>
                              </div>
                            </td>

                            {/* Row Actions */}
                            <td className="py-3 px-4 sm:px-6 text-right whitespace-nowrap">
                              <div className="flex items-center justify-end gap-1.5 flex-nowrap shrink-0">
                                {/* Edit */}
                                <button
                                  type="button"
                                  onClick={() => handleOpenEditFaculty(fac)}
                                  className="h-7 inline-flex items-center justify-center gap-1 px-2 text-[11px] font-semibold text-emerald-700 hover:text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
                                  title="Edit Faculty Assignments"
                                >
                                  <Edit3 className="w-3.5 h-3.5 shrink-0" />
                                  <span>Edit</span>
                                </button>

                                {/* Deactivate / Activate */}
                                <button
                                  type="button"
                                  onClick={() => handleToggleFacultyStatus(fac)}
                                  disabled={togglingFacultyId === fac.id}
                                  className={`h-7 inline-flex items-center justify-center gap-1 px-2 text-[11px] font-semibold rounded-lg border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                                    fac.isActive
                                      ? 'text-amber-700 hover:text-amber-800 bg-amber-50 hover:bg-amber-100 border-amber-200'
                                      : 'text-emerald-700 hover:text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border-emerald-200'
                                  }`}
                                  title={fac.isActive ? 'Deactivate Account' : 'Activate Account'}
                                >
                                  {togglingFacultyId === fac.id ? (
                                    <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                                  ) : fac.isActive ? (
                                    <UserX className="w-3.5 h-3.5 shrink-0" />
                                  ) : (
                                    <UserCheck className="w-3.5 h-3.5 shrink-0" />
                                  )}
                                  <span>{fac.isActive ? 'Deactivate' : 'Activate'}</span>
                                </button>

                                {/* Reset Password */}
                                <button
                                  type="button"
                                  onClick={() => {
                                    setResetTargetFaculty(fac)
                                    setResetFacultyPasswordInput('')
                                    setResetFacultyPasswordError(null)
                                  }}
                                  className="h-7 inline-flex items-center justify-center gap-1 px-2 text-[11px] font-semibold text-slate-700 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
                                  title="Reset Password"
                                >
                                  <KeyRound className="w-3.5 h-3.5 shrink-0" />
                                  <span>Reset Pwd</span>
                                </button>

                                {/* Delete */}
                                <button
                                  type="button"
                                  onClick={() => {
                                    setDeleteTargetFaculty(fac)
                                    setDeleteFacultyError(null)
                                  }}
                                  className="h-7 inline-flex items-center justify-center gap-1 px-2 text-[11px] font-semibold text-rose-700 hover:text-rose-800 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
                                  title="Delete Faculty Account"
                                >
                                  <Trash2 className="w-3.5 h-3.5 shrink-0" />
                                  <span>Delete</span>
                                </button>
                              </div>
                            </td>
                          </tr>
                        )
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* ==================================================== */}
      {/* MODAL 1: ADD USER FORM (Requirement 4, 5, 6, 7, 8, 9, 20) */}
      {/* ==================================================== */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center modal-backdrop">
          <div className="bg-white rounded-2xl sm:rounded-3xl border border-slate-200 shadow-xl max-w-lg w-full modal-panel animate-in fade-in zoom-in-95 duration-150">
            <div className="modal-scroll-body p-5 sm:p-8 space-y-6">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center">
                  <UserPlus className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">Add User</h3>
                  <p className="text-xs text-slate-500">
                    Assign Department & Class. Username is derived automatically.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsAddModalOpen(false)}
                className="text-slate-400 hover:text-slate-700 p-1 rounded-lg cursor-pointer"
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

            {departments.length === 0 ? (
              <div className="p-5 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-xs space-y-3">
                <div className="font-bold flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-amber-700" />
                  No Departments Available
                </div>
                <p>
                  You must create a Department first before assigning a Class Representative.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setIsAddModalOpen(false)
                    setActiveTab('departments')
                    handleOpenCreateDept()
                  }}
                  className="px-4 py-2 bg-green-100 text-green-800 border border-green-300 rounded-xl font-bold cursor-pointer hover:bg-green-200"
                >
                  Create Department Now →
                </button>
              </div>
            ) : (
              <form onSubmit={handleCreateUser} className="space-y-4">
                {/* Full Name */}
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                    Full Name <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Alex Morgan"
                    value={newUserData.name}
                    onChange={(e) => setNewUserData((prev) => ({ ...prev, name: e.target.value }))}
                    className="block w-full px-3.5 py-2.5 bg-slate-50/50 border border-slate-200 rounded-xl text-sm placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent transition-all"
                  />
                </div>

                {/* Department Dropdown */}
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                    Department <span className="text-rose-500">*</span>
                  </label>
                  <select
                    required
                    value={newUserData.departmentId}
                    onChange={(e) => handleDepartmentChangeInAddUser(e.target.value)}
                    className="block w-full px-3.5 py-2.5 bg-slate-50/50 border border-slate-200 rounded-xl text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent transition-all cursor-pointer"
                  >
                    {departments.map((dept) => (
                      <option key={dept.id} value={dept.id}>
                        {dept.name} {dept.code ? `(${dept.code})` : ''}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Class Dropdown dynamically populated from Department & Classes */}
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                    Class <span className="text-rose-500">*</span>
                  </label>
                  <select
                    required
                    value={newUserData.classId}
                    onChange={(e) => handleClassChangeInAddUser(e.target.value)}
                    className="block w-full px-3.5 py-2.5 bg-slate-50/50 border border-slate-200 rounded-xl text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent transition-all cursor-pointer"
                  >
                    {departmentClasses.filter((c) => c.departmentId === newUserData.departmentId).length === 0 ? (
                      <option value="" disabled>No classes configured in Department & Classes</option>
                    ) : (
                      departmentClasses
                        .filter((c) => c.departmentId === newUserData.departmentId)
                        .map((cls) => {
                          const isAssigned = isClassAssignedToCR(cls)
                          return (
                            <option key={cls.id} value={cls.id}>
                              {cls.name} ({cls.studentCount} students) {isAssigned ? '• (Already Assigned)' : '• Available'}
                            </option>
                          )
                        })
                    )}
                  </select>
                </div>

                {/* Username automatically generated & read-only preview */}
                <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-2xl space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-700">
                      Username
                    </span>
                    <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                      Automatically Generated
                    </span>
                  </div>
                  <div className="flex items-center gap-2 pt-1">
                    <div className="w-8 h-8 rounded-lg bg-slate-200 text-slate-700 flex items-center justify-center font-mono text-sm font-bold shrink-0">
                      @
                    </div>
                    <div className="font-mono text-base font-extrabold text-slate-900">
                      {newUserData.username || '—'}
                    </div>
                  </div>
                  <p className="text-[11px] text-slate-500">
                    The selected class automatically becomes the CR's sign-in username, and its allocated students are linked automatically.
                  </p>
                </div>

                {/* Uniqueness warning if class is already assigned */}
                {isSelectedAddClassAssigned && (
                  <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-800 flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                    <span className="font-semibold">
                      This class already has a user assigned. Please choose another available class.
                    </span>
                  </div>
                )}

                {/* Password */}
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                    Initial Temporary Password <span className="text-rose-500">*</span>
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
                    CR must change this temporary password on their first login.
                  </p>
                </div>

                {/* Actions */}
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
                    disabled={isSubmittingUser || isSelectedAddClassAssigned}
                    className="inline-flex items-center gap-2 px-5 py-2 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white rounded-xl text-xs font-semibold shadow-sm transition-all cursor-pointer disabled:opacity-50"
                  >
                    {isSubmittingUser ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Creating Account...</span>
                      </>
                    ) : (
                      <span>Create CR Account</span>
                    )}
                  </button>
                </div>
              </form>
            )}
            </div>
          </div>
        </div>
      )}

      {/* Confirmation of Created User */}
      {createdConfirmation && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center modal-backdrop">
          <div className="bg-white rounded-2xl sm:rounded-3xl border border-slate-200 shadow-xl max-w-sm w-full modal-panel animate-in fade-in zoom-in-95 duration-150">
            <div className="modal-scroll-body p-5 sm:p-6 text-center space-y-4">
            <div className="w-12 h-12 bg-emerald-100 text-emerald-600 rounded-2xl flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-7 h-7" />
            </div>
            <h3 className="text-base font-bold text-slate-900">User Account Created</h3>
            <p className="text-xs text-slate-600">
              Account created with username <strong className="font-mono text-emerald-800">@{createdConfirmation.username}</strong>.
            </p>
            <button
              type="button"
              onClick={() => {
                setCreatedConfirmation(null)
                setIsAddModalOpen(false)
              }}
              className="w-full py-2.5 bg-green-100 text-green-800 border border-green-300 rounded-xl text-xs font-bold hover:bg-green-200 cursor-pointer"
            >
              Done
            </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================== */}
      {/* MODAL 2: EDIT USER MODAL (Requirement 15, 16) */}
      {/* ==================================================== */}
      {editTargetUser && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center modal-backdrop">
          <div className="bg-white rounded-2xl sm:rounded-3xl border border-slate-200 shadow-xl max-w-lg w-full modal-panel animate-in fade-in zoom-in-95 duration-150">
            <div className="modal-scroll-body p-5 sm:p-8 space-y-6">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center">
                  <Edit3 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">Edit CR User</h3>
                  <p className="text-xs text-slate-500">
                    Modify Department or Class. Username stays synchronized.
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
                  value={editUserData.name}
                  onChange={(e) => setEditUserData((prev) => ({ ...prev, name: e.target.value }))}
                  className="block w-full px-3.5 py-2.5 bg-slate-50/50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-all"
                />
              </div>

              {/* Department */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                  Department
                </label>
                <select
                  value={editUserData.departmentId}
                  onChange={(e) => handleDepartmentChangeInEditUser(e.target.value)}
                  className="block w-full px-3.5 py-2.5 bg-slate-50/50 border border-slate-200 rounded-xl text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500 cursor-pointer"
                >
                  <option value="">Select Department</option>
                  {departments.map((dept) => (
                    <option key={dept.id} value={dept.id}>
                      {dept.name} {dept.code ? `(${dept.code})` : ''}
                    </option>
                  ))}
                </select>
              </div>

              {/* Class */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                  Class
                </label>
                <select
                  value={editUserData.classId}
                  onChange={(e) => handleClassChangeInEditUser(e.target.value)}
                  className="block w-full px-3.5 py-2.5 bg-slate-50/50 border border-slate-200 rounded-xl text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500 cursor-pointer"
                >
                  <option value="">Select Class</option>
                  {departmentClasses.filter((c) => c.departmentId === editUserData.departmentId).length === 0 ? (
                    <option value="" disabled>No classes configured in Department & Classes</option>
                  ) : (
                    departmentClasses
                      .filter((c) => c.departmentId === editUserData.departmentId)
                      .map((cls) => {
                        const isAssigned = isClassAssignedToCR(cls, editTargetUser.id)
                        return (
                          <option key={cls.id} value={cls.id}>
                            {cls.name} ({cls.studentCount} students) {isAssigned ? '• (Assigned to another user)' : '• Available'}
                          </option>
                        )
                      })
                  )}
                </select>
              </div>

              {/* Username preview synchronized with Class */}
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-2xl space-y-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Username will be:
                </span>
                <div className="font-mono text-base font-extrabold text-emerald-800">
                  @{editUserData.className || editUserData.username}
                </div>
              </div>

              {isSelectedEditClassAssigned && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>This class already has a user assigned.</span>
                </div>
              )}

              <div className="h-8 flex items-center">
                {editSuccessMsg ? (
                  <div className="w-full px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
                    <span>{editSuccessMsg}</span>
                  </div>
                ) : editError ? (
                  <div className="w-full px-3 py-1.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                    <span>{editError}</span>
                  </div>
                ) : null}
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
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
                  disabled={isSubmittingEdit || isSelectedEditClassAssigned}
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
        </div>
      )}

      {/* ==================================================== */}
      {/* MODAL 2b: EDIT ROLL NUMBER CONFIGURATION (Requirement 7, 8, 9, 11, 12) */}
      {/* ==================================================== */}
      {editRollTargetUser && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center modal-backdrop">
          <div className="bg-white rounded-2xl sm:rounded-3xl border border-slate-200 shadow-xl max-w-lg w-full modal-panel animate-in fade-in zoom-in-95 duration-150">
            <div className="modal-scroll-body p-5 sm:p-8 space-y-6">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-sky-600 text-white flex items-center justify-center">
                  <Hash className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">Edit Roll Number Configuration</h3>
                  <p className="text-xs text-slate-500">
                    Class: <span className="font-bold text-slate-800">{editRollTargetUser.class_name || editRollTargetUser.username}</span> • {editRollTargetUser.name}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setEditRollTargetUser(null)
                  setRollConfigSuccessMsg(null)
                  setRollConfigError(null)
                }}
                className="text-slate-400 hover:text-slate-700 p-1 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Requirement 8: Critical Warning Banner */}
            <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-xs space-y-1.5">
              <div className="flex items-center gap-2 font-bold text-amber-800">
                <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                <span>Notice: Existing Submissions Will Be Reset</span>
              </div>
              <p className="text-[11px] text-amber-800/90 leading-relaxed">
                Saving new roll numbers will regenerate the student list for this class. All existing task definitions and subject assignments will remain intact, but previous student submission records will be cleared/reset clean for the newly generated roll numbers.
              </p>
            </div>

            <form onSubmit={handleSaveRollConfig} className="space-y-4">
              {/* Regular Students Section */}
              <div className="p-4 bg-slate-50/80 border border-slate-200 rounded-2xl space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-800 flex items-center gap-1.5">
                    <Hash className="w-3.5 h-3.5 text-emerald-600" />
                    Regular Students
                  </span>
                  <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                    Required
                  </span>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Department Code <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. 25EU05R0"
                    value={rollConfigData.deptCode}
                    onChange={(e) =>
                      setRollConfigData((prev) => ({ ...prev, deptCode: e.target.value.toUpperCase() }))
                    }
                    className="block w-full px-3.5 py-2 bg-white border border-slate-200 rounded-xl text-xs font-mono font-semibold placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-all uppercase"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Starting Roll Number <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="091"
                      value={rollConfigData.startingRollNo}
                      onChange={(e) =>
                        setRollConfigData((prev) => ({ ...prev, startingRollNo: e.target.value }))
                      }
                      className="block w-full px-3.5 py-2 bg-white border border-slate-200 rounded-xl text-xs font-mono placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-all"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Final Roll Number <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="180"
                      value={rollConfigData.endingRollNo}
                      onChange={(e) =>
                        setRollConfigData((prev) => ({ ...prev, endingRollNo: e.target.value }))
                      }
                      className="block w-full px-3.5 py-2 bg-white border border-slate-200 rounded-xl text-xs font-mono placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-all"
                    />
                  </div>
                </div>
              </div>

              {/* Lateral Entry Students Section */}
              <div className="p-4 bg-slate-50/80 border border-slate-200 rounded-2xl space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-800 flex items-center gap-1.5">
                    <Hash className="w-3.5 h-3.5 text-emerald-600" />
                    Lateral Entry Students
                  </span>
                  <span className="text-[10px] font-semibold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-full border border-slate-200">
                    Optional
                  </span>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Department Lateral Entry Code
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. 25EU05L0"
                    value={rollConfigData.leDeptCode}
                    onChange={(e) =>
                      setRollConfigData((prev) => ({ ...prev, leDeptCode: e.target.value.toUpperCase() }))
                    }
                    className="block w-full px-3.5 py-2 bg-white border border-slate-200 rounded-xl text-xs font-mono font-semibold placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-all uppercase"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Lateral Entry Starting Roll Number
                    </label>
                    <input
                      type="text"
                      placeholder="001"
                      value={rollConfigData.leStartingRollNo}
                      onChange={(e) =>
                        setRollConfigData((prev) => ({ ...prev, leStartingRollNo: e.target.value }))
                      }
                      className="block w-full px-3.5 py-2 bg-white border border-slate-200 rounded-xl text-xs font-mono placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-all"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Lateral Entry Final Roll Number
                    </label>
                    <input
                      type="text"
                      placeholder="011"
                      value={rollConfigData.leEndingRollNo}
                      onChange={(e) =>
                        setRollConfigData((prev) => ({ ...prev, leEndingRollNo: e.target.value }))
                      }
                      className="block w-full px-3.5 py-2 bg-white border border-slate-200 rounded-xl text-xs font-mono placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-all"
                    />
                  </div>
                </div>
              </div>

              {/* Live Preview */}
              <RollNumbersPreview
                deptCode={rollConfigData.deptCode}
                startingRollNo={rollConfigData.startingRollNo}
                endingRollNo={rollConfigData.endingRollNo}
                leDeptCode={rollConfigData.leDeptCode}
                leStartingRollNo={rollConfigData.leStartingRollNo}
                leEndingRollNo={rollConfigData.leEndingRollNo}
              />

              <div className="min-h-6 flex items-center">
                {rollConfigSuccessMsg ? (
                  <div className="w-full px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
                    <span>{rollConfigSuccessMsg}</span>
                  </div>
                ) : rollConfigError ? (
                  <div className="w-full px-3 py-1.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                    <span>{rollConfigError}</span>
                  </div>
                ) : null}
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setEditRollTargetUser(null)
                    setRollConfigSuccessMsg(null)
                    setRollConfigError(null)
                  }}
                  className="px-4 py-2 text-xs font-medium text-slate-600 hover:text-slate-800 border border-slate-200 rounded-xl transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingRollConfig}
                  className="inline-flex items-center gap-2 px-5 py-2 bg-sky-600 hover:bg-sky-700 active:bg-sky-800 text-white rounded-xl text-xs font-semibold shadow-sm transition-all cursor-pointer disabled:opacity-50"
                >
                  {isSubmittingRollConfig ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Updating & Resetting...</span>
                    </>
                  ) : (
                    <span>Save Roll Configuration</span>
                  )}
                </button>
              </div>
            </form>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================== */}
      {/* MODAL 3: CREATE DEPARTMENT (Requirement 1, 2, 3, 20) */}
      {/* ==================================================== */}
      {/* ==================================================== */}
      {/* MODAL 3: CREATE DEPARTMENT */}
      {/* ==================================================== */}
      {isCreateDeptModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center modal-backdrop"
          onKeyDown={(e) => {
            if (e.key === 'Escape') setIsCreateDeptModalOpen(false)
          }}
        >
          <div
            className="bg-white rounded-2xl sm:rounded-3xl border border-slate-200 shadow-xl max-w-md w-full modal-panel animate-in fade-in zoom-in-95 duration-150"
            role="dialog"
            aria-modal="true"
            aria-labelledby="create-dept-title"
          >
            <div className="modal-scroll-body p-5 sm:p-8 space-y-6">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-green-100 text-green-800 border border-green-300 flex items-center justify-center shrink-0">
                  <Building2 className="w-5 h-5 text-green-700" />
                </div>
                <div>
                  <h3 id="create-dept-title" className="text-base font-bold text-slate-900">
                    Create Department
                  </h3>
                  <p className="text-xs text-slate-500">
                    Add a new department to organize classes and subjects.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsCreateDeptModalOpen(false)}
                className="text-slate-400 hover:text-slate-700 p-1.5 rounded-lg cursor-pointer focus:outline-none focus:ring-2 focus:ring-slate-300"
                aria-label="Close dialog"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {createDeptError && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{createDeptError}</span>
              </div>
            )}

            <form onSubmit={handleCreateDepartment} className="space-y-4">
              {/* Department Name */}
              <div>
                <label
                  htmlFor="create-dept-name"
                  className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1"
                >
                  Department Name <span className="text-rose-500">*</span>
                </label>
                <input
                  id="create-dept-name"
                  name="departmentName"
                  type="text"
                  required
                  autoFocus
                  placeholder="e.g. CAC, CST, Mechanical, or IT"
                  value={newDeptName}
                  onChange={(e) => setNewDeptName(e.target.value)}
                  disabled={isSubmittingDept}
                  className="block w-full px-3.5 py-2.5 bg-slate-50/50 border border-slate-200 rounded-xl text-sm font-semibold placeholder:font-normal placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-all disabled:opacity-60"
                />
              </div>

              {/* Short Code */}
              <div>
                <label
                  htmlFor="create-dept-code"
                  className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1"
                >
                  Short Code <span className="text-slate-400 font-normal text-[11px] lowercase">(optional)</span>
                </label>
                <input
                  id="create-dept-code"
                  name="departmentCode"
                  type="text"
                  placeholder="e.g. CSE or IT"
                  value={newDeptCode}
                  onChange={(e) => setNewDeptCode(e.target.value.toUpperCase())}
                  disabled={isSubmittingDept}
                  className="block w-full px-3.5 py-2.5 bg-slate-50/50 border border-slate-200 rounded-xl text-sm font-semibold uppercase placeholder:normal-case placeholder:font-normal placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-all disabled:opacity-60"
                />
                <p className="mt-1 text-[11px] text-slate-500">
                  Optional code for badges and labels (e.g. CSE, IT, MECH).
                </p>
              </div>

              <div className="flex flex-col-reverse sm:flex-row items-center justify-end gap-3 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsCreateDeptModalOpen(false)}
                  disabled={isSubmittingDept}
                  className="w-full sm:w-auto px-4 py-2.5 text-xs font-medium text-slate-600 hover:text-slate-800 border border-slate-200 rounded-xl transition-colors cursor-pointer disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingDept || !newDeptName.trim()}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white rounded-xl text-xs font-semibold shadow-sm transition-all cursor-pointer disabled:opacity-50"
                >
                  {isSubmittingDept ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Saving...</span>
                    </>
                  ) : (
                    <span>Save Department</span>
                  )}
                </button>
              </div>
            </form>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================== */}
      {/* MODAL 4: EDIT DEPARTMENT */}
      {/* ==================================================== */}
      {editTargetDept && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center modal-backdrop"
          onKeyDown={(e) => {
            if (e.key === 'Escape') setEditTargetDept(null)
          }}
        >
          <div
            className="bg-white rounded-2xl sm:rounded-3xl border border-slate-200 shadow-xl max-w-md w-full modal-panel animate-in fade-in zoom-in-95 duration-150"
            role="dialog"
            aria-modal="true"
            aria-labelledby="edit-dept-title"
          >
            <div className="modal-scroll-body p-5 sm:p-8 space-y-6">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-green-100 text-green-800 border border-green-300 flex items-center justify-center shrink-0">
                  <Edit3 className="w-5 h-5 text-green-700" />
                </div>
                <div>
                  <h3 id="edit-dept-title" className="text-base font-bold text-slate-900">
                    Edit Department
                  </h3>
                  <p className="text-xs text-slate-500">
                    Update department name and short code.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEditTargetDept(null)}
                className="text-slate-400 hover:text-slate-700 p-1.5 rounded-lg cursor-pointer focus:outline-none focus:ring-2 focus:ring-slate-300"
                aria-label="Close dialog"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {editDeptError && (
              <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{editDeptError}</span>
              </div>
            )}

            <form onSubmit={handleUpdateDepartment} className="space-y-4">
              <div>
                <label
                  htmlFor="edit-dept-name"
                  className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1"
                >
                  Department Name <span className="text-rose-500">*</span>
                </label>
                <input
                  id="edit-dept-name"
                  name="editDepartmentName"
                  type="text"
                  required
                  autoFocus
                  placeholder="e.g. CAC, CST, Mechanical, or IT"
                  value={editDeptName}
                  onChange={(e) => setEditDeptName(e.target.value)}
                  disabled={isSubmittingEditDept}
                  className="block w-full px-3.5 py-2.5 bg-slate-50/50 border border-slate-200 rounded-xl text-sm font-semibold placeholder:font-normal placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-all disabled:opacity-60"
                />
              </div>

              <div>
                <label
                  htmlFor="edit-dept-code"
                  className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1"
                >
                  Short Code <span className="text-slate-400 font-normal text-[11px] lowercase">(optional)</span>
                </label>
                <input
                  id="edit-dept-code"
                  name="editDepartmentCode"
                  type="text"
                  placeholder="e.g. CSE or IT"
                  value={editDeptCode}
                  onChange={(e) => setEditDeptCode(e.target.value.toUpperCase())}
                  disabled={isSubmittingEditDept}
                  className="block w-full px-3.5 py-2.5 bg-slate-50/50 border border-slate-200 rounded-xl text-sm font-semibold uppercase placeholder:normal-case placeholder:font-normal placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-all disabled:opacity-60"
                />
                <p className="mt-1 text-[11px] text-slate-500">
                  Optional code for badges and labels (e.g. CSE, IT, MECH).
                </p>
              </div>

              <div className="flex flex-col-reverse sm:flex-row items-center justify-end gap-3 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setEditTargetDept(null)}
                  disabled={isSubmittingEditDept}
                  className="w-full sm:w-auto px-4 py-2.5 text-xs font-medium text-slate-600 hover:text-slate-800 border border-slate-200 rounded-xl transition-colors cursor-pointer disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingEditDept || !editDeptName.trim()}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white rounded-xl text-xs font-semibold shadow-sm transition-all cursor-pointer disabled:opacity-50"
                >
                  {isSubmittingEditDept ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Saving...</span>
                    </>
                  ) : (
                    <span>Save Changes</span>
                  )}
                </button>
              </div>
            </form>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================== */}
      {/* MODAL 5: DELETE DEPARTMENT */}
      {/* ==================================================== */}
      {deleteTargetDept && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center modal-backdrop">
          <div className="bg-white rounded-2xl sm:rounded-3xl border border-slate-200 shadow-xl max-w-md w-full modal-panel animate-in fade-in zoom-in-95 duration-150">
            <div className="modal-scroll-body p-5 sm:p-8 space-y-5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center">
                  <Trash2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">Delete Department?</h3>
                  <p className="text-xs text-slate-500 font-bold">{deleteTargetDept.name}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDeleteTargetDept(null)}
                className="text-slate-400 hover:text-slate-700 p-1 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {deleteDeptError && (
              <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-xs">
                {deleteDeptError}
              </div>
            )}

            <p className="text-xs text-slate-600 leading-relaxed">
              Are you sure you want to delete department{' '}
              <strong className="text-slate-900 font-bold">{deleteTargetDept.name}</strong> and all its configured sections?
              This operation cannot be undone.
            </p>

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setDeleteTargetDept(null)}
                className="px-4 py-2 text-xs font-medium text-slate-600 hover:text-slate-800 border border-slate-200 rounded-xl transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteDepartment}
                disabled={isDeletingDept}
                className="inline-flex items-center gap-2 px-5 py-2 bg-rose-600 hover:bg-rose-700 active:bg-rose-800 text-white rounded-xl text-xs font-semibold shadow-sm transition-all cursor-pointer disabled:opacity-50"
              >
                {isDeletingDept ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Deleting...</span>
                  </>
                ) : (
                  <span>Delete Department</span>
                )}
              </button>
            </div>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================== */}
      {/* MODAL 6: ADD / EDIT FACULTY ACCOUNT */}
      {/* ==================================================== */}
      {isAddFacultyModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center modal-backdrop">
          <div className="bg-white rounded-2xl sm:rounded-3xl border border-slate-200 shadow-xl max-w-3xl w-full modal-panel animate-in fade-in zoom-in-95 duration-150">
            <div className="modal-scroll-body p-5 sm:p-8 space-y-6">
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-green-100 text-green-800 border border-green-300 flex items-center justify-center">
                  <GraduationCap className="w-5 h-5 text-green-700" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    {editTargetFaculty ? 'Edit Faculty Account' : 'Add Faculty Account'}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {editTargetFaculty
                      ? 'Update faculty details and department, year, and subject assignments.'
                      : 'Configure credentials and assign authorized departments, academic years, and subjects.'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsAddFacultyModalOpen(false)
                  setEditTargetFaculty(null)
                }}
                className="text-slate-400 hover:text-slate-700 p-1 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {facultyFormError && (
              <div className="p-3.5 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                <span>{facultyFormError}</span>
              </div>
            )}

            <form onSubmit={handleSaveFaculty} className="space-y-6">
              {/* Basic Information */}
              <div className="space-y-4">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                  <User className="w-3.5 h-3.5 text-slate-400" />
                  <span>Account Credentials</span>
                </h4>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Name */}
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Faculty Name <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Dr. Jane Smith"
                      value={facultyFormName}
                      onChange={(e) => setFacultyFormName(e.target.value)}
                      className="block w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-all"
                    />
                  </div>

                  {/* Username */}
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Username <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 font-mono text-sm">
                        @
                      </span>
                      <input
                        type="text"
                        required
                        placeholder="janesmith"
                        value={facultyFormUsername}
                        onChange={(e) => setFacultyFormUsername(e.target.value.toLowerCase().trim())}
                        className="block w-full pl-8 pr-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-mono focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-all"
                      />
                    </div>
                    <span className="text-[10px] text-slate-400 mt-1 block">
                      Lowercase letters, numbers, hyphens, or underscores.
                    </span>
                  </div>
                </div>

                {/* Password Input (only when creating a new faculty account) */}
                {!editTargetFaculty && (
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Initial Password <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <input
                        type={facultyFormShowPassword ? 'text' : 'password'}
                        required
                        placeholder="Minimum 6 characters..."
                        value={facultyFormPassword}
                        onChange={(e) => setFacultyFormPassword(e.target.value)}
                        className="block w-full px-3.5 py-2.5 pr-10 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-all"
                      />
                      <button
                        type="button"
                        onClick={() => setFacultyFormShowPassword((prev) => !prev)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5 rounded cursor-pointer"
                      >
                        {facultyFormShowPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                    <span className="text-[10px] text-slate-400 mt-1 block">
                      Secured with PBKDF2-SHA256 password hashing. Passwords are never stored in plain text.
                    </span>
                  </div>
                )}
              </div>

              {/* Assignments Hierarchy */}
              <div className="space-y-4 pt-4 border-t border-slate-100">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5 text-slate-400" />
                    <span>Assignments Configuration</span>
                  </h4>
                  <span className="text-[11px] text-slate-500">
                    Choices cascade: Department &rarr; Years &rarr; Subjects &amp; Classes
                  </span>
                </div>

                {/* Step 1: Departments Selection */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-slate-700">
                      1. Assign Departments <span className="text-rose-500">*</span>
                    </label>
                    <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                      {selectedDeptIds.length} Selected
                    </span>
                  </div>

                  {departments.length === 0 ? (
                    <div className="p-3 bg-amber-50 border border-amber-200 text-amber-800 text-xs rounded-xl">
                      No departments configured. Please create departments first in the Departments tab.
                    </div>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {departments.map((dept) => {
                        const isSelected = selectedDeptIds.includes(dept.id)
                        return (
                          <button
                            type="button"
                            key={dept.id}
                            onClick={() => handleToggleDept(dept.id)}
                            className={`px-3 py-2 rounded-xl text-xs font-semibold border transition-all flex items-center gap-2 cursor-pointer ${
                              isSelected
                                ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                                : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                            }`}
                          >
                            <Building2 className={`w-3.5 h-3.5 ${isSelected ? 'text-white' : 'text-slate-400'}`} />
                            <span>{dept.name}</span>
                            {dept.code && (
                              <span
                                className={`text-[10px] px-1.5 py-0.5 rounded font-mono ${
                                  isSelected ? 'bg-emerald-700 text-emerald-100' : 'bg-slate-200 text-slate-600'
                                }`}
                              >
                                {dept.code}
                              </span>
                            )}
                          </button>
                        )
                      })}
                    </div>
                  )}
                </div>

                {/* Step 2 & 3: Department-Scoped Year & Subject Selections */}
                {selectedDeptIds.length === 0 ? (
                  <div className="p-4 rounded-xl border border-dashed border-slate-200 bg-slate-50/50 text-center text-xs text-slate-400">
                    Select one or more departments above to configure their academic years and subjects.
                  </div>
                ) : (
                  <div className="space-y-4 pt-2">
                    <label className="text-xs font-bold text-slate-700 block">
                      2. Configure Academic Years &amp; Subjects for Selected Departments
                    </label>

                    {selectedDeptIds.map((deptId) => {
                      const dept = departments.find((d) => d.id === deptId)
                      const deptYears = academicYearsMap[deptId] || []
                      const isLoadingYears = loadingDeptYears[deptId]
                      const selectedYearsForThisDept = selectedYearIds.filter((y) => y.deptId === deptId)

                      return (
                        <div
                          key={deptId}
                          className="border border-slate-200 rounded-2xl p-4 sm:p-5 bg-slate-50/50 space-y-4"
                        >
                          {/* Department Card Header */}
                          <div className="flex items-center justify-between border-b border-slate-200/80 pb-3">
                            <div className="flex items-center gap-2">
                              <Building2 className="w-4 h-4 text-emerald-600" />
                              <span className="font-bold text-slate-900 text-sm">{dept?.name || 'Department'}</span>
                              {dept?.code && (
                                <span className="font-mono text-[10px] bg-slate-200 text-slate-700 px-2 py-0.5 rounded font-semibold">
                                  {dept.code}
                                </span>
                              )}
                            </div>
                            <span className="text-[11px] text-slate-500">
                              {selectedYearsForThisDept.length} Years Active
                            </span>
                          </div>

                          {/* Academic Years Selector for this Department */}
                          <div className="space-y-2">
                            <span className="text-[11px] font-bold text-slate-600 uppercase tracking-wider block">
                              Select Academic Years:
                            </span>

                            {isLoadingYears ? (
                              <div className="flex items-center gap-2 text-xs text-slate-500 py-1">
                                <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-600" />
                                <span>Loading academic years...</span>
                              </div>
                            ) : deptYears.length === 0 ? (
                              <div className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg p-2.5">
                                No academic years configured for this department yet. Please add academic years in the Department Dashboard.
                              </div>
                            ) : (
                              <div className="flex flex-wrap gap-2">
                                {deptYears.map((year) => {
                                  const isYearSelected = selectedYearsForThisDept.some((y) => y.yearId === year.id)
                                  return (
                                    <button
                                      type="button"
                                      key={year.id}
                                      onClick={() => handleToggleYear(deptId, year.id)}
                                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all flex items-center gap-1.5 cursor-pointer ${
                                        isYearSelected
                                          ? 'bg-green-100 text-green-800 border-green-300 shadow-xs'
                                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                                      }`}
                                    >
                                      <Calendar className={`w-3 h-3 ${isYearSelected ? 'text-green-700' : 'text-slate-400'}`} />
                                      <span>{year.name}</span>
                                    </button>
                                  )
                                })}
                              </div>
                            )}
                          </div>

                          {/* Sub-panels for each selected Year */}
                          {selectedYearsForThisDept.length > 0 && (
                            <div className="space-y-3 pt-2">
                              {selectedYearsForThisDept.map(({ yearId }) => {
                                const year = deptYears.find((y) => y.id === yearId)
                                const yearKey = `${deptId}:${yearId}`
                                const yearSubjs = subjectsMap[yearKey] || []
                                const isLoadingDetails = loadingYearDetails[yearKey]

                                const selectedSubjsForThisYear = selectedSubjIds.filter(
                                  (s) => s.deptId === deptId && s.yearId === yearId
                                )

                                return (
                                  <div
                                    key={yearId}
                                    className="border border-emerald-200/80 bg-white rounded-xl p-3.5 sm:p-4 space-y-3 shadow-xs"
                                  >
                                    <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                                      <div className="flex items-center gap-2">
                                        <Calendar className="w-3.5 h-3.5 text-emerald-600" />
                                        <span className="font-bold text-slate-900 text-xs">
                                          {year?.name || 'Academic Year'}
                                        </span>
                                      </div>
                                      <span className="text-[10px] text-slate-400">
                                        Scoped to {dept?.code || dept?.name}
                                      </span>
                                    </div>

                                    {isLoadingDetails ? (
                                      <div className="flex items-center gap-2 text-xs text-slate-500 py-3 justify-center">
                                        <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-600" />
                                        <span>Loading subjects...</span>
                                      </div>
                                    ) : (
                                      <div className="space-y-2">
                                        {/* Subjects Box */}
                                        <div className="space-y-2">
                                          <div className="flex items-center justify-between">
                                            <span className="text-[11px] font-bold text-slate-700 flex items-center gap-1">
                                              <BookOpen className="w-3 h-3 text-slate-400" />
                                              <span>Subjects ({selectedSubjsForThisYear.length}/{yearSubjs.length})</span>
                                            </span>
                                            {yearSubjs.length > 0 && (
                                              <div className="flex items-center gap-2 text-[10px]">
                                                <button
                                                  type="button"
                                                  onClick={() => handleSelectAllSubjects(deptId, yearId, yearSubjs)}
                                                  className="text-emerald-600 hover:text-emerald-700 font-semibold cursor-pointer"
                                                >
                                                  Select all
                                                </button>
                                                <span className="text-slate-300">|</span>
                                                <button
                                                  type="button"
                                                  onClick={() => handleClearSubjects(deptId, yearId)}
                                                  className="text-slate-500 hover:text-slate-700 cursor-pointer"
                                                >
                                                  Clear
                                                </button>
                                              </div>
                                            )}
                                          </div>

                                          {yearSubjs.length === 0 ? (
                                            <div className="text-[11px] text-slate-400 italic bg-slate-50 p-2.5 rounded-lg border border-slate-100">
                                              No subjects in this academic year yet.
                                            </div>
                                          ) : (
                                            <div className="max-h-36 overflow-y-auto space-y-1 pr-1 border border-slate-100 rounded-lg p-1.5 bg-slate-50/50">
                                              {yearSubjs.map((sub) => {
                                                const checked = selectedSubjsForThisYear.some((s) => s.subjectId === sub.id)
                                                return (
                                                  <label
                                                    key={sub.id}
                                                    className="flex items-center gap-2 p-1.5 rounded-md hover:bg-white text-xs cursor-pointer select-none transition-colors"
                                                  >
                                                    <input
                                                      type="checkbox"
                                                      checked={checked}
                                                      onChange={() => handleToggleSubject(deptId, yearId, sub.id)}
                                                      className="rounded text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                                                    />
                                                    <span className="text-slate-800 font-medium truncate flex-1">
                                                      {sub.name}
                                                    </span>
                                                    {sub.code && (
                                                      <span className="font-mono text-[9px] bg-slate-200 text-slate-600 px-1.5 py-0.5 rounded">
                                                        {sub.code}
                                                      </span>
                                                    )}
                                                  </label>
                                                )
                                              })}
                                            </div>
                                          )}
                                        </div>
                                      </div>
                                    )}
                                  </div>
                                )
                              })}
                            </div>
                          )}
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>

              {/* Form Buttons */}
              <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setIsAddFacultyModalOpen(false)
                    setEditTargetFaculty(null)
                  }}
                  className="px-4 py-2 text-xs font-medium text-slate-600 hover:text-slate-800 border border-slate-200 rounded-xl transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingFaculty}
                  className="inline-flex items-center gap-2 px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white rounded-xl text-xs font-semibold shadow-sm transition-all cursor-pointer disabled:opacity-50"
                >
                  {isSubmittingFaculty ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Saving Account...</span>
                    </>
                  ) : (
                    <span>{editTargetFaculty ? 'Save Changes' : 'Create Faculty Account'}</span>
                  )}
                </button>
              </div>
            </form>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================== */}
      {/* MODAL 7: RESET FACULTY PASSWORD */}
      {/* ==================================================== */}
      {resetTargetFaculty && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center modal-backdrop">
          <div className="bg-white rounded-2xl sm:rounded-3xl border border-slate-200 shadow-xl max-w-md w-full modal-panel animate-in fade-in zoom-in-95 duration-150">
            <div className="modal-scroll-body p-5 sm:p-8 space-y-5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-amber-100 text-amber-700 flex items-center justify-center">
                  <KeyRound className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">Reset Faculty Password</h3>
                  <p className="text-xs text-slate-500 font-mono">@{resetTargetFaculty.username}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setResetTargetFaculty(null)
                  setResetFacultyPasswordInput('')
                  setResetFacultyPasswordError(null)
                }}
                className="text-slate-400 hover:text-slate-700 p-1 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {resetFacultyPasswordError && (
              <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-xs">
                {resetFacultyPasswordError}
              </div>
            )}

            <form onSubmit={handleResetFacultyPassword} className="space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                  New Password <span className="text-rose-500">*</span>
                </label>
                <input
                  type="password"
                  required
                  placeholder="Minimum 6 characters..."
                  value={resetFacultyPasswordInput}
                  onChange={(e) => setResetFacultyPasswordInput(e.target.value)}
                  className="block w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-all"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setResetTargetFaculty(null)
                    setResetFacultyPasswordInput('')
                    setResetFacultyPasswordError(null)
                  }}
                  className="px-4 py-2 text-xs font-medium text-slate-600 hover:text-slate-800 border border-slate-200 rounded-xl transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isResettingFacultyPassword}
                  className="inline-flex items-center gap-2 px-5 py-2 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white rounded-xl text-xs font-semibold shadow-sm transition-all cursor-pointer disabled:opacity-50"
                >
                  {isResettingFacultyPassword ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Resetting...</span>
                    </>
                  ) : (
                    <span>Reset Password</span>
                  )}
                </button>
              </div>
            </form>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================== */}
      {/* MODAL 8: DELETE FACULTY CONFIRMATION */}
      {/* ==================================================== */}
      {deleteTargetFaculty && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center modal-backdrop">
          <div className="bg-white rounded-2xl sm:rounded-3xl border border-slate-200 shadow-xl max-w-md w-full modal-panel animate-in fade-in zoom-in-95 duration-150">
            <div className="modal-scroll-body p-5 sm:p-8 space-y-5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center">
                  <Trash2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">Delete Faculty Account?</h3>
                  <p className="text-xs text-slate-500 font-mono">@{deleteTargetFaculty.username}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setDeleteTargetFaculty(null)
                  setDeleteFacultyError(null)
                }}
                className="text-slate-400 hover:text-slate-700 p-1 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {deleteFacultyError && (
              <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-xs">
                {deleteFacultyError}
              </div>
            )}

            <p className="text-xs text-slate-600 leading-relaxed">
              Are you sure you want to delete the faculty account for{' '}
              <strong className="text-slate-900 font-bold">{deleteTargetFaculty.name}</strong> (
              <span className="font-mono text-slate-700">@{deleteTargetFaculty.username}</span>)? All their departmental and subject assignments will be permanently removed.
            </p>

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => {
                  setDeleteTargetFaculty(null)
                  setDeleteFacultyError(null)
                }}
                className="px-4 py-2 text-xs font-medium text-slate-600 hover:text-slate-800 border border-slate-200 rounded-xl transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteFaculty}
                disabled={isDeletingFaculty}
                className="inline-flex items-center gap-2 px-5 py-2 bg-rose-600 hover:bg-rose-700 active:bg-rose-800 text-white rounded-xl text-xs font-semibold shadow-sm transition-all cursor-pointer disabled:opacity-50"
              >
                {isDeletingFaculty ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Deleting...</span>
                  </>
                ) : (
                  <span>Delete Faculty</span>
                )}
              </button>
            </div>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================== */}
      {/* MODAL 9: DELETE CR CONFIRMATION */}
      {/* ==================================================== */}
      {deleteTargetUser && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center modal-backdrop">
          <div className="bg-white rounded-2xl sm:rounded-3xl border border-slate-200 shadow-xl max-w-md w-full modal-panel animate-in fade-in zoom-in-95 duration-150">
            <div className="modal-scroll-body p-5 sm:p-8 space-y-5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center">
                  <Trash2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">Delete CR Account?</h3>
                  <p className="text-xs text-slate-500 font-mono">@{deleteTargetUser.username}</p>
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
                className="text-slate-400 hover:text-slate-700 p-1 rounded-lg cursor-pointer disabled:opacity-50"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {deleteError && (
              <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-xs">
                {deleteError}
              </div>
            )}

            <p className="text-xs text-slate-600 leading-relaxed">
              Are you sure you want to delete this CR account for{' '}
              <span className="font-semibold text-slate-900">{deleteTargetUser.name}</span>{' '}
              (<span className="font-mono text-slate-700">@{deleteTargetUser.username}</span>)?
            </p>

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => {
                  setDeleteTargetUser(null)
                  setDeleteError(null)
                }}
                className="px-4 py-2 text-xs font-medium text-slate-600 hover:text-slate-800 border border-slate-200 rounded-xl transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteUser}
                disabled={isDeletingUser}
                className="inline-flex items-center gap-2 px-5 py-2 bg-rose-600 hover:bg-rose-700 active:bg-rose-800 text-white rounded-xl text-xs font-semibold shadow-sm transition-all cursor-pointer disabled:opacity-50"
              >
                {isDeletingUser ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Deleting...</span>
                  </>
                ) : (
                  <span>Delete CR</span>
                )}
              </button>
            </div>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================== */}
      {/* MODAL 10: RESET CR PASSWORD */}
      {/* ==================================================== */}
      {resetTargetUser && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center modal-backdrop">
          <div className="bg-white rounded-2xl sm:rounded-3xl border border-slate-200 shadow-xl max-w-md w-full modal-panel animate-in fade-in zoom-in-95 duration-150">
            <div className="modal-scroll-body p-5 sm:p-8 space-y-5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-amber-100 text-amber-600 flex items-center justify-center">
                  <KeyRound className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">Reset Temporary Password</h3>
                  <p className="text-xs text-slate-500 font-mono">@{resetTargetUser.username}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setResetTargetUser(null)
                  setResetError(null)
                  setResetSuccessMsg(null)
                }}
                className="text-slate-400 hover:text-slate-700 p-1 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {resetError && (
              <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-xs">
                {resetError}
              </div>
            )}
            {resetSuccessMsg && (
              <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs">
                {resetSuccessMsg}
              </div>
            )}

            <form onSubmit={handleResetPassword} className="space-y-4">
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
                  className="block w-full px-3.5 py-2.5 bg-slate-50/50 border border-slate-200 rounded-xl text-sm placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500 transition-all"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setResetTargetUser(null)
                    setResetError(null)
                    setResetSuccessMsg(null)
                  }}
                  className="px-4 py-2 text-xs font-medium text-slate-600 hover:text-slate-800 border border-slate-200 rounded-xl transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isResettingPassword}
                  className="inline-flex items-center gap-2 px-5 py-2 bg-amber-600 hover:bg-amber-700 active:bg-amber-800 text-white rounded-xl text-xs font-semibold shadow-sm transition-all cursor-pointer disabled:opacity-50"
                >
                  {isResettingPassword ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Updating...</span>
                    </>
                  ) : (
                    <span>Set Temporary Password</span>
                  )}
                </button>
              </div>
            </form>
            </div>
          </div>
        </div>
      )}

      {/* Migration & Database Sync Modal */}
      {isMigrationModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center modal-backdrop bg-slate-900/50 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-white rounded-2xl max-w-2xl w-full border border-slate-200 shadow-2xl modal-panel animate-in zoom-in-95 duration-150">
            <div className="modal-scroll-body p-5 sm:p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div className="flex items-center gap-3">
                <div className="p-2.5 bg-indigo-50 text-indigo-600 rounded-xl">
                  <Database className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Cloud Database Sync & Migration</h3>
                  <p className="text-xs text-slate-500">Migrate admin data from browser localStorage into Supabase</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsMigrationModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Current Local Data Breakdown */}
            <div className="space-y-3">
              <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                Detected Browser Records
              </h4>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                  <span className="text-slate-500 block text-[11px]">Academic Years</span>
                  <span className="text-base font-bold text-slate-900">{migrationSummary.counts.academicYears}</span>
                </div>
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                  <span className="text-slate-500 block text-[11px]">Classes / Sections</span>
                  <span className="text-base font-bold text-slate-900">{migrationSummary.counts.classes}</span>
                </div>
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                  <span className="text-slate-500 block text-[11px]">Faculty Profiles</span>
                  <span className="text-base font-bold text-slate-900">{migrationSummary.counts.facultyProfiles}</span>
                </div>
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                  <span className="text-slate-500 block text-[11px]">Faculty Assignments</span>
                  <span className="text-base font-bold text-slate-900">
                    {migrationSummary.counts.facultyDeptAssignments +
                      migrationSummary.counts.facultyYearAssignments +
                      migrationSummary.counts.facultySubjAssignments +
                      migrationSummary.counts.facultyClassAssignments}
                  </span>
                </div>
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                  <span className="text-slate-500 block text-[11px]">Subject Mappings</span>
                  <span className="text-base font-bold text-slate-900">{migrationSummary.counts.yearSubjects}</span>
                </div>
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                  <span className="text-slate-500 block text-[11px]">Saved Students</span>
                  <span className="text-base font-bold text-slate-900">{migrationSummary.counts.students}</span>
                </div>
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                  <span className="text-slate-500 block text-[11px]">Dept Metadata</span>
                  <span className="text-base font-bold text-slate-900">{migrationSummary.counts.departmentsMeta}</span>
                </div>
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                  <span className="text-slate-500 block text-[11px]">Task Associations</span>
                  <span className="text-base font-bold text-slate-900">{migrationSummary.counts.taskClassAssociations}</span>
                </div>
              </div>
            </div>

            {/* Migration Results if run */}
            {migrationResult && (
              <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    {migrationResult.success ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    ) : (
                      <AlertCircle className="w-4 h-4 text-amber-600" />
                    )}
                    <span className="text-xs font-bold text-slate-900">
                      {migrationResult.success ? 'Migration Completed Successfully' : 'Migration Finished with Notes'}
                    </span>
                  </div>
                  <span className="text-[10px] text-slate-500">
                    {new Date(migrationResult.timestamp).toLocaleTimeString()}
                  </span>
                </div>

                <div className="text-xs text-slate-600 space-y-1">
                  <p>
                    ✓ <strong>Migrated/Updated:</strong>{' '}
                    {Object.values(migrationResult.migratedCounts).reduce((a, b) => a + b, 0)} records written to Supabase
                  </p>
                  <p>
                    ✓ <strong>Already in Database (Idempotent):</strong>{' '}
                    {Object.values(migrationResult.skippedCounts).reduce((a, b) => a + b, 0)} records
                  </p>
                  {migrationResult.backupKey && (
                    <p className="text-[11px] text-slate-500 font-mono">
                      Safety backup preserved in browser: {migrationResult.backupKey}
                    </p>
                  )}
                </div>

                {migrationResult.errors.length > 0 && (
                  <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-800 space-y-1">
                    <p className="font-bold">Errors encountered:</p>
                    <ul className="list-disc pl-4 space-y-0.5 text-[11px]">
                      {migrationResult.errors.map((err, i) => (
                        <li key={i}>
                          <strong>{err.item}:</strong> {err.error}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}

            {/* Actions */}
            <div className="flex items-center justify-between pt-4 border-t border-slate-100">
              <button
                type="button"
                onClick={loadAllData}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-600 hover:text-slate-800 hover:bg-slate-100 rounded-xl transition-all cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Refresh from Supabase</span>
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsMigrationModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-600 hover:text-slate-800 border border-slate-200 rounded-xl transition-colors cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={handleRunMigration}
                  disabled={isMigrating}
                  className="inline-flex items-center gap-2 px-5 py-2 bg-indigo-600 hover:bg-indigo-700 active:bg-indigo-800 text-white rounded-xl text-xs font-bold shadow-sm transition-all cursor-pointer disabled:opacity-50"
                >
                  {isMigrating ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>{migrationProgress || 'Migrating...'}</span>
                    </>
                  ) : (
                    <>
                      <UploadCloud className="w-3.5 h-3.5" />
                      <span>Run Safe Migration Now</span>
                    </>
                  )}
                </button>
              </div>
            </div>
            </div>
          </div>
        </div>
      )}
      <AdminCreateTaskModal
        isOpen={isCreateTaskModalOpen}
        onClose={() => {
          setIsCreateTaskModalOpen(false)
          setResumedAdminTaskDraft(null)
        }}
        departments={departments}
        initialDraft={resumedAdminTaskDraft}
        onSwitchToForm={handleSwitchAdminTaskToForm}
        onCreated={async (created) => {
          await loadAdminTasks()
          setDashboardAlert({
            type: 'success',
            message: `Task "${created.name}" created and assigned successfully.`,
          })
        }}
      />
      {facultyAccessTask && (
        <TaskFacultyAccessModal
          isOpen={Boolean(facultyAccessTask)}
          onClose={() => setFacultyAccessTask(null)}
          taskId={facultyAccessTask.id}
          taskName={facultyAccessTask.name}
          initialFacultyIds={facultyAccessTask.grantedFacultyIds}
          facultyList={facultyList}
          onSaved={(savedIds) => {
            setAdminTasks((prev) =>
              prev.map((t) =>
                t.id === facultyAccessTask.id ? { ...t, grantedFacultyIds: savedIds } : t
              )
            )
            setDashboardAlert({
              type: 'success',
              message: `Updated faculty access for "${facultyAccessTask.name}".`,
            })
          }}
        />
      )}
    </div>
  )
}
