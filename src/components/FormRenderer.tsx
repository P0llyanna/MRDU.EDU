import React from 'react'
import { CheckCircle2, Circle, Square, CheckSquare, AlertCircle, Award } from 'lucide-react'
import type {
  FormEvaluationSummary,
  FormQuestion,
  StudentFormAnswers,
  StudentQuestionAnswer,
} from '../types'

interface FormRendererProps {
  questions: FormQuestion[]
  answers: StudentFormAnswers
  onChange: (nextAnswers: StudentFormAnswers) => void
  readOnly?: boolean
  disabled?: boolean
  evaluation?: FormEvaluationSummary | null
  showEvaluation?: boolean
}

function createEmptyAnswer(q: FormQuestion): StudentQuestionAnswer {
  return {
    questionId: q.id,
    questionPrompt: q.prompt,
    questionType: q.type,
    selectedOptionIds: [],
    selectedOptionLabels: [],
    textAnswer: '',
    conditionalTexts: {},
  }
}

export function validateStudentFormAnswers(
  questions: FormQuestion[],
  answers: StudentFormAnswers
): string | null {
  for (const q of questions) {
    const ans = answers[q.id]
    if (q.type === 'text') {
      const val = (ans?.textAnswer || '').trim()
      if (q.required && !val) {
        return `Please answer required question: "${q.prompt}"`
      }
      continue
    }

    const selectedIds = ans?.selectedOptionIds || []
    if (q.required && selectedIds.length === 0) {
      return `Please select an option for required question: "${q.prompt}"`
    }

    for (const sid of selectedIds) {
      const opt = (q.options || []).find((o) => o.id === sid)
      if (opt?.conditionalText?.enabled && opt.conditionalText.required) {
        const condText = (ans?.conditionalTexts?.[sid]?.text || '').trim()
        if (!condText) {
          return `Please fill in "${opt.conditionalText.label}" for "${opt.label}" in "${q.prompt}".`
        }
      }
    }
  }
  return null
}

export const FormRenderer: React.FC<FormRendererProps> = ({
  questions,
  answers,
  onChange,
  readOnly = false,
  disabled = false,
  evaluation = null,
  showEvaluation = false,
}) => {
  const isLocked = readOnly || disabled

  const handleSelectSingle = (q: FormQuestion, optionId: string) => {
    if (isLocked) return
    const opt = (q.options || []).find((o) => o.id === optionId)
    if (!opt) return

    const prev = answers[q.id] || createEmptyAnswer(q)
    const nextCondTexts: StudentQuestionAnswer['conditionalTexts'] = {}

    // Only retain conditional text for the newly selected option if it has conditionalText enabled
    if (opt.conditionalText?.enabled && prev.conditionalTexts?.[optionId]) {
      nextCondTexts[optionId] = prev.conditionalTexts[optionId]
    }

    onChange({
      ...answers,
      [q.id]: {
        questionId: q.id,
        questionPrompt: q.prompt,
        questionType: q.type,
        selectedOptionIds: [optionId],
        selectedOptionLabels: [opt.label],
        conditionalTexts: nextCondTexts,
      },
    })
  }

  const handleToggleMulti = (q: FormQuestion, optionId: string) => {
    if (isLocked) return
    const options = q.options || []
    const opt = options.find((o) => o.id === optionId)
    if (!opt) return

    const prev = answers[q.id] || createEmptyAnswer(q)
    const prevIds = prev.selectedOptionIds || []
    const isSelected = prevIds.includes(optionId)

    const nextIds = isSelected
      ? prevIds.filter((id) => id !== optionId)
      : [...prevIds, optionId]

    const nextLabels = options
      .filter((o) => nextIds.includes(o.id))
      .map((o) => o.label)

    // Discard conditional text for any unchecked option immediately
    const nextCondTexts: StudentQuestionAnswer['conditionalTexts'] = {}
    for (const sid of nextIds) {
      const sOpt = options.find((o) => o.id === sid)
      if (sOpt?.conditionalText?.enabled && prev.conditionalTexts?.[sid]) {
        nextCondTexts[sid] = prev.conditionalTexts[sid]
      }
    }

    onChange({
      ...answers,
      [q.id]: {
        questionId: q.id,
        questionPrompt: q.prompt,
        questionType: q.type,
        selectedOptionIds: nextIds,
        selectedOptionLabels: nextLabels,
        conditionalTexts: nextCondTexts,
      },
    })
  }

  const handleTextChange = (q: FormQuestion, text: string) => {
    if (isLocked) return
    onChange({
      ...answers,
      [q.id]: {
        questionId: q.id,
        questionPrompt: q.prompt,
        questionType: q.type,
        textAnswer: text,
      },
    })
  }

  const handleConditionalTextChange = (
    q: FormQuestion,
    optionId: string,
    optionLabel: string,
    promptLabel: string,
    text: string
  ) => {
    if (isLocked) return
    const prev = answers[q.id] || createEmptyAnswer(q)
    onChange({
      ...answers,
      [q.id]: {
        ...prev,
        questionId: q.id,
        questionPrompt: q.prompt,
        questionType: q.type,
        conditionalTexts: {
          ...(prev.conditionalTexts || {}),
          [optionId]: {
            optionLabel,
            promptLabel,
            text,
          },
        },
      },
    })
  }

  if (!questions || questions.length === 0) {
    return null
  }

  return (
    <div className="space-y-4">
      {showEvaluation && evaluation && evaluation.gradedCount > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-xl bg-emerald-50 border border-emerald-200">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
              <Award className="w-4 h-4" />
            </div>
            <div>
              <p className="text-xs font-bold text-emerald-900">Auto-Graded Score</p>
              <p className="text-xs text-emerald-700">
                {evaluation.correctCount} of {evaluation.gradedCount} graded questions correct
              </p>
            </div>
          </div>
          <span className="px-3 py-1 rounded-full bg-white border border-emerald-200 text-sm font-bold text-emerald-800">
            {evaluation.totalScore} / {evaluation.maxScore}
          </span>
        </div>
      )}

      {questions.map((q, idx) => {
        const ans = answers[q.id]
        const selectedIds = ans?.selectedOptionIds || []
        const isSingle = q.type === 'single_choice' || q.type === 'single_choice_graded'
        const isMulti = q.type === 'multiple_choice' || q.type === 'multiple_choice_graded'
        const qEval = showEvaluation ? evaluation?.results?.[q.id] : undefined

        return (
          <div
            key={q.id}
            className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 space-y-3 shadow-xs"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1 min-w-0">
                <p className="text-sm font-semibold text-slate-900 leading-snug">
                  <span className="text-slate-400 mr-1.5">{idx + 1}.</span>
                  {q.prompt}
                  {q.required && <span className="text-rose-500 ml-1">*</span>}
                </p>
                {q.description?.trim() && (
                  <p className="text-xs text-slate-500 leading-relaxed">{q.description}</p>
                )}
                {isMulti && (
                  <p className="text-[11px] font-medium text-slate-400">Select one or more options</p>
                )}
              </div>

              {qEval && (
                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold shrink-0 ${
                    qEval.isCorrect
                      ? 'bg-emerald-100 text-emerald-700 border border-emerald-200'
                      : 'bg-rose-50 text-rose-700 border border-rose-200'
                  }`}
                >
                  {qEval.isCorrect ? (
                    <>
                      <CheckCircle2 className="w-3 h-3" />
                      {qEval.earnedMarks}/{qEval.maxMarks}
                    </>
                  ) : (
                    <>
                      <AlertCircle className="w-3 h-3" />
                      0/{qEval.maxMarks}
                    </>
                  )}
                </span>
              )}
            </div>

            {q.type === 'text' ? (
              q.multiline !== false ? (
                <textarea
                  rows={3}
                  value={ans?.textAnswer || ''}
                  onChange={(e) => handleTextChange(q, e.target.value)}
                  disabled={isLocked}
                  readOnly={readOnly}
                  placeholder={readOnly ? 'No response provided' : 'Type your answer here...'}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50/50 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all disabled:opacity-80"
                />
              ) : (
                <input
                  type="text"
                  value={ans?.textAnswer || ''}
                  onChange={(e) => handleTextChange(q, e.target.value)}
                  disabled={isLocked}
                  readOnly={readOnly}
                  placeholder={readOnly ? 'No response provided' : 'Type your answer here...'}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50/50 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all disabled:opacity-80"
                />
              )
            ) : (
              <div className="space-y-2">
                {(q.options || []).map((opt) => {
                  const isSelected = selectedIds.includes(opt.id)
                  const showCond = isSelected && Boolean(opt.conditionalText?.enabled)
                  const condValue = ans?.conditionalTexts?.[opt.id]?.text || ''

                  return (
                    <div key={opt.id} className="space-y-2">
                      <button
                        type="button"
                        disabled={isLocked}
                        onClick={() =>
                          isSingle ? handleSelectSingle(q, opt.id) : handleToggleMulti(q, opt.id)
                        }
                        className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl border text-left text-sm transition-all ${
                          isSelected
                            ? 'bg-emerald-50/80 border-emerald-400 text-emerald-950 font-semibold'
                            : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300 hover:bg-slate-50'
                        } ${isLocked ? 'cursor-default' : 'cursor-pointer'}`}
                      >
                        {isSingle ? (
                          isSelected ? (
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                          ) : (
                            <Circle className="w-4 h-4 text-slate-300 shrink-0" />
                          )
                        ) : isSelected ? (
                          <CheckSquare className="w-4 h-4 text-emerald-600 shrink-0" />
                        ) : (
                          <Square className="w-4 h-4 text-slate-300 shrink-0" />
                        )}
                        <span className="break-words flex-1">{opt.label}</span>
                      </button>

                      {showCond && opt.conditionalText && (
                        <div className="ml-6 pl-3 border-l-2 border-emerald-300 space-y-1.5">
                          <label className="block text-xs font-semibold text-slate-700">
                            {opt.conditionalText.label}
                            {opt.conditionalText.required && (
                              <span className="text-rose-500 ml-1">*</span>
                            )}
                          </label>
                          <textarea
                            rows={2}
                            value={condValue}
                            onChange={(e) =>
                              handleConditionalTextChange(
                                q,
                                opt.id,
                                opt.label,
                                opt.conditionalText!.label,
                                e.target.value
                              )
                            }
                            disabled={isLocked}
                            readOnly={readOnly}
                            placeholder={
                              readOnly ? 'No details provided' : opt.conditionalText.label
                            }
                            className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-slate-50/70 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all disabled:opacity-80"
                          />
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
  )
}
