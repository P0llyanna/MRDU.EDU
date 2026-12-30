export type FormQuestionType =
  | 'single_choice'
  | 'multiple_choice'
  | 'text'
  | 'single_choice_graded'
  | 'multiple_choice_graded'

export interface ConditionalTextConfig {
  enabled: boolean
  label: string
  required: boolean
}

export interface FormQuestionOptionInput {
  id?: string
  label: string
  isCorrect?: boolean
  conditionalText?: Partial<ConditionalTextConfig> | null
}

export interface FormQuestionInput {
  id?: string
  type: FormQuestionType
  prompt: string
  description?: string
  required?: boolean
  multiline?: boolean
  marks?: number
  options?: FormQuestionOptionInput[]
  correctOptionIds?: string[]
}

export interface PublicFormOption {
  id: string
  label: string
  conditionalText?: ConditionalTextConfig
}

export interface PublicFormQuestion {
  id: string
  type: FormQuestionType
  prompt: string
  description?: string
  required: boolean
  multiline?: boolean
  marks?: number
  options?: PublicFormOption[]
}

export interface FormAnswerKeyEntry {
  questionId: string
  type: 'single_choice_graded' | 'multiple_choice_graded'
  correctOptionIds: string[]
  marks: number
}

export type FormAnswerKeys = Record<string, FormAnswerKeyEntry>

export interface StudentQuestionAnswer {
  questionId: string
  questionPrompt: string
  questionType: FormQuestionType
  selectedOptionIds?: string[]
  selectedOptionLabels?: string[]
  textAnswer?: string
  conditionalTexts?: Record<
    string,
    {
      optionLabel: string
      promptLabel: string
      text: string
    }
  >
}

export type StudentFormAnswers = Record<string, StudentQuestionAnswer>

export interface QuestionEvaluationResult {
  questionId: string
  isCorrect: boolean
  earnedMarks: number
  maxMarks: number
  selectedOptionIds: string[]
  correctOptionIds?: string[]
}

export interface FormEvaluationSummary {
  totalScore: number
  maxScore: number
  correctCount: number
  gradedCount: number
  results: Record<string, QuestionEvaluationResult>
}

const VALID_TYPES = new Set<FormQuestionType>([
  'single_choice',
  'multiple_choice',
  'text',
  'single_choice_graded',
  'multiple_choice_graded',
])

const CHOICE_TYPES = new Set<FormQuestionType>([
  'single_choice',
  'multiple_choice',
  'single_choice_graded',
  'multiple_choice_graded',
])

const GRADED_TYPES = new Set<FormQuestionType>([
  'single_choice_graded',
  'multiple_choice_graded',
])

export function validateAndSplitFormBuilder(
  rawQuestions: unknown
): { formSchema: PublicFormQuestion[] | null; formAnswerKeys: FormAnswerKeys | null } | { error: string } {
  if (rawQuestions === undefined || rawQuestions === null) {
    return { formSchema: null, formAnswerKeys: null }
  }

  if (!Array.isArray(rawQuestions)) {
    return { error: 'Form questions must be an array.' }
  }

  if (rawQuestions.length === 0) {
    return { formSchema: null, formAnswerKeys: null }
  }

  if (rawQuestions.length > 100) {
    return { error: 'A form cannot exceed 100 questions.' }
  }

  const formSchema: PublicFormQuestion[] = []
  const formAnswerKeys: FormAnswerKeys = {}
  const seenQuestionIds = new Set<string>()

  for (let i = 0; i < rawQuestions.length; i++) {
    const q = rawQuestions[i] as FormQuestionInput
    if (!q || typeof q !== 'object') {
      return { error: `Question ${i + 1} is invalid.` }
    }

    if (!VALID_TYPES.has(q.type)) {
      return { error: `Question ${i + 1} has an unsupported type.` }
    }

    const prompt = typeof q.prompt === 'string' ? q.prompt.trim() : ''
    if (!prompt) {
      return { error: `Question ${i + 1} prompt cannot be empty.` }
    }
    if (prompt.length > 1000) {
      return { error: `Question ${i + 1} prompt is too long (max 1000 characters).` }
    }

    let qId = typeof q.id === 'string' && q.id.trim() ? q.id.trim() : crypto.randomUUID()
    if (seenQuestionIds.has(qId)) {
      qId = crypto.randomUUID()
    }
    seenQuestionIds.add(qId)

    const required = Boolean(q.required)
    const description =
      typeof q.description === 'string' && q.description.trim() ? q.description.trim() : undefined

    if (q.type === 'text') {
      formSchema.push({
        id: qId,
        type: 'text',
        prompt,
        ...(description ? { description } : {}),
        required,
        multiline: q.multiline !== false,
      })
      continue
    }

    // Choice-based questions
    if (!Array.isArray(q.options) || q.options.length === 0) {
      return { error: `Question "${prompt}" must have at least one answer option.` }
    }

    const publicOptions: PublicFormOption[] = []
    const seenOptionIds = new Set<string>()
    const derivedCorrectIds: string[] = []
    const explicitCorrectSet = new Set(
      Array.isArray(q.correctOptionIds) ? q.correctOptionIds.map((id) => String(id).trim()).filter(Boolean) : []
    )

    for (let j = 0; j < q.options.length; j++) {
      const opt = q.options[j]
      if (!opt || typeof opt !== 'object') {
        return { error: `Option ${j + 1} in question "${prompt}" is invalid.` }
      }
      const label = typeof opt.label === 'string' ? opt.label.trim() : ''
      if (!label) {
        return { error: `Option ${j + 1} in question "${prompt}" cannot be empty.` }
      }
      if (label.length > 500) {
        return { error: `Option "${label.slice(0, 30)}..." is too long.` }
      }

      let optId = typeof opt.id === 'string' && opt.id.trim() ? opt.id.trim() : crypto.randomUUID()
      if (seenOptionIds.has(optId)) {
        optId = crypto.randomUUID()
      }
      seenOptionIds.add(optId)

      const isOptCorrect = Boolean(opt.isCorrect) || explicitCorrectSet.has(optId)
      if (isOptCorrect) {
        derivedCorrectIds.push(optId)
      }

      const publicOpt: PublicFormOption = { id: optId, label }
      if (opt.conditionalText && opt.conditionalText.enabled) {
        const condLabel =
          typeof opt.conditionalText.label === 'string' && opt.conditionalText.label.trim()
            ? opt.conditionalText.label.trim()
            : 'Please provide additional details'
        publicOpt.conditionalText = {
          enabled: true,
          label: condLabel,
          required: Boolean(opt.conditionalText.required),
        }
      }
      publicOptions.push(publicOpt)
    }

    if (GRADED_TYPES.has(q.type)) {
      if (publicOptions.length < 2) {
        return { error: `Auto-graded question "${prompt}" must have at least 2 options.` }
      }
      if (q.type === 'single_choice_graded' && derivedCorrectIds.length !== 1) {
        return { error: `Single-choice graded question "${prompt}" must have exactly one correct answer.` }
      }
      if (q.type === 'multiple_choice_graded' && derivedCorrectIds.length < 1) {
        return { error: `Multiple-choice graded question "${prompt}" must have at least one correct answer.` }
      }

      const marks =
        typeof q.marks === 'number' && Number.isFinite(q.marks) && q.marks > 0
          ? Math.round(q.marks * 100) / 100
          : 1

      formAnswerKeys[qId] = {
        questionId: qId,
        type: q.type as 'single_choice_graded' | 'multiple_choice_graded',
        correctOptionIds: derivedCorrectIds,
        marks,
      }

      formSchema.push({
        id: qId,
        type: q.type,
        prompt,
        ...(description ? { description } : {}),
        required,
        marks,
        options: publicOptions,
      })
    } else {
      formSchema.push({
        id: qId,
        type: q.type,
        prompt,
        ...(description ? { description } : {}),
        required,
        options: publicOptions,
      })
    }
  }

  return {
    formSchema,
    formAnswerKeys: Object.keys(formAnswerKeys).length > 0 ? formAnswerKeys : null,
  }
}

export function validateAndEvaluateStudentFormSubmission(
  formSchema: PublicFormQuestion[],
  formAnswerKeys: FormAnswerKeys | null | undefined,
  rawAnswers: unknown
):
  | {
      sanitizedAnswers: StudentFormAnswers
      summaryText: string
      evaluation: FormEvaluationSummary | null
    }
  | { error: string } {
  if (!rawAnswers || typeof rawAnswers !== 'object' || Array.isArray(rawAnswers)) {
    return { error: 'Please complete the form before submitting.' }
  }

  const inputMap = rawAnswers as Record<string, any>
  const sanitizedAnswers: StudentFormAnswers = {}
  const summaryParts: string[] = []

  const evalResults: Record<string, QuestionEvaluationResult> = {}
  let totalScore = 0
  let maxScore = 0
  let correctCount = 0
  let gradedCount = 0

  for (let i = 0; i < formSchema.length; i++) {
    const q = formSchema[i]
    const rawAns = inputMap[q.id] || {}

    if (q.type === 'text') {
      const textVal = typeof rawAns.textAnswer === 'string' ? rawAns.textAnswer.trim() : ''
      if (q.required && !textVal) {
        return { error: `Please answer required question: "${q.prompt}"` }
      }
      if (textVal.length > 5000) {
        return { error: `Answer for "${q.prompt}" exceeds 5000 characters.` }
      }
      sanitizedAnswers[q.id] = {
        questionId: q.id,
        questionPrompt: q.prompt,
        questionType: q.type,
        textAnswer: textVal,
      }
      if (textVal) {
        summaryParts.push(`${q.prompt}: ${textVal}`)
      }
      continue
    }

    // Choice-based question
    const options = q.options || []
    const optionMap = new Map(options.map((o) => [o.id, o]))

    const rawSelectedIds: string[] = Array.isArray(rawAns.selectedOptionIds)
      ? Array.from(new Set(rawAns.selectedOptionIds.map((id: unknown) => String(id).trim()).filter(Boolean)))
      : []

    for (const sid of rawSelectedIds) {
      if (!optionMap.has(sid)) {
        return { error: `Invalid option selected for question "${q.prompt}".` }
      }
    }

    const isSingle = q.type === 'single_choice' || q.type === 'single_choice_graded'
    if (isSingle && rawSelectedIds.length > 1) {
      return { error: `Only one option may be selected for "${q.prompt}".` }
    }

    if (q.required && rawSelectedIds.length === 0) {
      return { error: `Please select an option for required question: "${q.prompt}"` }
    }

    const selectedLabels = rawSelectedIds.map((sid) => optionMap.get(sid)!.label)
    const rawCondTexts =
      rawAns.conditionalTexts && typeof rawAns.conditionalTexts === 'object' ? rawAns.conditionalTexts : {}

    const sanitizedCondTexts: Record<string, { optionLabel: string; promptLabel: string; text: string }> = {}
    const condSummaryParts: string[] = []

    // Only keep & validate conditional text for currently selected options
    for (const sid of rawSelectedIds) {
      const opt = optionMap.get(sid)!
      if (opt.conditionalText?.enabled) {
        const entry = rawCondTexts[sid]
        const condText =
          typeof entry === 'string'
            ? entry.trim()
            : typeof entry?.text === 'string'
              ? entry.text.trim()
              : ''

        if (opt.conditionalText.required && !condText) {
          return {
            error: `Please fill in "${opt.conditionalText.label}" for "${opt.label}" in "${q.prompt}".`,
          }
        }
        if (condText.length > 2000) {
          return { error: `Additional text for "${opt.label}" exceeds 2000 characters.` }
        }
        if (condText) {
          sanitizedCondTexts[sid] = {
            optionLabel: opt.label,
            promptLabel: opt.conditionalText.label,
            text: condText,
          }
          condSummaryParts.push(`${opt.label}: ${condText}`)
        }
      }
    }

    sanitizedAnswers[q.id] = {
      questionId: q.id,
      questionPrompt: q.prompt,
      questionType: q.type,
      selectedOptionIds: rawSelectedIds,
      selectedOptionLabels: selectedLabels,
      ...(Object.keys(sanitizedCondTexts).length > 0 ? { conditionalTexts: sanitizedCondTexts } : {}),
    }

    if (selectedLabels.length > 0) {
      const condSuffix = condSummaryParts.length > 0 ? ` (${condSummaryParts.join('; ')})` : ''
      summaryParts.push(`${q.prompt}: ${selectedLabels.join(', ')}${condSuffix}`)
    }

    // Backend auto-grading
    if (GRADED_TYPES.has(q.type) && formAnswerKeys && formAnswerKeys[q.id]) {
      const key = formAnswerKeys[q.id]
      const correctSet = new Set(key.correctOptionIds)
      const selectedSet = new Set(rawSelectedIds)
      const qMaxMarks = key.marks || 1

      let isCorrect = false
      if (q.type === 'single_choice_graded') {
        isCorrect = selectedSet.size === 1 && correctSet.size === 1 && selectedSet.has(key.correctOptionIds[0])
      } else {
        isCorrect =
          selectedSet.size === correctSet.size &&
          key.correctOptionIds.every((cid) => selectedSet.has(cid))
      }

      const earnedMarks = isCorrect ? qMaxMarks : 0
      gradedCount++
      maxScore += qMaxMarks
      totalScore += earnedMarks
      if (isCorrect) correctCount++

      evalResults[q.id] = {
        questionId: q.id,
        isCorrect,
        earnedMarks,
        maxMarks: qMaxMarks,
        selectedOptionIds: rawSelectedIds,
        correctOptionIds: key.correctOptionIds,
      }
    }
  }

  const summaryText = summaryParts.join(' | ').slice(0, 10000) || 'Form submitted'
  const evaluation: FormEvaluationSummary | null =
    gradedCount > 0
      ? {
          totalScore: Math.round(totalScore * 100) / 100,
          maxScore: Math.round(maxScore * 100) / 100,
          correctCount,
          gradedCount,
          results: evalResults,
        }
      : null

  return { sanitizedAnswers, summaryText, evaluation }
}

/**
 * Strips correctOptionIds from formEvaluation before returning to students
 * so answer keys are never exposed in student APIs.
 */
export function sanitizeEvaluationForStudent(
  evaluation: FormEvaluationSummary | null | undefined
): FormEvaluationSummary | null {
  if (!evaluation) return null
  const cleanResults: Record<string, QuestionEvaluationResult> = {}
  for (const [qId, res] of Object.entries(evaluation.results || {})) {
    cleanResults[qId] = {
      questionId: res.questionId,
      isCorrect: res.isCorrect,
      earnedMarks: res.earnedMarks,
      maxMarks: res.maxMarks,
      selectedOptionIds: res.selectedOptionIds,
    }
  }
  return {
    totalScore: evaluation.totalScore,
    maxScore: evaluation.maxScore,
    correctCount: evaluation.correctCount,
    gradedCount: evaluation.gradedCount,
    results: cleanResults,
  }
}
