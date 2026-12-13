import React, { useState, useMemo, useCallback, useEffect } from 'react'
import {
  GraduationCap,
  UserPlus,
  Search,
  RotateCcw,
  AlertCircle,
  Loader2,
  X,
  User,
  Eye,
  EyeOff,
  Layers,
  Building2,
  Calendar,
  BookOpen,
  Users,
  Edit3,
  UserCheck,
  UserX,
  KeyRound,
  Trash2,
} from 'lucide-react'
import { adminService } from '../../services/adminService'
import { departmentSubjectService } from '../../services/departmentSubjectService'
import { departmentClassService } from '../../services/departmentClassService'
import { Modal } from '../ui/Modal'
import type {
  Department,
  AcademicYear,
  Subject,
  DepartmentClass,
  FacultyProfile,
  FacultyAssignment,
} from '../../types'

interface DepartmentFacultyTabProps {
  department: Department
  years: AcademicYear[]
  facultyList: FacultyProfile[]
  isLoading: boolean
  error: string | null
  onReloadFaculty: () => Promise<void>
  onAlert: (alert: { type: 'success' | 'error'; message: string }) => void
}

function extractFacultyAssignments(
  faculty: FacultyProfile,
  deptId: string
): {
  yearIds: string[]
  subjIds: { yearId: string; subjectId: string }[]
  classIds: { yearId: string; classId: string }[]
  otherAssignments: FacultyAssignment[]
} {
  const yearSet = new Set<string>()
  const subjList: { yearId: string; subjectId: string }[] = []
  const classList: { yearId: string; classId: string }[] = []
  const otherAssignments: FacultyAssignment[] = []

  // Populate from structured arrays returned by admin-api get-faculty
  for (const y of (faculty.yearIds || []) as unknown as { deptId: string; yearId: string }[]) {
    if (typeof y === 'object' && y !== null) {
      if (y.deptId === deptId && y.yearId) {
        yearSet.add(y.yearId)
      } else if (y.deptId && y.yearId) {
        otherAssignments.push({ departmentId: y.deptId, yearId: y.yearId })
      }
    }
  }

  for (const s of (faculty.subjectIds || []) as unknown as {
    deptId: string
    yearId: string
    subjectId: string
  }[]) {
    if (typeof s === 'object' && s !== null) {
      if (s.deptId === deptId && s.yearId && s.subjectId) {
        yearSet.add(s.yearId)
        if (!subjList.some((x) => x.yearId === s.yearId && x.subjectId === s.subjectId)) {
          subjList.push({ yearId: s.yearId, subjectId: s.subjectId })
        }
      } else if (s.deptId && s.yearId && s.subjectId) {
        otherAssignments.push({
          departmentId: s.deptId,
          yearId: s.yearId,
          subjectId: s.subjectId,
        })
      }
    }
  }

  for (const c of (faculty.classIds || []) as unknown as {
    deptId: string
    yearId: string
    classId: string
  }[]) {
    if (typeof c === 'object' && c !== null) {
      if (c.deptId === deptId && c.yearId && c.classId) {
        yearSet.add(c.yearId)
        if (!classList.some((x) => x.yearId === c.yearId && x.classId === c.classId)) {
          classList.push({ yearId: c.yearId, classId: c.classId })
        }
      } else if (c.deptId && c.yearId && c.classId) {
        otherAssignments.push({
          departmentId: c.deptId,
          yearId: c.yearId,
          classId: c.classId,
        })
      }
    }
  }

  // Fallback to faculty.assignments if present
  for (const a of faculty.assignments || []) {
    if (a.departmentId === deptId) {
      if (a.yearId) yearSet.add(a.yearId)
      if (a.yearId && a.subjectId && !subjList.some((x) => x.yearId === a.yearId && x.subjectId === a.subjectId)) {
        subjList.push({ yearId: a.yearId, subjectId: a.subjectId })
      }
      if (a.yearId && a.classId && !classList.some((x) => x.yearId === a.yearId && x.classId === a.classId)) {
        classList.push({ yearId: a.yearId, classId: a.classId })
      }
    } else if (a.departmentId) {
      otherAssignments.push(a)
    }
  }

  return {
    yearIds: Array.from(yearSet),
    subjIds: subjList,
    classIds: classList,
    otherAssignments,
  }
}

export const DepartmentFacultyTab: React.FC<DepartmentFacultyTabProps> = ({
  department,
  years,
  facultyList,
  isLoading,
  error,
  onReloadFaculty,
  onAlert,
}) => {
  // Filters
  const [searchQuery, setSearchQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'deactivated'>('all')
  const [togglingFacultyId, setTogglingFacultyId] = useState<string | null>(null)

  // Add / Edit Modal State
  const [isFormModalOpen, setIsFormModalOpen] = useState(false)
  const [editTarget, setEditTarget] = useState<FacultyProfile | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  // Form Inputs
  const [formName, setFormName] = useState('')
  const [formUsername, setFormUsername] = useState('')
  const [formPassword, setFormPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)

  // Department-Scoped Assignments
  const [selectedYearIds, setSelectedYearIds] = useState<string[]>([])
  const [selectedSubjIds, setSelectedSubjIds] = useState<{ yearId: string; subjectId: string }[]>([])
  const [selectedClassIds, setSelectedClassIds] = useState<{ yearId: string; classId: string }[]>([])

  // Dependent Options Caches (keyed by yearId)
  const [subjectsMap, setSubjectsMap] = useState<Record<string, Subject[]>>({})
  const [classesMap, setClassesMap] = useState<Record<string, DepartmentClass[]>>({})
  const [loadingYearDetails, setLoadingYearDetails] = useState<Record<string, boolean>>({})
  const [yearDetailsError, setYearDetailsError] = useState<Record<string, string | null>>({})

  // Clear cached year options and selections when department changes
  useEffect(() => {
    setSubjectsMap({})
    setClassesMap({})
    setLoadingYearDetails({})
    setYearDetailsError({})
    setSelectedYearIds([])
    setSelectedSubjIds([])
    setSelectedClassIds([])
  }, [department.id])

  // Reset Password Modal
  const [resetTarget, setResetTarget] = useState<FacultyProfile | null>(null)
  const [resetPasswordInput, setResetPasswordInput] = useState('')
  const [isResettingPassword, setIsResettingPassword] = useState(false)
  const [resetPasswordError, setResetPasswordError] = useState<string | null>(null)

  // Delete Confirmation Modal
  const [deleteTarget, setDeleteTarget] = useState<FacultyProfile | null>(null)
  const [isDeleting, setIsDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)

  const loadOptionsForYear = useCallback(
    async (yearId: string) => {
      if (!department.id || !yearId) return
      setLoadingYearDetails((prev) => ({ ...prev, [yearId]: true }))
      setYearDetailsError((prev) => ({ ...prev, [yearId]: null }))
      try {
        const [subjs, cls] = await Promise.all([
          departmentSubjectService.getSubjects(department.id, yearId),
          departmentClassService.getClasses(department.id, yearId),
        ])
        setSubjectsMap((prev) => ({ ...prev, [yearId]: subjs }))
        setClassesMap((prev) => ({ ...prev, [yearId]: cls }))
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Failed to load subjects and classes for this year.'
        console.error(`Failed to load subjects and classes for year ${yearId}:`, err)
        setYearDetailsError((prev) => ({ ...prev, [yearId]: msg }))
      } finally {
        setLoadingYearDetails((prev) => ({ ...prev, [yearId]: false }))
      }
    },
    [department.id]
  )

  const handleOpenAdd = useCallback(() => {
    setEditTarget(null)
    setFormName('')
    setFormUsername('')
    setFormPassword('')
    setShowPassword(false)
    setSelectedYearIds([])
    setSelectedSubjIds([])
    setSelectedClassIds([])
    setFormError(null)
    setIsFormModalOpen(true)
  }, [])

  const handleOpenEdit = useCallback(
    (faculty: FacultyProfile) => {
      const extracted = extractFacultyAssignments(faculty, department.id)
      setEditTarget(faculty)
      setFormName(faculty.name)
      setFormUsername(faculty.username)
      setFormPassword('')
      setShowPassword(false)
      setSelectedYearIds(extracted.yearIds)
      setSelectedSubjIds(extracted.subjIds)
      setSelectedClassIds(extracted.classIds)
      setFormError(null)
      setIsFormModalOpen(true)

      for (const yId of extracted.yearIds) {
        loadOptionsForYear(yId)
      }
    },
    [department.id, loadOptionsForYear]
  )

  const handleToggleYear = (yearId: string) => {
    setSelectedYearIds((prev) => {
      if (prev.includes(yearId)) {
        setSelectedSubjIds((sPrev) => sPrev.filter((s) => s.yearId !== yearId))
        setSelectedClassIds((cPrev) => cPrev.filter((c) => c.yearId !== yearId))
        return prev.filter((id) => id !== yearId)
      }
      loadOptionsForYear(yearId)
      return [...prev, yearId]
    })
  }

  const handleToggleSubject = (yearId: string, subjectId: string) => {
    setSelectedSubjIds((prev) => {
      const exists = prev.some((s) => s.yearId === yearId && s.subjectId === subjectId)
      if (exists) {
        return prev.filter((s) => !(s.yearId === yearId && s.subjectId === subjectId))
      }
      return [...prev, { yearId, subjectId }]
    })
  }

  const handleToggleClass = (yearId: string, classId: string) => {
    setSelectedClassIds((prev) => {
      const exists = prev.some((c) => c.yearId === yearId && c.classId === classId)
      if (exists) {
        return prev.filter((c) => !(c.yearId === yearId && c.classId === classId))
      }
      return [...prev, { yearId, classId }]
    })
  }

  const handleSelectAllSubjects = (yearId: string, subjs: Subject[]) => {
    setSelectedSubjIds((prev) => {
      const others = prev.filter((s) => s.yearId !== yearId)
      return [...others, ...subjs.map((s) => ({ yearId, subjectId: s.id }))]
    })
  }

  const handleClearSubjects = (yearId: string) => {
    setSelectedSubjIds((prev) => prev.filter((s) => s.yearId !== yearId))
  }

  const handleSelectAllClasses = (yearId: string, classes: DepartmentClass[]) => {
    setSelectedClassIds((prev) => {
      const others = prev.filter((c) => c.yearId !== yearId)
      return [...others, ...classes.map((c) => ({ yearId, classId: c.id }))]
    })
  }

  const handleClearClasses = (yearId: string) => {
    setSelectedClassIds((prev) => prev.filter((c) => c.yearId !== yearId))
  }

  const handleSaveFaculty = async (e: React.FormEvent) => {
    e.preventDefault()
    setFormError(null)

    const cleanName = formName.trim()
    const cleanUsername = formUsername.trim().toLowerCase()
    const password = formPassword

    if (!cleanName) {
      setFormError('Faculty name cannot be empty.')
      return
    }
    if (!cleanUsername) {
      setFormError('Username cannot be empty.')
      return
    }
    if (!/^[a-z0-9_.-]{2,50}$/.test(cleanUsername)) {
      setFormError(
        'Username must be 2-50 characters with only lowercase letters, numbers, underscores, hyphens, or dots.'
      )
      return
    }

    if (!editTarget) {
      if (!password || password.length < 6) {
        setFormError('Initial password must be at least 6 characters long.')
        return
      }
    } else if (password && password.length < 6) {
      setFormError('New password must be at least 6 characters long.')
      return
    }

    // Build assignments for the current department
    const currentDeptAssignments: FacultyAssignment[] = []
    if (selectedYearIds.length === 0) {
      currentDeptAssignments.push({ departmentId: department.id, yearId: '' })
    } else {
      for (const yearId of selectedYearIds) {
        const ySubjs = selectedSubjIds.filter((s) => s.yearId === yearId)
        const yClasses = selectedClassIds.filter((c) => c.yearId === yearId)

        for (const s of ySubjs) {
          currentDeptAssignments.push({
            departmentId: department.id,
            yearId,
            subjectId: s.subjectId,
          })
        }
        for (const c of yClasses) {
          currentDeptAssignments.push({
            departmentId: department.id,
            yearId,
            classId: c.classId,
          })
        }
        if (ySubjs.length === 0 && yClasses.length === 0) {
          currentDeptAssignments.push({
            departmentId: department.id,
            yearId,
          })
        }
      }
    }

    try {
      setIsSubmitting(true)
      if (editTarget) {
        const { otherAssignments } = extractFacultyAssignments(editTarget, department.id)
        const mergedDeptIds = Array.from(new Set([...(editTarget.departmentIds || []), department.id]))
        const mergedAssignments = [...otherAssignments, ...currentDeptAssignments]

        const updated = await adminService.updateFaculty(editTarget.id, {
          name: cleanName,
          username: cleanUsername,
          password: password || undefined,
          departmentIds: mergedDeptIds,
          assignments: mergedAssignments,
        })
        await onReloadFaculty()
        setIsFormModalOpen(false)
        setEditTarget(null)
        onAlert({
          type: 'success',
          message: `Faculty account "@${updated.username}" updated successfully in ${department.name}.`,
        })
      } else {
        const created = await adminService.createFaculty({
          name: cleanName,
          username: cleanUsername,
          password,
          departmentIds: [department.id],
          assignments: currentDeptAssignments,
        })
        await onReloadFaculty()
        setIsFormModalOpen(false)
        onAlert({
          type: 'success',
          message: `Faculty account "@${created.username}" created and assigned to ${department.name}.`,
        })
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to save faculty account.'
      setFormError(msg)
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleToggleStatus = async (faculty: FacultyProfile) => {
    try {
      setTogglingFacultyId(faculty.id)
      const updated = await adminService.toggleFacultyStatus(faculty.id)
      await onReloadFaculty()
      onAlert({
        type: 'success',
        message: `Faculty account "@${updated.username}" is now ${updated.isActive ? 'Active' : 'Deactivated'}.`,
      })
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to toggle faculty status.'
      onAlert({ type: 'error', message: msg })
    } finally {
      setTogglingFacultyId(null)
    }
  }

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!resetTarget) return
    setResetPasswordError(null)

    if (!resetPasswordInput || resetPasswordInput.length < 6) {
      setResetPasswordError('New password must be at least 6 characters long.')
      return
    }

    try {
      setIsResettingPassword(true)
      await adminService.resetFacultyPassword(resetTarget.id, resetPasswordInput)
      const username = resetTarget.username
      setResetTarget(null)
      setResetPasswordInput('')
      await onReloadFaculty()
      onAlert({
        type: 'success',
        message: `Password for @${username} has been reset successfully.`,
      })
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to reset faculty password.'
      setResetPasswordError(msg)
    } finally {
      setIsResettingPassword(false)
    }
  }

  const handleDeleteFaculty = async () => {
    if (!deleteTarget) return
    try {
      setIsDeleting(true)
      setDeleteError(null)
      await adminService.deleteFaculty(deleteTarget.id)
      await onReloadFaculty()
      const username = deleteTarget.username
      setDeleteTarget(null)
      onAlert({
        type: 'success',
        message: `Faculty account "@${username}" deleted successfully.`,
      })
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to delete faculty account.'
      setDeleteError(msg)
    } finally {
      setIsDeleting(false)
    }
  }

  // Filter faculty list to this department + search + status
  const deptFaculty = useMemo(() => {
    return facultyList.filter((fac) => fac.departmentIds.includes(department.id))
  }, [facultyList, department.id])

  const filteredFaculty = useMemo(() => {
    return deptFaculty.filter((fac) => {
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase()
        const matchesName = fac.name.toLowerCase().includes(q)
        const matchesUser = fac.username.toLowerCase().includes(q)
        if (!matchesName && !matchesUser) return false
      }
      if (statusFilter === 'active' && !fac.isActive) return false
      if (statusFilter === 'deactivated' && fac.isActive) return false
      return true
    })
  }, [deptFaculty, searchQuery, statusFilter])

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-3xl border border-slate-200/80 shadow-xs overflow-hidden">
        {/* Header */}
        <div className="p-4 sm:p-6 border-b border-slate-100 flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base font-bold text-slate-900">
                {department.name} Faculty
              </h2>
              {department.code && (
                <span className="font-mono text-[10px] font-bold bg-slate-100 text-slate-700 px-2 py-0.5 rounded border border-slate-200">
                  {department.code}
                </span>
              )}
              <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800">
                {deptFaculty.length} Total
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Create and manage faculty accounts, credentials, and year/subject/class assignments for{' '}
              <span className="font-semibold text-slate-700">{department.name}</span>.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Search */}
            <div className="relative min-w-[200px] flex-1 sm:flex-initial">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Search name or @username..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-8 pr-7 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-700 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-all"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Status Filter */}
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | 'active' | 'deactivated')}
              className="text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5 text-slate-700 font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-500 cursor-pointer"
            >
              <option value="all">All Statuses</option>
              <option value="active">Active Only</option>
              <option value="deactivated">Deactivated Only</option>
            </select>

            {/* Refresh */}
            <button
              type="button"
              onClick={onReloadFaculty}
              disabled={isLoading}
              className="p-2 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-lg border border-slate-200 transition-colors cursor-pointer disabled:opacity-50"
              title="Refresh faculty accounts"
            >
              <RotateCcw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            </button>

            {/* Add Faculty */}
            <button
              type="button"
              onClick={handleOpenAdd}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white rounded-lg text-xs font-semibold shadow-xs transition-all cursor-pointer"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>+ Add Faculty</span>
            </button>
          </div>
        </div>

        {/* Error Banner */}
        {error && (
          <div className="p-4 m-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
            <span>{error}</span>
          </div>
        )}

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/75 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                <th className="py-3 px-4 sm:px-6">Faculty Member</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Assigned Years</th>
                <th className="py-3 px-4">Assigned Subjects</th>
                <th className="py-3 px-4">Assigned Classes</th>
                <th className="py-3 px-4 sm:px-6 text-right whitespace-nowrap">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {isLoading && deptFaculty.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-slate-500">
                    <Loader2 className="w-6 h-6 animate-spin text-emerald-600 mx-auto mb-2" />
                    Loading faculty accounts for {department.name}...
                  </td>
                </tr>
              ) : filteredFaculty.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-slate-400">
                    <div className="max-w-sm mx-auto space-y-2">
                      <GraduationCap className="w-8 h-8 text-slate-300 mx-auto" />
                      <p className="font-semibold text-slate-700">No faculty accounts found</p>
                      <p className="text-xs text-slate-500">
                        {searchQuery || statusFilter !== 'all'
                          ? 'No faculty members match your filter criteria.'
                          : `Get started by adding the first faculty account for ${department.name}.`}
                      </p>
                      <button
                        type="button"
                        onClick={handleOpenAdd}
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
                  const deptAssignments = extractFacultyAssignments(fac, department.id)
                  const assignedYearNames = deptAssignments.yearIds
                    .map((yId) => years.find((y) => y.id === yId)?.name)
                    .filter(Boolean) as string[]
                  const subjectCount = deptAssignments.subjIds.length
                  const classCount = deptAssignments.classIds.length

                  return (
                    <tr key={fac.id} className="hover:bg-slate-50/50 transition-colors">
                      {/* Name & Username */}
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

                      {/* Status */}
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

                      {/* Assigned Years */}
                      <td className="py-3 px-4">
                        <div className="flex flex-wrap gap-1 max-w-xs">
                          {assignedYearNames.length > 0 ? (
                            assignedYearNames.map((yName) => (
                              <span
                                key={yName}
                                className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-100 text-slate-800 border border-slate-200"
                              >
                                {yName}
                              </span>
                            ))
                          ) : (
                            <span className="text-slate-400 italic text-[11px]">Department-wide</span>
                          )}
                        </div>
                      </td>

                      {/* Assigned Subjects */}
                      <td className="py-3 px-4">
                        <span
                          className={`px-2 py-0.5 rounded-md text-[11px] font-bold ${
                            subjectCount > 0
                              ? 'bg-blue-50 text-blue-700 border border-blue-200'
                              : 'bg-slate-100 text-slate-500'
                          }`}
                        >
                          {subjectCount} {subjectCount === 1 ? 'Subject' : 'Subjects'}
                        </span>
                      </td>

                      {/* Assigned Classes */}
                      <td className="py-3 px-4">
                        <span
                          className={`px-2 py-0.5 rounded-md text-[11px] font-bold ${
                            classCount > 0
                              ? 'bg-purple-50 text-purple-700 border border-purple-200'
                              : 'bg-slate-100 text-slate-500'
                          }`}
                        >
                          {classCount} {classCount === 1 ? 'Class' : 'Classes'}
                        </span>
                      </td>

                      {/* Actions */}
                      <td className="py-3 px-4 sm:px-6 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1.5 flex-nowrap shrink-0">
                          <button
                            type="button"
                            onClick={() => handleOpenEdit(fac)}
                            className="h-7 inline-flex items-center justify-center gap-1 px-2 text-[11px] font-semibold text-emerald-700 hover:text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
                            title="Edit Faculty Assignments"
                          >
                            <Edit3 className="w-3.5 h-3.5 shrink-0" />
                            <span>Edit</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleToggleStatus(fac)}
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

                          <button
                            type="button"
                            onClick={() => {
                              setResetTarget(fac)
                              setResetPasswordInput('')
                              setResetPasswordError(null)
                            }}
                            className="h-7 inline-flex items-center justify-center gap-1 px-2 text-[11px] font-semibold text-slate-700 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
                            title="Reset Password"
                          >
                            <KeyRound className="w-3.5 h-3.5 shrink-0" />
                            <span>Reset Pwd</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setDeleteTarget(fac)
                              setDeleteError(null)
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

      {/* ==================================================== */}
      {/* ADD / EDIT FACULTY MODAL (DEPARTMENT-SCOPED) */}
      {/* ==================================================== */}
      <Modal
        isOpen={isFormModalOpen}
        onClose={() => {
          setIsFormModalOpen(false)
          setEditTarget(null)
        }}
        disableClose={isSubmitting}
        maxWidthClass="max-w-3xl"
        panelClassName="rounded-2xl sm:rounded-3xl"
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 sm:px-8 pt-5 sm:pt-7 pb-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-slate-900 text-white flex items-center justify-center shrink-0">
              <GraduationCap className="w-5 h-5 text-emerald-400" />
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-bold text-slate-900 truncate">
                {editTarget ? 'Edit Faculty Account' : 'Add Faculty Account'}
              </h3>
              <p className="text-xs text-slate-500 break-words">
                {editTarget
                  ? `Update faculty details and assignments within ${department.name}.`
                  : `Create a new faculty account associated with ${department.name}.`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setIsFormModalOpen(false)
              setEditTarget(null)
            }}
            className="text-slate-400 hover:text-slate-700 p-1 rounded-lg cursor-pointer shrink-0"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="modal-scroll-body px-5 sm:px-8 py-5 space-y-5">
          {/* Department Context Banner */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 rounded-xl bg-emerald-50/80 border border-emerald-200 text-xs">
            <div className="flex flex-wrap items-center gap-2 text-emerald-900 font-semibold min-w-0">
              <Building2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span className="break-words">Department: {department.name}</span>
              {department.code && (
                <span className="font-mono text-[10px] bg-white text-emerald-800 px-2 py-0.5 rounded border border-emerald-200 font-bold shrink-0">
                  {department.code}
                </span>
              )}
            </div>
            <span className="text-[11px] font-semibold text-emerald-700 shrink-0">Auto-assigned</span>
          </div>

          {formError && (
            <div className="p-3.5 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
              <span>{formError}</span>
            </div>
          )}

          <form id="dept-faculty-form" onSubmit={handleSaveFaculty} className="space-y-6">
              {/* Credentials */}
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
                      value={formName}
                      onChange={(e) => setFormName(e.target.value)}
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
                        value={formUsername}
                        onChange={(e) => setFormUsername(e.target.value.toLowerCase().trim())}
                        className="block w-full pl-8 pr-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-mono focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-all"
                      />
                    </div>
                    <span className="text-[10px] text-slate-400 mt-1 block">
                      Lowercase letters, numbers, hyphens, or underscores.
                    </span>
                  </div>
                </div>

                {/* Password */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {editTarget ? (
                      <>
                        Reset Password{' '}
                        <span className="text-slate-400 font-normal">(Leave blank to keep unchanged)</span>
                      </>
                    ) : (
                      <>
                        Initial Password <span className="text-rose-500">*</span>
                      </>
                    )}
                  </label>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required={!editTarget}
                      placeholder={editTarget ? 'Enter new password if changing...' : 'Minimum 6 characters...'}
                      value={formPassword}
                      onChange={(e) => setFormPassword(e.target.value)}
                      className="block w-full px-3.5 py-2.5 pr-10 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-all"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5 rounded cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  <span className="text-[10px] text-slate-400 mt-1 block">
                    Secured with Supabase Authentication. Passwords are never stored in plain text.
                  </span>
                </div>
              </div>

              {/* Department-Scoped Assignments */}
              <div className="space-y-4 pt-4 border-t border-slate-100">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5 text-slate-400" />
                    <span>Year, Subject &amp; Class Assignments (Optional)</span>
                  </h4>
                  <span className="text-[11px] text-slate-500">
                    Scoped to {department.code || department.name}
                  </span>
                </div>

                {/* Academic Years Selector */}
                <div className="space-y-2">
                  <span className="text-[11px] font-bold text-slate-600 uppercase tracking-wider block">
                    Select Academic Years:
                  </span>

                  {years.length === 0 ? (
                    <div className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-xl p-3">
                      No academic years configured for {department.name} yet. You can still create the faculty account now and assign years/subjects/classes later.
                    </div>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {years.map((year) => {
                        const isYearSelected = selectedYearIds.includes(year.id)
                        return (
                          <button
                            type="button"
                            key={year.id}
                            onClick={() => handleToggleYear(year.id)}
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

                {/* Sub-panels for selected Years */}
                {selectedYearIds.length > 0 && (
                  <div className="space-y-3 pt-1">
                    {selectedYearIds.map((yearId) => {
                      const year = years.find((y) => y.id === yearId)
                      const yearSubjs = subjectsMap[yearId] || []
                      const yearClasses = classesMap[yearId] || []
                      const isLoadingDetails = loadingYearDetails[yearId]
                      const detailsError = yearDetailsError[yearId]

                      const selectedSubjsForYear = selectedSubjIds.filter((s) => s.yearId === yearId)
                      const selectedClassesForYear = selectedClassIds.filter((c) => c.yearId === yearId)

                      return (
                        <div
                          key={yearId}
                          className="border border-emerald-200/80 bg-slate-50/40 rounded-xl p-3.5 sm:p-4 space-y-3"
                        >
                          <div className="flex items-center justify-between border-b border-slate-200/70 pb-2">
                            <div className="flex items-center gap-2">
                              <Calendar className="w-3.5 h-3.5 text-emerald-600" />
                              <span className="font-bold text-slate-900 text-xs">
                                {year?.name || 'Academic Year'}
                              </span>
                            </div>
                            <span className="text-[10px] text-slate-400">
                              {department.code || department.name}
                            </span>
                          </div>

                          {isLoadingDetails ? (
                            <div className="flex items-center gap-2 text-xs text-slate-500 py-3 justify-center">
                              <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-600" />
                              <span>Loading subjects and classes...</span>
                            </div>
                          ) : detailsError ? (
                            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2">
                                <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                                <span>{detailsError}</span>
                              </div>
                              <button
                                type="button"
                                onClick={() => loadOptionsForYear(yearId)}
                                className="px-2.5 py-1 rounded-md bg-white border border-rose-200 text-rose-700 hover:bg-rose-100 font-semibold text-[11px] shrink-0 cursor-pointer"
                              >
                                Retry
                              </button>
                            </div>
                          ) : (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                              {/* Subjects */}
                              <div className="space-y-2">
                                <div className="flex items-center justify-between">
                                  <span className="text-[11px] font-bold text-slate-700 flex items-center gap-1">
                                    <BookOpen className="w-3 h-3 text-slate-400" />
                                    <span>
                                      Subjects ({selectedSubjsForYear.length}/{yearSubjs.length})
                                    </span>
                                  </span>
                                  {yearSubjs.length > 0 && (
                                    <div className="flex items-center gap-2 text-[10px]">
                                      <button
                                        type="button"
                                        onClick={() => handleSelectAllSubjects(yearId, yearSubjs)}
                                        className="text-emerald-600 hover:text-emerald-700 font-semibold cursor-pointer"
                                      >
                                        Select all
                                      </button>
                                      <span className="text-slate-300">|</span>
                                      <button
                                        type="button"
                                        onClick={() => handleClearSubjects(yearId)}
                                        className="text-slate-500 hover:text-slate-700 cursor-pointer"
                                      >
                                        Clear
                                      </button>
                                    </div>
                                  )}
                                </div>

                                {yearSubjs.length === 0 ? (
                                  <div className="text-[11px] text-slate-400 italic bg-white p-2.5 rounded-lg border border-slate-100">
                                    No subjects in this academic year yet.
                                  </div>
                                ) : (
                                  <div className="max-h-36 overflow-y-auto space-y-1 pr-1 border border-slate-200/70 rounded-lg p-1.5 bg-white">
                                    {yearSubjs.map((sub) => {
                                      const checked = selectedSubjsForYear.some((s) => s.subjectId === sub.id)
                                      return (
                                        <label
                                          key={sub.id}
                                          className="flex items-center gap-2 p-1.5 rounded-md hover:bg-slate-50 text-xs cursor-pointer select-none transition-colors"
                                        >
                                          <input
                                            type="checkbox"
                                            checked={checked}
                                            onChange={() => handleToggleSubject(yearId, sub.id)}
                                            className="rounded text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                                          />
                                          <span className="text-slate-800 font-medium truncate flex-1">
                                            {sub.name}
                                          </span>
                                          {sub.code && (
                                            <span className="font-mono text-[9px] bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded">
                                              {sub.code}
                                            </span>
                                          )}
                                        </label>
                                      )
                                    })}
                                  </div>
                                )}
                              </div>

                              {/* Classes */}
                              <div className="space-y-2">
                                <div className="flex items-center justify-between">
                                  <span className="text-[11px] font-bold text-slate-700 flex items-center gap-1">
                                    <Users className="w-3 h-3 text-slate-400" />
                                    <span>
                                      Classes ({selectedClassesForYear.length}/{yearClasses.length})
                                    </span>
                                  </span>
                                  {yearClasses.length > 0 && (
                                    <div className="flex items-center gap-2 text-[10px]">
                                      <button
                                        type="button"
                                        onClick={() => handleSelectAllClasses(yearId, yearClasses)}
                                        className="text-emerald-600 hover:text-emerald-700 font-semibold cursor-pointer"
                                      >
                                        Select all
                                      </button>
                                      <span className="text-slate-300">|</span>
                                      <button
                                        type="button"
                                        onClick={() => handleClearClasses(yearId)}
                                        className="text-slate-500 hover:text-slate-700 cursor-pointer"
                                      >
                                        Clear
                                      </button>
                                    </div>
                                  )}
                                </div>

                                {yearClasses.length === 0 ? (
                                  <div className="text-[11px] text-slate-400 italic bg-white p-2.5 rounded-lg border border-slate-100">
                                    No classes in this academic year yet.
                                  </div>
                                ) : (
                                  <div className="max-h-36 overflow-y-auto space-y-1 pr-1 border border-slate-200/70 rounded-lg p-1.5 bg-white">
                                    {yearClasses.map((cls) => {
                                      const checked = selectedClassesForYear.some((c) => c.classId === cls.id)
                                      return (
                                        <label
                                          key={cls.id}
                                          className="flex items-center gap-2 p-1.5 rounded-md hover:bg-slate-50 text-xs cursor-pointer select-none transition-colors"
                                        >
                                          <input
                                            type="checkbox"
                                            checked={checked}
                                            onChange={() => handleToggleClass(yearId, cls.id)}
                                            className="rounded text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                                          />
                                          <span className="text-slate-800 font-medium truncate flex-1">
                                            {cls.name}
                                          </span>
                                          {typeof cls.studentCount === 'number' && cls.studentCount > 0 && (
                                            <span className="text-[10px] text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded font-medium shrink-0">
                                              {cls.studentCount} students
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

          </form>
        </div>

        {/* Fixed Form Actions Footer */}
        <div className="flex flex-wrap items-center justify-end gap-3 px-5 sm:px-8 pb-5 sm:pb-7 pt-4 border-t border-slate-100 bg-slate-50/50 shrink-0">
          <button
            type="button"
            onClick={() => {
              setIsFormModalOpen(false)
              setEditTarget(null)
            }}
            className="px-4 py-2 text-xs font-medium text-slate-600 hover:text-slate-800 border border-slate-200 rounded-xl transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            form="dept-faculty-form"
            disabled={isSubmitting}
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white rounded-xl text-xs font-semibold shadow-sm transition-all cursor-pointer disabled:opacity-50"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Saving Account...</span>
              </>
            ) : (
              <span>{editTarget ? 'Save Changes' : 'Create Faculty Account'}</span>
            )}
          </button>
        </div>
      </Modal>

      {/* ==================================================== */}
      {/* RESET FACULTY PASSWORD MODAL */}
      {/* ==================================================== */}
      <Modal
        isOpen={Boolean(resetTarget)}
        onClose={() => {
          setResetTarget(null)
          setResetPasswordInput('')
          setResetPasswordError(null)
        }}
        disableClose={isResettingPassword}
        maxWidthClass="max-w-md"
        panelClassName="rounded-2xl sm:rounded-3xl"
      >
        <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 sm:px-8 pt-5 sm:pt-7 pb-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
              <KeyRound className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-bold text-slate-900 truncate">Reset Faculty Password</h3>
              <p className="text-xs text-slate-500 font-mono truncate">@{resetTarget?.username}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setResetTarget(null)
              setResetPasswordInput('')
              setResetPasswordError(null)
            }}
            className="text-slate-400 hover:text-slate-700 p-1 rounded-lg cursor-pointer shrink-0"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form id="dept-reset-password-form" onSubmit={handleResetPassword} className="modal-scroll-body px-5 sm:px-8 py-4 space-y-4">
          {resetPasswordError && (
            <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-xs">
              {resetPasswordError}
            </div>
          )}

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
              New Password <span className="text-rose-500">*</span>
            </label>
            <input
              type="password"
              required
              placeholder="Minimum 6 characters..."
              value={resetPasswordInput}
              onChange={(e) => setResetPasswordInput(e.target.value)}
              className="block w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-all"
            />
          </div>
        </form>

        <div className="flex flex-wrap items-center justify-end gap-3 px-5 sm:px-8 pb-5 sm:pb-7 pt-3 border-t border-slate-100 shrink-0">
          <button
            type="button"
            onClick={() => {
              setResetTarget(null)
              setResetPasswordInput('')
              setResetPasswordError(null)
            }}
            className="px-4 py-2 text-xs font-medium text-slate-600 hover:text-slate-800 border border-slate-200 rounded-xl transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            form="dept-reset-password-form"
            disabled={isResettingPassword}
            className="inline-flex items-center gap-2 px-5 py-2 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white rounded-xl text-xs font-semibold shadow-sm transition-all cursor-pointer disabled:opacity-50"
          >
            {isResettingPassword ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Resetting...</span>
              </>
            ) : (
              <span>Reset Password</span>
            )}
          </button>
        </div>
      </Modal>

      {/* ==================================================== */}
      {/* DELETE FACULTY CONFIRMATION MODAL */}
      {/* ==================================================== */}
      <Modal
        isOpen={Boolean(deleteTarget)}
        onClose={() => {
          setDeleteTarget(null)
          setDeleteError(null)
        }}
        disableClose={isDeleting}
        maxWidthClass="max-w-md"
        panelClassName="rounded-2xl sm:rounded-3xl"
      >
        <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 sm:px-8 pt-5 sm:pt-7 pb-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
              <Trash2 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-bold text-slate-900 truncate">Delete Faculty Account?</h3>
              <p className="text-xs text-slate-500 font-mono truncate">@{deleteTarget?.username}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setDeleteTarget(null)
              setDeleteError(null)
            }}
            className="text-slate-400 hover:text-slate-700 p-1 rounded-lg cursor-pointer shrink-0"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="modal-scroll-body px-5 sm:px-8 py-4 space-y-4">
          {deleteError && (
            <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-xs">
              {deleteError}
            </div>
          )}

          {deleteTarget && (
            <p className="text-xs text-slate-600 leading-relaxed">
              Are you sure you want to delete the faculty account for{' '}
              <strong className="text-slate-900 font-bold">{deleteTarget.name}</strong> (
              <span className="font-mono text-slate-700">@{deleteTarget.username}</span>)? All their
              departmental and subject assignments will be permanently removed.
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-3 px-5 sm:px-8 pb-5 sm:pb-7 pt-3 border-t border-slate-100 shrink-0">
          <button
            type="button"
            onClick={() => {
              setDeleteTarget(null)
              setDeleteError(null)
            }}
            className="px-4 py-2 text-xs font-medium text-slate-600 hover:text-slate-800 border border-slate-200 rounded-xl transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleDeleteFaculty}
            disabled={isDeleting}
            className="inline-flex items-center gap-2 px-5 py-2 bg-rose-600 hover:bg-rose-700 active:bg-rose-800 text-white rounded-xl text-xs font-semibold shadow-sm transition-all cursor-pointer disabled:opacity-50"
          >
            {isDeleting ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Deleting...</span>
              </>
            ) : (
              <span>Delete Faculty</span>
            )}
          </button>
        </div>
      </Modal>
    </div>
  )
}
