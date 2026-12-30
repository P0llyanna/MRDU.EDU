import React, { useState, useEffect, useCallback, useMemo } from 'react'
import { useParams, Link, useSearchParams } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import mrLogo from '../assets/MRlogo.png'
import { departmentService } from '../services/departmentService'
import { academicYearService, EXAMPLE_ACADEMIC_YEARS } from '../services/academicYearService'
import { departmentClassService } from '../services/departmentClassService'
import {
  departmentStudentService,
  type RangeValidationResult,
} from '../services/departmentStudentService'
import { departmentSubjectService } from '../services/departmentSubjectService'
import { authService } from '../services/authService'
import { adminService } from '../services/adminService'
import { DepartmentSidebar } from '../components/department/DepartmentSidebar'
import { DepartmentFacultyTab } from '../components/department/DepartmentFacultyTab'
import { BulkStudentNamesModal } from '../components/department/BulkStudentNamesModal'
import { useBodyScrollLock } from '../hooks/useBodyScrollLock'
import type {
  Department,
  AcademicYear,
  DepartmentClass,
  DepartmentSection,
  DepartmentStudent,
  StudentEntryType,
  Subject,
  FacultyProfile,
} from '../types'
import type { CRProfile } from '../types/auth'
import { validateRollNumberConfig, sortStudentsByRollNumberGridOrder } from '../utils/rollNumber'
import {
  ArrowLeft,
  GraduationCap,
  Users,
  Shield,
  Loader2,
  AlertCircle,
  CheckCircle2,
  Plus,
  Edit2,
  Trash2,
  Info,
  Menu,
  X,
  Lock,
  User,
  LogOut,
  Layers,
  ChevronRight,
  BookOpen,
  Search,
  Filter,
  UserPlus,
  ArrowRight,
  Settings,
  Phone,
  ShieldCheck,
  KeyRound,
  Eye,
  EyeOff,
  Check,
  Upload,
} from 'lucide-react'

type YearTab = 'students' | 'subjects' | 'classes'
type DepartmentView = 'overview' | 'faculty'

export const DepartmentDashboardPage: React.FC = () => {
  const { departmentId } = useParams<{ departmentId: string }>()
  const [searchParams, setSearchParams] = useSearchParams()
  const { role, isAdminDev, adminLogin, adminLogout, isLoading: authLoading } = useAuth()

  // Login form state for unauthenticated admins
  const [adminUsername, setAdminUsername] = useState('')
  const [adminPassword, setAdminPassword] = useState('')
  const [loginError, setLoginError] = useState<string | null>(null)

  // Core Data States
  const [department, setDepartment] = useState<Department | null>(null)
  const [years, setYears] = useState<AcademicYear[]>([])
  const [crList, setCrList] = useState<CRProfile[]>([])
  const [deptStudents, setDeptStudents] = useState<DepartmentStudent[]>([])
  const [isLoading, setIsLoading] = useState<boolean>(true)
  const [loadError, setLoadError] = useState<string | null>(null)

  // URL search params sync
  const urlYear = searchParams.get('year')
  const urlTab = searchParams.get('tab') as string | null

  // Navigation & View States
  const [selectedYearId, setSelectedYearId] = useState<string | null>(() => urlYear || null)
  const [deptView, setDeptView] = useState<DepartmentView>(() => {
    if (!urlYear && urlTab === 'faculty') return 'faculty'
    return 'overview'
  })
  const [yearActiveTab, setYearActiveTab] = useState<YearTab>(() => {
    if (urlTab && ['students', 'subjects', 'classes'].includes(urlTab)) {
      return urlTab as YearTab
    }
    return 'students'
  })
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState<boolean>(false)

  // Faculty State (for this department)
  const [facultyList, setFacultyList] = useState<FacultyProfile[]>([])
  const [isLoadingFaculty, setIsLoadingFaculty] = useState<boolean>(false)
  const [facultyError, setFacultyError] = useState<string | null>(null)

  // Classes State (scoped to departmentId and selectedYearId)
  const [yearClasses, setYearClasses] = useState<DepartmentClass[]>([])
  const [isLoadingClasses, setIsLoadingClasses] = useState<boolean>(false)
  const [classesError, setClassesError] = useState<string | null>(null)

  // Students Tab Filter & Pagination State
  const [studentSearchQuery, setStudentSearchQuery] = useState<string>('')
  const [studentTypeFilter, setStudentTypeFilter] = useState<'all' | StudentEntryType>('all')
  const [studentPage, setStudentPage] = useState<number>(1)
  const studentsPerPage = 50

  // Feedback Notification Banner
  const [alertBanner, setAlertBanner] = useState<{
    type: 'success' | 'error'
    message: string
  } | null>(null)

  // Year Modals
  const [isAddModalOpen, setIsAddModalOpen] = useState<boolean>(false)
  const [newYearName, setNewYearName] = useState<string>('')
  const [addYearError, setAddYearError] = useState<string | null>(null)
  const [isSubmittingAdd, setIsSubmittingAdd] = useState<boolean>(false)

  const [renameTargetYear, setRenameTargetYear] = useState<AcademicYear | null>(null)
  const [renameYearName, setRenameYearName] = useState<string>('')
  const [renameError, setRenameError] = useState<string | null>(null)
  const [isSubmittingRename, setIsSubmittingRename] = useState<boolean>(false)

  const [deleteTargetYear, setDeleteTargetYear] = useState<AcademicYear | null>(null)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const [isDeleting, setIsDeleting] = useState<boolean>(false)

  // Class Modals
  const [isAddClassModalOpen, setIsAddClassModalOpen] = useState<boolean>(false)
  const [newClassName, setNewClassName] = useState<string>('')
  const [addClassError, setAddClassError] = useState<string | null>(null)
  const [isSubmittingAddClass, setIsSubmittingAddClass] = useState<boolean>(false)

  const [renameTargetClass, setRenameTargetClass] = useState<DepartmentClass | null>(null)
  const [renameClassName, setRenameClassName] = useState<string>('')
  const [renameClassError, setRenameClassError] = useState<string | null>(null)
  const [isSubmittingRenameClass, setIsSubmittingRenameClass] = useState<boolean>(false)

  const [deleteTargetClass, setDeleteTargetClass] = useState<DepartmentClass | null>(null)
  const [deleteClassError, setDeleteClassError] = useState<string | null>(null)
  const [isDeletingClass, setIsDeletingClass] = useState<boolean>(false)

  // CR Accounts State for Department Classes
  const [departmentCRProfiles, setDepartmentCRProfiles] = useState<CRProfile[]>([])
  const [isLoadingCRProfiles, setIsLoadingCRProfiles] = useState<boolean>(false)

  // Class Detail View & CR Credential Management Modal State
  const [selectedDetailClass, setSelectedDetailClass] = useState<DepartmentClass | null>(null)
  const [isClassDetailModalOpen, setIsClassDetailModalOpen] = useState<boolean>(false)
  const [crFormUsername, setCrFormUsername] = useState<string>('')
  const [crFormPassword, setCrFormPassword] = useState<string>('')
  const [crFormName, setCrFormName] = useState<string>('')
  const [showCRPassword, setShowCRPassword] = useState<boolean>(false)
  const [isSavingCRCredentials, setIsSavingCRCredentials] = useState<boolean>(false)
  const [crSaveError, setCrSaveError] = useState<string | null>(null)
  const [crSaveSuccess, setCrSaveSuccess] = useState<string | null>(null)

  // Subjects State (scoped to departmentId and selectedYearId)
  const [yearSubjects, setYearSubjects] = useState<Subject[]>([])
  const [isLoadingSubjects, setIsLoadingSubjects] = useState<boolean>(false)
  const [subjectsError, setSubjectsError] = useState<string | null>(null)

  // Add Subject Modal State
  const [isAddSubjectModalOpen, setIsAddSubjectModalOpen] = useState<boolean>(false)
  const [newSubjectName, setNewSubjectName] = useState<string>('')
  const [newSubjectCode, setNewSubjectCode] = useState<string>('')
  const [addSubjectError, setAddSubjectError] = useState<string | null>(null)
  const [isSubmittingAddSubject, setIsSubmittingAddSubject] = useState<boolean>(false)

  // Delete Subject Modal State
  const [deleteTargetSubject, setDeleteTargetSubject] = useState<Subject | null>(null)
  const [deleteSubjectError, setDeleteSubjectError] = useState<string | null>(null)
  const [isDeletingSubject, setIsDeletingSubject] = useState<boolean>(false)

  // Class Settings Modal State
  const [settingsTargetClass, setSettingsTargetClass] = useState<DepartmentClass | null>(null)
  const [classSettingsRegFirst, setClassSettingsRegFirst] = useState<string>('')
  const [classSettingsRegLast, setClassSettingsRegLast] = useState<string>('')
  const [classSettingsLatFirst, setClassSettingsLatFirst] = useState<string>('')
  const [classSettingsLatLast, setClassSettingsLatLast] = useState<string>('')
  const [classSettingsTransFirst, setClassSettingsTransFirst] = useState<string>('')
  const [classSettingsTransLast, setClassSettingsTransLast] = useState<string>('')
  const [classSettingsError, setClassSettingsError] = useState<string | null>(null)
  const [isSubmittingClassSettings, setIsSubmittingClassSettings] = useState<boolean>(false)

  // Student Generation Modal State
  const [isStudentModalOpen, setIsStudentModalOpen] = useState<boolean>(false)
  const [studentModalType, setStudentModalType] = useState<StudentEntryType>('regular')
  const [studentModalStep, setStudentModalStep] = useState<'form' | 'confirm'>('form')
  const [branchCodeInput, setBranchCodeInput] = useState<string>('')
  const [firstRollInput, setFirstRollInput] = useState<string>('')
  const [lastRollInput, setLastRollInput] = useState<string>('')
  const [studentRangeError, setStudentRangeError] = useState<string | null>(null)
  const [studentConflictErrors, setStudentConflictErrors] = useState<string[]>([])
  const [isGeneratingStudents, setIsGeneratingStudents] = useState<boolean>(false)
  const [generationProgress, setGenerationProgress] = useState<{ completed: number; total: number } | null>(null)

  // Delete Single Student Modal
  const [deleteTargetStudent, setDeleteTargetStudent] = useState<DepartmentStudent | null>(null)
  const [isDeletingStudent, setIsDeletingStudent] = useState<boolean>(false)

  // Edit Student Details Modal
  const [editTargetStudent, setEditTargetStudent] = useState<DepartmentStudent | null>(null)
  const [editStudentName, setEditStudentName] = useState<string>('')
  const [editStudentContact, setEditStudentContact] = useState<string>('')
  const [editStudentError, setEditStudentError] = useState<string | null>(null)
  const [isSavingStudent, setIsSavingStudent] = useState<boolean>(false)

  // Inline Name Editing & Bulk Name Assignment
  const [inlineEditingStudentId, setInlineEditingStudentId] = useState<string | null>(null)
  const [inlineNameValue, setInlineNameValue] = useState<string>('')
  const [isSavingInlineName, setIsSavingInlineName] = useState<boolean>(false)
  const [isBulkNamesModalOpen, setIsBulkNamesModalOpen] = useState<boolean>(false)

  useBodyScrollLock(
    Boolean(
      isStudentModalOpen ||
        isBulkNamesModalOpen ||
        deleteTargetStudent ||
        isAddModalOpen ||
        renameTargetYear ||
        deleteTargetYear ||
        isAddClassModalOpen ||
        renameTargetClass ||
        deleteTargetClass ||
        settingsTargetClass ||
        (isClassDetailModalOpen && selectedDetailClass) ||
        isAddSubjectModalOpen ||
        deleteTargetSubject ||
        editTargetStudent
    )
  )

  // Load Department, CRs, Years, and All Department Students
  const loadData = useCallback(async () => {
    if (!departmentId) return

    try {
      setIsLoading(true)
      setLoadError(null)

      const [allDepts, allCrs, deptYears, students] = await Promise.all([
        departmentService.getDepartments(),
        authService.getCRProfiles().catch(() => [] as CRProfile[]),
        academicYearService.getYearsByDepartment(departmentId),
        departmentStudentService.getStudentsByDepartment(departmentId),
      ])

      const foundDept = allDepts.find((d) => d.id === departmentId)
      if (!foundDept) {
        setLoadError(`Department with ID "${departmentId}" was not found.`)
        setDepartment(null)
      } else {
        setDepartment(foundDept)
        setYears(deptYears)
        // Filter CRs for this department
        const matchingCrs = allCrs.filter((cr) => cr.department_id === departmentId)
        setCrList(matchingCrs)
        setDeptStudents(students)
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to load department dashboard.'
      setLoadError(msg)
    } finally {
      setIsLoading(false)
    }
  }, [departmentId])

  const loadFaculty = useCallback(async () => {
    try {
      setIsLoadingFaculty(true)
      setFacultyError(null)
      const data = await adminService.getFacultyList()
      setFacultyList(data)
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to load faculty accounts.'
      setFacultyError(msg)
    } finally {
      setIsLoadingFaculty(false)
    }
  }, [])

  useEffect(() => {
    if ((isAdminDev || role === 'admin') && departmentId) {
      loadData()
      loadFaculty()
    }
  }, [isAdminDev, role, departmentId, loadData, loadFaculty])

  // Load Classes for the selected Year
  const loadClassesForYear = useCallback(async (deptId: string, yrId: string) => {
    try {
      setIsLoadingClasses(true)
      setClassesError(null)
      const data = await departmentClassService.getClasses(deptId, yrId)
      setYearClasses(data)
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to load classes for this year.'
      setClassesError(msg)
    } finally {
      setIsLoadingClasses(false)
    }
  }, [])

  // Load Subjects for the selected Year
  const loadSubjectsForYear = useCallback(async (deptId: string, yrId: string) => {
    try {
      setIsLoadingSubjects(true)
      setSubjectsError(null)
      const data = await departmentSubjectService.getSubjects(deptId, yrId)
      setYearSubjects(data)
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to load subjects for this year.'
      setSubjectsError(msg)
      setYearSubjects([])
    } finally {
      setIsLoadingSubjects(false)
    }
  }, [])

  // Load CR Profiles for this Department
  const loadDepartmentCRProfiles = useCallback(async (deptId: string) => {
    try {
      setIsLoadingCRProfiles(true)
      const allProfiles = await authService.getCRProfiles()
      const deptProfiles = allProfiles.filter((p) => p.department_id === deptId)
      setDepartmentCRProfiles(deptProfiles)
    } catch (err) {
      console.warn('Failed to load CR profiles for department:', err)
    } finally {
      setIsLoadingCRProfiles(false)
    }
  }, [])

  useEffect(() => {
    if (departmentId && selectedYearId) {
      loadClassesForYear(departmentId, selectedYearId)
      loadSubjectsForYear(departmentId, selectedYearId)
      loadDepartmentCRProfiles(departmentId)
    } else {
      setYearClasses([])
      setYearSubjects([])
      setDepartmentCRProfiles([])
    }
  }, [departmentId, selectedYearId, loadClassesForYear, loadSubjectsForYear, loadDepartmentCRProfiles])

  // Handle Admin Login Screen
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

  // Navigation handlers with URL synchronization
  const handleSelectYear = (yearId: string) => {
    setSelectedYearId(yearId)
    setSearchParams({ year: yearId, tab: yearActiveTab }, { replace: true })
    setStudentPage(1)
  }

  const handleSelectOverview = () => {
    setSelectedYearId(null)
    setDeptView('overview')
    setSearchParams({}, { replace: true })
    setStudentPage(1)
  }

  const handleSelectFaculty = () => {
    setSelectedYearId(null)
    setDeptView('faculty')
    setSearchParams({ tab: 'faculty' }, { replace: true })
    setStudentPage(1)
  }

  const deptFacultyCount = useMemo(() => {
    if (!departmentId) return 0
    return facultyList.filter((f) => f.departmentIds.includes(departmentId)).length
  }, [facultyList, departmentId])

  const handleTabChange = (tab: YearTab) => {
    setYearActiveTab(tab)
    if (selectedYearId) {
      setSearchParams({ year: selectedYearId, tab }, { replace: true })
    }
    setStudentPage(1)
  }

  // Selected Year Entity
  const selectedYear = useMemo(() => {
    if (!selectedYearId) return null
    return years.find((y) => y.id === selectedYearId) || null
  }, [years, selectedYearId])

  // Students for currently selected Year
  const currentYearStudents = useMemo(() => {
    if (!selectedYearId) return []
    return deptStudents.filter((s) => s.yearId === selectedYearId)
  }, [deptStudents, selectedYearId])

  // Filtered students for display in Students Tab
  const filteredStudents = useMemo(() => {
    let list = currentYearStudents

    if (studentTypeFilter !== 'all') {
      list = list.filter((s) => s.entryType === studentTypeFilter)
    }

    if (studentSearchQuery.trim()) {
      const q = studentSearchQuery.trim().toUpperCase()
      list = list.filter(
        (s) =>
          s.rollNumber.toUpperCase().includes(q) ||
          (s.name && s.name.toUpperCase().includes(q)) ||
          (s.contact && s.contact.toUpperCase().includes(q))
      )
    }

    return sortStudentsByRollNumberGridOrder(list)
  }, [currentYearStudents, studentTypeFilter, studentSearchQuery])

  // Paginated students slice
  const paginatedStudents = useMemo(() => {
    const start = (studentPage - 1) * studentsPerPage
    return filteredStudents.slice(start, start + studentsPerPage)
  }, [filteredStudents, studentPage])

  const totalPages = Math.max(1, Math.ceil(filteredStudents.length / studentsPerPage))

  // Compute Total Student Strength
  // Derived directly from saved department student records if any exist,
  // or falls back to CR roll ranges if no direct student records exist.
  const { totalStudentStrength, classBreakdown } = useMemo(() => {
    if (deptStudents.length > 0) {
      return {
        totalStudentStrength: deptStudents.length,
        classBreakdown: [],
      }
    }

    let total = 0
    const breakdown: { className: string; count: number }[] = []

    for (const cr of crList) {
      const config = validateRollNumberConfig({
        deptCode: cr.dept_code || '',
        startingRollNo: String(cr.starting_roll_no || ''),
        endingRollNo: String(cr.ending_roll_no || ''),
        leDeptCode: cr.le_dept_code || '',
        leStartingRollNo: String(cr.le_starting_roll_no || ''),
        leEndingRollNo: String(cr.le_ending_roll_no || ''),
      })

      if (config.isValid && config.totalCount > 0) {
        total += config.totalCount
        breakdown.push({
          className: cr.class_name || cr.name || 'Class Section',
          count: config.totalCount,
        })
      }
    }

    return { totalStudentStrength: total, classBreakdown: breakdown }
  }, [deptStudents, crList])

  // Quick Add Example Year
  const handleQuickAddExample = async (exampleName: string) => {
    if (!departmentId) return
    try {
      const added = await academicYearService.addYear(departmentId, exampleName)
      setYears((prev) => [...prev, added])
      setAlertBanner({
        type: 'success',
        message: `Academic year "${added.name}" added successfully.`,
      })
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to add academic year.'
      setAlertBanner({ type: 'error', message: msg })
    }
  }

  // Submit Add Year
  const handleAddYearSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!departmentId) return

    const clean = newYearName.trim()
    if (!clean) {
      setAddYearError('Academic year name is required.')
      return
    }

    try {
      setIsSubmittingAdd(true)
      setAddYearError(null)
      const added = await academicYearService.addYear(departmentId, clean)
      setYears((prev) => [...prev, added])
      setIsAddModalOpen(false)
      setNewYearName('')
      setAlertBanner({
        type: 'success',
        message: `Academic year "${added.name}" added successfully.`,
      })
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to add academic year.'
      setAddYearError(msg)
    } finally {
      setIsSubmittingAdd(false)
    }
  }

  // Open Rename Year Modal
  const handleOpenRename = (year: AcademicYear) => {
    setRenameTargetYear(year)
    setRenameYearName(year.name)
    setRenameError(null)
  }

  // Submit Rename Year
  const handleRenameSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!departmentId || !renameTargetYear) return

    const clean = renameYearName.trim()
    if (!clean) {
      setRenameError('Academic year name is required.')
      return
    }

    try {
      setIsSubmittingRename(true)
      setRenameError(null)
      const updated = await academicYearService.updateYear(departmentId, renameTargetYear.id, clean)
      setYears((prev) => prev.map((y) => (y.id === updated.id ? updated : y)))
      setRenameTargetYear(null)
      setRenameYearName('')
      setAlertBanner({
        type: 'success',
        message: `Academic year renamed to "${updated.name}".`,
      })
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to rename academic year.'
      setRenameError(msg)
    } finally {
      setIsSubmittingRename(false)
    }
  }

  // Open Delete Year Modal
  const handleOpenDelete = (year: AcademicYear) => {
    setDeleteTargetYear(year)
    setDeleteError(null)
  }

  // Submit Delete Year
  const handleDeleteSubmit = async () => {
    if (!departmentId || !deleteTargetYear) return

    try {
      setIsDeleting(true)
      setDeleteError(null)
      await academicYearService.deleteYear(departmentId, deleteTargetYear.id)
      await departmentClassService.deleteClassesForYear(departmentId, deleteTargetYear.id)
      await departmentStudentService.deleteStudentsForYear(departmentId, deleteTargetYear.id)
      await departmentSubjectService.deleteSubjectsForYear(departmentId, deleteTargetYear.id)

      setYears((prev) => prev.filter((y) => y.id !== deleteTargetYear.id))
      setDeptStudents((prev) => prev.filter((s) => s.yearId !== deleteTargetYear.id))
      setYearSubjects([])

      // If the deleted year was selected, switch back to Overview
      if (selectedYearId === deleteTargetYear.id) {
        handleSelectOverview()
      }

      setAlertBanner({
        type: 'success',
        message: `Academic year "${deleteTargetYear.name}" removed successfully.`,
      })
      setDeleteTargetYear(null)
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to delete academic year.'
      setDeleteError(msg)
    } finally {
      setIsDeleting(false)
    }
  }

  // =========================================================
  // CLASS CONFIGURATION HANDLERS
  // =========================================================

  const handleOpenAddClass = () => {
    setNewClassName('')
    setAddClassError(null)
    setIsAddClassModalOpen(true)
  }

  const handleAddClassSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!departmentId || !selectedYearId) return

    const clean = newClassName.trim()
    if (!clean) {
      setAddClassError('Class name is required.')
      return
    }

    try {
      setIsSubmittingAddClass(true)
      setAddClassError(null)
      const added = await departmentClassService.addClass(departmentId, selectedYearId, clean)
      setYearClasses((prev) =>
        [...prev, added].sort((a, b) =>
          a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' })
        )
      )
      setIsAddClassModalOpen(false)
      setNewClassName('')
      setAlertBanner({
        type: 'success',
        message: `Class "${added.name}" added successfully for ${selectedYear?.name}.`,
      })
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to add class.'
      setAddClassError(msg)
    } finally {
      setIsSubmittingAddClass(false)
    }
  }

  const handleOpenRenameClass = (cls: DepartmentClass) => {
    setRenameTargetClass(cls)
    setRenameClassName(cls.name)
    setRenameClassError(null)
  }

  const handleRenameClassSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!departmentId || !selectedYearId || !renameTargetClass) return

    const clean = renameClassName.trim()
    if (!clean) {
      setRenameClassError('Class name is required.')
      return
    }

    try {
      setIsSubmittingRenameClass(true)
      setRenameClassError(null)
      const updated = await departmentClassService.updateClass(
        departmentId,
        selectedYearId,
        renameTargetClass.id,
        clean
      )
      setYearClasses((prev) =>
        prev
          .map((c) => (c.id === updated.id ? updated : c))
          .sort((a, b) =>
            a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' })
          )
      )
      setRenameTargetClass(null)
      setRenameClassName('')
      setAlertBanner({
        type: 'success',
        message: `Class renamed to "${updated.name}".`,
      })
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to rename class.'
      setRenameClassError(msg)
    } finally {
      setIsSubmittingRenameClass(false)
    }
  }

  const handleOpenDeleteClass = (cls: DepartmentClass) => {
    setDeleteTargetClass(cls)
    setDeleteClassError(null)
  }

  const handleDeleteClassSubmit = async () => {
    if (!departmentId || !selectedYearId || !deleteTargetClass) return

    try {
      setIsDeletingClass(true)
      setDeleteClassError(null)
      await departmentClassService.deleteClass(
        departmentId,
        selectedYearId,
        deleteTargetClass.id
      )
      setYearClasses((prev) => prev.filter((c) => c.id !== deleteTargetClass.id))
      setAlertBanner({
        type: 'success',
        message: `Class "${deleteTargetClass.name}" removed successfully.`,
      })
      setDeleteTargetClass(null)
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to remove class.'
      setDeleteClassError(msg)
    } finally {
      setIsDeletingClass(false)
    }
  }

  // =========================================================
  // CLASS DETAIL VIEW & CR CREDENTIALS MANAGEMENT
  // =========================================================

  const getCRForClass = useCallback(
    (cls: DepartmentClass): CRProfile | undefined => {
      if (!departmentId) return undefined
      return departmentCRProfiles.find((cr) => {
        const sameDept = cr.department_id === departmentId
        const nameMatch = cr.class_name?.trim().toLowerCase() === cls.name.trim().toLowerCase()
        const usernameMatch = cr.username?.trim().toLowerCase() === cls.name.trim().toLowerCase()
        return sameDept && (nameMatch || usernameMatch)
      })
    },
    [departmentCRProfiles, departmentId]
  )

  const extractRollConfigFromClass = useCallback(
    (cls: DepartmentClass, deptCodeOverride?: string | null) => {
      if (cls.regularFirstRoll && cls.regularLastRoll) {
        const startMatch = cls.regularFirstRoll.match(/^(.*?)(\d+)$/)
        const endMatch = cls.regularLastRoll.match(/^(.*?)(\d+)$/)
        if (startMatch && endMatch && startMatch[1] === endMatch[1]) {
          const deptCode = startMatch[1]
          const startingRollNo = startMatch[2]
          const endingRollNo = endMatch[2]

          let leDeptCode: string | null = null
          let leStartingRollNo: string | null = null
          let leEndingRollNo: string | null = null

          if (cls.lateralFirstRoll && cls.lateralLastRoll) {
            const leStartMatch = cls.lateralFirstRoll.match(/^(.*?)(\d+)$/)
            const leEndMatch = cls.lateralLastRoll.match(/^(.*?)(\d+)$/)
            if (leStartMatch && leEndMatch && leStartMatch[1] === leEndMatch[1]) {
              leDeptCode = leStartMatch[1]
              leStartingRollNo = leStartMatch[2]
              leEndingRollNo = leEndMatch[2]
            }
          }

          return {
            deptCode,
            startingRollNo,
            endingRollNo,
            leDeptCode,
            leStartingRollNo,
            leEndingRollNo,
          }
        }
      }

      // Default fallback
      const prefix = deptCodeOverride ? `${deptCodeOverride.toUpperCase()}R0` : '25EU05R0'
      return {
        deptCode: prefix,
        startingRollNo: '001',
        endingRollNo: '060',
        leDeptCode: null,
        leStartingRollNo: null,
        leEndingRollNo: null,
      }
    },
    []
  )

  const handleOpenClassDetail = (cls: DepartmentClass) => {
    setSelectedDetailClass(cls)
    const matched = getCRForClass(cls)
    if (matched) {
      setCrFormUsername(matched.username)
      setCrFormName(matched.name || `${cls.name} CR`)
    } else {
      setCrFormUsername(cls.name)
      setCrFormName(`${cls.name} CR`)
    }
    setCrFormPassword('')
    setShowCRPassword(false)
    setCrSaveError(null)
    setCrSaveSuccess(null)
    setIsClassDetailModalOpen(true)
  }

  const handleSaveCRCredentials = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedDetailClass || !departmentId) return

    setCrSaveError(null)
    setCrSaveSuccess(null)

    const cleanUsername = crFormUsername.trim()
    const cleanName = crFormName.trim() || `${selectedDetailClass.name} CR`
    const cleanPassword = crFormPassword

    if (!cleanUsername) {
      setCrSaveError('Username is required.')
      return
    }

    if (!/^[a-zA-Z0-9_.-]{2,50}$/.test(cleanUsername)) {
      setCrSaveError(
        'Username must be 2-50 characters long and contain only letters, numbers, hyphens, periods, or underscores.'
      )
      return
    }

    const matchedCR = getCRForClass(selectedDetailClass)

    if (!matchedCR) {
      // 1. Initial CR credential creation
      if (!cleanPassword || cleanPassword.length < 6) {
        setCrSaveError('Initial temporary password is required and must be at least 6 characters long.')
        return
      }

      const isTaken = departmentCRProfiles.some(
        (cr) => cr.username.toLowerCase() === cleanUsername.toLowerCase()
      )
      if (isTaken) {
        setCrSaveError(`Username "${cleanUsername}" is already assigned to another class or account.`)
        return
      }

      try {
        setIsSavingCRCredentials(true)
        const rollConfig = extractRollConfigFromClass(selectedDetailClass, department?.code)

        let sectionId: string | null = null
        try {
          const sections = await departmentService.getSections(departmentId)
          const matchingSection = sections.find(
            (s: DepartmentSection) =>
              s.departmentId === departmentId &&
              s.sectionName.trim().toLowerCase() === selectedDetailClass.name.trim().toLowerCase()
          )
          sectionId = matchingSection?.id || null
        } catch (secErr) {
          console.warn('Could not match department section:', secErr)
        }

        await authService.createCRUserViaEdgeFunction({
          name: cleanName,
          username: cleanUsername,
          password: cleanPassword,
          class_name: selectedDetailClass.name,
          department_id: departmentId,
          section_id: sectionId,
          dept_code: rollConfig.deptCode,
          starting_roll_no: rollConfig.startingRollNo,
          ending_roll_no: rollConfig.endingRollNo,
          le_dept_code: rollConfig.leDeptCode,
          le_starting_roll_no: rollConfig.leStartingRollNo,
          le_ending_roll_no: rollConfig.leEndingRollNo,
          role: 'cr',
        })

        setCrSaveSuccess(
          `CR account @${cleanUsername} successfully assigned to class "${selectedDetailClass.name}".`
        )
        setCrFormPassword('')
        await loadDepartmentCRProfiles(departmentId)
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Failed to assign CR credentials.'
        setCrSaveError(msg)
      } finally {
        setIsSavingCRCredentials(false)
      }
    } else {
      // 2. Updating existing CR credentials
      const usernameChanged = matchedCR.username.toLowerCase() !== cleanUsername.toLowerCase()
      const nameChanged = matchedCR.name !== cleanName
      const passwordProvided = Boolean(cleanPassword && cleanPassword.trim())

      if (usernameChanged) {
        const isTaken = departmentCRProfiles.some(
          (cr) => cr.id !== matchedCR.id && cr.username.toLowerCase() === cleanUsername.toLowerCase()
        )
        if (isTaken) {
          setCrSaveError(`Username "${cleanUsername}" is already assigned to another class or account.`)
          return
        }
      }

      if (passwordProvided && cleanPassword.length < 6) {
        setCrSaveError('New password must be at least 6 characters long.')
        return
      }

      if (!usernameChanged && !nameChanged && !passwordProvided) {
        setCrSaveError('No changes detected to save.')
        return
      }

      try {
        setIsSavingCRCredentials(true)

        if (usernameChanged || nameChanged) {
          await authService.updateCRUserViaEdgeFunction({
            userId: matchedCR.id,
            name: cleanName,
            username: cleanUsername,
            class_name: selectedDetailClass.name,
            department_id: departmentId,
            section_id: matchedCR.section_id || null,
            dept_code: matchedCR.dept_code || '25EU05R0',
            starting_roll_no: matchedCR.starting_roll_no ?? '001',
            ending_roll_no: matchedCR.ending_roll_no ?? '060',
            le_dept_code: matchedCR.le_dept_code || null,
            le_starting_roll_no: matchedCR.le_starting_roll_no || null,
            le_ending_roll_no: matchedCR.le_ending_roll_no || null,
          })
        }

        if (passwordProvided) {
          await authService.resetCRPasswordViaEdgeFunction(matchedCR.id, cleanPassword)
        }

        let successMsg = `CR credentials updated successfully for "${selectedDetailClass.name}".`
        if (passwordProvided) {
          successMsg += ' A new password was set and the CR will be prompted to change it on their next login.'
        }
        setCrSaveSuccess(successMsg)
        setCrFormPassword('')
        await loadDepartmentCRProfiles(departmentId)
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Failed to update CR credentials.'
        setCrSaveError(msg)
      } finally {
        setIsSavingCRCredentials(false)
      }
    }
  }

  // =========================================================
  // CLASS SETTINGS & ASSIGNMENT HANDLERS
  // =========================================================

  const handleOpenClassSettings = (cls: DepartmentClass) => {
    setSettingsTargetClass(cls)
    setClassSettingsRegFirst(cls.regularFirstRoll || '')
    setClassSettingsRegLast(cls.regularLastRoll || '')
    setClassSettingsLatFirst(cls.lateralFirstRoll || '')
    setClassSettingsLatLast(cls.lateralLastRoll || '')
    setClassSettingsTransFirst(cls.transferFirstRoll || '')
    setClassSettingsTransLast(cls.transferLastRoll || '')
    setClassSettingsError(null)
  }

  const handleSaveClassSettingsSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!departmentId || !selectedYearId || !settingsTargetClass) return
    setClassSettingsError(null)

    try {
      setIsSubmittingClassSettings(true)
      const updatedClass = await departmentClassService.saveClassSettings(
        departmentId,
        selectedYearId,
        settingsTargetClass.id,
        {
          regularFirstRoll: classSettingsRegFirst,
          regularLastRoll: classSettingsRegLast,
          lateralFirstRoll: classSettingsLatFirst || null,
          lateralLastRoll: classSettingsLatLast || null,
          transferFirstRoll: classSettingsTransFirst || null,
          transferLastRoll: classSettingsTransLast || null,
        }
      )

      setYearClasses((prev) =>
        prev.map((c) => (c.id === updatedClass.id ? updatedClass : c))
      )

      // Refresh deptStudents so student-to-class assignments are refreshed in state
      const refreshed = await departmentStudentService.getStudentsByDepartment(departmentId)
      setDeptStudents(refreshed)

      setAlertBanner({
        type: 'success',
        message: `Class settings saved! ${updatedClass.studentCount || 0} students assigned to "${updatedClass.name}".`,
      })
      setSettingsTargetClass(null)
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to save class settings.'
      setClassSettingsError(msg)
    } finally {
      setIsSubmittingClassSettings(false)
    }
  }

  // Dropdown student options sorted naturally by roll number
  const regularStudentsOptions = useMemo(() => {
    return currentYearStudents
      .filter((s) => s.entryType === 'regular')
      .sort((a, b) => a.rollNumber.localeCompare(b.rollNumber, undefined, { numeric: true }))
  }, [currentYearStudents])

  const lateralStudentsOptions = useMemo(() => {
    return currentYearStudents
      .filter((s) => s.entryType === 'lateral')
      .sort((a, b) => a.rollNumber.localeCompare(b.rollNumber, undefined, { numeric: true }))
  }, [currentYearStudents])

  const transferStudentsOptions = useMemo(() => {
    return currentYearStudents
      .filter((s) => s.entryType === 'transfer')
      .sort((a, b) => a.rollNumber.localeCompare(b.rollNumber, undefined, { numeric: true }))
  }, [currentYearStudents])

  // Live range calculations, count preview, and real-time conflict detection
  const settingsLiveCalculation = useMemo(() => {
    if (!settingsTargetClass) return null

    let regularCount = 0
    let lateralCount = 0
    let transferCount = 0
    let rangeError: string | null = null
    const prospectiveRolls: string[] = []

    // 1. Regular Students Range Check
    if (classSettingsRegFirst && classSettingsRegLast) {
      const fIdx = regularStudentsOptions.findIndex((s) => s.rollNumber === classSettingsRegFirst)
      const lIdx = regularStudentsOptions.findIndex((s) => s.rollNumber === classSettingsRegLast)
      if (fIdx === -1 || lIdx === -1) {
        rangeError = 'Selected regular roll number is not in the saved list.'
      } else if (fIdx > lIdx) {
        rangeError = `First regular roll (${classSettingsRegFirst}) must be at or before last roll (${classSettingsRegLast}).`
      } else {
        const slice = regularStudentsOptions.slice(fIdx, lIdx + 1)
        regularCount = slice.length
        slice.forEach((s) => prospectiveRolls.push(s.rollNumber))
      }
    } else if (classSettingsRegFirst || classSettingsRegLast) {
      rangeError = 'Both first and last roll numbers are required for regular students.'
    }

    // 2. Lateral Entry Range Check
    if (classSettingsLatFirst && classSettingsLatLast) {
      const fIdx = lateralStudentsOptions.findIndex((s) => s.rollNumber === classSettingsLatFirst)
      const lIdx = lateralStudentsOptions.findIndex((s) => s.rollNumber === classSettingsLatLast)
      if (fIdx === -1 || lIdx === -1) {
        rangeError = 'Selected lateral entry roll number is not in the saved list.'
      } else if (fIdx > lIdx) {
        rangeError = `First lateral roll (${classSettingsLatFirst}) must be at or before last roll (${classSettingsLatLast}).`
      } else {
        const slice = lateralStudentsOptions.slice(fIdx, lIdx + 1)
        lateralCount = slice.length
        slice.forEach((s) => prospectiveRolls.push(s.rollNumber))
      }
    } else if (classSettingsLatFirst || classSettingsLatLast) {
      rangeError = 'Both first and last roll numbers are required for lateral entry students, or leave both empty.'
    }

    // 3. Transfer Entry Range Check
    if (classSettingsTransFirst && classSettingsTransLast) {
      const fIdx = transferStudentsOptions.findIndex((s) => s.rollNumber === classSettingsTransFirst)
      const lIdx = transferStudentsOptions.findIndex((s) => s.rollNumber === classSettingsTransLast)
      if (fIdx === -1 || lIdx === -1) {
        rangeError = 'Selected transfer entry roll number is not in the saved list.'
      } else if (fIdx > lIdx) {
        rangeError = `First transfer roll (${classSettingsTransFirst}) must be at or before last roll (${classSettingsTransLast}).`
      } else {
        const slice = transferStudentsOptions.slice(fIdx, lIdx + 1)
        transferCount = slice.length
        slice.forEach((s) => prospectiveRolls.push(s.rollNumber))
      }
    } else if (classSettingsTransFirst || classSettingsTransLast) {
      rangeError = 'Both first and last roll numbers are required for transfer entry students, or leave both empty.'
    }

    // 4. Overlap Detection with other classes in the same department and year
    const otherClasses = yearClasses.filter((c) => c.id !== settingsTargetClass.id)
    let overlapWarning: string | null = null
    for (const roll of prospectiveRolls) {
      const conflict = otherClasses.find((c) => c.assignedRollNumbers?.includes(roll))
      if (conflict) {
        overlapWarning = `Roll number "${roll}" is already assigned to class "${conflict.name}".`
        break
      }
    }

    return {
      regularCount,
      lateralCount,
      transferCount,
      totalCount: regularCount + lateralCount + transferCount,
      rangeError,
      overlapWarning,
    }
  }, [
    settingsTargetClass,
    classSettingsRegFirst,
    classSettingsRegLast,
    classSettingsLatFirst,
    classSettingsLatLast,
    classSettingsTransFirst,
    classSettingsTransLast,
    regularStudentsOptions,
    lateralStudentsOptions,
    transferStudentsOptions,
    yearClasses,
  ])

  // =========================================================
  // SUBJECT MANAGEMENT HANDLERS
  // =========================================================

  const handleOpenAddSubject = () => {
    setNewSubjectName('')
    setNewSubjectCode('')
    setAddSubjectError(null)
    setIsAddSubjectModalOpen(true)
  }

  const handleAddSubjectSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!departmentId || !selectedYearId) return
    setAddSubjectError(null)

    const cleanName = newSubjectName.trim()
    const cleanCode = newSubjectCode.trim()

    if (!cleanName) {
      setAddSubjectError('Subject name cannot be empty.')
      return
    }

    try {
      setIsSubmittingAddSubject(true)
      const newSubject = await departmentSubjectService.addSubject(
        departmentId,
        selectedYearId,
        cleanName,
        cleanCode || null
      )
      setYearSubjects((prev) =>
        [...prev, newSubject].sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }))
      )
      setIsAddSubjectModalOpen(false)
      setAlertBanner({
        type: 'success',
        message: `Subject "${newSubject.name}" added successfully.`,
      })
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to add subject.'
      setAddSubjectError(msg)
    } finally {
      setIsSubmittingAddSubject(false)
    }
  }

  const handleOpenDeleteSubject = (sub: Subject) => {
    setDeleteTargetSubject(sub)
    setDeleteSubjectError(null)
  }

  const handleDeleteSubjectSubmit = async () => {
    if (!departmentId || !selectedYearId || !deleteTargetSubject) return
    try {
      setIsDeletingSubject(true)
      setDeleteSubjectError(null)
      await departmentSubjectService.deleteSubject(departmentId, selectedYearId, deleteTargetSubject.id)
      setYearSubjects((prev) => prev.filter((s) => s.id !== deleteTargetSubject.id))
      setAlertBanner({
        type: 'success',
        message: `Subject "${deleteTargetSubject.name}" was removed.`,
      })
      setDeleteTargetSubject(null)
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to remove subject.'
      setDeleteSubjectError(msg)
    } finally {
      setIsDeletingSubject(false)
    }
  }

  // =========================================================
  // STUDENT GENERATION & MANAGEMENT HANDLERS
  // =========================================================

  const handleOpenStudentModal = (type: StudentEntryType) => {
    setStudentModalType(type)
    setStudentModalStep('form')
    setStudentRangeError(null)
    setStudentConflictErrors([])
    setGenerationProgress(null)

    // Suggest default branch code if available
    let defaultCode = ''
    if (type === 'lateral') {
      defaultCode = department?.code ? `${department.code}L0` : '25EU05L0'
    } else {
      defaultCode = department?.code ? `${department.code}R0` : '25EU05R0'
    }

    setBranchCodeInput(defaultCode)
    setFirstRollInput('001')
    setLastRollInput('720')
    setIsStudentModalOpen(true)
  }

  // Live range validation object
  const liveRangeValidation: RangeValidationResult = useMemo(() => {
    return departmentStudentService.validateRange(branchCodeInput, firstRollInput, lastRollInput)
  }, [branchCodeInput, firstRollInput, lastRollInput])

  // Move to confirmation step
  const handleProceedToConfirm = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!departmentId) return

    if (!liveRangeValidation.isValid) {
      setStudentRangeError(liveRangeValidation.error)
      return
    }

    // Check for conflicts before showing confirmation
    try {
      const rolls = departmentStudentService.generateRollNumbers(
        branchCodeInput,
        firstRollInput,
        lastRollInput
      )
      const conflicts = await departmentStudentService.checkConflicts(departmentId, rolls)
      if (conflicts.length > 0) {
        setStudentConflictErrors(conflicts)
        setStudentRangeError(
          `Conflict Detected: ${conflicts.length} roll number(s) in this range already exist for ${department?.name}. Existing students cannot be overwritten.`
        )
        return
      }

      setStudentConflictErrors([])
      setStudentRangeError(null)
      setStudentModalStep('confirm')
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Validation error.'
      setStudentRangeError(msg)
    }
  }

  // Execute generation and save
  const handleExecuteStudentGeneration = async () => {
    if (!departmentId || !selectedYearId) return

    try {
      setIsGeneratingStudents(true)
      setStudentRangeError(null)
      setStudentConflictErrors([])

      const rolls = departmentStudentService.generateRollNumbers(
        branchCodeInput,
        firstRollInput,
        lastRollInput
      )

      const result = await departmentStudentService.addStudentsBatch(
        departmentId,
        selectedYearId,
        studentModalType,
        rolls,
        (completed, total) => {
          setGenerationProgress({ completed, total })
        }
      )

      if (!result.success && result.conflicts && result.conflicts.length > 0) {
        setStudentConflictErrors(result.conflicts)
        setStudentRangeError(
          `Cannot save students: ${result.conflicts.length} roll number(s) already exist. No students were added.`
        )
        setStudentModalStep('form')
        return
      }

      // Refresh students list
      const updatedStudents = await departmentStudentService.getStudentsByDepartment(departmentId)
      setDeptStudents(updatedStudents)

      const typeLabel =
        studentModalType === 'lateral'
          ? 'Lateral Entry'
          : studentModalType === 'transfer'
          ? 'Transfer Entry'
          : 'Regular'

      setAlertBanner({
        type: 'success',
        message: `Successfully generated and saved ${result.addedCount} ${typeLabel} students (${liveRangeValidation.firstRollGenerated} – ${liveRangeValidation.lastRollGenerated}) for ${selectedYear?.name}.`,
      })

      setIsStudentModalOpen(false)
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to generate students.'
      setStudentRangeError(msg)
    } finally {
      setIsGeneratingStudents(false)
      setGenerationProgress(null)
    }
  }

  // Delete single student
  const handleDeleteStudentSubmit = async () => {
    if (!departmentId || !deleteTargetStudent) return

    try {
      setIsDeletingStudent(true)
      await departmentStudentService.deleteStudent(departmentId, deleteTargetStudent.id)
      setDeptStudents((prev) => prev.filter((s) => s.id !== deleteTargetStudent.id))
      setAlertBanner({
        type: 'success',
        message: `Student record "${deleteTargetStudent.rollNumber}" removed.`,
      })
      setDeleteTargetStudent(null)
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to remove student.'
      setAlertBanner({ type: 'error', message: msg })
    } finally {
      setIsDeletingStudent(false)
    }
  }

  // Open edit student modal
  const handleOpenEditStudent = (student: DepartmentStudent) => {
    setEditTargetStudent(student)
    setEditStudentName(student.name ?? '')
    setEditStudentContact(student.contact ?? '')
    setEditStudentError(null)
  }

  // Save edited student details
  const handleSaveEditStudentSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!departmentId || !editTargetStudent) return

    const contactVal = departmentStudentService.validateContact(editStudentContact)
    if (!contactVal.isValid) {
      setEditStudentError(contactVal.error)
      return
    }

    try {
      setIsSavingStudent(true)
      setEditStudentError(null)

      const updated = await departmentStudentService.updateStudent(
        departmentId,
        editTargetStudent.id,
        {
          name: editStudentName,
          contact: editStudentContact,
        }
      )

      setDeptStudents((prev) =>
        prev.map((s) => (s.id === updated.id ? updated : s))
      )

      setAlertBanner({
        type: 'success',
        message: `Student details for ${updated.rollNumber} updated successfully.`,
      })
      setEditTargetStudent(null)
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to update student details.'
      setEditStudentError(msg)
    } finally {
      setIsSavingStudent(false)
    }
  }

  // Inline name editing handlers
  const handleStartInlineNameEdit = (student: DepartmentStudent) => {
    if (isSavingInlineName) return
    setInlineEditingStudentId(student.id)
    setInlineNameValue(student.name ?? '')
  }

  const handleCancelInlineNameEdit = () => {
    if (isSavingInlineName) return
    setInlineEditingStudentId(null)
    setInlineNameValue('')
  }

  const handleSaveInlineNameEdit = async (student: DepartmentStudent) => {
    if (!departmentId || isSavingInlineName) return
    const trimmed = inlineNameValue.trim()
    if (trimmed === (student.name ?? '').trim()) {
      setInlineEditingStudentId(null)
      return
    }

    try {
      setIsSavingInlineName(true)
      const updated = await departmentStudentService.updateStudent(
        departmentId,
        student.id,
        { name: trimmed }
      )
      setDeptStudents((prev) =>
        prev.map((s) => (s.id === updated.id ? updated : s))
      )
      setInlineEditingStudentId(null)
      setInlineNameValue('')
      setAlertBanner({
        type: 'success',
        message: trimmed
          ? `Assigned name "${updated.name}" to ${updated.rollNumber}.`
          : `Cleared name for ${updated.rollNumber}.`,
      })
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to update student name.'
      setAlertBanner({ type: 'error', message: msg })
    } finally {
      setIsSavingInlineName(false)
    }
  }

  const handleApplyBulkStudentNames = async (
    entries: Array<{ studentId: string; name: string }>
  ) => {
    if (!departmentId || !selectedYearId) {
      throw new Error('Department and academic year are required.')
    }
    const result = await departmentStudentService.bulkUpdateStudentNames(
      departmentId,
      selectedYearId,
      entries
    )
    if (result.updated.length > 0) {
      const updatedMap = new Map(result.updated.map((s) => [s.id, s]))
      setDeptStudents((prev) => prev.map((s) => updatedMap.get(s.id) ?? s))
      setAlertBanner({
        type: 'success',
        message: `Updated names for ${result.updated.length} student(s).`,
      })
    }
    return result
  }

  // 1. Unauthenticated Admin View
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
            Administrator Authentication Required
          </h2>
          <p className="mt-2 text-center text-xs text-slate-500">
            Sign in to access the dedicated Department Dashboard.
          </p>
        </div>

        <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md px-4">
          <div className="bg-white py-8 px-6 sm:px-10 rounded-3xl border border-slate-200/80 shadow-sm space-y-6">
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
                <div className="relative rounded-xl shadow-xs">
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
                <div className="relative rounded-xl shadow-xs">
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
                disabled={isLoggingIn}
                className="w-full flex justify-center items-center gap-2 py-3 px-4 rounded-xl text-sm font-semibold text-green-800 bg-green-100 hover:bg-green-200 active:bg-green-300 border border-green-300 shadow-xs transition-all cursor-pointer mt-2 disabled:opacity-50"
              >
                {isLoggingIn ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin text-green-700" />
                    <span>Signing in...</span>
                  </>
                ) : (
                  <>
                    <Shield className="w-4 h-4 text-green-700" />
                    <span>Admin Sign In</span>
                  </>
                )}
              </button>
            </form>

            <div className="pt-3 border-t border-slate-100 text-center">
              <Link
                to="/admin"
                className="text-xs font-medium text-slate-500 hover:text-slate-800 transition-colors"
              >
                ← Return to Admin Dashboard
              </Link>
            </div>
          </div>
        </div>
      </div>
    )
  }

  // 2. Loading State
  if (isLoading || authLoading) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-4">
        <Loader2 className="w-8 h-8 text-emerald-600 animate-spin mb-3" />
        <p className="text-sm font-semibold text-slate-600">Loading department dashboard...</p>
      </div>
    )
  }

  // 3. Error / Not Found State
  if (loadError || !department) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-6 text-center">
        <div className="w-14 h-14 rounded-2xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center mb-4">
          <AlertCircle className="w-7 h-7" />
        </div>
        <h2 className="text-xl font-bold text-slate-900 mb-2">Department Not Found</h2>
        <p className="text-sm text-slate-500 max-w-md mb-6">
          {loadError || 'The requested department could not be located in the database.'}
        </p>
        <Link
          to="/admin"
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-green-100 text-green-800 border border-green-300 text-xs font-bold hover:bg-green-200 transition-colors shadow-xs"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Return to Admin Dashboard</span>
        </Link>
      </div>
    )
  }

  // Compute remaining example years for the Add Modal
  const existingNamesLower = new Set(years.map((y) => y.name.trim().toLowerCase()))
  const availableExampleYears = EXAMPLE_ACADEMIC_YEARS.filter(
    (ex) => !existingNamesLower.has(ex.toLowerCase())
  )

  // Sub-counts for current year students
  const regularCount = currentYearStudents.filter((s) => s.entryType === 'regular').length
  const lateralCount = currentYearStudents.filter((s) => s.entryType === 'lateral').length
  const transferCount = currentYearStudents.filter((s) => s.entryType === 'transfer').length

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col font-sans selection:bg-emerald-500 selection:text-white">
      {/* Top Universal Navbar */}
      <header className="border-b border-slate-200 bg-white/95 backdrop-blur-md sticky top-0 z-30">
        <div className="w-full px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            {/* Mobile Hamburger Menu Toggle */}
            <button
              type="button"
              onClick={() => setIsMobileSidebarOpen(true)}
              className="p-2 -ml-2 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-lg lg:hidden transition-colors cursor-pointer"
              aria-label="Open sidebar menu"
            >
              <Menu className="w-5 h-5" />
            </button>

            {/* University Logo */}
            <Link to="/admin" className="flex items-center gap-3 group">
              <img
                src={mrLogo}
                alt="Malla Reddy University Logo"
                className="w-9 h-9 object-contain rounded-xl shadow-2xs group-hover:scale-105 transition-transform"
              />
              <div className="hidden sm:block">
                <div className="flex items-center gap-2">
                  <span className="font-extrabold text-sm tracking-tight text-slate-900">
                    MRDU.EDU Admin
                  </span>
                  <span className="text-[10px] font-mono font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200">
                    {department.code || 'DEPT'}
                  </span>
                </div>
                <span className="text-[11px] text-slate-500 block truncate max-w-[200px] md:max-w-none">
                  {department.name} Department Dashboard
                </span>
              </div>
            </Link>
          </div>

          {/* Right Header Navigation */}
          <div className="flex items-center gap-2 sm:gap-3">
            {/* Direct Return to Admin Dashboard Link */}
            <Link
              to="/admin"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl text-slate-700 hover:text-slate-900 bg-slate-100 hover:bg-slate-200/80 border border-slate-200 transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Main Admin Dashboard</span>
              <span className="sm:hidden">Admin</span>
            </Link>

            {/* Sign Out Button */}
            <button
              type="button"
              onClick={adminLogout}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-xl text-rose-600 hover:bg-rose-50 border border-rose-200 transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Structural Body: Sidebar + Dynamic Content Pane */}
      <div className="flex-1 flex overflow-hidden">
        {/* Left Sidebar */}
        <DepartmentSidebar
          department={department}
          years={years}
          selectedYearId={selectedYearId}
          activeSection={deptView}
          facultyCount={deptFacultyCount}
          onSelectOverview={handleSelectOverview}
          onSelectFaculty={handleSelectFaculty}
          onSelectYear={handleSelectYear}
          onOpenAddYear={() => {
            setNewYearName('')
            setAddYearError(null)
            setIsAddModalOpen(true)
          }}
          onQuickAddExampleYear={handleQuickAddExample}
          onOpenRenameYear={handleOpenRename}
          onOpenDeleteYear={handleOpenDelete}
          isMobileOpen={isMobileSidebarOpen}
          onCloseMobile={() => setIsMobileSidebarOpen(false)}
        />

        {/* Dynamic Content Pane (Scrollable) */}
        <main className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8 space-y-6">
          {/* Breadcrumb Navigation Bar */}
          <div className="flex items-center flex-wrap gap-2 text-xs text-slate-500">
            <Link to="/admin" className="hover:text-slate-900 font-medium transition-colors">
              Admin Dashboard
            </Link>
            <span className="text-slate-300">/</span>
            <button
              type="button"
              onClick={handleSelectOverview}
              className={`hover:text-slate-900 transition-colors cursor-pointer ${
                selectedYearId === null && deptView === 'overview' ? 'font-bold text-slate-900' : 'font-medium'
              }`}
            >
              {department.name} ({department.code || 'DEPT'})
            </button>
            {selectedYearId === null && deptView === 'faculty' && (
              <>
                <span className="text-slate-300">/</span>
                <span className="font-bold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200">
                  Faculty
                </span>
              </>
            )}
            {selectedYear && (
              <>
                <span className="text-slate-300">/</span>
                <span className="font-bold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200">
                  {selectedYear.name}
                </span>
                <span className="text-slate-300">/</span>
                <span className="font-bold capitalize text-slate-800">
                  {yearActiveTab}
                </span>
              </>
            )}
          </div>

          {/* Feedback Alert Banner */}
          {alertBanner && (
            <div
              className={`p-3.5 rounded-xl border text-xs flex items-center justify-between gap-3 animate-in fade-in duration-150 ${
                alertBanner.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-rose-50 border-rose-200 text-rose-800'
              }`}
            >
              <div className="flex items-center gap-2">
                {alertBanner.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                )}
                <span>{alertBanner.message}</span>
              </div>
              <button
                type="button"
                onClick={() => setAlertBanner(null)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* ========================================================= */}
          {/* VIEW A: DEPARTMENT OVERVIEW (selectedYearId === null) */}
          {/* ========================================================= */}
          {selectedYearId === null ? (
            <div className="space-y-6">
              {/* Department Header Identity Card */}
              <div className="bg-white rounded-3xl border border-slate-200/80 p-5 sm:p-7 shadow-xs relative overflow-hidden">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-center gap-4">
                    <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-green-100 text-green-800 border border-green-300 flex items-center justify-center font-black text-base sm:text-xl tracking-wider shadow-sm shrink-0">
                      {department.code || department.name.slice(0, 3).toUpperCase()}
                    </div>
                    <div>
                      <div className="flex items-center gap-2.5 flex-wrap">
                        <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
                          {department.name}
                        </h1>
                        {department.code && (
                          <span className="text-xs font-mono font-bold text-slate-700 bg-slate-100 px-2.5 py-1 rounded-lg border border-slate-200">
                            {department.code}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500 mt-1">
                        Dedicated Department Dashboard • Overview and Academic Progression
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 sm:self-start">
                    <button
                      type="button"
                      onClick={() => {
                        setNewYearName('')
                        setAddYearError(null)
                        setIsAddModalOpen(true)
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 transition-colors shadow-xs cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Academic Year</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Department-Level Tabs: Overview | Faculty */}
              <div className="bg-white rounded-2xl border border-slate-200 p-1.5 shadow-xs flex items-center gap-1.5 w-full sm:w-fit">
                <button
                  type="button"
                  onClick={handleSelectOverview}
                  className={`flex-1 sm:flex-initial px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-2 ${
                    deptView === 'overview'
                      ? 'bg-green-100 text-green-800 border border-green-300 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                  }`}
                >
                  <Layers className={`w-3.5 h-3.5 ${deptView === 'overview' ? 'text-green-700' : 'text-slate-400'}`} />
                  <span>Overview</span>
                </button>
                <button
                  type="button"
                  onClick={handleSelectFaculty}
                  className={`flex-1 sm:flex-initial px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-2 ${
                    deptView === 'faculty'
                      ? 'bg-green-100 text-green-800 border border-green-300 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                  }`}
                >
                  <GraduationCap className={`w-3.5 h-3.5 ${deptView === 'faculty' ? 'text-green-700' : 'text-slate-400'}`} />
                  <span>Faculty</span>
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[10px] font-semibold ${
                      deptView === 'faculty' ? 'bg-green-200 text-green-900' : 'bg-slate-200 text-slate-700'
                    }`}
                  >
                    {deptFacultyCount}
                  </span>
                </button>
              </div>

              {deptView === 'faculty' ? (
                <DepartmentFacultyTab
                  department={department}
                  years={years}
                  facultyList={facultyList}
                  isLoading={isLoadingFaculty}
                  error={facultyError}
                  onReloadFaculty={loadFaculty}
                  onAlert={setAlertBanner}
                />
              ) : (
                <>
              {/* Metrics Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {/* 1. Total Student Strength */}
                <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs flex flex-col justify-between">
                  <div className="flex items-center justify-between text-slate-500 mb-2">
                    <span className="text-xs font-bold uppercase tracking-wider">
                      Total Student Strength
                    </span>
                    <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center">
                      <Users className="w-4 h-4" />
                    </div>
                  </div>
                  <div>
                    <div className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
                      {totalStudentStrength}
                    </div>
                    <p className="text-[11px] text-slate-500 mt-1">
                      {deptStudents.length > 0
                        ? `${deptStudents.length} enrolled student records across configured academic years`
                        : totalStudentStrength > 0
                        ? `Calculated from ${classBreakdown.length} active class section${classBreakdown.length === 1 ? '' : 's'}`
                        : 'No student records configured for this department yet'}
                    </p>
                  </div>
                </div>

                {/* 2. Male Student Count */}
                <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs flex flex-col justify-between">
                  <div className="flex items-center justify-between text-slate-500 mb-2">
                    <span className="text-xs font-bold uppercase tracking-wider">
                      Male Students
                    </span>
                    <span className="text-[10px] font-bold text-amber-700 bg-amber-50 border border-amber-200 px-1.5 py-0.5 rounded">
                      Not Tracked
                    </span>
                  </div>
                  <div>
                    <div className="text-xl sm:text-2xl font-bold text-slate-400">
                      Unavailable
                    </div>
                    <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">
                      Gender attributes are not stored in the current student database schema.
                    </p>
                  </div>
                </div>

                {/* 3. Female Student Count */}
                <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs flex flex-col justify-between">
                  <div className="flex items-center justify-between text-slate-500 mb-2">
                    <span className="text-xs font-bold uppercase tracking-wider">
                      Female Students
                    </span>
                    <span className="text-[10px] font-bold text-amber-700 bg-amber-50 border border-amber-200 px-1.5 py-0.5 rounded">
                      Not Tracked
                    </span>
                  </div>
                  <div>
                    <div className="text-xl sm:text-2xl font-bold text-slate-400">
                      Unavailable
                    </div>
                    <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">
                      Gender attributes are not stored in the current student database schema.
                    </p>
                  </div>
                </div>

                {/* 4. Academic Years Configured */}
                <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs flex flex-col justify-between">
                  <div className="flex items-center justify-between text-slate-500 mb-2">
                    <span className="text-xs font-bold uppercase tracking-wider">
                      Academic Years
                    </span>
                    <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-700 flex items-center justify-center">
                      <GraduationCap className="w-4 h-4" />
                    </div>
                  </div>
                  <div>
                    <div className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
                      {years.length}
                    </div>
                    <p className="text-[11px] text-slate-500 mt-1">
                      {years.length === 0
                        ? '0 configured (Add years via the left sidebar)'
                        : `${years.length} progression level${years.length === 1 ? '' : 's'} configured`}
                    </p>
                  </div>
                </div>
              </div>

              {/* Student Strength by Configured Academic Year Section */}
              <div className="bg-white rounded-3xl border border-slate-200 shadow-xs overflow-hidden">
                <div className="p-5 sm:p-6 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h2 className="text-base font-bold text-slate-900">
                      Student Strength by Academic Year
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Student distribution across academic years configured in the sidebar.
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setNewYearName('')
                      setAddYearError(null)
                      setIsAddModalOpen(true)
                    }}
                    className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 hover:text-emerald-800 bg-emerald-50 hover:bg-emerald-100/70 px-3 py-1.5 rounded-xl border border-emerald-200 transition-colors self-start sm:self-auto cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Year</span>
                  </button>
                </div>

                <div className="p-5 sm:p-6">
                  {years.length === 0 ? (
                    <div className="py-10 text-center space-y-4 max-w-md mx-auto">
                      <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
                        <GraduationCap className="w-6 h-6" />
                      </div>
                      <div>
                        <h3 className="text-sm font-bold text-slate-800">
                          No Academic Years Configured
                        </h3>
                        <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                          Add academic years for {department.name} such as First Year, Second Year, Third Year, or Fourth Year.
                        </p>
                      </div>

                      {/* Quick Add Suggestion Chips */}
                      {availableExampleYears.length > 0 && (
                        <div className="pt-2">
                          <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block mb-2">
                            Quick Add Example Years
                          </span>
                          <div className="flex flex-wrap justify-center gap-2">
                            {availableExampleYears.map((example) => (
                              <button
                                key={example}
                                type="button"
                                onClick={() => handleQuickAddExample(example)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-slate-50 hover:bg-emerald-50 text-slate-700 hover:text-emerald-800 border border-slate-200 hover:border-emerald-300 transition-all cursor-pointer shadow-2xs"
                              >
                                <Plus className="w-3 h-3 text-emerald-600" />
                                <span>{example}</span>
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="border-b border-slate-100 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                            <th className="py-3 px-4">Academic Year</th>
                            <th className="py-3 px-4">Configuration Status</th>
                            <th className="py-3 px-4">Student Count</th>
                            <th className="py-3 px-4 text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {years.map((year) => {
                            const yearStudentCount = deptStudents.filter(
                              (s) => s.yearId === year.id
                            ).length

                            return (
                              <tr
                                key={year.id}
                                className="hover:bg-slate-50/70 transition-colors group"
                              >
                                <td className="py-3.5 px-4 font-bold text-slate-900 flex items-center gap-2.5">
                                  <div className="w-7 h-7 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
                                    <GraduationCap className="w-3.5 h-3.5" />
                                  </div>
                                  <span>{year.name}</span>
                                </td>
                                <td className="py-3.5 px-4">
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                                    <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                                    Active Year
                                  </span>
                                </td>
                                <td className="py-3.5 px-4">
                                  {yearStudentCount > 0 ? (
                                    <div className="flex items-center gap-1.5">
                                      <span className="font-extrabold text-slate-900">
                                        {yearStudentCount}
                                      </span>
                                      <span className="text-[10px] font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                                        Enrolled
                                      </span>
                                    </div>
                                  ) : (
                                    <div className="flex items-center gap-1.5">
                                      <span className="font-semibold text-slate-400">0</span>
                                      <span className="text-[10px] font-medium text-slate-400 bg-slate-100 border border-slate-200 px-1.5 py-0.5 rounded">
                                        No students
                                      </span>
                                    </div>
                                  )}
                                </td>
                                <td className="py-3.5 px-4 text-right">
                                  <div className="inline-flex items-center gap-2">
                                    <button
                                      type="button"
                                      onClick={() => handleSelectYear(year.id)}
                                      className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-700 hover:text-emerald-700 bg-white hover:bg-emerald-50 px-2.5 py-1 rounded-lg border border-slate-200 hover:border-emerald-300 transition-colors shadow-2xs cursor-pointer"
                                    >
                                      <span>Open Workspace</span>
                                      <ChevronRight className="w-3 h-3" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleOpenRename(year)}
                                      className="p-1 text-slate-400 hover:text-emerald-700 hover:bg-emerald-50 rounded transition-colors cursor-pointer"
                                      title={`Rename ${year.name}`}
                                      aria-label={`Rename ${year.name}`}
                                    >
                                      <Edit2 className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleOpenDelete(year)}
                                      className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded transition-colors cursor-pointer"
                                      title={`Remove ${year.name}`}
                                      aria-label={`Remove ${year.name}`}
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            )
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>

              {/* Data Model & Schema Transparency Alert Box */}
              <div className="bg-green-50 text-green-900 border border-green-300 rounded-3xl p-5 sm:p-6 shadow-xs space-y-3">
                <div className="flex items-start gap-3">
                  <div className="p-2 rounded-xl bg-green-100 text-amber-600 border border-green-200 shrink-0">
                    <Info className="w-5 h-5" />
                  </div>
                  <div className="space-y-1">
                    <h3 className="text-sm font-bold text-green-900">
                      Data Model & Analytics Architecture Note
                    </h3>
                    <p className="text-xs text-green-800/80 leading-relaxed">
                      This Department Dashboard reflects live data from the existing database schema without destructive changes:
                    </p>
                    <ul className="text-xs text-green-800/80 space-y-1.5 list-disc pl-4 pt-1">
                      <li>
                        <strong className="text-green-950">Department-Specific Academic Years:</strong> Persisted using the application's department metadata storage pattern, fully scoped to this department ({department.id}).
                      </li>
                      <li>
                        <strong className="text-green-950">Total Student Strength:</strong> Calculated dynamically from enrolled student records ({deptStudents.length} students).
                      </li>
                      <li>
                        <strong className="text-green-950">Gender Distribution:</strong> Marked as <span className="text-amber-700 font-semibold">Unavailable</span> because neither <code className="text-green-900 bg-green-100 border border-green-200 px-1 py-0.5 rounded">students</code> nor <code className="text-green-900 bg-green-100 border border-green-200 px-1 py-0.5 rounded">student_profiles</code> tables include gender fields.
                      </li>
                      <li>
                        <strong className="text-green-950">Year-to-Student Mapping:</strong> Student records are generated and scoped by department and academic year tier.
                      </li>
                    </ul>
                  </div>
                </div>
              </div>
                </>
              )}
            </div>
          ) : (
            /* ========================================================= */
            /* VIEW B: ACADEMIC YEAR DETAIL WITH 3 TABS (selectedYearId !== null) */
            /* ========================================================= */
            <div className="space-y-6">
              {/* Year Header Banner */}
              <div className="bg-white rounded-3xl border border-slate-200/80 p-5 sm:p-7 shadow-xs">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-center gap-4">
                    <div className="w-14 h-14 rounded-2xl bg-emerald-700 text-white flex items-center justify-center font-bold shadow-xs shrink-0">
                      <GraduationCap className="w-7 h-7" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2.5 flex-wrap">
                        <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
                          {selectedYear?.name}
                        </h1>
                        <span className="text-xs font-semibold text-emerald-800 bg-emerald-50 px-2.5 py-0.5 rounded-lg border border-emerald-200">
                          {department.name} ({department.code || 'DEPT'})
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 mt-1">
                        Academic Year Configuration Workspace • Dedicated Department Stage
                      </p>
                    </div>
                  </div>

                  {/* Actions for this Academic Year */}
                  <div className="flex items-center gap-2 flex-wrap">
                    <button
                      type="button"
                      onClick={() => selectedYear && handleOpenRename(selectedYear)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold text-slate-700 hover:text-slate-900 bg-slate-100 hover:bg-slate-200/80 border border-slate-200 transition-colors cursor-pointer"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                      <span>Rename Year</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => selectedYear && handleOpenDelete(selectedYear)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold text-rose-600 hover:text-rose-700 bg-rose-50 hover:bg-rose-100/80 border border-rose-200 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Remove Year</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleSelectOverview}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold text-green-800 bg-green-100 hover:bg-green-200 border border-green-300 transition-colors shadow-xs cursor-pointer"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span>Return to Overview</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Top Navigation Bar: Three Tabs */}
              <div className="flex border-b border-slate-200 gap-2 overflow-x-auto pb-1">
                {/* Tab 1: Students */}
                <button
                  type="button"
                  onClick={() => handleTabChange('students')}
                  className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-2 shrink-0 ${
                    yearActiveTab === 'students'
                      ? 'bg-green-100 text-green-800 border border-green-300 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                  }`}
                >
                  <Users className="w-4 h-4" />
                  <span>Students</span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                      yearActiveTab === 'students'
                        ? 'bg-green-200 text-green-900'
                        : 'bg-slate-200 text-slate-700'
                    }`}
                  >
                    {currentYearStudents.length}
                  </span>
                </button>

                {/* Tab 2: Subjects */}
                <button
                  type="button"
                  onClick={() => handleTabChange('subjects')}
                  className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-2 shrink-0 ${
                    yearActiveTab === 'subjects'
                      ? 'bg-green-100 text-green-800 border border-green-300 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                  }`}
                >
                  <BookOpen className="w-4 h-4" />
                  <span>Subjects</span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                      yearActiveTab === 'subjects'
                        ? 'bg-green-200 text-green-900'
                        : 'bg-slate-200 text-slate-700'
                    }`}
                  >
                    {yearSubjects.length}
                  </span>
                </button>

                {/* Tab 3: Classes */}
                <button
                  type="button"
                  onClick={() => handleTabChange('classes')}
                  className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-2 shrink-0 ${
                    yearActiveTab === 'classes'
                      ? 'bg-green-100 text-green-800 border border-green-300 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                  }`}
                >
                  <Layers className="w-4 h-4" />
                  <span>Classes</span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                      yearActiveTab === 'classes'
                        ? 'bg-green-200 text-green-900'
                        : 'bg-slate-200 text-slate-700'
                    }`}
                  >
                    {yearClasses.length}
                  </span>
                </button>
              </div>

              {/* ========================================================= */}
              {/* TAB CONTENT 1: STUDENTS (Generate & Add from Range) */}
              {/* ========================================================= */}
              {yearActiveTab === 'students' && (
                <div className="space-y-4">
                  {/* Action Bar with Three Add Buttons */}
                  <div className="bg-white rounded-3xl border border-slate-200 p-5 shadow-xs space-y-4">
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                      <div>
                        <h2 className="text-base font-bold text-slate-900">
                          Students Roster
                        </h2>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Enrolled student records for <strong className="text-slate-800">{department.name}</strong> • <strong className="text-slate-800">{selectedYear?.name}</strong>.
                        </p>
                      </div>

                      {/* Three Buttons for Generating Students */}
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleOpenStudentModal('regular')}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold text-green-800 bg-green-100 hover:bg-green-200 active:bg-green-300 border border-green-300 transition-colors shadow-xs cursor-pointer"
                        >
                          <UserPlus className="w-3.5 h-3.5 text-emerald-400" />
                          <span>Add Students</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleOpenStudentModal('lateral')}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold text-blue-800 bg-blue-50 hover:bg-blue-100 border border-blue-200 transition-colors shadow-2xs cursor-pointer"
                        >
                          <UserPlus className="w-3.5 h-3.5 text-blue-600" />
                          <span>Add Lateral Entry Students</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleOpenStudentModal('transfer')}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold text-purple-800 bg-purple-50 hover:bg-purple-100 border border-purple-200 transition-colors shadow-2xs cursor-pointer"
                        >
                          <UserPlus className="w-3.5 h-3.5 text-purple-600" />
                          <span>Add Transfer Entry Students</span>
                        </button>

                        {currentYearStudents.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setIsBulkNamesModalOpen(true)}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-200 transition-colors shadow-2xs cursor-pointer"
                          >
                            <Upload className="w-3.5 h-3.5 text-emerald-700" />
                            <span>Bulk Assign Names</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Stats & Filter Bar */}
                    <div className="pt-3 border-t border-slate-100 flex flex-col md:flex-row md:items-center justify-between gap-3">
                      {/* Summary badges */}
                      <div className="flex items-center gap-2 flex-wrap text-xs">
                        <span className="font-semibold text-slate-500">Summary:</span>
                        <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-800 font-bold border border-slate-200">
                          Total: {currentYearStudents.length}
                        </span>
                        <span className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-800 font-semibold border border-emerald-200">
                          Regular: {regularCount}
                        </span>
                        <span className="px-2.5 py-1 rounded-lg bg-blue-50 text-blue-800 font-semibold border border-blue-200">
                          Lateral: {lateralCount}
                        </span>
                        <span className="px-2.5 py-1 rounded-lg bg-purple-50 text-purple-800 font-semibold border border-purple-200">
                          Transfer: {transferCount}
                        </span>
                      </div>

                      {/* Search & Entry Type Filter */}
                      <div className="flex items-center gap-2 flex-wrap">
                        <div className="relative">
                          <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                          <input
                            type="text"
                            value={studentSearchQuery}
                            onChange={(e) => {
                              setStudentSearchQuery(e.target.value)
                              setStudentPage(1)
                            }}
                            placeholder="Search roll, name, contact..."
                            className="pl-8 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900 w-48 sm:w-56"
                          />
                        </div>

                        <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200 text-xs">
                          <Filter className="w-3 h-3 text-slate-400 ml-1.5" />
                          <select
                            value={studentTypeFilter}
                            onChange={(e) => {
                              setStudentTypeFilter(e.target.value as any)
                              setStudentPage(1)
                            }}
                            className="bg-transparent text-xs font-semibold text-slate-700 py-0.5 px-1.5 focus:outline-none cursor-pointer"
                          >
                            <option value="all">All Entries</option>
                            <option value="regular">Regular</option>
                            <option value="lateral">Lateral</option>
                            <option value="transfer">Transfer</option>
                          </select>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Student List Content */}
                  {currentYearStudents.length === 0 ? (
                    <div className="bg-white rounded-3xl border border-dashed border-slate-300 p-8 sm:p-12 text-center space-y-4">
                      <div className="w-14 h-14 rounded-2xl bg-emerald-50 text-emerald-700 flex items-center justify-center mx-auto shadow-xs">
                        <Users className="w-7 h-7" />
                      </div>
                      <div className="max-w-md mx-auto space-y-1">
                        <h3 className="text-sm font-bold text-slate-900">
                          No Students Added Yet
                        </h3>
                        <p className="text-xs text-slate-500 leading-relaxed">
                          No student records have been generated for {department.name} - {selectedYear?.name}.
                          Click any of the three buttons above to generate student records from a roll-number range.
                        </p>
                      </div>

                      <div className="flex flex-wrap justify-center gap-2 pt-2">
                        <button
                          type="button"
                          onClick={() => handleOpenStudentModal('regular')}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-green-800 bg-green-100 hover:bg-green-200 border border-green-300 transition-colors shadow-xs cursor-pointer"
                        >
                          <UserPlus className="w-3.5 h-3.5 text-emerald-400" />
                          <span>Add Students</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenStudentModal('lateral')}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-blue-800 bg-blue-50 hover:bg-blue-100 border border-blue-200 transition-colors shadow-2xs cursor-pointer"
                        >
                          <UserPlus className="w-3.5 h-3.5 text-blue-600" />
                          <span>Add Lateral Entry</span>
                        </button>
                      </div>
                    </div>
                  ) : filteredStudents.length === 0 ? (
                    <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-slate-500">
                      <p className="text-xs font-semibold">
                        No students found matching your search or filter.
                      </p>
                    </div>
                  ) : (
                    <div className="bg-white rounded-3xl border border-slate-200 shadow-xs overflow-hidden">
                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse text-xs">
                          <thead>
                            <tr className="border-b border-slate-100 text-[11px] font-bold uppercase tracking-wider text-slate-400 bg-slate-50/50">
                              <th className="py-3 px-4 w-12 text-center">#</th>
                              <th className="py-3 px-4">Roll Number</th>
                              <th className="py-3 px-4">Name</th>
                              <th className="py-3 px-4">Contact</th>
                              <th className="py-3 px-4">Entry Type</th>
                              <th className="py-3 px-4">Department & Year</th>
                              <th className="py-3 px-4">Date Added</th>
                              <th className="py-3 px-4 text-right">Actions</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {paginatedStudents.map((std, idx) => {
                              const globalIndex =
                                (studentPage - 1) * studentsPerPage + idx + 1

                              return (
                                <tr
                                  key={std.id}
                                  className="hover:bg-slate-50/70 transition-colors group"
                                >
                                  <td className="py-3 px-4 text-center font-mono text-slate-400">
                                    {globalIndex}
                                  </td>
                                  <td className="py-3 px-4 font-mono font-bold text-slate-900">
                                    <span className="px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200/80">
                                      {std.rollNumber}
                                    </span>
                                  </td>
                                  <td className="py-3 px-4 min-w-[180px]">
                                    {inlineEditingStudentId === std.id ? (
                                      <div className="flex items-center gap-1">
                                        <input
                                          type="text"
                                          value={inlineNameValue}
                                          onChange={(e) => setInlineNameValue(e.target.value)}
                                          onKeyDown={(e) => {
                                            if (e.key === 'Enter') {
                                              e.preventDefault()
                                              handleSaveInlineNameEdit(std)
                                            } else if (e.key === 'Escape') {
                                              e.preventDefault()
                                              handleCancelInlineNameEdit()
                                            }
                                          }}
                                          placeholder="Enter full name..."
                                          disabled={isSavingInlineName}
                                          autoFocus
                                          className="w-full min-w-[130px] px-2.5 py-1 bg-white border border-emerald-400 rounded-lg text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                                        />
                                        <button
                                          type="button"
                                          onClick={() => handleSaveInlineNameEdit(std)}
                                          disabled={isSavingInlineName}
                                          className="p-1 text-emerald-700 hover:bg-emerald-100 rounded-md cursor-pointer disabled:opacity-50"
                                          title="Save name"
                                          aria-label={`Save name for ${std.rollNumber}`}
                                        >
                                          {isSavingInlineName ? (
                                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                          ) : (
                                            <Check className="w-3.5 h-3.5" />
                                          )}
                                        </button>
                                        <button
                                          type="button"
                                          onClick={handleCancelInlineNameEdit}
                                          disabled={isSavingInlineName}
                                          className="p-1 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-md cursor-pointer disabled:opacity-50"
                                          title="Cancel"
                                          aria-label="Cancel editing name"
                                        >
                                          <X className="w-3.5 h-3.5" />
                                        </button>
                                      </div>
                                    ) : std.name ? (
                                      <button
                                        type="button"
                                        onClick={() => handleStartInlineNameEdit(std)}
                                        className="font-semibold text-slate-900 hover:text-emerald-700 cursor-pointer inline-flex items-center gap-1.5 text-left group/edit"
                                        title={`Click to edit name for ${std.rollNumber}`}
                                      >
                                        <span>{std.name}</span>
                                        <Edit2 className="w-3 h-3 opacity-0 group-hover/edit:opacity-100 text-emerald-600 shrink-0 transition-opacity" />
                                      </button>
                                    ) : (
                                      <button
                                        type="button"
                                        onClick={() => handleStartInlineNameEdit(std)}
                                        className="text-slate-400 italic text-[11px] hover:text-emerald-700 cursor-pointer inline-flex items-center gap-1 group/edit"
                                        title={`Add name for ${std.rollNumber}`}
                                      >
                                        <span>—</span>
                                        <span className="opacity-0 group-hover/edit:opacity-100 text-[10px] text-emerald-600 not-italic font-medium underline">
                                          Add name
                                        </span>
                                      </button>
                                    )}
                                  </td>
                                  <td className="py-3 px-4">
                                    {std.contact ? (
                                      <span className="font-mono text-slate-700 bg-slate-50 px-2 py-0.5 rounded border border-slate-200/60 text-[11px]">
                                        {std.contact}
                                      </span>
                                    ) : (
                                      <button
                                        type="button"
                                        onClick={() => handleOpenEditStudent(std)}
                                        className="text-slate-400 italic text-[11px] hover:text-emerald-700 cursor-pointer inline-flex items-center gap-1 group/edit"
                                        title={`Add contact for ${std.rollNumber}`}
                                      >
                                        <span>—</span>
                                        <span className="opacity-0 group-hover/edit:opacity-100 text-[10px] text-emerald-600 not-italic font-medium underline">
                                          Add contact
                                        </span>
                                      </button>
                                    )}
                                  </td>
                                  <td className="py-3 px-4">
                                    {std.entryType === 'lateral' ? (
                                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-blue-50 text-blue-800 border border-blue-200">
                                        Lateral Entry
                                      </span>
                                    ) : std.entryType === 'transfer' ? (
                                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-purple-50 text-purple-800 border border-purple-200">
                                        Transfer Entry
                                      </span>
                                    ) : (
                                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                                        Regular
                                      </span>
                                    )}
                                  </td>
                                  <td className="py-3 px-4 text-slate-600">
                                    <span>{department.name}</span>
                                    <span className="text-slate-300 mx-1">•</span>
                                    <span className="font-semibold text-slate-800">
                                      {selectedYear?.name}
                                    </span>
                                  </td>
                                  <td className="py-3 px-4 text-slate-400 text-[11px]">
                                    {new Date(std.createdAt).toLocaleDateString('en-US', {
                                      month: 'short',
                                      day: 'numeric',
                                      year: 'numeric',
                                    })}
                                  </td>
                                  <td className="py-3 px-4 text-right">
                                    <div className="flex items-center justify-end gap-1">
                                      <button
                                        type="button"
                                        onClick={() => handleOpenEditStudent(std)}
                                        className="p-1.5 text-slate-400 hover:text-emerald-700 hover:bg-emerald-50 rounded-lg transition-colors cursor-pointer"
                                        title={`Edit details for ${std.rollNumber}`}
                                        aria-label={`Edit details for ${std.rollNumber}`}
                                      >
                                        <Edit2 className="w-3.5 h-3.5" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setDeleteTargetStudent(std)}
                                        className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                                        title={`Remove student ${std.rollNumber}`}
                                        aria-label={`Remove student ${std.rollNumber}`}
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    </div>
                                  </td>
                                </tr>
                              )
                            })}
                          </tbody>
                        </table>
                      </div>

                      {/* Pagination Bar */}
                      {totalPages > 1 && (
                        <div className="p-3.5 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500 bg-slate-50/50">
                          <div>
                            Showing{' '}
                            <span className="font-bold text-slate-800">
                              {(studentPage - 1) * studentsPerPage + 1}
                            </span>{' '}
                            to{' '}
                            <span className="font-bold text-slate-800">
                              {Math.min(studentPage * studentsPerPage, filteredStudents.length)}
                            </span>{' '}
                            of{' '}
                            <span className="font-bold text-slate-800">
                              {filteredStudents.length}
                            </span>{' '}
                            students
                          </div>

                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => setStudentPage((p) => Math.max(1, p - 1))}
                              disabled={studentPage === 1}
                              className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white disabled:opacity-40 hover:bg-slate-50 font-semibold"
                            >
                              Previous
                            </button>
                            <span className="px-2 font-mono font-bold text-slate-700">
                              {studentPage} / {totalPages}
                            </span>
                            <button
                              type="button"
                              onClick={() => setStudentPage((p) => Math.min(totalPages, p + 1))}
                              disabled={studentPage === totalPages}
                              className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white disabled:opacity-40 hover:bg-slate-50 font-semibold"
                            >
                              Next
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* ========================================================= */}
              {/* TAB CONTENT 2: SUBJECTS (Curriculum Workspace) */}
              {/* ========================================================= */}
              {yearActiveTab === 'subjects' && (
                <div className="space-y-4">
                  {/* Action Bar */}
                  <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <h2 className="text-base font-bold text-slate-900">
                        {selectedYear?.name} Subjects & Curriculum
                      </h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Subjects and course curriculum configured for <strong className="text-slate-800">{department.name}</strong> • <strong className="text-slate-800">{selectedYear?.name}</strong>.
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={handleOpenAddSubject}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 transition-colors shadow-xs self-start sm:self-auto cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>+ Add Subject</span>
                    </button>
                  </div>

                  {/* Subjects Area */}
                  {isLoadingSubjects ? (
                    <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center text-slate-500">
                      <Loader2 className="w-6 h-6 animate-spin text-emerald-600 mx-auto mb-2" />
                      <p className="text-xs font-semibold">Loading subjects for {selectedYear?.name}...</p>
                    </div>
                  ) : subjectsError ? (
                    <div className="bg-white rounded-2xl border border-rose-200 p-6 text-center text-rose-700 space-y-2">
                      <AlertCircle className="w-6 h-6 text-rose-600 mx-auto mb-1" />
                      <p className="text-xs font-semibold">{subjectsError}</p>
                      <button
                        type="button"
                        onClick={() => departmentId && selectedYearId && loadSubjectsForYear(departmentId, selectedYearId)}
                        className="text-xs font-bold text-slate-700 underline hover:text-slate-900 cursor-pointer"
                      >
                        Try Again
                      </button>
                    </div>
                  ) : yearSubjects.length === 0 ? (
                    <div className="bg-white rounded-3xl border border-dashed border-slate-300 p-8 sm:p-12 text-center space-y-4">
                      <div className="w-14 h-14 rounded-2xl bg-amber-50 text-amber-700 flex items-center justify-center mx-auto shadow-2xs">
                        <BookOpen className="w-7 h-7" />
                      </div>
                      <div className="max-w-md mx-auto space-y-1">
                        <h3 className="text-sm font-bold text-slate-900">
                          No Subjects Configured Yet
                        </h3>
                        <p className="text-xs text-slate-500 leading-relaxed">
                          No subjects are currently configured for {department.name} • {selectedYear?.name}.
                          Click "+ Add Subject" below to add courses to this year's curriculum.
                        </p>
                      </div>

                      <div>
                        <button
                          type="button"
                          onClick={handleOpenAddSubject}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-green-800 bg-green-100 hover:bg-green-200 border border-green-300 transition-colors shadow-xs cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>+ Add First Subject</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                      {yearSubjects.map((sub) => (
                        <div
                          key={sub.id}
                          className="group bg-white border border-slate-200 hover:border-amber-400 hover:shadow-sm rounded-2xl p-4 sm:p-5 shadow-xs transition-all flex flex-col justify-between gap-3"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-3 min-w-0 flex-1">
                              <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center font-bold text-xs shrink-0 shadow-2xs group-hover:bg-amber-100 transition-colors">
                                <BookOpen className="w-5 h-5 text-amber-700" />
                              </div>
                              <div className="min-w-0 flex-1">
                                <h3
                                  className="text-sm font-bold text-slate-900 truncate group-hover:text-amber-950 transition-colors"
                                  title={sub.name}
                                >
                                  {sub.name}
                                </h3>
                                <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                                  {sub.code ? (
                                    <span className="text-[10px] font-mono font-bold text-indigo-700 bg-indigo-50 px-1.5 py-0.5 rounded border border-indigo-200">
                                      {sub.code}
                                    </span>
                                  ) : (
                                    <span className="text-[10px] text-slate-400 bg-slate-50 px-1.5 py-0.5 rounded border border-slate-200">
                                      No Code
                                    </span>
                                  )}
                                  <span className="text-[10px] font-semibold text-slate-600 bg-slate-100 px-1.5 py-0.5 rounded border border-slate-200">
                                    {selectedYear?.name}
                                  </span>
                                </div>
                              </div>
                            </div>

                            <button
                              type="button"
                              onClick={() => handleOpenDeleteSubject(sub)}
                              className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                              title={`Remove ${sub.name}`}
                              aria-label={`Remove ${sub.name}`}
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>

                          <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-400">
                            <span>Added</span>
                            <span>
                              {new Date(sub.createdAt).toLocaleDateString('en-US', {
                                month: 'short',
                                day: 'numeric',
                                year: 'numeric',
                              })}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* ========================================================= */}
              {/* TAB CONTENT 3: CLASSES (Active Configuration Workspace) */}
              {/* ========================================================= */}
              {yearActiveTab === 'classes' && (
                <div className="space-y-4">
                  {/* Action Bar */}
                  <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <h2 className="text-base font-bold text-slate-900">
                        Configured Classes
                      </h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Classes and sections configured for <strong className="text-slate-800">{department.name}</strong> • <strong className="text-slate-800">{selectedYear?.name}</strong>.
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={handleOpenAddClass}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 transition-colors shadow-xs self-start sm:self-auto cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>+ Add Class</span>
                    </button>
                  </div>

                  {/* Classes List / Grid Area */}
                  {isLoadingClasses || isLoadingCRProfiles ? (
                    <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center text-slate-500">
                      <Loader2 className="w-6 h-6 animate-spin text-emerald-600 mx-auto mb-2" />
                      <p className="text-xs font-semibold">Loading configured classes & CR accounts...</p>
                    </div>
                  ) : classesError ? (
                    <div className="bg-white rounded-2xl border border-rose-200 p-6 text-center text-rose-700 space-y-2">
                      <AlertCircle className="w-6 h-6 text-rose-600 mx-auto mb-1" />
                      <p className="text-xs font-semibold">{classesError}</p>
                      <button
                        type="button"
                        onClick={() => departmentId && selectedYearId && loadClassesForYear(departmentId, selectedYearId)}
                        className="text-xs font-bold text-slate-700 underline hover:text-slate-900"
                      >
                        Try Again
                      </button>
                    </div>
                  ) : yearClasses.length === 0 ? (
                    <div className="bg-white rounded-3xl border border-dashed border-slate-300 p-8 sm:p-12 text-center space-y-4">
                      <div className="w-14 h-14 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
                        <Layers className="w-7 h-7" />
                      </div>
                      <div className="max-w-md mx-auto space-y-1">
                        <h3 className="text-sm font-bold text-slate-900">
                          No Classes Configured Yet
                        </h3>
                        <p className="text-xs text-slate-500 leading-relaxed">
                          No classes are currently configured for {department.name} - {selectedYear?.name}.
                          Click "+ Add Class" below to create the first class (e.g. {department.code || 'CSE'}-A or Section 1).
                        </p>
                      </div>

                      <div>
                        <button
                          type="button"
                          onClick={handleOpenAddClass}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-green-800 bg-green-100 hover:bg-green-200 border border-green-300 transition-colors shadow-xs cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>+ Add First Class</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                      {yearClasses.map((cls) => {
                        const matchedCR = getCRForClass(cls)
                        return (
                          <div
                            key={cls.id}
                            onClick={() => handleOpenClassDetail(cls)}
                            className="group bg-white border border-slate-200 hover:border-emerald-400 hover:shadow-md rounded-2xl p-4 sm:p-5 shadow-xs transition-all flex flex-col justify-between gap-3.5 cursor-pointer relative"
                          >
                            {/* Class Card Header with Actions */}
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex items-center gap-3 min-w-0 flex-1">
                                <div className="w-10 h-10 rounded-xl bg-green-100 text-green-800 border border-green-300 flex items-center justify-center font-bold text-xs shrink-0 shadow-2xs group-hover:bg-green-200 transition-colors">
                                  <Layers className="w-5 h-5 text-emerald-400" />
                                </div>
                                <div className="min-w-0 flex-1">
                                  <h3
                                    className="text-sm font-bold text-slate-900 truncate group-hover:text-emerald-950 transition-colors"
                                    title={cls.name}
                                  >
                                    {cls.name}
                                  </h3>
                                  <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                                    <span className="text-[10px] font-semibold text-slate-600 bg-slate-100 px-1.5 py-0.5 rounded border border-slate-200">
                                      {department.code || department.name}
                                    </span>
                                    <span className="text-[10px] font-semibold text-emerald-800 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">
                                      {selectedYear?.name}
                                    </span>
                                  </div>
                                </div>
                              </div>

                              {/* Top-Right Corner Action Buttons: Edit, Settings, Delete */}
                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation()
                                    handleOpenRenameClass(cls)
                                  }}
                                  className="p-1.5 text-slate-500 hover:text-emerald-700 hover:bg-emerald-50 rounded-lg transition-colors cursor-pointer"
                                  title={`Rename ${cls.name}`}
                                  aria-label={`Rename ${cls.name}`}
                                >
                                  <Edit2 className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation()
                                    handleOpenClassSettings(cls)
                                  }}
                                  className="p-1.5 text-slate-500 hover:text-blue-700 hover:bg-blue-50 rounded-lg transition-colors cursor-pointer"
                                  title={`Configure students for ${cls.name}`}
                                  aria-label={`Configure students for ${cls.name}`}
                                >
                                  <Settings className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation()
                                    handleOpenDeleteClass(cls)
                                  }}
                                  className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                                  title={`Remove ${cls.name}`}
                                  aria-label={`Remove ${cls.name}`}
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            </div>

                            {/* Class Card Body: Configured Ranges & Student Count */}
                            <div className="pt-2 border-t border-slate-100 space-y-2">
                              {cls.regularFirstRoll && cls.regularLastRoll ? (
                                <div className="space-y-1.5">
                                  <div className="flex items-center justify-between text-[11px]">
                                    <span className="text-slate-500 font-medium">Assigned:</span>
                                    <span className="font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                                      {cls.studentCount || cls.assignedRollNumbers?.length || 0} Students
                                    </span>
                                  </div>
                                  <div className="bg-slate-50/80 rounded-xl p-2.5 border border-slate-200/80 space-y-1 text-[11px] font-mono">
                                    <div className="flex items-center justify-between text-slate-700">
                                      <span className="text-[10px] font-sans font-semibold text-slate-500">Regular:</span>
                                      <span className="font-bold text-slate-900 truncate ml-1">{cls.regularFirstRoll} → {cls.regularLastRoll}</span>
                                    </div>
                                    {cls.lateralFirstRoll && cls.lateralLastRoll && (
                                      <div className="flex items-center justify-between text-slate-700">
                                        <span className="text-[10px] font-sans font-semibold text-blue-600">Lateral:</span>
                                        <span className="font-bold text-blue-900 truncate ml-1">{cls.lateralFirstRoll} → {cls.lateralLastRoll}</span>
                                      </div>
                                    )}
                                    {cls.transferFirstRoll && cls.transferLastRoll && (
                                      <div className="flex items-center justify-between text-slate-700">
                                        <span className="text-[10px] font-sans font-semibold text-purple-600">Transfer:</span>
                                        <span className="font-bold text-purple-900 truncate ml-1">{cls.transferFirstRoll} → {cls.transferLastRoll}</span>
                                      </div>
                                    )}
                                  </div>
                                </div>
                              ) : (
                                <div className="bg-amber-50/60 rounded-xl p-2.5 border border-amber-200/70 text-center space-y-1">
                                  <div className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-800">
                                    <Info className="w-3.5 h-3.5" />
                                    <span>Students Not Configured</span>
                                  </div>
                                  <p className="text-[10px] text-amber-700">Click Settings to assign student roll numbers</p>
                                </div>
                              )}

                              {/* CR Credentials Status Indicator */}
                              <div className="flex items-center justify-between text-[11px] pt-1.5 border-t border-slate-100">
                                <span className="text-slate-500 font-medium">CR Account:</span>
                                {matchedCR ? (
                                  <span className="inline-flex items-center gap-1 font-bold text-emerald-800 bg-emerald-50 border border-emerald-200/80 px-2 py-0.5 rounded-full">
                                    <ShieldCheck className="w-3 h-3 text-emerald-600 shrink-0" />
                                    <span className="truncate">@{matchedCR.username}</span>
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 font-medium text-slate-500 bg-slate-100 border border-slate-200/80 px-2 py-0.5 rounded-full">
                                    <KeyRound className="w-3 h-3 text-slate-400 shrink-0" />
                                    <span>Not Configured</span>
                                  </span>
                                )}
                              </div>

                              {/* Clickable Card Footer Hint */}
                              <div className="pt-1.5 flex items-center justify-between text-[10px] text-slate-400 group-hover:text-emerald-700 transition-colors font-medium">
                                <span>Click to view details & CR credentials</span>
                                <ChevronRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                              </div>
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </main>
      </div>

      {/* ========================================================= */}
      {/* MODAL: ADD / GENERATE STUDENTS (Range Form + Confirmation) */}
      {/* ========================================================= */}
      {isStudentModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center modal-backdrop bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl sm:rounded-3xl max-w-lg w-full shadow-2xl border border-slate-200 modal-panel animate-in zoom-in-95 duration-150">
            {/* Header */}
            <div className="flex items-center justify-between gap-3 px-5 sm:px-6 pt-5 sm:pt-6 pb-3 border-b border-slate-100 shrink-0">
              <div className="flex items-center gap-2.5">
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center ${
                    studentModalType === 'lateral'
                      ? 'bg-blue-50 text-blue-700'
                      : studentModalType === 'transfer'
                      ? 'bg-purple-50 text-purple-700'
                      : 'bg-emerald-50 text-emerald-700'
                  }`}
                >
                  <UserPlus className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    {studentModalType === 'lateral'
                      ? 'Add Lateral Entry Students'
                      : studentModalType === 'transfer'
                      ? 'Add Transfer Entry Students'
                      : 'Add Students'}
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    For {department?.name} • {selectedYear?.name}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsStudentModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="modal-scroll-body px-5 sm:px-6 py-4 space-y-5">
            {/* Error banner */}
            {studentRangeError && (
              <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-start gap-2.5 leading-relaxed">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold block mb-0.5">Configuration Error:</span>
                  <span>{studentRangeError}</span>
                  {studentConflictErrors.length > 0 && (
                    <div className="mt-2 pt-2 border-t border-rose-200/60 font-mono text-[11px]">
                      <span className="font-semibold text-rose-900 block mb-1">
                        Existing roll numbers detected:
                      </span>
                      <div className="flex flex-wrap gap-1 max-h-24 overflow-y-auto">
                        {studentConflictErrors.slice(0, 15).map((r) => (
                          <span
                            key={r}
                            className="px-1.5 py-0.5 bg-white border border-rose-300 rounded text-rose-900 font-bold"
                          >
                            {r}
                          </span>
                        ))}
                        {studentConflictErrors.length > 15 && (
                          <span className="px-1.5 py-0.5 text-rose-700">
                            +{studentConflictErrors.length - 15} more...
                          </span>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* STEP 1: RANGE INPUT FORM */}
            {studentModalStep === 'form' && (
              <form onSubmit={handleProceedToConfirm} className="space-y-4">
                {/* Branch code input */}
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                    Branch Code <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={branchCodeInput}
                    onChange={(e) => setBranchCodeInput(e.target.value.toUpperCase())}
                    placeholder="e.g. 25EU05R0"
                    className="block w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-mono font-bold uppercase placeholder:font-sans placeholder:normal-case placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900 focus:border-transparent transition-all"
                  />
                  <p className="text-[11px] text-slate-400 mt-1">
                    Prefix code for roll numbers (e.g. 25EU05R0 for Regular, 25EU05L0 for Lateral).
                  </p>
                </div>

                {/* Range inputs: First & Last roll number */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                      First Roll Number <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={firstRollInput}
                      onChange={(e) => setFirstRollInput(e.target.value)}
                      placeholder="001"
                      className="block w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-mono font-semibold placeholder:font-sans placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900 focus:border-transparent transition-all"
                    />
                    <p className="text-[11px] text-slate-400 mt-1">
                      Leading zeros preserved (e.g. 001).
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                      Last Roll Number <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={lastRollInput}
                      onChange={(e) => setLastRollInput(e.target.value)}
                      placeholder="720"
                      className="block w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-mono font-semibold placeholder:font-sans placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900 focus:border-transparent transition-all"
                    />
                    <p className="text-[11px] text-slate-400 mt-1">
                      Inclusive end range (e.g. 720).
                    </p>
                  </div>
                </div>

                {/* Live Preview Box */}
                {liveRangeValidation.isValid && (
                  <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200 space-y-2">
                    <div className="flex items-center justify-between text-xs font-bold text-slate-700">
                      <span>Live Range Preview</span>
                      <span className="text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full font-extrabold text-[11px]">
                        {liveRangeValidation.count} Students
                      </span>
                    </div>

                    <div className="text-[11px] text-slate-600 font-mono flex items-center justify-between gap-2 pt-1 border-t border-slate-200/60">
                      <div>
                        <span className="text-slate-400 font-sans block text-[10px] uppercase font-bold">
                          First Generated
                        </span>
                        <span className="font-bold text-slate-900 bg-white px-2 py-0.5 rounded border border-slate-200 inline-block mt-0.5">
                          {liveRangeValidation.firstRollGenerated}
                        </span>
                      </div>
                      <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <div>
                        <span className="text-slate-400 font-sans block text-[10px] uppercase font-bold">
                          Last Generated
                        </span>
                        <span className="font-bold text-slate-900 bg-white px-2 py-0.5 rounded border border-slate-200 inline-block mt-0.5">
                          {liveRangeValidation.lastRollGenerated}
                        </span>
                      </div>
                    </div>

                    <div className="pt-1 flex flex-wrap items-center gap-1 font-mono text-[10px] text-slate-600">
                      <span className="text-slate-400 font-sans">Sample:</span>
                      {liveRangeValidation.samplePreview.map((item, idx) => (
                        <span
                          key={idx}
                          className="px-1.5 py-0.5 bg-white border border-slate-200 rounded font-semibold text-slate-800"
                        >
                          {item}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setIsStudentModalOpen(false)}
                    className="px-4 py-2 text-xs font-semibold rounded-xl text-slate-600 hover:bg-slate-100 transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={!liveRangeValidation.isValid}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold text-green-800 bg-green-100 hover:bg-green-200 border border-green-300 disabled:opacity-50 transition-colors shadow-xs cursor-pointer"
                  >
                    <span>Review & Confirm Range</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </form>
            )}

            {/* STEP 2: CONFIRMATION STEP */}
            {studentModalStep === 'confirm' && (
              <div className="space-y-4">
                <div className="p-4 bg-emerald-50/60 rounded-2xl border border-emerald-200 space-y-3">
                  <div className="flex items-center gap-2 text-emerald-900 font-bold text-xs">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    <span>Please Confirm Range Details</span>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5 text-xs">
                    <div className="p-2.5 rounded-xl bg-white border border-emerald-200/80">
                      <span className="text-[10px] font-bold uppercase text-slate-400 block">
                        Entry Type
                      </span>
                      <span className="font-bold text-slate-800 capitalize mt-0.5 block">
                        {studentModalType === 'lateral'
                          ? 'Lateral Entry'
                          : studentModalType === 'transfer'
                          ? 'Transfer Entry'
                          : 'Regular'}
                      </span>
                    </div>

                    <div className="p-2.5 rounded-xl bg-white border border-emerald-200/80">
                      <span className="text-[10px] font-bold uppercase text-slate-400 block">
                        Academic Year
                      </span>
                      <span className="font-bold text-slate-800 mt-0.5 block truncate">
                        {selectedYear?.name}
                      </span>
                    </div>

                    <div className="p-2.5 rounded-xl bg-white border border-emerald-200/80">
                      <span className="text-[10px] font-bold uppercase text-slate-400 block">
                        Department
                      </span>
                      <span className="font-bold text-slate-800 mt-0.5 block truncate">
                        {department?.name} ({department?.code || 'N/A'})
                      </span>
                    </div>

                    <div className="p-2.5 rounded-xl bg-white border border-emerald-200/80">
                      <span className="text-[10px] font-bold uppercase text-slate-400 block">
                        Students to be created
                      </span>
                      <span className="font-extrabold text-emerald-800 text-sm mt-0.5 block">
                        {liveRangeValidation.count} Students
                      </span>
                    </div>

                    <div className="col-span-2 p-2.5 rounded-xl bg-white border border-emerald-200/80 space-y-1">
                      <span className="text-[10px] font-bold uppercase text-slate-400 block">
                        Generated Roll Number Span
                      </span>
                      <div className="flex items-center justify-between font-mono font-bold text-slate-900 text-xs">
                        <span className="px-2 py-0.5 bg-slate-100 rounded border border-slate-200">
                          {liveRangeValidation.firstRollGenerated}
                        </span>
                        <span className="text-slate-400 font-sans font-normal text-[11px]">through</span>
                        <span className="px-2 py-0.5 bg-slate-100 rounded border border-slate-200">
                          {liveRangeValidation.lastRollGenerated}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                {isGeneratingStudents && (
                  <div className="p-4 rounded-2xl bg-green-50 text-green-900 border border-green-300 space-y-2">
                    <div className="flex items-center justify-between text-xs font-bold">
                      <div className="flex items-center gap-2">
                        <Loader2 className="w-4 h-4 animate-spin text-green-600" />
                        <span>Generating & Saving Student Records...</span>
                      </div>
                      {generationProgress && (
                        <span className="font-mono text-green-800">
                          {generationProgress.completed} / {generationProgress.total}
                        </span>
                      )}
                    </div>
                    {generationProgress && (
                      <div className="w-full bg-green-200 h-2 rounded-full overflow-hidden">
                        <div
                          className="bg-green-600 h-full transition-all duration-150"
                          style={{
                            width: `${(generationProgress.completed / generationProgress.total) * 100}%`,
                          }}
                        />
                      </div>
                    )}
                  </div>
                )}

                <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setStudentModalStep('form')}
                    disabled={isGeneratingStudents}
                    className="px-4 py-2 text-xs font-semibold rounded-xl text-slate-600 hover:bg-slate-100 disabled:opacity-40 transition-colors"
                  >
                    ← Back / Edit Range
                  </button>
                  <button
                    type="button"
                    onClick={handleExecuteStudentGeneration}
                    disabled={isGeneratingStudents}
                    className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 disabled:opacity-50 transition-colors shadow-xs cursor-pointer"
                  >
                    {isGeneratingStudents ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Saving...</span>
                      </>
                    ) : (
                      <span>Confirm & Generate {liveRangeValidation.count} Students</span>
                    )}
                  </button>
                </div>
              </div>
            )}
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL: DELETE SINGLE STUDENT CONFIRMATION */}
      {/* ========================================================= */}
      {deleteTargetStudent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center modal-backdrop bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl sm:rounded-3xl max-w-md w-full shadow-2xl border border-slate-200 modal-panel animate-in zoom-in-95 duration-150">
            <div className="modal-scroll-body p-5 sm:p-6 space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">Remove Student</h3>
                <p className="text-xs text-slate-500">
                  Confirm removal from {department?.name} • {selectedYear?.name}
                </p>
              </div>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed">
              Are you sure you want to remove student roll number{' '}
              <strong className="text-slate-900 font-mono">{deleteTargetStudent.rollNumber}</strong>?
              This record will be deleted from {selectedYear?.name}.
            </p>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setDeleteTargetStudent(null)}
                className="px-4 py-2 text-xs font-semibold rounded-xl text-slate-600 hover:bg-slate-100 transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteStudentSubmit}
                disabled={isDeletingStudent}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 disabled:opacity-50 transition-colors shadow-xs cursor-pointer"
              >
                {isDeletingStudent && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Delete Student</span>
              </button>
            </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL 1: ADD ACADEMIC YEAR */}
      {/* ========================================================= */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center modal-backdrop bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl sm:rounded-3xl max-w-md w-full shadow-2xl border border-slate-200 modal-panel animate-in zoom-in-95 duration-150">
            <div className="modal-scroll-body p-5 sm:p-6 space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
                  <Plus className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Add Academic Year</h3>
                  <p className="text-[11px] text-slate-500">For {department.name}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsAddModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {addYearError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{addYearError}</span>
              </div>
            )}

            <form onSubmit={handleAddYearSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                  Academic Year Name
                </label>
                <input
                  type="text"
                  required
                  value={newYearName}
                  onChange={(e) => setNewYearName(e.target.value)}
                  placeholder="e.g. First Year, Second Year, 2026 Batch"
                  className="block w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900 focus:border-transparent transition-all"
                  autoFocus
                />
              </div>

              {/* Quick Pick Example Chips inside Modal */}
              {availableExampleYears.length > 0 && (
                <div>
                  <span className="text-[11px] font-bold text-slate-500 block mb-1.5">
                    Suggested Examples:
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {availableExampleYears.map((example) => (
                      <button
                        key={example}
                        type="button"
                        onClick={() => setNewYearName(example)}
                        className="text-xs font-medium px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-emerald-50 hover:text-emerald-800 border border-slate-200 hover:border-emerald-300 transition-colors"
                      >
                        {example}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold rounded-xl text-slate-600 hover:bg-slate-100 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingAdd || !newYearName.trim()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-green-800 bg-green-100 hover:bg-green-200 border border-green-300 disabled:opacity-50 transition-colors shadow-xs cursor-pointer"
                >
                  {isSubmittingAdd && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Add Year</span>
                </button>
              </div>
            </form>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL 2: RENAME ACADEMIC YEAR */}
      {/* ========================================================= */}
      {renameTargetYear && (
        <div className="fixed inset-0 z-50 flex items-center justify-center modal-backdrop bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl sm:rounded-3xl max-w-md w-full shadow-2xl border border-slate-200 modal-panel animate-in zoom-in-95 duration-150">
            <div className="modal-scroll-body p-5 sm:p-6 space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
                  <Edit2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Rename Academic Year</h3>
                  <p className="text-[11px] text-slate-500">Currently: {renameTargetYear.name}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setRenameTargetYear(null)}
                className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {renameError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{renameError}</span>
              </div>
            )}

            <form onSubmit={handleRenameSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                  New Year Name
                </label>
                <input
                  type="text"
                  required
                  value={renameYearName}
                  onChange={(e) => setRenameYearName(e.target.value)}
                  placeholder="e.g. First Year"
                  className="block w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900 focus:border-transparent transition-all"
                  autoFocus
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setRenameTargetYear(null)}
                  className="px-4 py-2 text-xs font-semibold rounded-xl text-slate-600 hover:bg-slate-100 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingRename || !renameYearName.trim()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-green-800 bg-green-100 hover:bg-green-200 border border-green-300 disabled:opacity-50 transition-colors shadow-xs cursor-pointer"
                >
                  {isSubmittingRename && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Save Changes</span>
                </button>
              </div>
            </form>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL 3: DELETE ACADEMIC YEAR CONFIRMATION */}
      {/* ========================================================= */}
      {deleteTargetYear && (
        <div className="fixed inset-0 z-50 flex items-center justify-center modal-backdrop bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl sm:rounded-3xl max-w-md w-full shadow-2xl border border-slate-200 modal-panel animate-in zoom-in-95 duration-150">
            <div className="modal-scroll-body p-5 sm:p-6 space-y-5">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">Remove Academic Year</h3>
                <p className="text-xs text-slate-500">Confirm removal from {department.name}</p>
              </div>
            </div>

            {deleteError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{deleteError}</span>
              </div>
            )}

            <p className="text-xs text-slate-600 leading-relaxed">
              Are you sure you want to remove <strong className="text-slate-900">"{deleteTargetYear.name}"</strong>?
              This action will delete the year record and any associated classes or students configured for {department.name}.
            </p>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setDeleteTargetYear(null)}
                className="px-4 py-2 text-xs font-semibold rounded-xl text-slate-600 hover:bg-slate-100 transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteSubmit}
                disabled={isDeleting}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 disabled:opacity-50 transition-colors shadow-xs cursor-pointer"
              >
                {isDeleting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Delete Year</span>
              </button>
            </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL 4: ADD CLASS */}
      {/* ========================================================= */}
      {isAddClassModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center modal-backdrop bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl sm:rounded-3xl max-w-md w-full shadow-2xl border border-slate-200 modal-panel animate-in zoom-in-95 duration-150">
            <div className="modal-scroll-body p-5 sm:p-6 space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
                  <Layers className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Add Class</h3>
                  <p className="text-[11px] text-slate-500">
                    For {department.name} • {selectedYear?.name}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsAddClassModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {addClassError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{addClassError}</span>
              </div>
            )}

            <form onSubmit={handleAddClassSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                  Class / Section Name
                </label>
                <input
                  type="text"
                  required
                  value={newClassName}
                  onChange={(e) => setNewClassName(e.target.value)}
                  placeholder={`e.g. ${department.code || 'CSE'}-A, Section 1, Class 1A`}
                  className="block w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900 focus:border-transparent transition-all"
                  autoFocus
                />
              </div>

              {/* Quick Suggestion Chips */}
              <div>
                <span className="text-[11px] font-bold text-slate-500 block mb-1.5">
                  Suggested Names:
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {['A', 'B', 'C', 'D'].map((letter) => {
                    const sample = `${department.code || department.name.slice(0, 3).toUpperCase()}-${letter}`
                    return (
                      <button
                        key={letter}
                        type="button"
                        onClick={() => setNewClassName(sample)}
                        className="text-xs font-medium px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-emerald-50 hover:text-emerald-800 border border-slate-200 hover:border-emerald-300 transition-colors"
                      >
                        {sample}
                      </button>
                    )
                  })}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsAddClassModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold rounded-xl text-slate-600 hover:bg-slate-100 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingAddClass || !newClassName.trim()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-green-800 bg-green-100 hover:bg-green-200 border border-green-300 disabled:opacity-50 transition-colors shadow-xs cursor-pointer"
                >
                  {isSubmittingAddClass && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Add Class</span>
                </button>
              </div>
            </form>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL 5: RENAME CLASS */}
      {/* ========================================================= */}
      {renameTargetClass && (
        <div className="fixed inset-0 z-50 flex items-center justify-center modal-backdrop bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl sm:rounded-3xl max-w-md w-full shadow-2xl border border-slate-200 modal-panel animate-in zoom-in-95 duration-150">
            <div className="modal-scroll-body p-5 sm:p-6 space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
                  <Edit2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Rename Class</h3>
                  <p className="text-[11px] text-slate-500">Currently: {renameTargetClass.name}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setRenameTargetClass(null)}
                className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {renameClassError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{renameClassError}</span>
              </div>
            )}

            <form onSubmit={handleRenameClassSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                  New Class Name
                </label>
                <input
                  type="text"
                  required
                  value={renameClassName}
                  onChange={(e) => setRenameClassName(e.target.value)}
                  placeholder="e.g. CSE-1A"
                  className="block w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900 focus:border-transparent transition-all"
                  autoFocus
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setRenameTargetClass(null)}
                  className="px-4 py-2 text-xs font-semibold rounded-xl text-slate-600 hover:bg-slate-100 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingRenameClass || !renameClassName.trim()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-green-800 bg-green-100 hover:bg-green-200 border border-green-300 disabled:opacity-50 transition-colors shadow-xs cursor-pointer"
                >
                  {isSubmittingRenameClass && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Save Changes</span>
                </button>
              </div>
            </form>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL 6: DELETE CLASS CONFIRMATION */}
      {/* ========================================================= */}
      {deleteTargetClass && (
        <div className="fixed inset-0 z-50 flex items-center justify-center modal-backdrop bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl sm:rounded-3xl max-w-md w-full shadow-2xl border border-slate-200 modal-panel animate-in zoom-in-95 duration-150">
            <div className="modal-scroll-body p-5 sm:p-6 space-y-5">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">Remove Class</h3>
                <p className="text-xs text-slate-500">
                  Confirm removal from {department.name} • {selectedYear?.name}
                </p>
              </div>
            </div>

            {deleteClassError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{deleteClassError}</span>
              </div>
            )}

            <p className="text-xs text-slate-600 leading-relaxed">
              Are you sure you want to remove <strong className="text-slate-900">"{deleteTargetClass.name}"</strong>?
              This class will be removed from {selectedYear?.name}.
            </p>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setDeleteTargetClass(null)}
                className="px-4 py-2 text-xs font-semibold rounded-xl text-slate-600 hover:bg-slate-100 transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteClassSubmit}
                disabled={isDeletingClass}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 disabled:opacity-50 transition-colors shadow-xs cursor-pointer"
              >
                {isDeletingClass && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Delete Class</span>
              </button>
            </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL: CLASS SETTINGS (Configure Roll Number Ranges) */}
      {/* ========================================================= */}
      {settingsTargetClass && (
        <div className="fixed inset-0 z-50 flex items-center justify-center modal-backdrop bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl sm:rounded-3xl max-w-xl w-full shadow-2xl border border-slate-200 modal-panel animate-in zoom-in-95 duration-150">
            {/* Header */}
            <div className="flex items-center justify-between gap-3 px-5 sm:px-6 pt-5 sm:pt-6 pb-3 border-b border-slate-100 shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center">
                  <Settings className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Class Settings</h3>
                  <p className="text-[11px] text-slate-500">
                    Configure student ranges for <strong className="text-slate-800">{settingsTargetClass.name}</strong> • {department?.name} ({selectedYear?.name})
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSettingsTargetClass(null)}
                className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="modal-scroll-body px-5 sm:px-6 py-4 space-y-5">
            {/* Error alerts */}
            {classSettingsError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{classSettingsError}</span>
              </div>
            )}

            {regularStudentsOptions.length === 0 && (
              <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-amber-800 text-xs flex items-start gap-2.5">
                <Info className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
                <div>
                  <p className="font-bold">No regular students saved yet</p>
                  <p className="text-[11px] mt-0.5 text-amber-700 leading-relaxed">
                    Please go to the <strong>Students</strong> tab to add regular students for {selectedYear?.name} before configuring class roll number ranges.
                  </p>
                </div>
              </div>
            )}

            <form onSubmit={handleSaveClassSettingsSubmit} className="space-y-4">
              {/* Section 1: Regular Students (Required) */}
              <div className="p-4 rounded-2xl bg-slate-50/80 border border-slate-200 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                    <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                      Regular Students Range <span className="text-rose-500">*</span>
                    </h4>
                  </div>
                  <span className="text-[10px] font-semibold text-slate-500">
                    {regularStudentsOptions.length} available
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Regular students — first roll number <span className="text-rose-500">*</span>
                    </label>
                    <select
                      required
                      value={classSettingsRegFirst}
                      onChange={(e) => setClassSettingsRegFirst(e.target.value)}
                      disabled={regularStudentsOptions.length === 0}
                      className="block w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-mono focus:outline-none focus:ring-2 focus:ring-slate-900 transition-all cursor-pointer disabled:opacity-50"
                    >
                      <option value="">Select first roll number</option>
                      {regularStudentsOptions.map((s) => (
                        <option key={s.id} value={s.rollNumber}>
                          {s.rollNumber}{s.name ? ` — ${s.name}` : ''}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Regular students — last roll number <span className="text-rose-500">*</span>
                    </label>
                    <select
                      required
                      value={classSettingsRegLast}
                      onChange={(e) => setClassSettingsRegLast(e.target.value)}
                      disabled={regularStudentsOptions.length === 0}
                      className="block w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-mono focus:outline-none focus:ring-2 focus:ring-slate-900 transition-all cursor-pointer disabled:opacity-50"
                    >
                      <option value="">Select last roll number</option>
                      {regularStudentsOptions.map((s) => (
                        <option key={s.id} value={s.rollNumber}>
                          {s.rollNumber}{s.name ? ` — ${s.name}` : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              {/* Section 2: Lateral Entry Students (Optional) */}
              <div className="p-4 rounded-2xl bg-slate-50/80 border border-slate-200 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-blue-500"></span>
                    <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                      Lateral Entry Range <span className="text-slate-400 font-normal">(Optional)</span>
                    </h4>
                  </div>
                  <span className="text-[10px] font-semibold text-slate-500">
                    {lateralStudentsOptions.length} available
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Lateral entry students — first roll number
                    </label>
                    <select
                      value={classSettingsLatFirst}
                      onChange={(e) => setClassSettingsLatFirst(e.target.value)}
                      className="block w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-mono focus:outline-none focus:ring-2 focus:ring-slate-900 transition-all cursor-pointer"
                    >
                      <option value="">-- None (Optional) --</option>
                      {lateralStudentsOptions.map((s) => (
                        <option key={s.id} value={s.rollNumber}>
                          {s.rollNumber}{s.name ? ` — ${s.name}` : ''}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Lateral entry students — last roll number
                    </label>
                    <select
                      value={classSettingsLatLast}
                      onChange={(e) => setClassSettingsLatLast(e.target.value)}
                      className="block w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-mono focus:outline-none focus:ring-2 focus:ring-slate-900 transition-all cursor-pointer"
                    >
                      <option value="">-- None (Optional) --</option>
                      {lateralStudentsOptions.map((s) => (
                        <option key={s.id} value={s.rollNumber}>
                          {s.rollNumber}{s.name ? ` — ${s.name}` : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              {/* Section 3: Transfer Entry Students (Optional) */}
              <div className="p-4 rounded-2xl bg-slate-50/80 border border-slate-200 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-purple-500"></span>
                    <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                      Transfer Entry Range <span className="text-slate-400 font-normal">(Optional)</span>
                    </h4>
                  </div>
                  <span className="text-[10px] font-semibold text-slate-500">
                    {transferStudentsOptions.length} available
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Transfer entry students — first roll number
                    </label>
                    <select
                      value={classSettingsTransFirst}
                      onChange={(e) => setClassSettingsTransFirst(e.target.value)}
                      className="block w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-mono focus:outline-none focus:ring-2 focus:ring-slate-900 transition-all cursor-pointer"
                    >
                      <option value="">-- None (Optional) --</option>
                      {transferStudentsOptions.map((s) => (
                        <option key={s.id} value={s.rollNumber}>
                          {s.rollNumber}{s.name ? ` — ${s.name}` : ''}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Transfer entry students — last roll number
                    </label>
                    <select
                      value={classSettingsTransLast}
                      onChange={(e) => setClassSettingsTransLast(e.target.value)}
                      className="block w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-mono focus:outline-none focus:ring-2 focus:ring-slate-900 transition-all cursor-pointer"
                    >
                      <option value="">-- None (Optional) --</option>
                      {transferStudentsOptions.map((s) => (
                        <option key={s.id} value={s.rollNumber}>
                          {s.rollNumber}{s.name ? ` — ${s.name}` : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              {/* Live Preview & Calculation Feedback */}
              {settingsLiveCalculation && (
                <div className="space-y-2">
                  {settingsLiveCalculation.rangeError && (
                    <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0 text-amber-600" />
                      <span>{settingsLiveCalculation.rangeError}</span>
                    </div>
                  )}

                  {settingsLiveCalculation.overlapWarning && (
                    <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                      <span>{settingsLiveCalculation.overlapWarning}</span>
                    </div>
                  )}

                  <div className="p-3.5 rounded-2xl bg-emerald-50/70 border border-emerald-200/80 flex items-center justify-between text-xs">
                    <div>
                      <span className="font-bold text-emerald-950">Assigned Students Summary:</span>
                      <p className="text-[11px] text-emerald-800 mt-0.5">
                        {settingsLiveCalculation.regularCount} regular + {settingsLiveCalculation.lateralCount} lateral + {settingsLiveCalculation.transferCount} transfer
                      </p>
                    </div>
                    <span className="text-sm font-extrabold text-emerald-900 bg-white px-3 py-1 rounded-xl border border-emerald-300 shadow-2xs">
                      {settingsLiveCalculation.totalCount} Students
                    </span>
                  </div>
                </div>
              )}

              {/* Action Buttons */}
              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setSettingsTargetClass(null)}
                  className="px-4 py-2 text-xs font-semibold rounded-xl text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={
                    isSubmittingClassSettings ||
                    !classSettingsRegFirst ||
                    !classSettingsRegLast ||
                    Boolean(settingsLiveCalculation?.rangeError) ||
                    Boolean(settingsLiveCalculation?.overlapWarning)
                  }
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-green-800 bg-green-100 hover:bg-green-200 border border-green-300 disabled:opacity-50 transition-colors shadow-xs cursor-pointer"
                >
                  {isSubmittingClassSettings && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Save Settings</span>
                </button>
              </div>
            </form>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL: CLASS DETAIL VIEW & CR CREDENTIALS MANAGEMENT      */}
      {/* ========================================================= */}
      {isClassDetailModalOpen && selectedDetailClass && (() => {
        const matchedCR = getCRForClass(selectedDetailClass)
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center modal-backdrop bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-150">
            <div className="bg-white rounded-2xl sm:rounded-3xl max-w-xl w-full shadow-2xl border border-slate-200 modal-panel animate-in zoom-in-95 duration-150">
              {/* Header */}
              <div className="flex items-start justify-between gap-3 px-5 sm:px-6 pt-5 sm:pt-6 pb-4 border-b border-slate-100 shrink-0">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-11 h-11 rounded-2xl bg-green-100 text-green-800 border border-green-300 flex items-center justify-center shrink-0 shadow-sm">
                    <Layers className="w-6 h-6 text-green-700" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h2 className="text-lg font-bold text-slate-900 truncate">
                        {selectedDetailClass.name}
                      </h2>
                      <span className="text-xs font-semibold text-slate-600 bg-slate-100 px-2 py-0.5 rounded-md border border-slate-200">
                        {department.code || department.name}
                      </span>
                      <span className="text-xs font-semibold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200">
                        {selectedYear?.name}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Class details & Class Representative (CR) account configuration
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsClassDetailModalOpen(false)}
                  className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer shrink-0"
                  aria-label="Close modal"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="modal-scroll-body px-5 sm:px-6 py-4 space-y-6">
              {/* Section 1: Class Overview & Students Summary */}
              <div className="bg-slate-50/70 border border-slate-200/80 rounded-2xl p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Class Overview
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setIsClassDetailModalOpen(false)
                      handleOpenClassSettings(selectedDetailClass)
                    }}
                    className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    <Settings className="w-3.5 h-3.5" />
                    <span>Configure Students</span>
                  </button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
                  <div className="bg-white p-2.5 rounded-xl border border-slate-200/70">
                    <span className="text-[11px] text-slate-500 block">Total Students</span>
                    <span className="font-bold text-slate-900 text-sm">
                      {selectedDetailClass.studentCount || selectedDetailClass.assignedRollNumbers?.length || 0}
                    </span>
                  </div>
                  <div className="bg-white p-2.5 rounded-xl border border-slate-200/70">
                    <span className="text-[11px] text-slate-500 block">Regular Range</span>
                    <span className="font-bold text-slate-900 truncate block font-mono text-[11px]">
                      {selectedDetailClass.regularFirstRoll && selectedDetailClass.regularLastRoll
                        ? `${selectedDetailClass.regularFirstRoll} → ${selectedDetailClass.regularLastRoll}`
                        : 'Not set'}
                    </span>
                  </div>
                  <div className="bg-white p-2.5 rounded-xl border border-slate-200/70 col-span-2 sm:col-span-1">
                    <span className="text-[11px] text-slate-500 block">Lateral Entry</span>
                    <span className="font-bold text-blue-900 truncate block font-mono text-[11px]">
                      {selectedDetailClass.lateralFirstRoll && selectedDetailClass.lateralLastRoll
                        ? `${selectedDetailClass.lateralFirstRoll} → ${selectedDetailClass.lateralLastRoll}`
                        : 'None'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Section 2: Class Representative (CR) Account */}
              <div className="space-y-4">
                <div className="flex items-center justify-between pb-1 border-b border-slate-100">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                      <Shield className="w-4 h-4 text-emerald-600" />
                      <span>Class Representative (CR) Account</span>
                    </h3>
                    <p className="text-xs text-slate-500">
                      Manage authentication credentials for this class's CR
                    </p>
                  </div>

                  {/* CR Credentials Status Badge */}
                  {matchedCR ? (
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-3 py-1 rounded-full shadow-2xs">
                      <ShieldCheck className="w-4 h-4 text-emerald-600" />
                      <span>Configured</span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-800 bg-amber-50 border border-amber-200 px-3 py-1 rounded-full shadow-2xs">
                      <KeyRound className="w-4 h-4 text-amber-600" />
                      <span>Not Configured</span>
                    </span>
                  )}
                </div>

                {/* Feedback Messages */}
                {crSaveError && (
                  <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 flex items-start gap-2.5 text-xs leading-relaxed animate-in fade-in duration-150">
                    <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                    <div className="flex-1 font-medium">{crSaveError}</div>
                  </div>
                )}

                {crSaveSuccess && (
                  <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 flex items-start gap-2.5 text-xs leading-relaxed animate-in fade-in duration-150">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    <div className="flex-1 font-medium">{crSaveSuccess}</div>
                  </div>
                )}

                {/* Form */}
                <form onSubmit={handleSaveCRCredentials} className="space-y-4">
                  {/* Username Field */}
                  <div>
                    <label
                      htmlFor="cr-username-input"
                      className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1"
                    >
                      CR Username <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative rounded-xl shadow-xs">
                      <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400 font-bold text-xs">
                        @
                      </div>
                      <input
                        id="cr-username-input"
                        type="text"
                        required
                        value={crFormUsername}
                        onChange={(e) => setCrFormUsername(e.target.value)}
                        placeholder="e.g. CSE-A"
                        className="block w-full pl-9 pr-3.5 py-2.5 bg-slate-50/50 border border-slate-200 rounded-xl text-sm placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent font-medium transition-all"
                      />
                    </div>
                    <p className="text-[11px] text-slate-500 mt-1">
                      The CR uses this username to sign in to their class dashboard.
                    </p>
                  </div>

                  {/* Display Name Field */}
                  <div>
                    <label
                      htmlFor="cr-name-input"
                      className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1"
                    >
                      Display / Full Name
                    </label>
                    <input
                      id="cr-name-input"
                      type="text"
                      value={crFormName}
                      onChange={(e) => setCrFormName(e.target.value)}
                      placeholder={`e.g. ${selectedDetailClass.name} CR`}
                      className="block w-full px-3.5 py-2.5 bg-slate-50/50 border border-slate-200 rounded-xl text-sm placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent transition-all"
                    />
                  </div>

                  {/* Password Field */}
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label
                        htmlFor="cr-password-input"
                        className="block text-xs font-bold uppercase tracking-wider text-slate-700"
                      >
                        {matchedCR ? 'Set New Password' : 'Initial Password'}{' '}
                        {!matchedCR && <span className="text-rose-500">*</span>}
                      </label>
                      {matchedCR && (
                        <span className="text-[10px] text-slate-400 font-medium">
                          Leave blank to keep existing password
                        </span>
                      )}
                    </div>
                    <div className="relative rounded-xl shadow-xs">
                      <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                        <Lock className="w-4 h-4" />
                      </div>
                      <input
                        id="cr-password-input"
                        type={showCRPassword ? 'text' : 'password'}
                        required={!matchedCR}
                        value={crFormPassword}
                        onChange={(e) => setCrFormPassword(e.target.value)}
                        placeholder={
                          matchedCR
                            ? 'Enter new password to change (min 6 characters)'
                            : 'Enter temporary password (min 6 characters)'
                        }
                        className="block w-full pl-10 pr-10 py-2.5 bg-slate-50/50 border border-slate-200 rounded-xl text-sm placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent transition-all"
                      />
                      <button
                        type="button"
                        onClick={() => setShowCRPassword((prev) => !prev)}
                        className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-slate-400 hover:text-slate-600 transition-colors cursor-pointer"
                        aria-label={showCRPassword ? 'Hide password' : 'Show password'}
                      >
                        {showCRPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-1">
                      {matchedCR
                        ? 'Existing passwords are cryptographically hashed and cannot be retrieved. Entering a new password will securely reset it and require the CR to update it upon sign-in.'
                        : 'Assign an initial temporary password. The CR will be prompted to change it when signing in.'}
                    </p>
                  </div>

                  {/* Actions */}
                  <div className="pt-2 flex items-center justify-end gap-3 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => setIsClassDetailModalOpen(false)}
                      className="px-4 py-2.5 text-xs font-semibold text-slate-600 hover:text-slate-800 hover:bg-slate-100 rounded-xl transition-all cursor-pointer"
                    >
                      Close
                    </button>
                    <button
                      type="submit"
                      disabled={isSavingCRCredentials}
                      className="inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white rounded-xl text-xs font-bold shadow-sm transition-all cursor-pointer disabled:opacity-50"
                    >
                      {isSavingCRCredentials ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>Saving Credentials...</span>
                        </>
                      ) : (
                        <>
                          <ShieldCheck className="w-4 h-4" />
                          <span>{matchedCR ? 'Save Changes' : 'Assign CR Credentials'}</span>
                        </>
                      )}
                    </button>
                  </div>
                </form>
              </div>
              </div>
            </div>
          </div>
        )
      })()}

      {/* ========================================================= */}
      {/* MODAL: ADD SUBJECT */}
      {/* ========================================================= */}
      {isAddSubjectModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center modal-backdrop bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl sm:rounded-3xl max-w-md w-full shadow-2xl border border-slate-200 modal-panel animate-in zoom-in-95 duration-150">
            <div className="modal-scroll-body p-5 sm:p-6 space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center">
                  <BookOpen className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Add Subject</h3>
                  <p className="text-[11px] text-slate-500">
                    For {department?.name} • {selectedYear?.name}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsAddSubjectModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {addSubjectError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{addSubjectError}</span>
              </div>
            )}

            <form onSubmit={handleAddSubjectSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                  Subject Name <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={newSubjectName}
                  onChange={(e) => setNewSubjectName(e.target.value)}
                  placeholder="e.g. Operating Systems, Data Structures"
                  className="block w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900 focus:border-transparent transition-all"
                  autoFocus
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                  Subject Code <span className="text-slate-400 font-normal">(Optional)</span>
                </label>
                <input
                  type="text"
                  value={newSubjectCode}
                  onChange={(e) => setNewSubjectCode(e.target.value)}
                  placeholder="e.g. CS301, MAT202"
                  className="block w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900 focus:border-transparent transition-all font-mono"
                />
              </div>

              {/* Quick suggestions */}
              <div>
                <span className="text-[11px] font-bold text-slate-500 block mb-1.5">
                  Suggested Subjects:
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {['Data Structures', 'Operating Systems', 'Computer Networks', 'Database Systems', 'Software Engineering'].map((sample) => (
                    <button
                      key={sample}
                      type="button"
                      onClick={() => setNewSubjectName(sample)}
                      className="text-xs font-medium px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-amber-50 hover:text-amber-800 border border-slate-200 hover:border-amber-300 transition-colors cursor-pointer"
                    >
                      {sample}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsAddSubjectModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold rounded-xl text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingAddSubject || !newSubjectName.trim()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-green-800 bg-green-100 hover:bg-green-200 border border-green-300 disabled:opacity-50 transition-colors shadow-xs cursor-pointer"
                >
                  {isSubmittingAddSubject && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Add Subject</span>
                </button>
              </div>
            </form>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL: DELETE SUBJECT CONFIRMATION */}
      {/* ========================================================= */}
      {deleteTargetSubject && (
        <div className="fixed inset-0 z-50 flex items-center justify-center modal-backdrop bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl sm:rounded-3xl max-w-md w-full shadow-2xl border border-slate-200 modal-panel animate-in zoom-in-95 duration-150">
            <div className="modal-scroll-body p-5 sm:p-6 space-y-5">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">Remove Subject</h3>
                <p className="text-xs text-slate-500">
                  Confirm removal from {department?.name} • {selectedYear?.name}
                </p>
              </div>
            </div>

            {deleteSubjectError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{deleteSubjectError}</span>
              </div>
            )}

            <p className="text-xs text-slate-600 leading-relaxed">
              Are you sure you want to remove <strong className="text-slate-900">"{deleteTargetSubject.name}"</strong>?
              This subject will be removed from {selectedYear?.name}.
            </p>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setDeleteTargetSubject(null)}
                className="px-4 py-2 text-xs font-semibold rounded-xl text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteSubjectSubmit}
                disabled={isDeletingSubject}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 disabled:opacity-50 transition-colors shadow-xs cursor-pointer"
              >
                {isDeletingSubject && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Delete Subject</span>
              </button>
            </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL 8: EDIT STUDENT DETAILS */}
      {/* ========================================================= */}
      {editTargetStudent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center modal-backdrop bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl sm:rounded-3xl max-w-md w-full shadow-2xl border border-slate-200 modal-panel animate-in zoom-in-95 duration-150">
            <div className="modal-scroll-body p-5 sm:p-6 space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
                  <User className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Edit Student Details</h3>
                  <p className="text-[11px] text-slate-500">
                    {department.name} • {selectedYear?.name}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => !isSavingStudent && setEditTargetStudent(null)}
                disabled={isSavingStudent}
                className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg disabled:opacity-40 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {editStudentError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{editStudentError}</span>
              </div>
            )}

            <form onSubmit={handleSaveEditStudentSubmit} className="space-y-4">
              {/* Roll Number (Strictly Read-only) */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                  Roll Number <span className="text-[10px] font-normal text-slate-400 lowercase">(read-only)</span>
                </label>
                <div className="flex items-center justify-between px-3.5 py-2.5 bg-slate-100 border border-slate-200 rounded-xl text-slate-700 select-none">
                  <span className="font-mono font-bold text-sm text-slate-900 tracking-wide">
                    {editTargetStudent.rollNumber}
                  </span>
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded border capitalize ${
                      editTargetStudent.entryType === 'lateral'
                        ? 'bg-blue-50 text-blue-800 border-blue-200'
                        : editTargetStudent.entryType === 'transfer'
                        ? 'bg-purple-50 text-purple-800 border-purple-200'
                        : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                    }`}
                  >
                    {editTargetStudent.entryType} Entry
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 mt-1">
                  Roll numbers serve as fixed unique identifiers and cannot be altered.
                </p>
              </div>

              {/* Student Name */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                  Student Name
                </label>
                <div className="relative">
                  <User className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                  <input
                    type="text"
                    value={editStudentName}
                    onChange={(e) => setEditStudentName(e.target.value)}
                    placeholder="e.g. Jane Doe"
                    disabled={isSavingStudent}
                    className="block w-full pl-9 pr-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900 focus:border-transparent transition-all disabled:opacity-50"
                    autoFocus
                  />
                </div>
                <p className="text-[11px] text-slate-400 mt-1">
                  Full name of the student. May be left blank if not known yet.
                </p>
              </div>

              {/* Student Contact */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                  Contact Information <span className="text-[10px] font-normal text-slate-400 lowercase">(optional)</span>
                </label>
                <div className="relative">
                  <Phone className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                  <input
                    type="text"
                    value={editStudentContact}
                    onChange={(e) => {
                      setEditStudentContact(e.target.value)
                      if (editStudentError) setEditStudentError(null)
                    }}
                    placeholder="e.g. +91 98765 43210 or name@student.edu"
                    disabled={isSavingStudent}
                    className="block w-full pl-9 pr-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900 focus:border-transparent transition-all disabled:opacity-50"
                  />
                </div>
                <p className="text-[11px] text-slate-400 mt-1">
                  Phone number or email address. Can be left empty.
                </p>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setEditTargetStudent(null)}
                  disabled={isSavingStudent}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors disabled:opacity-40 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingStudent}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-green-800 bg-green-100 hover:bg-green-200 active:bg-green-300 border border-green-300 transition-colors shadow-xs disabled:opacity-50 cursor-pointer"
                >
                  {isSavingStudent ? (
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
      <BulkStudentNamesModal
        isOpen={isBulkNamesModalOpen}
        departmentName={department.name}
        yearName={selectedYear?.name || ''}
        students={currentYearStudents}
        onClose={() => setIsBulkNamesModalOpen(false)}
        onApply={handleApplyBulkStudentNames}
      />
    </div>
  )
}
export default DepartmentDashboardPage
