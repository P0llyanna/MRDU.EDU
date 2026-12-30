import React, { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ArrowLeft,
  ClipboardList,
  Edit3,
  Eye,
  Loader2,
  Send,
  AlertCircle,
  BookOpen,
  Building2,
  Calendar,
  FolderKanban,
  Layers,
  UserCheck,
  AlignLeft,
  FileText,
  CheckCircle2,
} from 'lucide-react'
import { Header } from '../components/Header'
import { FormBuilder, validateFormQuestions } from '../components/FormBuilder'
import { FormRenderer } from '../components/FormRenderer'
import { CustomDatePicker } from '../components/ui/CustomDatePicker'
import { useAuth } from '../contexts/AuthContext'
import { taskService } from '../services/taskService'
import {
  clearFormBuilderDraft,
  loadFormBuilderDraft,
  saveFormBuilderDraft,
  type FormBuilderDraft,
} from '../utils/formBuilderDraft'
import type { FormQuestion, StudentFormAnswers, Task } from '../types'

export const FormBuilderPage: React.FC = () => {
  const navigate = useNavigate()
  const { user } = useAuth()

  const initialDraft = useMemo(() => loadFormBuilderDraft(), [])

  const [draft, setDraft] = useState<FormBuilderDraft | null>(initialDraft)
  const [name, setName] = useState(initialDraft?.name || '')
  const [description, setDescription] = useState(initialDraft?.description || '')
  const [dueDate, setDueDate] = useState(initialDraft?.dueDate || '')
  const [assignedTo, setAssignedTo] = useState(initialDraft?.assignedTo || '')
  const [formInstructions, setFormInstructions] = useState(initialDraft?.formInstructions || '')
  const [formQuestions, setFormQuestions] = useState<FormQuestion[]>(
    initialDraft?.formQuestions || []
  )

  const [mode, setMode] = useState<'edit' | 'preview'>('edit')
  const [previewAnswers, setPreviewAnswers] = useState<StudentFormAnswers>({})
  const [isPublishing, setIsPublishing] = useState(false)
  const [isPublished, setIsPublished] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [hasEdited, setHasEdited] = useState(false)

  // Keep draft synced to sessionStorage as user edits
  useEffect(() => {
    if (!draft || isPublished) return
    const updated: FormBuilderDraft = {
      ...draft,
      name,
      description,
      dueDate,
      assignedTo,
      formInstructions,
      formQuestions,
      updatedAt: Date.now(),
    }
    saveFormBuilderDraft(updated)
  }, [draft, name, description, dueDate, assignedTo, formInstructions, formQuestions, isPublished])

  // Warn before browser refresh / tab close when there are unsaved changes
  const hasUnsavedChanges =
    !isPublished &&
    Boolean(draft) &&
    (hasEdited || formQuestions.length > 0 || formInstructions.trim().length > 0)

  useEffect(() => {
    if (!hasUnsavedChanges) return
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', handleBeforeUnload)
    return () => window.removeEventListener('beforeunload', handleBeforeUnload)
  }, [hasUnsavedChanges])

  const handleBackToTaskSetup = () => {
    if (!draft) {
      navigate('/dashboard')
      return
    }
    const updated: FormBuilderDraft = {
      ...draft,
      name,
      description,
      dueDate,
      assignedTo,
      formInstructions,
      formQuestions,
      reopenModalOnReturn: true,
      updatedAt: Date.now(),
    }
    saveFormBuilderDraft(updated)
    setDraft(updated)
    navigate(draft.returnPath || '/dashboard', { replace: true })
  }

  const handleDiscardAndLeave = () => {
    if (
      hasUnsavedChanges &&
      !window.confirm('Discard your unsaved form questions and return to the dashboard?')
    ) {
      return
    }
    clearFormBuilderDraft()
    navigate(draft?.returnPath || '/dashboard', { replace: true })
  }

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!draft) return

    if (!name.trim()) {
      setError('Please enter a task title before publishing.')
      return
    }

    if (draft.role === 'faculty' && !dueDate) {
      setError('Please select a due date before publishing.')
      return
    }

    if (formQuestions.length > 0) {
      const qErr = validateFormQuestions(formQuestions)
      if (qErr) {
        setError(qErr)
        setMode('edit')
        return
      }
    } else if (!formInstructions.trim()) {
      setError('Please add at least one form question or enter form instructions.')
      setMode('edit')
      return
    }

    try {
      setIsPublishing(true)
      setError(null)

      const cleanedInstructions = formInstructions.trim() || null
      const cleanedQuestions = formQuestions.length > 0 ? formQuestions : null
      const cleanedDescription = description.trim() || null
      const cleanedDueDate = dueDate || null
      const creatorId = draft.userId || user?.id || ''

      if (draft.role === 'faculty') {
        const targetClasses = draft.classTargets || []
        if (targetClasses.length === 0) {
          throw new Error('Please go back and select at least one class to receive this form.')
        }
        const taskGroupId =
          typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
            ? crypto.randomUUID()
            : `${Date.now()}-${Math.random().toString(16).slice(2)}`

        const createdTasks: Task[] = []
        for (const targetClass of targetClasses) {
          const existingClassTasks = draft.subjectId
            ? await taskService.getTasksBySubject(draft.subjectId, targetClass.id)
            : []
          const duplicate = existingClassTasks.find(
            (t) =>
              t.name.trim().toLowerCase() === name.trim().toLowerCase() &&
              (t.classId === targetClass.id || t.classIds?.includes(targetClass.id))
          )
          if (duplicate) {
            createdTasks.push(duplicate)
            continue
          }

          const newTask = await taskService.createTask(
            {
              name: name.trim(),
              description: cleanedDescription,
              dueDate: cleanedDueDate,
              subjectId: draft.subjectId || null,
              assignedTo: assignedTo.trim(),
              classId: targetClass.id,
              classIds: [targetClass.id, targetClass.name],
              taskGroupId,
              responseType: 'form',
              formInstructions: cleanedInstructions,
              formQuestions: cleanedQuestions,
            },
            creatorId
          )
          createdTasks.push(newTask)
        }

        sessionStorage.setItem(
          'seer_form_builder_success',
          JSON.stringify({
            role: 'faculty',
            message: `Form task "${name.trim()}" published successfully.`,
          })
        )
        setIsPublished(true)
        clearFormBuilderDraft()
        navigate(draft.returnPath || '/faculty-dashboard', { replace: true })
        return
      }

      if (draft.role === 'admin') {
        const selectedClassIds = draft.classIds || []
        if (!draft.departmentId || !draft.yearId || selectedClassIds.length === 0) {
          throw new Error('Department, academic year, and at least one class are required.')
        }

        await taskService.createTask(
          {
            name: name.trim(),
            description: cleanedDescription,
            dueDate: cleanedDueDate,
            subjectId: draft.subjectId || null,
            assignedTo: assignedTo.trim() || 'Admin',
            departmentId: draft.departmentId,
            yearId: draft.yearId,
            classId: selectedClassIds.length === 1 ? selectedClassIds[0] : null,
            classIds: selectedClassIds,
            responseType: 'form',
            formInstructions: cleanedInstructions,
            formQuestions: cleanedQuestions,
            facultyAccessIds: draft.facultyAccessIds,
          },
          ''
        )

        sessionStorage.setItem(
          'seer_form_builder_success',
          JSON.stringify({
            role: 'admin',
            message: `Form task "${name.trim()}" created and assigned successfully.`,
          })
        )
        setIsPublished(true)
        clearFormBuilderDraft()
        navigate(draft.returnPath || '/admin', { replace: true })
        return
      }

      // CR Role
      if (!creatorId) {
        throw new Error('You must be logged in as a CR to publish a form task.')
      }

      const created = await taskService.createTask(
        {
          name: name.trim(),
          description: cleanedDescription,
          dueDate: cleanedDueDate,
          subjectId: draft.isGeneral ? null : draft.subjectId || null,
          assignedTo: assignedTo.trim() || null,
          classId: draft.classId || null,
          classIds: draft.classIds || [],
          responseType: 'form',
          formInstructions: cleanedInstructions,
          formQuestions: cleanedQuestions,
        },
        creatorId
      )

      sessionStorage.setItem(
        'seer_form_builder_success',
        JSON.stringify({
          role: 'cr',
          message: `Form task "${created.name}" created successfully.`,
        })
      )
      setIsPublished(true)
      clearFormBuilderDraft()
      const targetUrl = `/cr-dashboard?task=${encodeURIComponent(created.id)}${
        created.subjectId ? `&subject=${encodeURIComponent(created.subjectId)}` : ''
      }`
      navigate(targetUrl, { replace: true })
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to publish form task.'
      setError(msg)
    } finally {
      setIsPublishing(false)
    }
  }

  if (!draft) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex flex-col font-sans">
        <Header />
        <main className="flex-1 flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white rounded-2xl border border-slate-200 shadow-sm p-8 text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 border border-emerald-200 flex items-center justify-center mx-auto">
              <ClipboardList className="w-6 h-6" />
            </div>
            <h2 className="text-lg font-bold text-slate-900">No Active Form Draft</h2>
            <p className="text-xs text-slate-500 leading-relaxed">
              Start creating a task from your dashboard and select <strong>Form</strong> as the task type to open the full-page Form Builder.
            </p>
            <button
              type="button"
              onClick={() => navigate('/dashboard')}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Return to Dashboard</span>
            </button>
          </div>
        </main>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-800 flex flex-col font-sans">
      <Header />

      {/* Sticky Form Builder Action Bar */}
      <div className="sticky top-14 sm:top-16 z-20 bg-white/95 backdrop-blur-md border-b border-slate-200 shadow-2xs">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={handleBackToTaskSetup}
              disabled={isPublishing}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition-colors cursor-pointer disabled:opacity-50 shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Task Setup</span>
            </button>

            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <ClipboardList className="w-4 h-4 text-emerald-600 shrink-0" />
                <h1 className="text-sm sm:text-base font-extrabold text-slate-900 truncate">
                  Form Builder
                </h1>
                <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-emerald-50 text-emerald-700 border border-emerald-200">
                  {draft.role}
                </span>
              </div>
              <p className="text-[11px] text-slate-500 truncate">
                {name.trim() ? name.trim() : 'Untitled Form Task'} • {formQuestions.length}{' '}
                {formQuestions.length === 1 ? 'question' : 'questions'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Builder / Preview Toggle */}
            <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-0.5">
              <button
                type="button"
                onClick={() => setMode('edit')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  mode === 'edit'
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>Builder</span>
              </button>
              <button
                type="button"
                onClick={() => setMode('preview')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  mode === 'preview'
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Eye className="w-3.5 h-3.5" />
                <span>Student Preview</span>
              </button>
            </div>

            <button
              type="button"
              onClick={handleDiscardAndLeave}
              disabled={isPublishing}
              className="px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-600 transition-colors cursor-pointer disabled:opacity-50"
            >
              Cancel
            </button>

            <button
              type="submit"
              form="fullpage-form-builder"
              disabled={isPublishing}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm transition-all cursor-pointer disabled:opacity-60"
            >
              {isPublishing ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Publishing...</span>
                </>
              ) : (
                <>
                  <Send className="w-3.5 h-3.5" />
                  <span>Save &amp; Publish Form</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 lg:px-8 py-6">
        {error && (
          <div className="mb-5 p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form
          id="fullpage-form-builder"
          onSubmit={handlePublish}
          className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start"
        >
          {/* Left Column: Task Context & Settings */}
          <aside className="lg:col-span-4 space-y-4 lg:sticky lg:top-36">
            {/* Associations Summary Card */}
            <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 shadow-2xs space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                  Task Associations
                </h2>
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                  <CheckCircle2 className="w-3 h-3" />
                  Preserved
                </span>
              </div>

              <div className="space-y-2 text-xs">
                {draft.departmentName && (
                  <div className="flex items-center gap-2 text-slate-700">
                    <Building2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span className="font-medium text-slate-500">Department:</span>
                    <span className="font-bold text-slate-900 truncate">{draft.departmentName}</span>
                  </div>
                )}
                {draft.yearName && (
                  <div className="flex items-center gap-2 text-slate-700">
                    <Layers className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span className="font-medium text-slate-500">Year:</span>
                    <span className="font-bold text-slate-900 truncate">{draft.yearName}</span>
                  </div>
                )}
                <div className="flex items-center gap-2 text-slate-700">
                  {draft.isGeneral || !draft.subjectId ? (
                    <FolderKanban className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                  ) : (
                    <BookOpen className="w-3.5 h-3.5 text-purple-500 shrink-0" />
                  )}
                  <span className="font-medium text-slate-500">Subject:</span>
                  <span className="font-bold text-slate-900 truncate">
                    {draft.isGeneral || !draft.subjectId
                      ? 'General (No Subject)'
                      : draft.subjectLabel || 'Selected Subject'}
                  </span>
                </div>
                {draft.classTargets && draft.classTargets.length > 0 && (
                  <div className="pt-1">
                    <span className="text-[11px] font-medium text-slate-500 block mb-1">
                      Assigned Classes ({draft.classTargets.length}):
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {draft.classTargets.map((cls) => (
                        <span
                          key={cls.id}
                          className="px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-[11px] font-semibold text-slate-700"
                        >
                          {cls.name}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Editable Task Metadata Card */}
            <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 shadow-2xs space-y-4">
              <h2 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                Task Details
              </h2>

              <div>
                <label
                  htmlFor="fb-task-name"
                  className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5 flex items-center gap-1.5"
                >
                  <FileText className="w-3.5 h-3.5 text-slate-500" />
                  Task Title <span className="text-rose-500">*</span>
                </label>
                <input
                  id="fb-task-name"
                  type="text"
                  required
                  value={name}
                  disabled={isPublishing}
                  onChange={(e) => {
                    setName(e.target.value)
                    setHasEdited(true)
                  }}
                  placeholder="Enter form task title..."
                  className="w-full px-3.5 py-2 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500 font-medium text-slate-900"
                />
              </div>

              <div>
                <label
                  htmlFor="fb-form-instructions"
                  className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5 flex items-center gap-1.5"
                >
                  <ClipboardList className="w-3.5 h-3.5 text-emerald-600" />
                  Form Instructions{' '}
                  {formQuestions.length === 0 ? (
                    <span className="text-rose-500">*</span>
                  ) : (
                    <span className="text-slate-400 font-normal lowercase">(optional)</span>
                  )}
                </label>
                <textarea
                  id="fb-form-instructions"
                  rows={2}
                  value={formInstructions}
                  disabled={isPublishing}
                  onChange={(e) => {
                    setFormInstructions(e.target.value)
                    setHasEdited(true)
                  }}
                  placeholder="Instructions shown to students above the form..."
                  className="w-full px-3.5 py-2 text-xs rounded-xl border border-emerald-300 bg-emerald-50/30 focus:outline-none focus:ring-2 focus:ring-emerald-500 text-slate-900 leading-relaxed"
                />
              </div>

              <div>
                <label
                  htmlFor="fb-task-desc"
                  className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5 flex items-center gap-1.5"
                >
                  <AlignLeft className="w-3.5 h-3.5 text-slate-500" />
                  Description <span className="text-slate-400 font-normal lowercase">(optional)</span>
                </label>
                <textarea
                  id="fb-task-desc"
                  rows={3}
                  value={description}
                  disabled={isPublishing}
                  onChange={(e) => {
                    setDescription(e.target.value)
                    setHasEdited(true)
                  }}
                  placeholder="Additional task description or guidelines..."
                  className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500 text-slate-900 leading-relaxed"
                />
              </div>

              <div>
                <label
                  htmlFor="fb-due-date"
                  className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5 flex items-center gap-1.5"
                >
                  <Calendar className="w-3.5 h-3.5 text-slate-500" />
                  Due Date{' '}
                  {draft.role === 'faculty' ? (
                    <span className="text-rose-500">*</span>
                  ) : (
                    <span className="text-slate-400 font-normal lowercase">(optional)</span>
                  )}
                </label>
                <CustomDatePicker
                  id="fb-due-date"
                  value={dueDate}
                  onChange={(val) => {
                    setDueDate(val)
                    setHasEdited(true)
                  }}
                  disabled={isPublishing}
                />
              </div>

              <div>
                <label
                  htmlFor="fb-assigned-to"
                  className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5 flex items-center gap-1.5"
                >
                  <UserCheck className="w-3.5 h-3.5 text-slate-500" />
                  Submit To
                </label>
                <input
                  id="fb-assigned-to"
                  type="text"
                  value={assignedTo}
                  readOnly={draft.role === 'faculty'}
                  disabled={isPublishing || draft.role === 'faculty'}
                  onChange={(e) => {
                    setAssignedTo(e.target.value)
                    setHasEdited(true)
                  }}
                  placeholder={draft.role === 'admin' ? 'Admin' : 'Class CR'}
                  className={`w-full px-3.5 py-2 text-xs rounded-xl border border-slate-300 text-slate-900 ${
                    draft.role === 'faculty'
                      ? 'bg-slate-100 cursor-not-allowed font-semibold text-slate-700'
                      : 'focus:outline-none focus:ring-2 focus:ring-emerald-500'
                  }`}
                />
              </div>
            </div>
          </aside>

          {/* Right Column: Spacious Form Builder / Student Preview */}
          <section className="lg:col-span-8">
            {mode === 'preview' ? (
              <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-5 sm:p-7 space-y-5">
                <div className="border-b border-slate-100 pb-4 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                      <Eye className="w-3.5 h-3.5" />
                      Student Perspective Preview
                    </span>
                    {dueDate && (
                      <span className="text-xs font-semibold text-slate-500">
                        Due: {dueDate}
                      </span>
                    )}
                  </div>
                  <h2 className="text-xl font-extrabold text-slate-900">
                    {name.trim() || 'Untitled Form Task'}
                  </h2>
                  {description.trim() && (
                    <p className="text-xs text-slate-600 whitespace-pre-line leading-relaxed">
                      {description}
                    </p>
                  )}
                  {formInstructions.trim() && (
                    <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200/80 text-xs text-emerald-950 font-medium">
                      {formInstructions}
                    </div>
                  )}
                </div>

                {formQuestions.length === 0 ? (
                  <div className="p-8 text-center rounded-xl border border-dashed border-slate-300 bg-slate-50/50 text-xs text-slate-500">
                    No custom questions added yet. Students will see a text response box based on your Form Instructions.
                  </div>
                ) : (
                  <FormRenderer
                    questions={formQuestions}
                    answers={previewAnswers}
                    onChange={setPreviewAnswers}
                  />
                )}
              </div>
            ) : (
              <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-4 sm:p-6">
                <div className="mb-4 pb-3 border-b border-slate-100">
                  <h2 className="text-sm font-bold text-slate-900">
                    Form Questions &amp; Components
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Add single-choice, multiple-choice, short/long text, conditional follow-up fields, or auto-graded questions.
                  </p>
                </div>
                <FormBuilder
                  questions={formQuestions}
                  onChange={(next) => {
                    setFormQuestions(next)
                    setHasEdited(true)
                  }}
                  disabled={isPublishing}
                  layout="page"
                  mode={mode}
                  onModeChange={setMode}
                />
              </div>
            )}
          </section>
        </form>
      </main>
    </div>
  )
}

export default FormBuilderPage
