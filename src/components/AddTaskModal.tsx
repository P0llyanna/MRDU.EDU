import React, { useState, useRef, useEffect } from 'react'
import { X, Plus, Calendar, FileText, AlignLeft, Loader2, BookOpen, FolderKanban, UserCheck, LayoutGrid, ClipboardList } from 'lucide-react'
import { CustomDatePicker } from './ui/CustomDatePicker'
import { Modal } from './ui/Modal'
import { FormBuilder, validateFormQuestions } from './FormBuilder'
import type { CreateTaskInput, FormQuestion, Subject, TaskResponseType } from '../types'

export interface AddTaskDraftValues {
  name: string
  description: string
  dueDate: string
  assignedTo: string
  subjectId: string
  isGeneral?: boolean
}

interface AddTaskModalProps {
  isOpen: boolean
  onClose: () => void
  onSubmit: (input: CreateTaskInput) => Promise<void>
  isLoading: boolean
  subjects?: Subject[]
  defaultSubjectId?: string | null
  isGeneral?: boolean
  initialDraft?: AddTaskDraftValues | null
  onSwitchToForm?: (draft: AddTaskDraftValues) => void
}

export const AddTaskModal: React.FC<AddTaskModalProps> = ({
  isOpen,
  onClose,
  onSubmit,
  isLoading,
  subjects = [],
  defaultSubjectId = null,
  isGeneral = false,
  initialDraft = null,
  onSwitchToForm,
}) => {
  const isGeneralMode = isGeneral || defaultSubjectId === 'general'
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [dueDate, setDueDate] = useState('')
  const [assignedTo, setAssignedTo] = useState('')
  const [subjectId, setSubjectId] = useState(isGeneralMode ? '' : (defaultSubjectId || ''))
  const [responseType, setResponseType] = useState<TaskResponseType>('grid')
  const [formInstructions, setFormInstructions] = useState('')
  const [formQuestions, setFormQuestions] = useState<FormQuestion[]>([])
  const [error, setError] = useState<string | null>(null)
  const descTextareaRef = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    if (descTextareaRef.current) {
      descTextareaRef.current.style.height = 'auto'
      descTextareaRef.current.style.height = `${Math.max(120, descTextareaRef.current.scrollHeight)}px`
    }
  }, [description, isOpen])

  // Sync defaultSubjectId or initialDraft whenever modal opens
  React.useEffect(() => {
    if (isOpen) {
      if (initialDraft) {
        setSubjectId(initialDraft.isGeneral ? '' : (initialDraft.subjectId || defaultSubjectId || ''))
        setName(initialDraft.name || '')
        setDescription(initialDraft.description || '')
        setDueDate(initialDraft.dueDate || '')
        setAssignedTo(initialDraft.assignedTo || '')
      } else {
        setSubjectId(isGeneralMode ? '' : (defaultSubjectId || ''))
        setName('')
        setDescription('')
        setDueDate('')
        setAssignedTo('')
      }
      setResponseType('grid')
      setFormInstructions('')
      setFormQuestions([])
      setError(null)
    }
  }, [isOpen, defaultSubjectId, isGeneralMode, initialDraft])

  const activeSubject = React.useMemo(() => {
    if (isGeneralMode) return null
    return subjects.find((s) => s.id === (defaultSubjectId || subjectId)) || null
  }, [subjects, defaultSubjectId, subjectId, isGeneralMode])

  if (!isOpen) return null

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim()) {
      setError('Please enter a task name.')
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
        setError('Please add at least one form question or enter Form Instructions.')
        return
      }
    }

    try {
      setError(null)
      await onSubmit({
        name: name.trim(),
        description: description.trim() ? description : null,
        dueDate: dueDate || null,
        subjectId: isGeneralMode ? null : (subjectId || null),
        assignedTo: assignedTo.trim() ? assignedTo.trim() : null,
        responseType,
        formInstructions: responseType === 'form' ? (formInstructions.trim() || null) : null,
        formQuestions: responseType === 'form' && formQuestions.length > 0 ? formQuestions : null,
      })
      // Reset form
      setName('')
      setDescription('')
      setDueDate('')
      setAssignedTo('')
      setSubjectId('')
      setResponseType('grid')
      setFormInstructions('')
      setFormQuestions([])
      onClose()
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to create task.'
      setError(msg)
    }
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      disableClose={isLoading}
      maxWidthClass="max-w-xl"
      panelClassName="rounded-2xl"
      ariaLabelledBy="add-task-title"
    >
      {/* Header */}
      <div className="flex items-center justify-between px-4 sm:px-6 py-3.5 sm:py-4 border-b border-slate-100 bg-slate-50/60 shrink-0 gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
            <Plus className="w-4 h-4 stroke-[3]" />
          </div>
          <h2 id="add-task-title" className="text-base font-bold text-slate-900 truncate">
            {isGeneralMode ? 'Create General Task' : 'Create New Task'}
          </h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          disabled={isLoading}
          className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-100 transition-colors disabled:opacity-50 cursor-pointer shrink-0"
          aria-label="Close dialog"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Scrollable Form Body */}
      <form id="add-task-form" onSubmit={handleSubmit} className="modal-scroll-body p-4 sm:p-6 space-y-4">
          {error && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 font-medium">
              {error}
            </div>
          )}

          {/* General Section Banner Context */}
          {isGeneralMode ? (
            <div className="bg-emerald-50/80 border border-emerald-200/80 rounded-xl p-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-7 h-7 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                  <FolderKanban className="w-3.5 h-3.5 stroke-[2.5]" />
                </div>
                <div className="min-w-0">
                  <p className="text-[10px] font-bold text-emerald-600 uppercase tracking-wider">Category</p>
                  <p className="text-sm font-bold text-emerald-950 break-words">
                    General Task <span className="text-xs font-normal text-slate-500">(No subject association)</span>
                  </p>
                </div>
              </div>
              <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 border border-emerald-200 shrink-0">
                General
              </span>
            </div>
          ) : defaultSubjectId && activeSubject ? (
            /* Subject Context: Locked Display if in Subject View */
            <div className="bg-purple-50/80 border border-purple-200/80 rounded-xl p-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-7 h-7 rounded-lg bg-purple-100 text-purple-700 flex items-center justify-center shrink-0">
                  <BookOpen className="w-3.5 h-3.5 stroke-[2.5]" />
                </div>
                <div className="min-w-0">
                  <p className="text-[10px] font-bold text-purple-600 uppercase tracking-wider">Department Subject</p>
                  <p className="text-sm font-bold text-purple-950 break-words">
                    {activeSubject.name} {activeSubject.code ? `(${activeSubject.code})` : ''}
                  </p>
                </div>
              </div>
              <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-purple-100 text-purple-700 border border-purple-200 shrink-0">
                Selected Subject
              </span>
            </div>
          ) : subjects.length > 0 ? (
            <div>
              <label
                htmlFor="task-subject-input"
                className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5 flex items-center gap-1.5"
              >
                <BookOpen className="w-3.5 h-3.5 text-slate-500" />
                Category / Subject
              </label>
              <select
                id="task-subject-input"
                value={subjectId}
                onChange={(e) => setSubjectId(e.target.value)}
                disabled={isLoading}
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500 font-semibold text-slate-900 transition-all cursor-pointer"
              >
                <option value="">General (No Subject)</option>
                {subjects.map((sub) => (
                  <option key={sub.id} value={sub.id}>
                    {sub.name} {sub.code ? `(${sub.code})` : ''}
                  </option>
                ))}
              </select>
            </div>
          ) : null}

          {/* Task Name */}
          <div>
            <label
              htmlFor="task-name-input"
              className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5 flex items-center gap-1.5"
            >
              <FileText className="w-3.5 h-3.5 text-slate-500" />
              Task Name <span className="text-rose-500">*</span>
            </label>
            <input
              id="task-name-input"
              type="text"
              required
              autoFocus
              placeholder={
                isGeneralMode
                  ? 'e.g. Students who completed Python course, Event Registration'
                  : 'e.g. CCS Assignment, DBMS Assessment'
              }
              value={name}
              onChange={(e) => setName(e.target.value)}
              disabled={isLoading}
              className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 font-medium text-slate-900 placeholder:text-slate-400 disabled:opacity-50 transition-all"
            />
          </div>

          {/* Response Type Selection */}
          <div>
            <span className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
              Response Type
            </span>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setResponseType('grid')}
                disabled={isLoading}
                className={`flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl border text-xs font-bold transition-all cursor-pointer disabled:opacity-50 ${
                  responseType === 'grid'
                    ? 'bg-emerald-50 border-emerald-500 text-emerald-900 ring-1 ring-emerald-500/30'
                    : 'bg-white border-slate-300 text-slate-600 hover:bg-slate-50'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                <span>Grid</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  if (onSwitchToForm) {
                    onSwitchToForm({
                      name,
                      description,
                      dueDate,
                      assignedTo,
                      subjectId: isGeneralMode ? '' : subjectId,
                      isGeneral: isGeneralMode,
                    })
                  } else {
                    setResponseType('form')
                  }
                }}
                disabled={isLoading}
                className={`flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl border text-xs font-bold transition-all cursor-pointer disabled:opacity-50 ${
                  responseType === 'form'
                    ? 'bg-emerald-50 border-emerald-500 text-emerald-900 ring-1 ring-emerald-500/30'
                    : 'bg-white border-slate-300 text-slate-600 hover:bg-slate-50'
                }`}
              >
                <ClipboardList className="w-3.5 h-3.5" />
                <span>Form</span>
              </button>
            </div>
            <p className="text-[11px] text-slate-400 mt-1">
              {responseType === 'form'
                ? 'Students will submit a written response in their dashboard.'
                : 'CR/Faculty manually marks submissions on the roll-number grid.'}
            </p>
          </div>

          {/* Form Instructions & Builder (When Form is selected) */}
          {responseType === 'form' && (
            <div className="space-y-3">
              <div>
                <label
                  htmlFor="task-form-instructions-input"
                  className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5 flex items-center gap-1.5"
                >
                  <ClipboardList className="w-3.5 h-3.5 text-emerald-600" />
                  Form Instructions {formQuestions.length === 0 ? <span className="text-rose-500">*</span> : <span className="text-slate-400 font-normal lowercase">(optional)</span>}
                </label>
                <textarea
                  id="task-form-instructions-input"
                  rows={2}
                  placeholder="Explain what students must describe in their response..."
                  value={formInstructions}
                  onChange={(e) => setFormInstructions(e.target.value)}
                  disabled={isLoading}
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-emerald-300 bg-emerald-50/30 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 text-slate-900 placeholder:text-slate-400 resize-y disabled:opacity-50 transition-all leading-relaxed break-words [overflow-wrap:anywhere]"
                />
              </div>

              <FormBuilder
                questions={formQuestions}
                onChange={setFormQuestions}
                disabled={isLoading}
              />
            </div>
          )}

          {/* Description (Optional) */}
          <div>
            <label
              htmlFor="task-desc-input"
              className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5 flex items-center gap-1.5"
            >
              <AlignLeft className="w-3.5 h-3.5 text-slate-500" />
              Description <span className="text-slate-400 font-normal lowercase">(optional)</span>
            </label>
            <textarea
              id="task-desc-input"
              ref={descTextareaRef}
              rows={4}
              placeholder="Enter detailed task instructions, questions, marking scheme, guidelines, or submission links...&#10;&#10;Q1. 5 marks&#10;Q2. 5 marks&#10;Q3. 5 marks"
              value={description}
              onChange={(e) => {
                setDescription(e.target.value)
                if (descTextareaRef.current) {
                  descTextareaRef.current.style.height = 'auto'
                  descTextareaRef.current.style.height = `${Math.max(120, descTextareaRef.current.scrollHeight)}px`
                }
              }}
              disabled={isLoading}
              className="w-full min-h-[120px] px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 text-slate-900 placeholder:text-slate-400 resize-y disabled:opacity-50 transition-all font-normal leading-relaxed break-words [overflow-wrap:anywhere]"
            />
          </div>

          {/* Due Date (Optional) */}
          <div>
            <label
              htmlFor="task-date-input"
              className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5 flex items-center gap-1.5"
            >
              <Calendar className="w-3.5 h-3.5 text-slate-500" />
              Due Date <span className="text-slate-400 font-normal lowercase">(optional)</span>
            </label>
            <CustomDatePicker
              id="task-date-input"
              value={dueDate}
              onChange={setDueDate}
              disabled={isLoading}
            />
          </div>

          {/* Submit to (Optional) */}
          <div>
            <label
              htmlFor="task-submit-to-input"
              className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5 flex items-center gap-1.5"
            >
              <UserCheck className="w-3.5 h-3.5 text-slate-500" />
              Submit to <span className="text-slate-400 font-normal lowercase">(optional)</span>
            </label>
            <input
              id="task-submit-to-input"
              type="text"
              placeholder="e.g. Dr. Ramesh Kumar (default: Class CR)"
              value={assignedTo}
              onChange={(e) => setAssignedTo(e.target.value)}
              disabled={isLoading}
              className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 font-medium text-slate-900 placeholder:text-slate-400 disabled:opacity-50 transition-all"
            />
            <p className="text-[11px] text-slate-400 mt-1">
              Person to whom students are required to submit this assignment (defaults to Class CR).
            </p>
          </div>

        </form>

      {/* Fixed Footer Actions */}
      <div className="px-4 sm:px-6 py-3 sm:py-4 border-t border-slate-100 bg-slate-50/60 flex flex-wrap items-center justify-end gap-2.5 shrink-0">
        <button
          type="button"
          onClick={onClose}
          disabled={isLoading}
          className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-800 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer disabled:opacity-50"
        >
          Cancel
        </button>
        <button
          type="submit"
          form="add-task-form"
          disabled={isLoading}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl shadow-sm hover:shadow transition-all cursor-pointer disabled:opacity-50"
        >
          {isLoading ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              Creating...
            </>
          ) : (
            <>
              <Plus className="w-3.5 h-3.5 stroke-[3]" />
              Create Task
            </>
          )}
        </button>
      </div>
    </Modal>
  )
}
