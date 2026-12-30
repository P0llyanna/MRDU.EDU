import React, { useState } from 'react'
import {
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  Eye,
  Edit3,
  CheckCircle2,
  CheckSquare,
  AlignLeft,
  MessageSquarePlus,
  Award,
  Circle,
  Square,
} from 'lucide-react'
import type {
  FormQuestion,
  FormQuestionOption,
  FormQuestionType,
  StudentFormAnswers,
} from '../types'
import { FormRenderer } from './FormRenderer'

interface FormBuilderProps {
  questions: FormQuestion[]
  onChange: (questions: FormQuestion[]) => void
  disabled?: boolean
  layout?: 'compact' | 'page'
  mode?: 'edit' | 'preview'
  onModeChange?: (mode: 'edit' | 'preview') => void
}

const QUESTION_TYPE_LABELS: Record<FormQuestionType, string> = {
  single_choice: 'Single Choice',
  multiple_choice: 'Multiple Choice (Checkboxes)',
  text: 'Text Response',
  single_choice_graded: 'Single Choice (Auto-Graded)',
  multiple_choice_graded: 'Multiple Choice (Auto-Graded)',
}

function makeId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `q_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
}

export function createDefaultQuestion(
  type: FormQuestionType = 'single_choice',
  options?: { multiline?: boolean }
): FormQuestion {
  const id = makeId()
  if (type === 'text') {
    return {
      id,
      type,
      prompt: '',
      description: '',
      required: true,
      multiline: options?.multiline ?? true,
    }
  }
  const opt1Id = makeId()
  const opt2Id = makeId()
  return {
    id,
    type,
    prompt: '',
    description: '',
    required: true,
    ...(type === 'single_choice_graded' || type === 'multiple_choice_graded' ? { marks: 1 } : {}),
    options: [
      { id: opt1Id, label: 'Option 1', isCorrect: type === 'single_choice_graded' },
      { id: opt2Id, label: 'Option 2', isCorrect: false },
    ],
  }
}

export function validateFormQuestions(questions: FormQuestion[]): string | null {
  for (let i = 0; i < questions.length; i++) {
    const q = questions[i]
    if (!q.prompt.trim()) {
      return `Question ${i + 1} cannot have an empty prompt.`
    }
    if (q.type === 'text') continue

    const options = q.options || []
    if (options.length === 0) {
      return `Question "${q.prompt}" must have at least 1 option.`
    }
    for (let j = 0; j < options.length; j++) {
      if (!options[j].label.trim()) {
        return `Option ${j + 1} in "${q.prompt}" cannot be empty.`
      }
      if (options[j].conditionalText?.enabled && !options[j].conditionalText?.label.trim()) {
        return `Conditional text box prompt for "${options[j].label}" in "${q.prompt}" cannot be empty.`
      }
    }

    if (q.type === 'single_choice_graded') {
      if (options.length < 2) {
        return `Auto-graded question "${q.prompt}" must have at least 2 options.`
      }
      const correctCount = options.filter((o) => o.isCorrect).length
      if (correctCount !== 1) {
        return `Single-choice graded question "${q.prompt}" must have exactly 1 correct answer selected.`
      }
    }

    if (q.type === 'multiple_choice_graded') {
      if (options.length < 2) {
        return `Auto-graded question "${q.prompt}" must have at least 2 options.`
      }
      const correctCount = options.filter((o) => o.isCorrect).length
      if (correctCount < 1) {
        return `Multiple-choice graded question "${q.prompt}" must have at least 1 correct answer selected.`
      }
    }
  }
  return null
}

export const FormBuilder: React.FC<FormBuilderProps> = ({
  questions,
  onChange,
  disabled = false,
  layout = 'compact',
  mode: controlledMode,
  onModeChange,
}) => {
  const [internalMode, setInternalMode] = useState<'edit' | 'preview'>('edit')
  const mode = controlledMode ?? internalMode
  const setMode = (nextMode: 'edit' | 'preview') => {
    setInternalMode(nextMode)
    onModeChange?.(nextMode)
  }
  const [previewAnswers, setPreviewAnswers] = useState<StudentFormAnswers>({})

  const handleAddQuestion = (type: FormQuestionType, opts?: { multiline?: boolean }) => {
    onChange([...questions, createDefaultQuestion(type, opts)])
  }

  const handleRemoveQuestion = (qId: string) => {
    onChange(questions.filter((q) => q.id !== qId))
  }

  const handleMoveQuestion = (index: number, direction: -1 | 1) => {
    const target = index + direction
    if (target < 0 || target >= questions.length) return
    const next = [...questions]
    const [item] = next.splice(index, 1)
    next.splice(target, 0, item)
    onChange(next)
  }

  const handleUpdateQuestion = (qId: string, patch: Partial<FormQuestion>) => {
    onChange(
      questions.map((q) => {
        if (q.id !== qId) return q
        const updated = { ...q, ...patch }

        // Handle type switching gracefully
        if (patch.type && patch.type !== q.type) {
          if (patch.type === 'text') {
            updated.options = undefined
            updated.multiline = true
            updated.marks = undefined
          } else {
            const baseOptions =
              q.options && q.options.length >= 2
                ? q.options
                : [
                    { id: makeId(), label: 'Option 1' },
                    { id: makeId(), label: 'Option 2' },
                  ]
            if (patch.type === 'single_choice_graded') {
              const firstCorrectIdx = baseOptions.findIndex((o) => o.isCorrect)
              updated.options = baseOptions.map((o, idx) => ({
                ...o,
                isCorrect: idx === (firstCorrectIdx >= 0 ? firstCorrectIdx : 0),
              }))
              updated.marks = q.marks || 1
            } else if (patch.type === 'multiple_choice_graded') {
              updated.options = baseOptions.map((o, idx) => ({
                ...o,
                isCorrect: o.isCorrect || idx === 0,
              }))
              updated.marks = q.marks || 1
            } else {
              updated.options = baseOptions.map((o) => ({ ...o, isCorrect: false }))
              updated.marks = undefined
            }
          }
        }
        return updated
      })
    )
  }

  const handleAddOption = (qId: string) => {
    onChange(
      questions.map((q) => {
        if (q.id !== qId) return q
        const opts = q.options || []
        return {
          ...q,
          options: [...opts, { id: makeId(), label: `Option ${opts.length + 1}`, isCorrect: false }],
        }
      })
    )
  }

  const handleUpdateOption = (qId: string, optId: string, patch: Partial<FormQuestionOption>) => {
    onChange(
      questions.map((q) => {
        if (q.id !== qId) return q
        return {
          ...q,
          options: (q.options || []).map((o) => (o.id === optId ? { ...o, ...patch } : o)),
        }
      })
    )
  }

  const handleSetSingleCorrect = (qId: string, optId: string) => {
    onChange(
      questions.map((q) => {
        if (q.id !== qId) return q
        return {
          ...q,
          options: (q.options || []).map((o) => ({ ...o, isCorrect: o.id === optId })),
        }
      })
    )
  }

  const handleDeleteOption = (qId: string, optId: string) => {
    onChange(
      questions.map((q) => {
        if (q.id !== qId) return q
        const filtered = (q.options || []).filter((o) => o.id !== optId)
        if (q.type === 'single_choice_graded' && filtered.length > 0 && !filtered.some((o) => o.isCorrect)) {
          filtered[0] = { ...filtered[0], isCorrect: true }
        }
        return { ...q, options: filtered }
      })
    )
  }

  return (
    <div
      className={
        layout === 'page'
          ? 'space-y-4'
          : 'space-y-3 rounded-xl border border-emerald-200/80 bg-emerald-50/30 p-3.5 sm:p-4'
      }
    >
      {layout === 'compact' && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-xs font-bold text-emerald-950 uppercase tracking-wider">
              Form Questions Builder
            </p>
            <p className="text-[11px] text-slate-500">
              Add choice, text, conditional text boxes, or auto-graded questions.
            </p>
          </div>

          <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5">
            <button
              type="button"
              onClick={() => setMode('edit')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold transition-all cursor-pointer ${
                mode === 'edit' ? 'bg-emerald-600 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>Builder ({questions.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setMode('preview')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold transition-all cursor-pointer ${
                mode === 'preview' ? 'bg-emerald-600 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              <span>Student Preview</span>
            </button>
          </div>
        </div>
      )}

      {mode === 'preview' ? (
        <div className="space-y-3">
          {questions.length === 0 ? (
            <div className="p-6 text-center rounded-xl border border-dashed border-slate-300 bg-white text-xs text-slate-500">
              No questions added yet. Switch to Builder to add questions.
            </div>
          ) : (
            <FormRenderer
              questions={questions}
              answers={previewAnswers}
              onChange={setPreviewAnswers}
            />
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {questions.length === 0 && (
            <div className="p-4 text-center rounded-xl border border-dashed border-emerald-300 bg-white text-xs text-slate-500">
              No custom questions added yet. Add a question below, or leave empty to use simple text instructions.
            </div>
          )}

          {questions.map((q, qIdx) => {
            const isGraded = q.type === 'single_choice_graded' || q.type === 'multiple_choice_graded'
            const isSingleGraded = q.type === 'single_choice_graded'

            return (
              <div
                key={q.id}
                className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-3 shadow-xs"
              >
                {/* Question Header */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="w-6 h-6 rounded-md bg-emerald-100 text-emerald-800 text-xs font-bold flex items-center justify-center">
                      {qIdx + 1}
                    </span>
                    <select
                      value={q.type}
                      disabled={disabled}
                      onChange={(e) =>
                        handleUpdateQuestion(q.id, { type: e.target.value as FormQuestionType })
                      }
                      className="px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 bg-slate-50 text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500 cursor-pointer"
                    >
                      {(Object.keys(QUESTION_TYPE_LABELS) as FormQuestionType[]).map((t) => (
                        <option key={t} value={t}>
                          {QUESTION_TYPE_LABELS[t]}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {isGraded && (
                      <div className="flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-semibold">
                        <Award className="w-3 h-3" />
                        <span>Marks:</span>
                        <input
                          type="number"
                          min={0.5}
                          step={0.5}
                          disabled={disabled}
                          value={q.marks ?? 1}
                          onChange={(e) =>
                            handleUpdateQuestion(q.id, {
                              marks: Math.max(0.5, Number(e.target.value) || 1),
                            })
                          }
                          className="w-12 bg-white border border-amber-200 rounded px-1 py-0.5 text-center text-[11px] font-bold"
                        />
                      </div>
                    )}

                    <label className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg border border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={q.required}
                        disabled={disabled}
                        onChange={(e) => handleUpdateQuestion(q.id, { required: e.target.checked })}
                        className="rounded text-emerald-600 focus:ring-emerald-500"
                      />
                      <span>Required</span>
                    </label>

                    <button
                      type="button"
                      disabled={disabled || qIdx === 0}
                      onClick={() => handleMoveQuestion(qIdx, -1)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                      title="Move up"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={disabled || qIdx === questions.length - 1}
                      onClick={() => handleMoveQuestion(qIdx, 1)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                      title="Move down"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={disabled}
                      onClick={() => handleRemoveQuestion(q.id)}
                      className="p-1.5 rounded-lg text-rose-400 hover:text-rose-600 hover:bg-rose-50 disabled:opacity-30 cursor-pointer"
                      title="Delete question"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Question Prompt & Optional Description */}
                <div className="space-y-2">
                  <input
                    type="text"
                    value={q.prompt}
                    disabled={disabled}
                    onChange={(e) => handleUpdateQuestion(q.id, { prompt: e.target.value })}
                    placeholder="Enter your question title..."
                    className="w-full px-3 py-2 text-sm font-medium rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500 text-slate-900"
                  />
                  <input
                    type="text"
                    value={q.description || ''}
                    disabled={disabled}
                    onChange={(e) => handleUpdateQuestion(q.id, { description: e.target.value })}
                    placeholder="Question description or helper text (optional)"
                    className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200/80 bg-slate-50/50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500 text-slate-700 placeholder:text-slate-400"
                  />
                </div>

                {/* Text type config */}
                {q.type === 'text' ? (
                  <div className="flex items-center justify-between px-3 py-2 rounded-lg bg-slate-50 border border-slate-200/80 text-xs text-slate-600">
                    <span>Student text answer input</span>
                    <label className="inline-flex items-center gap-1.5 font-semibold cursor-pointer">
                      <input
                        type="checkbox"
                        checked={q.multiline !== false}
                        disabled={disabled}
                        onChange={(e) => handleUpdateQuestion(q.id, { multiline: e.target.checked })}
                        className="rounded text-emerald-600"
                      />
                      <span>Multiline paragraph</span>
                    </label>
                  </div>
                ) : (
                  /* Choice options */
                  <div className="space-y-2">
                    {isGraded && (
                      <p className="text-[11px] font-semibold text-amber-700 bg-amber-50/70 px-2.5 py-1 rounded-md border border-amber-200/60">
                        {isSingleGraded
                          ? 'Select the single correct answer using the check icon on the left.'
                          : 'Select one or more correct answers using the checkboxes on the left.'}
                      </p>
                    )}

                    {(q.options || []).map((opt, optIdx) => (
                      <div key={opt.id} className="space-y-1.5 p-2 rounded-lg bg-slate-50/70 border border-slate-200/80">
                        <div className="flex items-center gap-2">
                          {isGraded ? (
                            <button
                              type="button"
                              disabled={disabled}
                              onClick={() =>
                                isSingleGraded
                                  ? handleSetSingleCorrect(q.id, opt.id)
                                  : handleUpdateOption(q.id, opt.id, { isCorrect: !opt.isCorrect })
                              }
                              title={opt.isCorrect ? 'Marked as correct answer' : 'Mark as correct answer'}
                              className={`p-1 rounded-md transition-colors cursor-pointer shrink-0 ${
                                opt.isCorrect
                                  ? 'text-emerald-600 bg-emerald-100'
                                  : 'text-slate-300 hover:text-slate-500'
                              }`}
                            >
                              {isSingleGraded ? (
                                opt.isCorrect ? <CheckCircle2 className="w-4 h-4" /> : <Circle className="w-4 h-4" />
                              ) : opt.isCorrect ? (
                                <CheckSquare className="w-4 h-4" />
                              ) : (
                                <Square className="w-4 h-4" />
                              )}
                            </button>
                          ) : (
                            <span className="text-slate-300 shrink-0">
                              {q.type === 'single_choice' ? (
                                <Circle className="w-4 h-4" />
                              ) : (
                                <Square className="w-4 h-4" />
                              )}
                            </span>
                          )}

                          <input
                            type="text"
                            value={opt.label}
                            disabled={disabled}
                            onChange={(e) =>
                              handleUpdateOption(q.id, opt.id, { label: e.target.value })
                            }
                            placeholder={`Option ${optIdx + 1}`}
                            className="flex-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500 text-slate-900"
                          />

                          <button
                            type="button"
                            disabled={disabled}
                            onClick={() =>
                              handleUpdateOption(q.id, opt.id, {
                                conditionalText: opt.conditionalText?.enabled
                                  ? { enabled: false, label: '', required: false }
                                  : {
                                      enabled: true,
                                      label: 'Please mention the reason.',
                                      required: false,
                                    },
                              })
                            }
                            title="Configure conditional text box when this option is selected"
                            className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold border transition-all cursor-pointer shrink-0 ${
                              opt.conditionalText?.enabled
                                ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                                : 'bg-white text-slate-500 border-slate-200 hover:text-slate-800'
                            }`}
                          >
                            <MessageSquarePlus className="w-3.5 h-3.5" />
                            <span className="hidden sm:inline">Text Box</span>
                          </button>

                          {(q.options || []).length > (isGraded ? 2 : 1) && (
                            <button
                              type="button"
                              disabled={disabled}
                              onClick={() => handleDeleteOption(q.id, opt.id)}
                              className="p-1 text-slate-400 hover:text-rose-600 rounded cursor-pointer shrink-0"
                              title="Remove option"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>

                        {opt.conditionalText?.enabled && (
                          <div className="ml-6 pl-2.5 border-l-2 border-emerald-300 flex flex-wrap items-center gap-2">
                            <input
                              type="text"
                              value={opt.conditionalText.label}
                              disabled={disabled}
                              onChange={(e) =>
                                handleUpdateOption(q.id, opt.id, {
                                  conditionalText: {
                                    ...opt.conditionalText!,
                                    label: e.target.value,
                                  },
                                })
                              }
                              placeholder="Text box prompt (e.g., Please mention the reason.)"
                              className="flex-1 min-w-[180px] px-2.5 py-1 text-xs rounded-md border border-emerald-200 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500 text-slate-800"
                            />
                            <label className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-700 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={opt.conditionalText.required}
                                disabled={disabled}
                                onChange={(e) =>
                                  handleUpdateOption(q.id, opt.id, {
                                    conditionalText: {
                                      ...opt.conditionalText!,
                                      required: e.target.checked,
                                    },
                                  })
                                }
                                className="rounded text-emerald-600"
                              />
                              <span>Mandatory</span>
                            </label>
                          </div>
                        )}
                      </div>
                    ))}

                    <button
                      type="button"
                      disabled={disabled}
                      onClick={() => handleAddOption(q.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-50 rounded-lg transition-colors cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Option</span>
                    </button>
                  </div>
                )}
              </div>
            )
          })}

          {/* Add Question Toolbar */}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              disabled={disabled}
              onClick={() => handleAddQuestion('single_choice')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-200 hover:border-emerald-300 hover:bg-emerald-50/50 text-xs font-semibold text-slate-700 transition-all cursor-pointer"
            >
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
              <span>+ Single Choice</span>
            </button>
            <button
              type="button"
              disabled={disabled}
              onClick={() => handleAddQuestion('multiple_choice')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-200 hover:border-emerald-300 hover:bg-emerald-50/50 text-xs font-semibold text-slate-700 transition-all cursor-pointer"
            >
              <CheckSquare className="w-3.5 h-3.5 text-emerald-600" />
              <span>+ Multiple Choice</span>
            </button>
            <button
              type="button"
              disabled={disabled}
              onClick={() => handleAddQuestion('text', { multiline: false })}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-200 hover:border-emerald-300 hover:bg-emerald-50/50 text-xs font-semibold text-slate-700 transition-all cursor-pointer"
            >
              <AlignLeft className="w-3.5 h-3.5 text-emerald-600" />
              <span>+ Short Text</span>
            </button>
            <button
              type="button"
              disabled={disabled}
              onClick={() => handleAddQuestion('text', { multiline: true })}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-200 hover:border-emerald-300 hover:bg-emerald-50/50 text-xs font-semibold text-slate-700 transition-all cursor-pointer"
            >
              <AlignLeft className="w-3.5 h-3.5 text-emerald-600" />
              <span>+ Long Text</span>
            </button>
            <button
              type="button"
              disabled={disabled}
              onClick={() => handleAddQuestion('single_choice_graded')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-50/80 border border-amber-200 hover:bg-amber-100/70 text-xs font-semibold text-amber-900 transition-all cursor-pointer"
            >
              <Award className="w-3.5 h-3.5 text-amber-600" />
              <span>+ Graded Single Choice</span>
            </button>
            <button
              type="button"
              disabled={disabled}
              onClick={() => handleAddQuestion('multiple_choice_graded')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-50/80 border border-amber-200 hover:bg-amber-100/70 text-xs font-semibold text-amber-900 transition-all cursor-pointer"
            >
              <Award className="w-3.5 h-3.5 text-amber-600" />
              <span>+ Graded Multi-Choice</span>
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
