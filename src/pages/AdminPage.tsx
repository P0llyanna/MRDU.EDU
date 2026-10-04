import React, { useState, useEffect, useCallback, useMemo } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import { authService } from '../services/authService'
import { departmentService, generateClassNames } from '../services/departmentService'
import { subjectService } from '../services/subjectService'
import type { CRProfile } from '../types/auth'
import type { Department, DepartmentSection, Subject } from '../types'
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
  Check,
} from 'lucide-react'

import {
  validateRollNumberConfig,
  getRollNumberPreview,
  padRollNumber,
} from '../utils/rollNumber'

type AdminTab = 'crs' | 'departments' | 'subjects'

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

  // Subjects State
  const [subjects, setSubjects] = useState<Subject[]>([])
  const [isLoadingSubjects, setIsLoadingSubjects] = useState(false)
  const [subjectError, setSubjectError] = useState<string | null>(null)
  const [selectedDeptFilter, setSelectedDeptFilter] = useState<string>('all')

  // Toast / Alert banner
  const [dashboardAlert, setDashboardAlert] = useState<{ type: 'success' | 'error'; message: string } | null>(null)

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
  const [newDeptSectionCount, setNewDeptSectionCount] = useState('4')
  const [isSubmittingDept, setIsSubmittingDept] = useState(false)
  const [createDeptError, setCreateDeptError] = useState<string | null>(null)

  // 6. Edit Department Modal
  const [editTargetDept, setEditTargetDept] = useState<Department | null>(null)
  const [editDeptName, setEditDeptName] = useState('')
  const [editDeptSectionCount, setEditDeptSectionCount] = useState('4')
  const [isSubmittingEditDept, setIsSubmittingEditDept] = useState(false)
  const [editDeptError, setEditDeptError] = useState<string | null>(null)

  // 7. Delete Department Modal
  const [deleteTargetDept, setDeleteTargetDept] = useState<Department | null>(null)
  const [isDeletingDept, setIsDeletingDept] = useState(false)
  const [deleteDeptError, setDeleteDeptError] = useState<string | null>(null)

  // 8. Create Subject Modal
  const [isCreateSubModalOpen, setIsCreateSubModalOpen] = useState(false)
  const [newSubDeptId, setNewSubDeptId] = useState('')
  const [newSubName, setNewSubName] = useState('')
  const [newSubCode, setNewSubCode] = useState('')
  const [isSubmittingSub, setIsSubmittingSub] = useState(false)
  const [createSubError, setCreateSubError] = useState<string | null>(null)

  // 9. Edit Subject Modal
  const [editTargetSub, setEditTargetSub] = useState<Subject | null>(null)
  const [editSubName, setEditSubName] = useState('')
  const [editSubCode, setEditSubCode] = useState('')
  const [isSubmittingEditSub, setIsSubmittingEditSub] = useState(false)
  const [editSubError, setEditSubError] = useState<string | null>(null)

  // 10. Delete Subject Modal
  const [deleteTargetSub, setDeleteTargetSub] = useState<Subject | null>(null)
  const [isDeletingSub, setIsDeletingSub] = useState(false)
  const [deleteSubError, setDeleteSubError] = useState<string | null>(null)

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

  const loadSubjects = useCallback(async () => {
    try {
      setIsLoadingSubjects(true)
      setSubjectError(null)
      const subData = await subjectService.getSubjects()
      setSubjects(subData)
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to fetch subjects.'
      setSubjectError(msg)
    } finally {
      setIsLoadingSubjects(false)
    }
  }, [])

  const loadAllData = useCallback(async () => {
    await Promise.all([loadCRUsers(), loadDepartmentsAndSections(), loadSubjects()])
  }, [loadCRUsers, loadDepartmentsAndSections, loadSubjects])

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
    setNewDeptSectionCount('4')
    setCreateDeptError(null)
    setIsCreateDeptModalOpen(true)
  }

  const handleCreateDepartment = async (e: React.FormEvent) => {
    e.preventDefault()
    setCreateDeptError(null)

    const cleanName = newDeptName.trim().toUpperCase()
    if (!cleanName) {
      setCreateDeptError('Department Name cannot be empty.')
      return
    }

    const count = parseInt(newDeptSectionCount, 10)
    if (isNaN(count) || count <= 0) {
      setCreateDeptError('Number of Sections must be a positive integer.')
      return
    }

    try {
      setIsSubmittingDept(true)
      const res = await departmentService.createDepartment(cleanName, count)
      setDepartments((prev) => [...prev, res.department].sort((a, b) => a.name.localeCompare(b.name)))
      setSections((prev) => [...prev, ...res.sections])
      setIsCreateDeptModalOpen(false)
      setDashboardAlert({
        type: 'success',
        message: `Department "${res.department.name}" with ${res.department.sectionCount} sections created successfully.`,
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
    setEditDeptSectionCount(dept.sectionCount.toString())
    setEditDeptError(null)
  }

  const handleUpdateDepartment = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editTargetDept) return
    setEditDeptError(null)

    const cleanName = editDeptName.trim().toUpperCase()
    if (!cleanName) {
      setEditDeptError('Department Name cannot be empty.')
      return
    }

    const count = parseInt(editDeptSectionCount, 10)
    if (isNaN(count) || count <= 0) {
      setEditDeptError('Number of Sections must be a positive integer.')
      return
    }

    try {
      setIsSubmittingEditDept(true)
      const res = await departmentService.updateDepartment(
        editTargetDept.id,
        count,
        cleanName !== editTargetDept.name ? cleanName : undefined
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
      setSubjects((prev) => prev.filter((s) => s.departmentId !== deleteTargetDept.id))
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
  // Subject Actions
  // ----------------------------------------------------

  const handleOpenCreateSubject = (deptId?: string) => {
    const defaultDeptId = deptId || (selectedDeptFilter !== 'all' ? selectedDeptFilter : (departments[0]?.id ?? ''))
    setNewSubDeptId(defaultDeptId)
    setNewSubName('')
    setNewSubCode('')
    setCreateSubError(null)
    setIsCreateSubModalOpen(true)
  }

  const handleCreateSubject = async (e: React.FormEvent) => {
    e.preventDefault()
    setCreateSubError(null)

    if (!newSubDeptId) {
      setCreateSubError('Please select a department.')
      return
    }
    if (!newSubName.trim()) {
      setCreateSubError('Subject name cannot be empty.')
      return
    }

    try {
      setIsSubmittingSub(true)
      const newSub = await subjectService.createSubject(newSubDeptId, newSubName.trim(), newSubCode.trim() || null)
      setSubjects((prev) => [...prev, newSub].sort((a, b) => a.name.localeCompare(b.name)))
      if (selectedDeptFilter !== 'all' && selectedDeptFilter !== newSubDeptId) {
        setSelectedDeptFilter(newSubDeptId)
      }
      setIsCreateSubModalOpen(false)
      setDashboardAlert({
        type: 'success',
        message: `Subject "${newSub.name}" created successfully.`,
      })
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to create subject.'
      setCreateSubError(msg)
    } finally {
      setIsSubmittingSub(false)
    }
  }

  const handleOpenEditSubject = (sub: Subject) => {
    setEditTargetSub(sub)
    setEditSubName(sub.name)
    setEditSubCode(sub.code || '')
    setEditSubError(null)
  }

  const handleUpdateSubject = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editTargetSub) return
    setEditSubError(null)

    if (!editSubName.trim()) {
      setEditSubError('Subject name cannot be empty.')
      return
    }

    try {
      setIsSubmittingEditSub(true)
      const updated = await subjectService.updateSubject(editTargetSub.id, editSubName.trim(), editSubCode.trim() || null)
      setSubjects((prev) => prev.map((s) => (s.id === editTargetSub.id ? updated : s)))
      setEditTargetSub(null)
      setDashboardAlert({
        type: 'success',
        message: `Subject "${updated.name}" updated successfully.`,
      })
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to update subject.'
      setEditSubError(msg)
    } finally {
      setIsSubmittingEditSub(false)
    }
  }

  const handleDeleteSubject = async () => {
    if (!deleteTargetSub) return
    try {
      setIsDeletingSub(true)
      setDeleteSubError(null)
      await subjectService.deleteSubject(deleteTargetSub.id)
      setSubjects((prev) => prev.filter((s) => s.id !== deleteTargetSub.id))
      const subName = deleteTargetSub.name
      setDeleteTargetSub(null)
      setDashboardAlert({
        type: 'success',
        message: `Subject "${subName}" deleted successfully.`,
      })
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to delete subject.'
      setDeleteSubError(msg)
    } finally {
      setIsDeletingSub(false)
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

  // Filtered Subjects
  const filteredSubjects = subjects.filter((s) => {
    if (selectedDeptFilter === 'all') return true
    return s.departmentId === selectedDeptFilter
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

  // Admin Login Screen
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
            Sign in to manage Departments, Classes, Subjects, and Class Representatives.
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

  // Live Section Preview for Create Department Form
  const previewCreatedSections = generateClassNames(
    newDeptName,
    parseInt(newDeptSectionCount, 10) || 0
  )

  // Live Section Preview for Edit Department Form
  const previewEditSections = generateClassNames(
    editDeptName,
    parseInt(editDeptSectionCount, 10) || 0
  )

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
                Department, Class, Subject & CR Management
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
              onClick={() => setActiveTab('subjects')}
              className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-2 ${
                activeTab === 'subjects'
                  ? 'bg-slate-900 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              <BookOpen className="w-4 h-4" />
              <span>Subjects</span>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] ${
                  activeTab === 'subjects' ? 'bg-slate-800 text-slate-200' : 'bg-slate-200 text-slate-700'
                }`}
              >
                {subjects.length}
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

            {activeTab === 'subjects' && (
              <button
                type="button"
                onClick={() => handleOpenCreateSubject()}
                className="inline-flex items-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white rounded-xl text-xs font-semibold shadow-sm transition-all cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>+ Add Subject</span>
              </button>
            )}
          </div>
        </div>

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
                    Departments & Configured Sections
                  </h2>
                  <p className="text-xs text-slate-500">
                    Each department automatically generates class options (e.g. CSE-A, CSE-B).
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

              <div className="p-4 sm:p-6 grid grid-cols-1 md:grid-cols-2 gap-4">
                {isLoadingDepts && departments.length === 0 ? (
                  <div className="col-span-2 py-12 text-center text-slate-500">
                    <Loader2 className="w-6 h-6 animate-spin text-emerald-600 mx-auto mb-2" />
                    Loading departments...
                  </div>
                ) : departments.length === 0 ? (
                  <div className="col-span-2 py-12 text-center text-slate-400">
                    No departments created yet. Click "+ Create Department" to create one.
                  </div>
                ) : (
                  departments.map((dept) => {
                    const deptSecs = sections.filter((s) => s.departmentId === dept.id)
                    const deptSubs = subjects.filter((s) => s.departmentId === dept.id)
                    const assignedCount = deptSecs.filter((sec) =>
                      crList.some((cr) => cr.section_id === sec.id)
                    ).length

                    return (
                      <div
                        key={dept.id}
                        className="bg-slate-50/70 border border-slate-200 rounded-2xl p-5 space-y-4 hover:border-slate-300 transition-colors"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-xl bg-slate-900 text-white flex items-center justify-center font-black text-sm">
                              {dept.name.slice(0, 3)}
                            </div>
                            <div>
                              <h3 className="text-base font-extrabold text-slate-900">{dept.name}</h3>
                              <p className="text-xs text-slate-500">
                                {dept.sectionCount} {dept.sectionCount === 1 ? 'Section' : 'Sections'} •{' '}
                                <span className="font-semibold text-emerald-700">{assignedCount} Assigned</span>
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleOpenEditDept(dept)}
                              className="p-1.5 text-slate-500 hover:text-emerald-700 hover:bg-emerald-50 rounded-lg transition-colors cursor-pointer"
                              title="Edit department sections"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setDeleteTargetDept(dept)
                                setDeleteDeptError(null)
                              }}
                              className="p-1.5 text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                              title="Delete department"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>

                        {/* Generated Classes list */}
                        <div>
                          <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-2">
                            Generated Classes:
                          </span>
                          <div className="flex flex-wrap gap-1.5">
                            {deptSecs.map((sec) => {
                              const crAssigned = crList.find((cr) => cr.section_id === sec.id)
                              return (
                                <span
                                  key={sec.id}
                                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold border ${
                                    crAssigned
                                      ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                      : 'bg-white text-slate-700 border-slate-200'
                                  }`}
                                  title={
                                    crAssigned
                                      ? `Assigned to ${crAssigned.name} (@${crAssigned.username})`
                                      : 'Unassigned class'
                                  }
                                >
                                  <span>{sec.sectionName}</span>
                                  {crAssigned ? (
                                    <Check className="w-3 h-3 text-emerald-600" />
                                  ) : (
                                    <span className="w-1.5 h-1.5 rounded-full bg-slate-300" />
                                  )}
                                </span>
                              )
                            })}
                          </div>
                        </div>

                        {/* Department Subjects */}
                        <div className="pt-3 border-t border-slate-200/60 space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                              <BookOpen className="w-3 h-3 text-purple-600" />
                              <span>Department Subjects ({deptSubs.length}):</span>
                            </span>
                            <button
                              type="button"
                              onClick={() => handleOpenCreateSubject(dept.id)}
                              className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 hover:text-emerald-800 hover:underline cursor-pointer"
                            >
                              <Plus className="w-3 h-3" />
                              <span>Add Subject</span>
                            </button>
                          </div>

                          {deptSubs.length === 0 ? (
                            <p className="text-xs text-slate-400 italic">
                              No subjects configured yet for {dept.name}.
                            </p>
                          ) : (
                            <div className="flex flex-wrap gap-1.5">
                              {deptSubs.map((sub) => (
                                <div
                                  key={sub.id}
                                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold bg-white border border-slate-200 shadow-2xs group hover:border-slate-300 transition-colors"
                                >
                                  <span className="text-slate-800">{sub.name}</span>
                                  {sub.code && (
                                    <span className="text-[10px] font-mono text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded">
                                      {sub.code}
                                    </span>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => handleOpenEditSubject(sub)}
                                    className="p-0.5 text-slate-400 hover:text-emerald-700 rounded transition-colors cursor-pointer"
                                    title={`Edit ${sub.name}`}
                                  >
                                    <Edit3 className="w-3 h-3" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setDeleteTargetSub(sub)
                                      setDeleteSubError(null)
                                    }}
                                    className="p-0.5 text-slate-400 hover:text-rose-600 rounded transition-colors cursor-pointer"
                                    title={`Delete ${sub.name}`}
                                  >
                                    <Trash2 className="w-3 h-3" />
                                  </button>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    )
                  })
                )}
              </div>
            </div>
          </div>
        )}

        {/* ==================================================== */}
        {/* TAB 3: SUBJECTS */}
        {/* ==================================================== */}
        {activeTab === 'subjects' && (
          <div className="space-y-6">
            <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
              <div className="p-4 sm:p-6 border-b border-slate-100 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4">
                <div>
                  <h2 className="text-base font-bold text-slate-900">Department Subjects</h2>
                  <p className="text-xs text-slate-500">
                    Subjects configured for a department are visible to all CRs in that department.
                  </p>
                </div>

                <div className="flex items-center gap-3">
                  {/* Department Filter */}
                  <select
                    value={selectedDeptFilter}
                    onChange={(e) => setSelectedDeptFilter(e.target.value)}
                    className="text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5 text-slate-700 font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-500 cursor-pointer"
                  >
                    <option value="all">All Departments</option>
                    {departments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    onClick={loadSubjects}
                    disabled={isLoadingSubjects}
                    className="p-2 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-lg border border-slate-200 transition-colors cursor-pointer disabled:opacity-50"
                    title="Refresh subjects"
                  >
                    <RotateCcw className={`w-3.5 h-3.5 ${isLoadingSubjects ? 'animate-spin' : ''}`} />
                  </button>

                  <button
                    type="button"
                    onClick={() => handleOpenCreateSubject(selectedDeptFilter !== 'all' ? selectedDeptFilter : undefined)}
                    className="inline-flex items-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white rounded-xl text-xs font-semibold shadow-sm transition-all cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Add Subject</span>
                  </button>
                </div>
              </div>

              {subjectError && (
                <div className="p-4 m-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs">
                  {subjectError}
                </div>
              )}

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-100 bg-slate-50/75 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                      <th className="py-3 px-4 sm:px-6">Subject Name</th>
                      <th className="py-3 px-4">Subject Code</th>
                      <th className="py-3 px-4">Department</th>
                      <th className="py-3 px-4 sm:px-6 text-right whitespace-nowrap">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {isLoadingSubjects && subjects.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="py-12 text-center text-slate-500">
                          <Loader2 className="w-6 h-6 animate-spin text-emerald-600 mx-auto mb-2" />
                          Loading subjects...
                        </td>
                      </tr>
                    ) : filteredSubjects.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="py-12 text-center text-slate-400">
                          No subjects configured for this selection. Click "+ Add Subject" to create one.
                        </td>
                      </tr>
                    ) : (
                      filteredSubjects.map((sub) => {
                        const dept = departments.find((d) => d.id === sub.departmentId)
                        return (
                          <tr key={sub.id} className="hover:bg-slate-50/50 transition-colors">
                            <td className="py-3 px-4 sm:px-6 font-semibold text-slate-900">
                              {sub.name}
                            </td>
                            <td className="py-3 px-4">
                              {sub.code ? (
                                <span className="font-mono text-xs font-bold text-slate-700 bg-slate-100 px-2 py-0.5 rounded">
                                  {sub.code}
                                </span>
                              ) : (
                                <span className="text-slate-400 italic">—</span>
                              )}
                            </td>
                            <td className="py-3 px-4">
                              <span className="font-bold text-slate-800 bg-slate-100 px-2.5 py-0.5 rounded-md text-[11px]">
                                {dept?.name || 'Department'}
                              </span>
                            </td>
                            <td className="py-3 px-4 sm:px-6 text-right whitespace-nowrap">
                              <div className="flex items-center justify-end gap-2 flex-nowrap shrink-0">
                                <button
                                  type="button"
                                  onClick={() => handleOpenEditSubject(sub)}
                                  className="h-7 inline-flex items-center justify-center gap-1.5 px-2.5 text-[11px] font-semibold text-emerald-700 hover:text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
                                >
                                  <Edit3 className="w-3.5 h-3.5 shrink-0" />
                                  <span>Edit</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setDeleteTargetSub(sub)
                                    setDeleteSubError(null)
                                  }}
                                  className="h-7 inline-flex items-center justify-center gap-1.5 px-2.5 text-[11px] font-semibold text-rose-700 hover:text-rose-800 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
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
                        {dept.name} ({dept.sectionCount} {dept.sectionCount === 1 ? 'Section' : 'Sections'})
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
                    {sections
                      .filter((s) => s.departmentId === newUserData.departmentId)
                      .map((sec) => {
                        const isAssigned = crList.some((cr) => cr.section_id === sec.id)
                        return (
                          <option key={sec.id} value={sec.id}>
                            {sec.sectionName} {isAssigned ? '• (Already Assigned)' : '• Available'}
                          </option>
                        )
                      })}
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
                      {dept.name}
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
                  {sections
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
                    })}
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
      {isCreateDeptModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-slate-200 shadow-xl max-w-md w-full p-6 sm:p-8 space-y-6 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-slate-900 text-white flex items-center justify-center">
                  <Building2 className="w-5 h-5 text-emerald-400" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">Create Department</h3>
                  <p className="text-xs text-slate-500">
                    Sections and classes are generated automatically.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsCreateDeptModalOpen(false)}
                className="text-slate-400 hover:text-slate-700 p-1 rounded-lg cursor-pointer"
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
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                  Department Name
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. CSE, CSM, CSD, IT"
                  value={newDeptName}
                  onChange={(e) => setNewDeptName(e.target.value.toUpperCase())}
                  className="block w-full px-3.5 py-2.5 bg-slate-50/50 border border-slate-200 rounded-xl text-sm font-bold uppercase placeholder:normal-case placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-all"
                />
              </div>

              {/* Number of Sections */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                  Number of Sections
                </label>
                <input
                  type="number"
                  min={1}
                  max={26}
                  required
                  placeholder="4"
                  value={newDeptSectionCount}
                  onChange={(e) => setNewDeptSectionCount(e.target.value)}
                  className="block w-full px-3.5 py-2.5 bg-slate-50/50 border border-slate-200 rounded-xl text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-all"
                />
              </div>

              {/* Live Preview of Sections (Requirement 20) */}
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600 block">
                  Sections that will be created:
                </span>
                {previewCreatedSections.length === 0 ? (
                  <span className="text-xs text-slate-400 italic">
                    Enter department name and section count to preview generated classes.
                  </span>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {previewCreatedSections.map((secName) => (
                      <span
                        key={secName}
                        className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl text-xs font-bold bg-white text-emerald-800 border border-emerald-200 shadow-2xs"
                      >
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                        <span>{secName}</span>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsCreateDeptModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-600 hover:text-slate-800 border border-slate-200 rounded-xl transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingDept || previewCreatedSections.length === 0}
                  className="inline-flex items-center gap-2 px-5 py-2 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white rounded-xl text-xs font-semibold shadow-sm transition-all cursor-pointer disabled:opacity-50"
                >
                  {isSubmittingDept ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Creating...</span>
                    </>
                  ) : (
                    <span>Create Department</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================================================== */}
      {/* MODAL 4: EDIT DEPARTMENT (Requirement 13, 14) */}
      {/* ==================================================== */}
      {editTargetDept && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-slate-200 shadow-xl max-w-md w-full p-6 sm:p-8 space-y-6 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-slate-900 text-white flex items-center justify-center">
                  <Edit3 className="w-5 h-5 text-emerald-400" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">Edit Department</h3>
                  <p className="text-xs text-slate-500">
                    Adjust section count safely without invalidating user assignments.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEditTargetDept(null)}
                className="text-slate-400 hover:text-slate-700 p-1 rounded-lg cursor-pointer"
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
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                  Department Name
                </label>
                <input
                  type="text"
                  required
                  value={editDeptName}
                  onChange={(e) => setEditDeptName(e.target.value.toUpperCase())}
                  className="block w-full px-3.5 py-2.5 bg-slate-50/50 border border-slate-200 rounded-xl text-sm font-bold uppercase focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-all"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                  Number of Sections
                </label>
                <input
                  type="number"
                  min={1}
                  max={26}
                  required
                  value={editDeptSectionCount}
                  onChange={(e) => setEditDeptSectionCount(e.target.value)}
                  className="block w-full px-3.5 py-2.5 bg-slate-50/50 border border-slate-200 rounded-xl text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-all"
                />
              </div>

              <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600 block">
                  Resulting Classes:
                </span>
                <div className="flex flex-wrap gap-2">
                  {previewEditSections.map((secName) => (
                    <span
                      key={secName}
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl text-xs font-bold bg-white text-emerald-800 border border-emerald-200 shadow-2xs"
                    >
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                      <span>{secName}</span>
                    </span>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setEditTargetDept(null)}
                  className="px-4 py-2 text-xs font-medium text-slate-600 hover:text-slate-800 border border-slate-200 rounded-xl transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingEditDept}
                  className="inline-flex items-center gap-2 px-5 py-2 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white rounded-xl text-xs font-semibold shadow-sm transition-all cursor-pointer disabled:opacity-50"
                >
                  {isSubmittingEditDept ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Updating...</span>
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
      {/* MODAL 6: CREATE SUBJECT */}
      {/* ==================================================== */}
      {isCreateSubModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-slate-200 shadow-xl max-w-md w-full p-6 sm:p-8 space-y-6 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-slate-900 text-white flex items-center justify-center">
                  <BookOpen className="w-5 h-5 text-emerald-400" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">Add Subject</h3>
                  <p className="text-xs text-slate-500">
                    Assign subject to a Department.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsCreateSubModalOpen(false)}
                className="text-slate-400 hover:text-slate-700 p-1 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {createSubError && (
              <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-xs">
                {createSubError}
              </div>
            )}

            <form onSubmit={handleCreateSubject} className="space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                  Department
                </label>
                <select
                  required
                  value={newSubDeptId}
                  onChange={(e) => setNewSubDeptId(e.target.value)}
                  className="block w-full px-3.5 py-2.5 bg-slate-50/50 border border-slate-200 rounded-xl text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-all cursor-pointer"
                >
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                  Subject Name <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Operating Systems & Files (OSF)"
                  value={newSubName}
                  onChange={(e) => setNewSubName(e.target.value)}
                  className="block w-full px-3.5 py-2.5 bg-slate-50/50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-all"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                  Subject Code <span className="text-slate-400 font-normal">(Optional)</span>
                </label>
                <input
                  type="text"
                  placeholder="e.g. OSF, CS301"
                  value={newSubCode}
                  onChange={(e) => setNewSubCode(e.target.value.toUpperCase())}
                  className="block w-full px-3.5 py-2.5 bg-slate-50/50 border border-slate-200 rounded-xl text-sm uppercase font-mono focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-all"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsCreateSubModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-600 hover:text-slate-800 border border-slate-200 rounded-xl transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingSub}
                  className="inline-flex items-center gap-2 px-5 py-2 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white rounded-xl text-xs font-semibold shadow-sm transition-all cursor-pointer disabled:opacity-50"
                >
                  {isSubmittingSub ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Creating...</span>
                    </>
                  ) : (
                    <span>Add Subject</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================================================== */}
      {/* MODAL 7: EDIT SUBJECT */}
      {/* ==================================================== */}
      {editTargetSub && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-slate-200 shadow-xl max-w-md w-full p-6 sm:p-8 space-y-6 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-slate-900 text-white flex items-center justify-center">
                  <Edit3 className="w-5 h-5 text-emerald-400" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">Edit Subject</h3>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEditTargetSub(null)}
                className="text-slate-400 hover:text-slate-700 p-1 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {editSubError && (
              <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-xs">
                {editSubError}
              </div>
            )}

            {editTargetSub && (
              <div className="text-xs text-slate-500 bg-slate-50 px-3.5 py-2.5 rounded-xl border border-slate-200/80 flex items-center justify-between">
                <span className="font-semibold text-slate-500">Department:</span>
                <span className="font-bold text-slate-800">
                  {departments.find((d) => d.id === editTargetSub.departmentId)?.name || 'Department'}
                </span>
              </div>
            )}

            <form onSubmit={handleUpdateSubject} className="space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                  Subject Name
                </label>
                <input
                  type="text"
                  required
                  value={editSubName}
                  onChange={(e) => setEditSubName(e.target.value)}
                  className="block w-full px-3.5 py-2.5 bg-slate-50/50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-all"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                  Subject Code
                </label>
                <input
                  type="text"
                  value={editSubCode}
                  onChange={(e) => setEditSubCode(e.target.value.toUpperCase())}
                  className="block w-full px-3.5 py-2.5 bg-slate-50/50 border border-slate-200 rounded-xl text-sm uppercase font-mono focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-all"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setEditTargetSub(null)}
                  className="px-4 py-2 text-xs font-medium text-slate-600 hover:text-slate-800 border border-slate-200 rounded-xl transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingEditSub}
                  className="inline-flex items-center gap-2 px-5 py-2 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white rounded-xl text-xs font-semibold shadow-sm transition-all cursor-pointer disabled:opacity-50"
                >
                  {isSubmittingEditSub ? (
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
      {/* MODAL 8: DELETE SUBJECT */}
      {/* ==================================================== */}
      {deleteTargetSub && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-slate-200 shadow-xl max-w-md w-full p-6 sm:p-8 space-y-5 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center">
                  <Trash2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">Delete Subject?</h3>
                  <p className="text-xs text-slate-500 font-semibold">{deleteTargetSub.name}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDeleteTargetSub(null)}
                className="text-slate-400 hover:text-slate-700 p-1 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {deleteSubError && (
              <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-xs">
                {deleteSubError}
              </div>
            )}

            <p className="text-xs text-slate-600 leading-relaxed">
              Are you sure you want to delete subject{' '}
              <strong className="text-slate-900 font-bold">{deleteTargetSub.name}</strong>?
            </p>

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setDeleteTargetSub(null)}
                className="px-4 py-2 text-xs font-medium text-slate-600 hover:text-slate-800 border border-slate-200 rounded-xl transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteSubject}
                disabled={isDeletingSub}
                className="inline-flex items-center gap-2 px-5 py-2 bg-rose-600 hover:bg-rose-700 active:bg-rose-800 text-white rounded-xl text-xs font-semibold shadow-sm transition-all cursor-pointer disabled:opacity-50"
              >
                {isDeletingSub ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Deleting...</span>
                  </>
                ) : (
                  <span>Delete Subject</span>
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
    </div>
  )
}
