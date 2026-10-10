import React, { useState, useEffect, useCallback, useMemo } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import mrLogo from '../assets/MRlogo.png'
import { authService } from '../services/authService'
import { departmentService } from '../services/departmentService'
import type { CRProfile } from '../types/auth'
import type {
  Department,
  DepartmentSection,
  Subject,
  FacultyProfile,
  FacultyAssignment,
  AcademicYear,
  DepartmentClass,
} from '../types'
import { facultyService } from '../services/facultyService'
import { academicYearService } from '../services/academicYearService'
import { departmentSubjectService } from '../services/departmentSubjectService'
import { departmentClassService } from '../services/departmentClassService'
import {
  adminDataMigrationService,
  type MigrationResult,
  type MigrationSummary,
} from '../services/adminDataMigrationService'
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
  GraduationCap,
  UserCheck,
  UserX,
  Layers,
  Calendar,
  Eye,
  EyeOff,
  Database,
  UploadCloud,
  RefreshCw,
} from 'lucide-react'

import {
  validateRollNumberConfig,
  getRollNumberPreview,
  padRollNumber,
} from '../utils/rollNumber'

type AdminTab = 'crs' | 'departments' | 'faculty'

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
  const [activeTab, setActiveTab] = useState<AdminTab>('crs')

  // Login form state (dev/test admin login)
  const [adminUsername, setAdminUsername] = useState('')
  const [adminPassword, setAdminPassword] = useState('')
  const [loginError, setLoginError] = useState<string | null>(null)

  // CR Users State
  const [crList, setCrList] = useState<CRProfile[]>([])
  const [searchQuery, setSearchQuery] = useState('')
  const [isLoadingList, setIsLoadingList] = useState(false)
  const [listError, setListError] = useState<string | null>(null)

  // Departments & Sections State
  const [departments, setDepartments] = useState<Department[]>([])
  const [sections, setSections] = useState<DepartmentSection[]>([])
  const [isLoadingDepts, setIsLoadingDepts] = useState(false)
  const [deptError, setDeptError] = useState<string | null>(null)

  // Faculty Accounts State
  const [facultyList, setFacultyList] = useState<FacultyProfile[]>([])
  const [isLoadingFaculty, setIsLoadingFaculty] = useState(false)
  const [facultyError, setFacultyError] = useState<string | null>(null)
  const [facultySearchQuery, setFacultySearchQuery] = useState('')
  const [facultyDeptFilter, setFacultyDeptFilter] = useState<string>('all')
  const [facultyStatusFilter, setFacultyStatusFilter] = useState<'all' | 'active' | 'deactivated'>('all')
  const [togglingFacultyId, setTogglingFacultyId] = useState<string | null>(null)

  // Toast / Alert banner
  const [dashboardAlert, setDashboardAlert] = useState<{ type: 'success' | 'error'; message: string } | null>(null)

  // Migration & Supabase sync state
  const [migrationSummary, setMigrationSummary] = useState<MigrationSummary>(() =>
    adminDataMigrationService.checkLocalAdminData()
  )
  const [isMigrating, setIsMigrating] = useState(false)
  const [migrationProgress, setMigrationProgress] = useState<string>('')
  const [migrationResult, setMigrationResult] = useState<MigrationResult | null>(null)
  const [isMigrationModalOpen, setIsMigrationModalOpen] = useState(false)

  const handleRunMigration = async () => {
    try {
      setIsMigrating(true)
      setMigrationProgress('Initializing migration and preserving backup...')
      const res = await adminDataMigrationService.migrateAllLocalAdminDataToSupabase({
        archiveLocalAfterSuccess: true,
        onProgress: (step) => setMigrationProgress(step),
      })
      setMigrationResult(res)
      setIsMigrationModalOpen(true)
      setMigrationSummary(adminDataMigrationService.checkLocalAdminData())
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
    sectionId: '',
    className: '',
    username: '',
    password: '',
    deptCode: '25EU05R0',
    startingRollNo: '091',
    endingRollNo: '180',
    leDeptCode: '25EU05L0',
    leStartingRollNo: '001',
    leEndingRollNo: '011',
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
    sectionId: '',
    className: '',
    username: '',
    deptCode: '',
    startingRollNo: '091',
    endingRollNo: '180',
    leDeptCode: '',
    leStartingRollNo: '',
    leEndingRollNo: '',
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
  const [selectedClassIds, setSelectedClassIds] = useState<{ deptId: string; yearId: string; classId: string }[]>([])

  // Dependent Options Caches
  const [academicYearsMap, setAcademicYearsMap] = useState<Record<string, AcademicYear[]>>({})
  const [subjectsMap, setSubjectsMap] = useState<Record<string, Subject[]>>({})
  const [classesMap, setClassesMap] = useState<Record<string, DepartmentClass[]>>({})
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

  // ----------------------------------------------------
  // Data Fetching
  // ----------------------------------------------------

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

  const loadDepartmentsAndSections = useCallback(async () => {
    try {
      setIsLoadingDepts(true)
      setDeptError(null)
      const [deptData, sectionData] = await Promise.all([
        departmentService.getDepartments(),
        departmentService.getSections(),
      ])
      setDepartments(deptData)
      setSections(sectionData)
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
      const data = await facultyService.getFacultyList()
      setFacultyList(data)
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to fetch faculty accounts.'
      setFacultyError(msg)
    } finally {
      setIsLoadingFaculty(false)
    }
  }, [])

  const loadAllData = useCallback(async () => {
    await Promise.all([loadCRUsers(), loadDepartmentsAndSections(), loadFaculty()])
    setMigrationSummary(adminDataMigrationService.checkLocalAdminData())
  }, [loadCRUsers, loadDepartmentsAndSections, loadFaculty])

  useEffect(() => {
    if (isAdminDev) {
      loadAllData()
    }
  }, [isAdminDev, loadAllData])

  // Handle dev admin login
  const handleAdminLogin = (e: React.FormEvent) => {
    e.preventDefault()
    setLoginError(null)
    const success = adminLogin(adminUsername, adminPassword)
    if (!success) {
      setLoginError('Invalid Administrator credentials. Use admin / admin123 for development testing.')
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
      const res = await departmentService.createDepartment(cleanName, cleanCode)
      setDepartments((prev) => [...prev, res.department].sort((a, b) => a.name.localeCompare(b.name)))
      if (res.sections && res.sections.length > 0) {
        setSections((prev) => [...prev, ...res.sections])
      }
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
      const res = await departmentService.updateDepartment(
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
      await departmentService.deleteDepartment(deleteTargetDept.id)
      setDepartments((prev) => prev.filter((d) => d.id !== deleteTargetDept.id))
      setSections((prev) => prev.filter((s) => s.departmentId !== deleteTargetDept.id))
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

  const loadOptionsForDept = useCallback(async (deptId: string) => {
    if (!deptId) return
    setLoadingDeptYears((prev) => ({ ...prev, [deptId]: true }))
    try {
      const years = await academicYearService.getYearsByDepartment(deptId)
      setAcademicYearsMap((prev) => ({ ...prev, [deptId]: years }))
    } catch (err) {
      console.error(`Failed to load academic years for department ${deptId}:`, err)
    } finally {
      setLoadingDeptYears((prev) => ({ ...prev, [deptId]: false }))
    }
  }, [])

  const loadOptionsForYear = useCallback(async (deptId: string, yearId: string) => {
    if (!deptId || !yearId) return
    const key = `${deptId}:${yearId}`
    setLoadingYearDetails((prev) => ({ ...prev, [key]: true }))
    try {
      const [subjs, cls] = await Promise.all([
        departmentSubjectService.getSubjects(deptId, yearId),
        departmentClassService.getClasses(deptId, yearId),
      ])
      setSubjectsMap((prev) => ({ ...prev, [key]: subjs }))
      setClassesMap((prev) => ({ ...prev, [key]: cls }))
    } catch (err) {
      console.error(`Failed to load subjects and classes for ${key}:`, err)
    } finally {
      setLoadingYearDetails((prev) => ({ ...prev, [key]: false }))
    }
  }, [])

  const handleOpenAddFaculty = useCallback(() => {
    setFacultyFormName('')
    setFacultyFormUsername('')
    setFacultyFormPassword('')
    setFacultyFormShowPassword(false)
    setSelectedDeptIds([])
    setSelectedYearIds([])
    setSelectedSubjIds([])
    setSelectedClassIds([])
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
      setSelectedDeptIds([...faculty.departmentIds])

      const yList: { deptId: string; yearId: string }[] = []
      const sList: { deptId: string; yearId: string; subjectId: string }[] = []
      const cList: { deptId: string; yearId: string; classId: string }[] = []

      for (const a of faculty.assignments) {
        if (a.yearId) {
          if (!yList.some((y) => y.deptId === a.departmentId && y.yearId === a.yearId)) {
            yList.push({ deptId: a.departmentId, yearId: a.yearId })
          }
          if (a.subjectId) {
            if (!sList.some((s) => s.deptId === a.departmentId && s.yearId === a.yearId && s.subjectId === a.subjectId)) {
              sList.push({ deptId: a.departmentId, yearId: a.yearId, subjectId: a.subjectId })
            }
          }
          if (a.classId) {
            if (!cList.some((c) => c.deptId === a.departmentId && c.yearId === a.yearId && c.classId === a.classId)) {
              cList.push({ deptId: a.departmentId, yearId: a.yearId, classId: a.classId })
            }
          }
        }
      }

      setSelectedYearIds(yList)
      setSelectedSubjIds(sList)
      setSelectedClassIds(cList)
      setFacultyFormError(null)
      setIsAddFacultyModalOpen(true)

      // Preload options
      for (const deptId of faculty.departmentIds) {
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
        setSelectedClassIds((cPrev) => cPrev.filter((c) => c.deptId !== deptId))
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
        setSelectedClassIds((cPrev) => cPrev.filter((c) => !(c.deptId === deptId && c.yearId === yearId)))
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

  const handleToggleClass = (deptId: string, yearId: string, classId: string) => {
    setSelectedClassIds((prev) => {
      const exists = prev.some((c) => c.deptId === deptId && c.yearId === yearId && c.classId === classId)
      if (exists) {
        return prev.filter((c) => !(c.deptId === deptId && c.yearId === yearId && c.classId === classId))
      } else {
        return [...prev, { deptId, yearId, classId }]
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

  const handleSelectAllClasses = (deptId: string, yearId: string, classes: DepartmentClass[]) => {
    setSelectedClassIds((prev) => {
      const existing = prev.filter((c) => !(c.deptId === deptId && c.yearId === yearId))
      const toAdd = classes.map((c) => ({ deptId, yearId, classId: c.id }))
      return [...existing, ...toAdd]
    })
  }

  const handleClearClasses = (deptId: string, yearId: string) => {
    setSelectedClassIds((prev) => prev.filter((c) => !(c.deptId === deptId && c.yearId === yearId)))
  }

  const handleSaveFaculty = async (e: React.FormEvent) => {
    e.preventDefault()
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

    if (!editTargetFaculty) {
      if (!password || password.length < 6) {
        setFacultyFormError('Initial password must be at least 6 characters long.')
        return
      }
    } else {
      if (password && password.length < 6) {
        setFacultyFormError('New password must be at least 6 characters long.')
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
        const yClasses = selectedClassIds.filter((c) => c.deptId === deptId && c.yearId === y.yearId)

        for (const s of ySubjs) {
          assignments.push({
            departmentId: deptId,
            yearId: y.yearId,
            subjectId: s.subjectId,
          })
        }
        for (const c of yClasses) {
          assignments.push({
            departmentId: deptId,
            yearId: y.yearId,
            classId: c.classId,
          })
        }

        if (ySubjs.length === 0 && yClasses.length === 0) {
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
        const updated = await facultyService.updateFaculty(editTargetFaculty.id, {
          name: cleanName,
          username: cleanUsername,
          password: password ? password : undefined,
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
        const created = await facultyService.createFaculty({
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
      const updated = await facultyService.toggleFacultyStatus(faculty.id)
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
      await facultyService.resetFacultyPassword(resetTargetFaculty.id, resetFacultyPasswordInput)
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
      await facultyService.deleteFaculty(deleteTargetFaculty.id)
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

  const handleOpenAddUser = () => {
    setAddError(null)
    const initialDeptId = departments[0]?.id || ''
    const availableSecs = sections.filter((s) => s.departmentId === initialDeptId)
    // Find first unassigned section if available
    const unassignedSec = availableSecs.find((sec) => !crList.some((cr) => cr.section_id === sec.id))
    const initialSec = unassignedSec || availableSecs[0]

    setNewUserData({
      name: '',
      departmentId: initialDeptId,
      sectionId: initialSec?.id || '',
      className: initialSec?.sectionName || '',
      username: initialSec?.sectionName || '',
      password: '',
      deptCode: '25EU05R0',
      startingRollNo: '091',
      endingRollNo: '180',
      leDeptCode: '25EU05L0',
      leStartingRollNo: '001',
      leEndingRollNo: '011',
      role: 'cr',
    })
    setIsAddModalOpen(true)
  }

  const handleDepartmentChangeInAddUser = (deptId: string) => {
    const deptSecs = sections.filter((s) => s.departmentId === deptId)
    const unassignedSec = deptSecs.find((sec) => !crList.some((cr) => cr.section_id === sec.id))
    const selectedSec = unassignedSec || deptSecs[0]

    setNewUserData((prev) => ({
      ...prev,
      departmentId: deptId,
      sectionId: selectedSec?.id || '',
      className: selectedSec?.sectionName || '',
      username: selectedSec?.sectionName || '',
    }))
  }

  const handleClassChangeInAddUser = (secId: string) => {
    const sec = sections.find((s) => s.id === secId)
    setNewUserData((prev) => ({
      ...prev,
      sectionId: secId,
      className: sec?.sectionName || '',
      username: sec?.sectionName || '',
    }))
  }

  // Check if selected class in Add User modal is already assigned
  const isSelectedAddClassAssigned = useMemo(() => {
    if (!newUserData.sectionId && !newUserData.username) return false
    return crList.some(
      (cr) =>
        (newUserData.sectionId && cr.section_id === newUserData.sectionId) ||
        (newUserData.username && cr.username.toLowerCase() === newUserData.username.toLowerCase())
    )
  }, [newUserData.sectionId, newUserData.username, crList])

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
    if (!newUserData.sectionId || !newUserData.className) {
      setAddError('Please select an available Class.')
      return
    }

    // Critical Requirement 7: Uniqueness check
    if (isSelectedAddClassAssigned) {
      setAddError('This class already has a user assigned.')
      return
    }

    const valResult = validateRollNumberConfig({
      deptCode: newUserData.deptCode,
      startingRollNo: newUserData.startingRollNo,
      endingRollNo: newUserData.endingRollNo,
      leDeptCode: newUserData.leDeptCode,
      leStartingRollNo: newUserData.leStartingRollNo,
      leEndingRollNo: newUserData.leEndingRollNo,
    })

    if (!valResult.isValid) {
      setAddError(valResult.error || 'Invalid roll number configuration.')
      return
    }

    if (!newUserData.password || newUserData.password.length < 6) {
      setAddError('Initial temporary password must be at least 6 characters.')
      return
    }

    try {
      setIsSubmittingUser(true)

      // Automatic username derived from class (e.g. CSE-B)
      const derivedUsername = newUserData.className.trim()

      await authService.createCRUserViaEdgeFunction({
        name: newUserData.name.trim(),
        username: derivedUsername,
        password: newUserData.password,
        class_name: newUserData.className.trim(),
        department_id: newUserData.departmentId,
        section_id: newUserData.sectionId,
        dept_code: newUserData.deptCode.trim().toUpperCase(),
        starting_roll_no: newUserData.startingRollNo.trim(),
        ending_roll_no: newUserData.endingRollNo.trim(),
        le_dept_code: newUserData.leDeptCode.trim().toUpperCase() || null,
        le_starting_roll_no: newUserData.leStartingRollNo.trim() || null,
        le_ending_roll_no: newUserData.leEndingRollNo.trim() || null,
        role: 'cr',
      })

      // Reset form
      setNewUserData({
        name: '',
        departmentId: '',
        sectionId: '',
        className: '',
        username: '',
        password: '',
        deptCode: '25EU05R0',
        startingRollNo: '091',
        endingRollNo: '180',
        leDeptCode: '25EU05L0',
        leStartingRollNo: '001',
        leEndingRollNo: '011',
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
    setEditUserData({
      name: cr.name || '',
      departmentId: initialDeptId,
      sectionId: cr.section_id || '',
      className: cr.class_name || '',
      username: cr.class_name || cr.username || '',
      deptCode: cr.dept_code || '',
      startingRollNo: cr.starting_roll_no != null ? String(cr.starting_roll_no) : '',
      endingRollNo: cr.ending_roll_no != null ? String(cr.ending_roll_no) : '',
      leDeptCode: cr.le_dept_code || '',
      leStartingRollNo: cr.le_starting_roll_no != null ? String(cr.le_starting_roll_no) : '',
      leEndingRollNo: cr.le_ending_roll_no != null ? String(cr.le_ending_roll_no) : '',
    })
    setEditError(null)
    setEditSuccessMsg(null)
  }

  const handleDepartmentChangeInEditUser = (deptId: string) => {
    const deptSecs = sections.filter((s) => s.departmentId === deptId)
    const currentOrUnassigned =
      deptSecs.find((sec) => sec.id === editUserData.sectionId) ||
      deptSecs.find((sec) => !crList.some((cr) => cr.id !== editTargetUser?.id && cr.section_id === sec.id)) ||
      deptSecs[0]

    setEditUserData((prev) => ({
      ...prev,
      departmentId: deptId,
      sectionId: currentOrUnassigned?.id || '',
      className: currentOrUnassigned?.sectionName || '',
      username: currentOrUnassigned?.sectionName || '',
    }))
  }

  const handleClassChangeInEditUser = (secId: string) => {
    const sec = sections.find((s) => s.id === secId)
    setEditUserData((prev) => ({
      ...prev,
      sectionId: secId,
      className: sec?.sectionName || '',
      username: sec?.sectionName || '', // username = class
    }))
  }

  const isSelectedEditClassAssigned = useMemo(() => {
    if (!editTargetUser || (!editUserData.sectionId && !editUserData.username)) return false
    return crList.some(
      (cr) =>
        cr.id !== editTargetUser.id &&
        ((editUserData.sectionId && cr.section_id === editUserData.sectionId) ||
          (editUserData.username && cr.username.toLowerCase() === editUserData.username.toLowerCase()))
    )
  }, [editTargetUser, editUserData.sectionId, editUserData.username, crList])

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

    const valResult = validateRollNumberConfig({
      deptCode: editUserData.deptCode,
      startingRollNo: editUserData.startingRollNo,
      endingRollNo: editUserData.endingRollNo,
      leDeptCode: editUserData.leDeptCode,
      leStartingRollNo: editUserData.leStartingRollNo,
      leEndingRollNo: editUserData.leEndingRollNo,
    })

    if (!valResult.isValid) {
      setEditError(valResult.error || 'Invalid roll number configuration.')
      return
    }

    try {
      setIsSubmittingEdit(true)
      const finalUsername = editUserData.className.trim() || editUserData.username.trim()

      await authService.updateCRUserViaEdgeFunction({
        userId: editTargetUser.id,
        name: editUserData.name.trim(),
        username: finalUsername,
        class_name: editUserData.className.trim() || null,
        department_id: editUserData.departmentId || null,
        section_id: editUserData.sectionId || null,
        dept_code: editUserData.deptCode.trim().toUpperCase(),
        starting_roll_no: editUserData.startingRollNo.trim(),
        ending_roll_no: editUserData.endingRollNo.trim(),
        le_dept_code: editUserData.leDeptCode.trim().toUpperCase() || null,
        le_starting_roll_no: editUserData.leStartingRollNo.trim() || null,
        le_ending_roll_no: editUserData.leEndingRollNo.trim() || null,
        resetSubmissions: true,
      })

      await authService.resetClassRollSubmissions(editTargetUser.id)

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
      await authService.updateCRUserViaEdgeFunction({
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
      await authService.resetClassRollSubmissions(editRollTargetUser.id)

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

      await authService.deleteCRUserViaEdgeFunction(deleteTargetUser.id)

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

  // Filtered Faculty
  const filteredFaculty = useMemo(() => {
    return facultyList.filter((fac) => {
      if (facultySearchQuery.trim()) {
        const q = facultySearchQuery.toLowerCase()
        const matchesName = fac.name.toLowerCase().includes(q)
        const matchesUser = fac.username.toLowerCase().includes(q)
        if (!matchesName && !matchesUser) return false
      }
      if (facultyDeptFilter !== 'all') {
        if (!fac.departmentIds.includes(facultyDeptFilter)) return false
      }
      if (facultyStatusFilter === 'active' && !fac.isActive) return false
      if (facultyStatusFilter === 'deactivated' && fac.isActive) return false
      return true
    })
  }, [facultyList, facultySearchQuery, facultyDeptFilter, facultyStatusFilter])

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
  if (!isAdminDev) {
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
                CR Tracker Admin
              </span>
              <span className="text-xs text-slate-500 block">Restricted Administrator Portal</span>
            </div>
          </Link>
          <h2 className="mt-6 text-center text-2xl font-extrabold text-slate-900">
            Administrator Authentication
          </h2>
          <p className="mt-2 text-center text-xs text-slate-500">
            Sign in to manage Departments, Classes, Faculty, and Class Representatives.
          </p>
        </div>

        <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md px-4">
          <div className="bg-white py-8 px-6 sm:px-10 rounded-3xl border border-slate-200/80 shadow-sm space-y-6">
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

  // Logged In Admin Dashboard
  const pendingPasswordCount = crList.filter((cr) => cr.must_change_password).length

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 flex flex-col font-sans selection:bg-emerald-500 selection:text-white">
      {/* Admin Header */}
      <header className="border-b border-slate-200 bg-white/90 backdrop-blur-md sticky top-0 z-20">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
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
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        {/* Navigation Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('crs')}
              className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-2 ${
                activeTab === 'crs'
                  ? 'bg-slate-900 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              <Users className="w-4 h-4" />
              <span>Class Representatives</span>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] ${
                  activeTab === 'crs' ? 'bg-slate-800 text-slate-200' : 'bg-slate-200 text-slate-700'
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
                  ? 'bg-slate-900 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              <Building2 className="w-4 h-4" />
              <span>Departments & Classes</span>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] ${
                  activeTab === 'departments' ? 'bg-slate-800 text-slate-200' : 'bg-slate-200 text-slate-700'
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
                  ? 'bg-slate-900 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              <GraduationCap className="w-4 h-4" />
              <span>Faculty</span>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] ${
                  activeTab === 'faculty' ? 'bg-slate-800 text-slate-200' : 'bg-slate-200 text-slate-700'
                }`}
              >
                {facultyList.length}
              </span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            {activeTab === 'crs' && (
              <button
                type="button"
                onClick={handleOpenAddUser}
                className="inline-flex items-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white rounded-xl text-xs font-semibold shadow-sm transition-all cursor-pointer"
              >
                <UserPlus className="w-4 h-4" />
                <span>+ Add CR</span>
              </button>
            )}

            {activeTab === 'departments' && (
              <button
                type="button"
                onClick={handleOpenCreateDept}
                className="inline-flex items-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white rounded-xl text-xs font-semibold shadow-sm transition-all cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>+ Create Department</span>
              </button>
            )}

            {activeTab === 'faculty' && (
              <button
                type="button"
                onClick={handleOpenAddFaculty}
                className="inline-flex items-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white rounded-xl text-xs font-semibold shadow-sm transition-all cursor-pointer"
              >
                <UserPlus className="w-4 h-4" />
                <span>+ Add Faculty</span>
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
                            : 'No Class Representatives created yet. Click "+ Add CR" above to create one.'}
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
                              <button
                                type="button"
                                onClick={() => handleOpenRollConfig(cr)}
                                className="h-7 inline-flex items-center justify-center gap-1.5 px-2.5 text-[11px] font-semibold text-sky-700 hover:text-sky-800 bg-sky-50 hover:bg-sky-100 border border-sky-200 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
                                title="Edit Roll Number Configuration"
                              >
                                <Hash className="w-3.5 h-3.5 shrink-0" />
                                <span>Roll Numbers</span>
                              </button>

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
                    No departments created yet. Click "+ Create Department" to create one.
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
                        <div className="w-11 h-11 rounded-xl bg-slate-900 group-hover:bg-emerald-950 text-white flex items-center justify-center font-black text-xs sm:text-sm tracking-wide shrink-0 shadow-xs transition-colors">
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
                    Manage faculty members, credentials, and departmental/subject/class assignments.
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
                    <span>+ Add Faculty</span>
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
                      <th className="py-3 px-4">Assigned Classes</th>
                      <th className="py-3 px-4 sm:px-6 text-right whitespace-nowrap">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {isLoadingFaculty && facultyList.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-12 text-center text-slate-500">
                          <Loader2 className="w-6 h-6 animate-spin text-emerald-600 mx-auto mb-2" />
                          Loading faculty accounts...
                        </td>
                      </tr>
                    ) : filteredFaculty.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-12 text-center text-slate-400">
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
                              <span>+ Add Faculty</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    ) : (
                      filteredFaculty.map((fac) => {
                        const assignedDepts = departments.filter((d) => fac.departmentIds.includes(d.id))
                        const subjectCount = fac.subjectIds.length
                        const classCount = fac.classIds.length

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

                            {/* Assigned Classes */}
                            <td className="py-3 px-4">
                              <div className="flex items-center gap-1.5">
                                <span
                                  className={`px-2 py-0.5 rounded-md text-[11px] font-bold ${
                                    classCount > 0
                                      ? 'bg-purple-50 text-purple-700 border border-purple-200'
                                      : 'bg-slate-100 text-slate-500'
                                  }`}
                                >
                                  {classCount} {classCount === 1 ? 'Class' : 'Classes'}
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
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-slate-200 shadow-xl max-w-lg w-full p-6 sm:p-8 space-y-6 animate-in fade-in zoom-in-95 duration-150 max-h-[90vh] overflow-y-auto">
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
                  className="px-4 py-2 bg-slate-900 text-white rounded-xl font-bold cursor-pointer hover:bg-slate-800"
                >
                  Create Department Now →
                </button>
              </div>
            ) : (
              <form onSubmit={handleCreateUser} className="space-y-4">
                {/* 1. Regular Students Section */}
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
                      value={newUserData.deptCode}
                      onChange={(e) =>
                        setNewUserData((prev) => ({ ...prev, deptCode: e.target.value.toUpperCase() }))
                      }
                      className="block w-full px-3.5 py-2 bg-white border border-slate-200 rounded-xl text-xs font-mono font-semibold placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-all uppercase"
                    />
                    <p className="text-[10px] text-slate-500 mt-1">
                      Prefix applied to regular student roll numbers (e.g. 25EU05R0).
                    </p>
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
                        value={newUserData.startingRollNo}
                        onChange={(e) =>
                          setNewUserData((prev) => ({ ...prev, startingRollNo: e.target.value }))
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
                        value={newUserData.endingRollNo}
                        onChange={(e) =>
                          setNewUserData((prev) => ({ ...prev, endingRollNo: e.target.value }))
                        }
                        className="block w-full px-3.5 py-2 bg-white border border-slate-200 rounded-xl text-xs font-mono placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-all"
                      />
                    </div>
                  </div>
                </div>

                {/* 2. Lateral Entry Students Section */}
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
                      value={newUserData.leDeptCode}
                      onChange={(e) =>
                        setNewUserData((prev) => ({ ...prev, leDeptCode: e.target.value.toUpperCase() }))
                      }
                      className="block w-full px-3.5 py-2 bg-white border border-slate-200 rounded-xl text-xs font-mono font-semibold placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-all uppercase"
                    />
                    <p className="text-[10px] text-slate-500 mt-1">
                      Prefix applied to Lateral Entry roll numbers (e.g. 25EU05L0).
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">
                        Lateral Entry Starting Roll Number
                      </label>
                      <input
                        type="text"
                        placeholder="001"
                        value={newUserData.leStartingRollNo}
                        onChange={(e) =>
                          setNewUserData((prev) => ({ ...prev, leStartingRollNo: e.target.value }))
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
                        value={newUserData.leEndingRollNo}
                        onChange={(e) =>
                          setNewUserData((prev) => ({ ...prev, leEndingRollNo: e.target.value }))
                        }
                        className="block w-full px-3.5 py-2 bg-white border border-slate-200 rounded-xl text-xs font-mono placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-all"
                      />
                    </div>
                  </div>
                </div>

                {/* 3. Live Preview Section */}
                <RollNumbersPreview
                  deptCode={newUserData.deptCode}
                  startingRollNo={newUserData.startingRollNo}
                  endingRollNo={newUserData.endingRollNo}
                  leDeptCode={newUserData.leDeptCode}
                  leStartingRollNo={newUserData.leStartingRollNo}
                  leEndingRollNo={newUserData.leEndingRollNo}
                />

                {/* 4. Full Name */}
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

                {/* Requirement 4 & 5: Department Dropdown */}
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

                {/* Requirement 4 & 5: Class Dropdown dynamically populated for selected department */}
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                    Class <span className="text-rose-500">*</span>
                  </label>
                  <select
                    required
                    value={newUserData.sectionId}
                    onChange={(e) => handleClassChangeInAddUser(e.target.value)}
                    className="block w-full px-3.5 py-2.5 bg-slate-50/50 border border-slate-200 rounded-xl text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent transition-all cursor-pointer"
                  >
                    {sections.filter((s) => s.departmentId === newUserData.departmentId).length === 0 ? (
                      <option value="" disabled>No classes configured for this department</option>
                    ) : (
                      sections
                        .filter((s) => s.departmentId === newUserData.departmentId)
                        .map((sec) => {
                          const isAssigned = crList.some((cr) => cr.section_id === sec.id)
                          return (
                            <option key={sec.id} value={sec.id}>
                              {sec.sectionName} {isAssigned ? '• (Already Assigned)' : '• Available'}
                            </option>
                          )
                        })
                    )}
                  </select>
                </div>

                {/* Requirement 6: Username automatically generated & read-only preview */}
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
                    The selected class automatically becomes the CR's sign-in username.
                  </p>
                </div>

                {/* Requirement 7: Uniqueness warning if class is already assigned */}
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
                        <span>Creating User...</span>
                      </>
                    ) : (
                      <span>Create User</span>
                    )}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Confirmation of Created User */}
      {createdConfirmation && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-slate-200 shadow-xl max-w-sm w-full p-6 text-center space-y-4 animate-in fade-in zoom-in-95 duration-150">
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
              className="w-full py-2.5 bg-slate-900 text-white rounded-xl text-xs font-bold hover:bg-slate-800 cursor-pointer"
            >
              Done
            </button>
          </div>
        </div>
      )}

      {/* ==================================================== */}
      {/* MODAL 2: EDIT USER MODAL (Requirement 15, 16) */}
      {/* ==================================================== */}
      {editTargetUser && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-slate-200 shadow-xl max-w-lg w-full p-6 sm:p-8 space-y-6 animate-in fade-in zoom-in-95 duration-150 max-h-[90vh] overflow-y-auto">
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
                  value={editUserData.sectionId}
                  onChange={(e) => handleClassChangeInEditUser(e.target.value)}
                  className="block w-full px-3.5 py-2.5 bg-slate-50/50 border border-slate-200 rounded-xl text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500 cursor-pointer"
                >
                  <option value="">Select Class</option>
                  {sections.filter((s) => s.departmentId === editUserData.departmentId).length === 0 ? (
                    <option value="" disabled>No classes configured for this department</option>
                  ) : (
                    sections
                      .filter((s) => s.departmentId === editUserData.departmentId)
                      .map((sec) => {
                        const isAssigned = crList.some(
                          (cr) => cr.id !== editTargetUser.id && cr.section_id === sec.id
                        )
                        return (
                          <option key={sec.id} value={sec.id}>
                            {sec.sectionName} {isAssigned ? '• (Assigned to another user)' : '• Available'}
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
                    value={editUserData.deptCode}
                    onChange={(e) =>
                      setEditUserData((prev) => ({ ...prev, deptCode: e.target.value.toUpperCase() }))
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
                      value={editUserData.startingRollNo}
                      onChange={(e) =>
                        setEditUserData((prev) => ({ ...prev, startingRollNo: e.target.value }))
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
                      value={editUserData.endingRollNo}
                      onChange={(e) =>
                        setEditUserData((prev) => ({ ...prev, endingRollNo: e.target.value }))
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
                    value={editUserData.leDeptCode}
                    onChange={(e) =>
                      setEditUserData((prev) => ({ ...prev, leDeptCode: e.target.value.toUpperCase() }))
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
                      value={editUserData.leStartingRollNo}
                      onChange={(e) =>
                        setEditUserData((prev) => ({ ...prev, leStartingRollNo: e.target.value }))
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
                      value={editUserData.leEndingRollNo}
                      onChange={(e) =>
                        setEditUserData((prev) => ({ ...prev, leEndingRollNo: e.target.value }))
                      }
                      className="block w-full px-3.5 py-2 bg-white border border-slate-200 rounded-xl text-xs font-mono placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-all"
                    />
                  </div>
                </div>
              </div>

              {/* Live Preview */}
              <RollNumbersPreview
                deptCode={editUserData.deptCode}
                startingRollNo={editUserData.startingRollNo}
                endingRollNo={editUserData.endingRollNo}
                leDeptCode={editUserData.leDeptCode}
                leStartingRollNo={editUserData.leStartingRollNo}
                leEndingRollNo={editUserData.leEndingRollNo}
              />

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
      )}

      {/* ==================================================== */}
      {/* MODAL 2b: EDIT ROLL NUMBER CONFIGURATION (Requirement 7, 8, 9, 11, 12) */}
      {/* ==================================================== */}
      {editRollTargetUser && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-slate-200 shadow-xl max-w-lg w-full p-6 sm:p-8 space-y-6 animate-in fade-in zoom-in-95 duration-150 max-h-[90vh] overflow-y-auto">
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
      )}

      {/* ==================================================== */}
      {/* MODAL 3: CREATE DEPARTMENT (Requirement 1, 2, 3, 20) */}
      {/* ==================================================== */}
      {/* ==================================================== */}
      {/* MODAL 3: CREATE DEPARTMENT */}
      {/* ==================================================== */}
      {isCreateDeptModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
          onKeyDown={(e) => {
            if (e.key === 'Escape') setIsCreateDeptModalOpen(false)
          }}
        >
          <div
            className="bg-white rounded-3xl border border-slate-200 shadow-xl max-w-md w-full p-6 sm:p-8 space-y-6 animate-in fade-in zoom-in-95 duration-150"
            role="dialog"
            aria-modal="true"
            aria-labelledby="create-dept-title"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-slate-900 text-white flex items-center justify-center shrink-0">
                  <Building2 className="w-5 h-5 text-emerald-400" />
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
      )}

      {/* ==================================================== */}
      {/* MODAL 4: EDIT DEPARTMENT */}
      {/* ==================================================== */}
      {editTargetDept && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
          onKeyDown={(e) => {
            if (e.key === 'Escape') setEditTargetDept(null)
          }}
        >
          <div
            className="bg-white rounded-3xl border border-slate-200 shadow-xl max-w-md w-full p-6 sm:p-8 space-y-6 animate-in fade-in zoom-in-95 duration-150"
            role="dialog"
            aria-modal="true"
            aria-labelledby="edit-dept-title"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-slate-900 text-white flex items-center justify-center shrink-0">
                  <Edit3 className="w-5 h-5 text-emerald-400" />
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
      )}

      {/* ==================================================== */}
      {/* MODAL 5: DELETE DEPARTMENT */}
      {/* ==================================================== */}
      {deleteTargetDept && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-slate-200 shadow-xl max-w-md w-full p-6 sm:p-8 space-y-5 animate-in fade-in zoom-in-95 duration-150">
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
      )}

      {/* ==================================================== */}
      {/* MODAL 6: ADD / EDIT FACULTY ACCOUNT */}
      {/* ==================================================== */}
      {isAddFacultyModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-slate-200 shadow-xl max-w-3xl w-full p-6 sm:p-8 space-y-6 animate-in fade-in zoom-in-95 duration-150 max-h-[92vh] overflow-y-auto">
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-slate-900 text-white flex items-center justify-center">
                  <GraduationCap className="w-5 h-5 text-emerald-400" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    {editTargetFaculty ? 'Edit Faculty Account' : 'Add Faculty Account'}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {editTargetFaculty
                      ? 'Update faculty details and department, year, subject, and class assignments.'
                      : 'Configure credentials and assign authorized departments, years, subjects, and classes.'}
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

                {/* Password Input */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {editTargetFaculty ? (
                      <>
                        Reset Password <span className="text-slate-400 font-normal">(Leave blank to keep unchanged)</span>
                      </>
                    ) : (
                      <>
                        Initial Password <span className="text-rose-500">*</span>
                      </>
                    )}
                  </label>
                  <div className="relative">
                    <input
                      type={facultyFormShowPassword ? 'text' : 'password'}
                      required={!editTargetFaculty}
                      placeholder={editTargetFaculty ? 'Enter new password if changing...' : 'Minimum 6 characters...'}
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

                {/* Step 2 & 3: Department-Scoped Year, Subject & Class Selections */}
                {selectedDeptIds.length === 0 ? (
                  <div className="p-4 rounded-xl border border-dashed border-slate-200 bg-slate-50/50 text-center text-xs text-slate-400">
                    Select one or more departments above to configure their academic years, subjects, and classes.
                  </div>
                ) : (
                  <div className="space-y-4 pt-2">
                    <label className="text-xs font-bold text-slate-700 block">
                      2. Configure Academic Years, Subjects &amp; Classes for Selected Departments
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
                                          ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                                      }`}
                                    >
                                      <Calendar className={`w-3 h-3 ${isYearSelected ? 'text-emerald-400' : 'text-slate-400'}`} />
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
                                const yearClasses = classesMap[yearKey] || []
                                const isLoadingDetails = loadingYearDetails[yearKey]

                                const selectedSubjsForThisYear = selectedSubjIds.filter(
                                  (s) => s.deptId === deptId && s.yearId === yearId
                                )
                                const selectedClassesForThisYear = selectedClassIds.filter(
                                  (c) => c.deptId === deptId && c.yearId === yearId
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
                                        <span>Loading subjects and classes...</span>
                                      </div>
                                    ) : (
                                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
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

                                        {/* Classes Box */}
                                        <div className="space-y-2">
                                          <div className="flex items-center justify-between">
                                            <span className="text-[11px] font-bold text-slate-700 flex items-center gap-1">
                                              <Users className="w-3 h-3 text-slate-400" />
                                              <span>Classes ({selectedClassesForThisYear.length}/{yearClasses.length})</span>
                                            </span>
                                            {yearClasses.length > 0 && (
                                              <div className="flex items-center gap-2 text-[10px]">
                                                <button
                                                  type="button"
                                                  onClick={() => handleSelectAllClasses(deptId, yearId, yearClasses)}
                                                  className="text-emerald-600 hover:text-emerald-700 font-semibold cursor-pointer"
                                                >
                                                  Select all
                                                </button>
                                                <span className="text-slate-300">|</span>
                                                <button
                                                  type="button"
                                                  onClick={() => handleClearClasses(deptId, yearId)}
                                                  className="text-slate-500 hover:text-slate-700 cursor-pointer"
                                                >
                                                  Clear
                                                </button>
                                              </div>
                                            )}
                                          </div>

                                          {yearClasses.length === 0 ? (
                                            <div className="text-[11px] text-slate-400 italic bg-slate-50 p-2.5 rounded-lg border border-slate-100">
                                              No classes in this academic year yet.
                                            </div>
                                          ) : (
                                            <div className="max-h-36 overflow-y-auto space-y-1 pr-1 border border-slate-100 rounded-lg p-1.5 bg-slate-50/50">
                                              {yearClasses.map((cls) => {
                                                const checked = selectedClassesForThisYear.some((c) => c.classId === cls.id)
                                                return (
                                                  <label
                                                    key={cls.id}
                                                    className="flex items-center gap-2 p-1.5 rounded-md hover:bg-white text-xs cursor-pointer select-none transition-colors"
                                                  >
                                                    <input
                                                      type="checkbox"
                                                      checked={checked}
                                                      onChange={() => handleToggleClass(deptId, yearId, cls.id)}
                                                      className="rounded text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                                                    />
                                                    <span className="text-slate-800 font-medium truncate flex-1">
                                                      {cls.name}
                                                    </span>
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
      )}

      {/* ==================================================== */}
      {/* MODAL 7: RESET FACULTY PASSWORD */}
      {/* ==================================================== */}
      {resetTargetFaculty && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-slate-200 shadow-xl max-w-md w-full p-6 sm:p-8 space-y-5 animate-in fade-in zoom-in-95 duration-150">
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
      )}

      {/* ==================================================== */}
      {/* MODAL 8: DELETE FACULTY CONFIRMATION */}
      {/* ==================================================== */}
      {deleteTargetFaculty && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-slate-200 shadow-xl max-w-md w-full p-6 sm:p-8 space-y-5 animate-in fade-in zoom-in-95 duration-150">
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
      )}

      {/* ==================================================== */}
      {/* MODAL 9: DELETE CR CONFIRMATION */}
      {/* ==================================================== */}
      {deleteTargetUser && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-slate-200 shadow-xl max-w-md w-full p-6 sm:p-8 space-y-5 animate-in fade-in zoom-in-95 duration-150">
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
      )}

      {/* ==================================================== */}
      {/* MODAL 10: RESET CR PASSWORD */}
      {/* ==================================================== */}
      {resetTargetUser && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-slate-200 shadow-xl max-w-md w-full p-6 sm:p-8 space-y-5 animate-in fade-in zoom-in-95 duration-150">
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
      )}

      {/* Migration & Database Sync Modal */}
      {isMigrationModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-white rounded-2xl max-w-2xl w-full border border-slate-200 shadow-2xl p-6 space-y-5 animate-in zoom-in-95 duration-150 max-h-[90vh] overflow-y-auto">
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
      )}
    </div>
  )
}
