import React, { useEffect, useState } from 'react'
import {
  X,
  Plus,
  Building2,
  Calendar,
  Layers,
  BookOpen,
  LayoutGrid,
  ClipboardList,
  CheckSquare,
  Square,
  Loader2,
  FileText,
  AlignLeft,
  UserCheck,
  ShieldCheck,
  Search,
} from 'lucide-react'
import { Modal } from '../ui/Modal'
import { CustomDatePicker } from '../ui/CustomDatePicker'
import { FormBuilder, validateFormQuestions } from '../FormBuilder'
import { academicYearService } from '../../services/academicYearService'
import { departmentClassService } from '../../services/departmentClassService'
import { departmentSubjectService } from '../../services/departmentSubjectService'
import { facultyApiService } from '../../services/api/facultyApiService'
import { taskService } from '../../services/taskService'
import type {
  AcademicYear,
  Department,
  DepartmentClass,
  FacultyProfile,
  FormQuestion,
  Subject,
  Task,
  TaskResponseType,
} from '../../types'

import type { FormBuilderDraft } from '../../utils/formBuilderDraft'

export interface AdminTaskDraftPayload {
  departmentId: string
  departmentName?: string
  yearId: string
  yearName?: string
  classIds: string[]
  classTargets: { id: string; name: string }[]
  isAllClasses: boolean
  subjectId: string
  subjectLabel?: string
  facultyAccessIds?: string[]
  name: string
  description: string
  dueDate: string
  assignedTo: string
}

interface AdminCreateTaskModalProps {
  isOpen: boolean
  onClose: () => void
  departments: Department[]
  onCreated: (task: Task) => void
  initialDraft?: FormBuilderDraft | null
  onSwitchToForm?: (payload: AdminTaskDraftPayload) => void
}

export const AdminCreateTaskModal: React.FC<AdminCreateTaskModalProps> = ({
  isOpen,
  onClose,
  departments,
  onCreated,
  initialDraft = null,
  onSwitchToForm,
}) => {
  const [departmentId, setDepartmentId] = useState('')
  const [yearId, setYearId] = useState('')
  const [years, setYears] = useState<AcademicYear[]>([])
  const [classes, setClasses] = useState<DepartmentClass[]>([])
  const [subjects, setSubjects] = useState<Subject[]>([])

  const [selectedClassIds, setSelectedClassIds] = useState<string[]>([])
  const [selectAllClasses, setSelectAllClasses] = useState(true)
  const [subjectId, setSubjectId] = useState('')

  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [dueDate, setDueDate] = useState('')
  const [assignedTo, setAssignedTo] = useState('Admin')
  const [responseType, setResponseType] = useState<TaskResponseType>('grid')
  const [formInstructions, setFormInstructions] = useState('')
  const [formQuestions, setFormQuestions] = useState<FormQuestion[]>([])
  const [facultyList, setFacultyList] = useState<FacultyProfile[]>([])
  const [selectedFacultyIds, setSelectedFacultyIds] = useState<string[]>([])
  const [facultySearch, setFacultySearch] = useState('')
  const [isLoadingFaculty, setIsLoadingFaculty] = useState(false)

  const [isLoadingMeta, setIsLoadingMeta] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!isOpen) return
    setError(null)
    if (initialDraft) {
      if (initialDraft.departmentId) setDepartmentId(initialDraft.departmentId)
      if (initialDraft.yearId) setYearId(initialDraft.yearId)
      setName(initialDraft.name || '')
      setDescription(initialDraft.description || '')
      setDueDate(initialDraft.dueDate || '')
      setAssignedTo(initialDraft.assignedTo || 'Admin')
      setSubjectId(initialDraft.subjectId || '')
      setSelectAllClasses(initialDraft.isAllClasses ?? true)
      setSelectedClassIds(initialDraft.classIds || [])
      setSelectedFacultyIds(initialDraft.facultyAccessIds || [])
    } else {
      setName('')
      setDescription('')
      setDueDate('')
      setAssignedTo('Admin')
      setSubjectId('')
      setSelectAllClasses(true)
      setSelectedFacultyIds([])
      if (departments.length > 0 && !departmentId) {
        setDepartmentId(departments[0].id)
      }
    }
    setFacultySearch('')
    setResponseType('grid')
    setFormInstructions('')
    setFormQuestions([])
  }, [isOpen, departments, initialDraft])

  // Load existing faculty accounts for optional Faculty Access grants
  useEffect(() => {
    if (!isOpen) return
    let active = true
    setIsLoadingFaculty(true)
    facultyApiService
      .getFacultyList()
      .then((list) => {
        if (!active) return
        setFacultyList(list.filter((f) => f.isActive))
      })
      .catch((err) => {
        console.warn('Failed to load faculty list for task access:', err)
      })
      .finally(() => {
        if (active) setIsLoadingFaculty(false)
      })
    return () => {
      active = false
    }
  }, [isOpen])

  // Load academic years & subjects when department changes
  useEffect(() => {
    if (!isOpen || !departmentId) {
      setYears([])
      setYearId('')
      setSubjects([])
      return
    }
    let active = true
    setIsLoadingMeta(true)
    Promise.all([
      academicYearService.getYearsByDepartment(departmentId),
      departmentSubjectService.getSubjectsByDepartment(departmentId),
    ])
      .then(([loadedYears, loadedSubjects]) => {
        if (!active) return
        setYears(loadedYears)
        setSubjects(loadedSubjects)
        setYearId((prev) => {
          if (initialDraft?.yearId && loadedYears.some((y) => y.id === initialDraft.yearId)) {
            return initialDraft.yearId
          }
          if (prev && loadedYears.some((y) => y.id === prev)) return prev
          return loadedYears[0]?.id || ''
        })
      })
      .catch((err) => {
        console.error('Failed to load department metadata:', err)
      })
      .finally(() => {
        if (active) setIsLoadingMeta(false)
      })
    return () => {
      active = false
    }
  }, [isOpen, departmentId])

  // Load classes when departmentId + yearId change
  useEffect(() => {
    if (!isOpen || !departmentId || !yearId) {
      setClasses([])
      setSelectedClassIds([])
      return
    }
    let active = true
    setIsLoadingMeta(true)
    departmentClassService
      .getClasses(departmentId, yearId)
      .then((loadedClasses) => {
        if (!active) return
        setClasses(loadedClasses)
        if (initialDraft?.classIds && initialDraft.classIds.length > 0) {
          const validIds = loadedClasses
            .filter((c) => initialDraft.classIds!.includes(c.id))
            .map((c) => c.id)
          setSelectedClassIds(validIds)
          setSelectAllClasses(loadedClasses.length > 0 && validIds.length === loadedClasses.length)
        } else if (selectAllClasses) {
          setSelectedClassIds(loadedClasses.map((c) => c.id))
        } else {
          setSelectedClassIds([])
        }
      })
      .catch((err) => {
        console.error('Failed to load classes:', err)
      })
      .finally(() => {
        if (active) setIsLoadingMeta(false)
      })
    return () => {
      active = false
    }
  }, [isOpen, departmentId, yearId])

  const filteredSubjects = React.useMemo(() => {
    if (!yearId) return subjects
    const matching = subjects.filter((s) => !s.yearId || s.yearId === yearId)
    return matching.length > 0 ? matching : subjects
  }, [subjects, yearId])

  const handleToggleAllClasses = () => {
    if (selectAllClasses) {
      setSelectAllClasses(false)
      setSelectedClassIds([])
    } else {
      setSelectAllClasses(true)
      setSelectedClassIds(classes.map((c) => c.id))
    }
  }

  const handleToggleClass = (cid: string) => {
    setSelectedClassIds((prev) => {
      const exists = prev.includes(cid)
      const next = exists ? prev.filter((id) => id !== cid) : [...prev, cid]
      setSelectAllClasses(classes.length > 0 && next.length === classes.length)
      return next
    })
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!departmentId) {
      setError('Please select a department.')
      return
    }
    if (!yearId) {
      setError('Please select an academic year.')
      return
    }
    if (selectedClassIds.length === 0) {
      setError('Please select at least one class/section.')
      return
    }
    if (!name.trim()) {
      setError('Please enter a task title.')
      return
    }
    if (responseType === 'form') {
      if (formQuestions.length > 0) {
        const qErr = validateFormQuestions(formQuestions)
        if (qErr) {
          setError(qErr)
          return
        }
      } else if (!formInstructions.trim()) {
        setError('Please add at least one form question or enter form instructions.')
        return
      }
    }

    try {
      setIsSubmitting(true)
      setError(null)
      const created = await taskService.createTask(
        {
          name: name.trim(),
          description: description.trim() || null,
          dueDate: dueDate || null,
          subjectId: subjectId || null,
          assignedTo: assignedTo.trim() || 'Admin',
          departmentId,
          yearId,
          classId: selectedClassIds.length === 1 ? selectedClassIds[0] : null,
          classIds: selectedClassIds,
          responseType,
          formInstructions: responseType === 'form' ? formInstructions.trim() || null : null,
          formQuestions: responseType === 'form' && formQuestions.length > 0 ? formQuestions : null,
          facultyAccessIds: selectedFacultyIds,
        },
        ''
      )
      onCreated(created)
      onClose()
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to create task.'
      setError(msg)
    } finally {
      setIsSubmitting(false)
    }
  }

  if (!isOpen) return null

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      disableClose={isSubmitting}
      maxWidthClass="max-w-3xl"
      panelClassName="rounded-2xl"
      ariaLabelledBy="admin-create-task-title"
    >
      <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 bg-slate-50/70 shrink-0">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center">
            <Plus className="w-4 h-4 stroke-[3]" />
          </div>
          <div>
            <h2 id="admin-create-task-title" className="text-base font-bold text-slate-900">
              Create Department / Section Task
            </h2>
            <p className="text-[11px] text-slate-500">
              Assign one logical task across one, multiple, or all sections in an academic year.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          disabled={isSubmitting}
          className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-100 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <form id="admin-create-task-form" onSubmit={handleSubmit} className="modal-scroll-body p-5 space-y-4">
        {error && (
          <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 font-medium">
            {error}
          </div>
        )}

        {/* Academic Target Selection */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
              <Building2 className="w-3.5 h-3.5 text-slate-500" />
              <span>Department *</span>
            </label>
            <select
              value={departmentId}
              onChange={(e) => setDepartmentId(e.target.value)}
              disabled={isSubmitting}
              className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 bg-white font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500 cursor-pointer"
            >
              <option value="">Select department</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-slate-500" />
              <span>Academic Year *</span>
            </label>
            <select
              value={yearId}
              onChange={(e) => setYearId(e.target.value)}
              disabled={isSubmitting || years.length === 0}
              className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 bg-white font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500 cursor-pointer disabled:bg-slate-50"
            >
              {years.length === 0 ? (
                <option value="">No years configured</option>
              ) : (
                years.map((y) => (
                  <option key={y.id} value={y.id}>
                    {y.name}
                  </option>
                ))
              )}
            </select>
          </div>
        </div>

        {/* Classes / Sections Multi-Select */}
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="text-xs font-semibold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 text-slate-500" />
              <span>Classes / Sections *</span>
            </label>
            {classes.length > 0 && (
              <button
                type="button"
                onClick={handleToggleAllClasses}
                disabled={isSubmitting}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-slate-200 hover:border-emerald-300 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                {selectAllClasses ? (
                  <CheckSquare className="w-3.5 h-3.5 text-emerald-600" />
                ) : (
                  <Square className="w-3.5 h-3.5 text-slate-400" />
                )}
                <span>All Sections ({classes.length})</span>
              </button>
            )}
          </div>

          {isLoadingMeta ? (
            <div className="flex items-center gap-2 text-xs text-slate-500 py-2">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>Loading classes...</span>
            </div>
          ) : classes.length === 0 ? (
            <p className="text-xs text-slate-500 py-1">
              No classes found for the selected department and academic year.
            </p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {classes.map((cls) => {
                const isSelected = selectedClassIds.includes(cls.id)
                return (
                  <button
                    key={cls.id}
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => handleToggleClass(cls.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-emerald-100 border-emerald-400 text-emerald-900 shadow-xs'
                        : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'
                    }`}
                  >
                    {isSelected ? (
                      <CheckSquare className="w-3.5 h-3.5 text-emerald-600" />
                    ) : (
                      <Square className="w-3.5 h-3.5 text-slate-300" />
                    )}
                    <span>{cls.name}</span>
                    {typeof cls.studentCount === 'number' && (
                      <span className="text-[10px] opacity-75">({cls.studentCount})</span>
                    )}
                  </button>
                )
              })}
            </div>
          )}
        </div>

        {/* Optional Subject & Assigned To */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
              <BookOpen className="w-3.5 h-3.5 text-slate-500" />
              <span>Subject (Optional)</span>
            </label>
            <select
              value={subjectId}
              onChange={(e) => setSubjectId(e.target.value)}
              disabled={isSubmitting}
              className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 bg-white font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500 cursor-pointer"
            >
              <option value="">General (No Subject)</option>
              {filteredSubjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} {s.code ? `(${s.code})` : ''}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
              <UserCheck className="w-3.5 h-3.5 text-slate-500" />
              <span>Submit To / Owner</span>
            </label>
            <input
              type="text"
              value={assignedTo}
              onChange={(e) => setAssignedTo(e.target.value)}
              disabled={isSubmitting}
              placeholder="Admin"
              className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 bg-white font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>
        </div>

        {/* Task Title & Due Date */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
              <FileText className="w-3.5 h-3.5 text-slate-500" />
              <span>Task Title *</span>
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              disabled={isSubmitting}
              placeholder="e.g., Hackathon Registration Confirmation"
              className="w-full px-3.5 py-2 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500 font-medium text-slate-900"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-slate-500" />
              <span>Deadline</span>
            </label>
            <CustomDatePicker
              value={dueDate}
              onChange={setDueDate}
              disabled={isSubmitting}
              placeholder="Select due date"
            />
          </div>
        </div>

        {/* Description */}
        <div>
          <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
            <AlignLeft className="w-3.5 h-3.5 text-slate-500" />
            <span>Description</span>
          </label>
          <textarea
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            disabled={isSubmitting}
            placeholder="Optional instructions or notes for students and CRs..."
            className="w-full px-3.5 py-2 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500 text-slate-900"
          />
        </div>

        {/* Task Type */}
        <div>
          <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
            Task Type *
          </label>
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => setResponseType('grid')}
              className={`flex items-center gap-2.5 p-3 rounded-xl border text-left transition-all cursor-pointer ${
                responseType === 'grid'
                  ? 'bg-emerald-50 border-emerald-500 text-emerald-950 shadow-xs'
                  : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300'
              }`}
            >
              <LayoutGrid className="w-4 h-4 text-emerald-600 shrink-0" />
              <div>
                <p className="text-xs font-bold">Grid Task</p>
                <p className="text-[11px] text-slate-500">CR marks roll numbers manually</p>
              </div>
            </button>

            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => {
                if (onSwitchToForm) {
                  const deptName = departments.find((d) => d.id === departmentId)?.name
                  const yrName = years.find((y) => y.id === yearId)?.name
                  const subjObj = subjects.find((s) => s.id === subjectId)
                  const classTargets = classes
                    .filter((c) => selectedClassIds.includes(c.id))
                    .map((c) => ({ id: c.id, name: c.name }))
                  onSwitchToForm({
                    departmentId,
                    departmentName: deptName,
                    yearId,
                    yearName: yrName,
                    classIds: selectedClassIds,
                    classTargets,
                    isAllClasses: selectAllClasses,
                    subjectId,
                    subjectLabel: subjObj
                      ? `${subjObj.name}${subjObj.code ? ` (${subjObj.code})` : ''}`
                      : undefined,
                    facultyAccessIds: selectedFacultyIds,
                    name,
                    description,
                    dueDate,
                    assignedTo,
                  })
                } else {
                  setResponseType('form')
                }
              }}
              className={`flex items-center gap-2.5 p-3 rounded-xl border text-left transition-all cursor-pointer ${
                responseType === 'form'
                  ? 'bg-emerald-50 border-emerald-500 text-emerald-950 shadow-xs'
                  : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300'
              }`}
            >
              <ClipboardList className="w-4 h-4 text-emerald-600 shrink-0" />
              <div>
                <p className="text-xs font-bold">Form Task</p>
                <p className="text-[11px] text-slate-500">Students submit form responses</p>
              </div>
            </button>
          </div>
        </div>

        {/* Form Task Configuration */}
        {responseType === 'form' && (
          <div className="space-y-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                Form Instructions {formQuestions.length === 0 ? '*' : '(Optional)'}
              </label>
              <input
                type="text"
                value={formInstructions}
                onChange={(e) => setFormInstructions(e.target.value)}
                disabled={isSubmitting}
                placeholder="e.g., Please fill out all required questions honestly."
                className="w-full px-3.5 py-2 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500 text-slate-900"
              />
            </div>

            <FormBuilder
              questions={formQuestions}
              onChange={setFormQuestions}
              disabled={isSubmitting}
            />
          </div>
        )}

        {/* Faculty Access (Optional) */}
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="text-xs font-semibold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
              <span>Faculty Access (Optional)</span>
            </label>
            <span className="text-[11px] font-semibold text-slate-500">
              {selectedFacultyIds.length} faculty selected
            </span>
          </div>
          <p className="text-[11px] text-slate-500">
            Grant specific faculty accounts access to this task&apos;s combined Excel workbook and submission status.
          </p>

          {isLoadingFaculty ? (
            <div className="flex items-center gap-2 text-xs text-slate-500 py-1">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>Loading faculty accounts...</span>
            </div>
          ) : facultyList.length === 0 ? (
            <p className="text-xs text-slate-500 py-1">No active faculty accounts available.</p>
          ) : (
            <div className="space-y-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={facultySearch}
                  onChange={(e) => setFacultySearch(e.target.value)}
                  disabled={isSubmitting}
                  placeholder="Filter faculty by name or @username..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
              <div className="flex flex-wrap gap-2 max-h-32 overflow-y-auto">
                {facultyList
                  .filter((f) => {
                    const q = facultySearch.trim().toLowerCase()
                    if (!q) return true
                    return f.name.toLowerCase().includes(q) || f.username.toLowerCase().includes(q)
                  })
                  .map((fac) => {
                    const isSelected = selectedFacultyIds.includes(fac.id)
                    return (
                      <button
                        key={fac.id}
                        type="button"
                        disabled={isSubmitting}
                        onClick={() =>
                          setSelectedFacultyIds((prev) =>
                            prev.includes(fac.id)
                              ? prev.filter((id) => id !== fac.id)
                              : [...prev, fac.id]
                          )
                        }
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-xs font-semibold transition-all cursor-pointer ${
                          isSelected
                            ? 'bg-emerald-100 border-emerald-400 text-emerald-900 shadow-2xs'
                            : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'
                        }`}
                      >
                        {isSelected ? (
                          <CheckSquare className="w-3.5 h-3.5 text-emerald-600" />
                        ) : (
                          <Square className="w-3.5 h-3.5 text-slate-300" />
                        )}
                        <span>{fac.name}</span>
                        <span className="text-[10px] opacity-70 font-mono">@{fac.username}</span>
                      </button>
                    )
                  })}
              </div>
            </div>
          )}
        </div>
      </form>

      <div className="px-5 py-3.5 border-t border-slate-100 bg-slate-50/70 flex items-center justify-end gap-2.5 shrink-0">
        <button
          type="button"
          onClick={onClose}
          disabled={isSubmitting}
          className="px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
        >
          Cancel
        </button>
        <button
          type="submit"
          form="admin-create-task-form"
          disabled={isSubmitting}
          className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-sm cursor-pointer disabled:opacity-60"
        >
          {isSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
          <span>Publish Task</span>
        </button>
      </div>
    </Modal>
  )
}
