import type { SupabaseClient } from "jsr:@supabase/supabase-js@2"
import { jsonResponse, errorResponse } from "../utils/response.ts"
import { resolveStudentAndCR, type CRProfileRow } from "../utils/rollMatcher.ts"
import { refreshSubmissionCaches } from "../../_shared/targetedUpdates.ts"
import {
  sanitizeEvaluationForStudent,
  validateAndEvaluateStudentFormSubmission,
  type FormAnswerKeys,
  type PublicFormQuestion,
} from "../../_shared/formValidation.ts"

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function getTodayDateYYYYMMDD(): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date())
  } catch {
    return new Date().toISOString().slice(0, 10)
  }
}

function validateTaskAndRollInputs(
  rawTaskId: string,
  rawRollNumber: string
): { cleanTaskId: string; cleanRoll: string } | { error: Response } {
  const cleanTaskId = (rawTaskId || '').trim()
  if (!cleanTaskId || !UUID_REGEX.test(cleanTaskId)) {
    return { error: errorResponse('Valid Task ID is required.', 400) }
  }

  const cleanRoll = (rawRollNumber || '').trim()
  if (!cleanRoll) {
    return { error: errorResponse('Student roll number is required.', 400) }
  }
  if (cleanRoll.length > 64 || !/^[a-zA-Z0-9_-]+$/.test(cleanRoll)) {
    return { error: errorResponse('Invalid roll number format.', 400) }
  }
  if (/^\d+$/.test(cleanRoll) || !/^[A-Z0-9]*[A-Z]\d+$/i.test(cleanRoll)) {
    return {
      error: errorResponse(
        'Please enter your complete roll number (e.g. 25EU05R0001). Partial or digit-only roll numbers are not accepted.',
        400
      ),
    }
  }

  return { cleanTaskId, cleanRoll }
}

export async function verifyTaskAccessForStudent(
  supabaseAdmin: SupabaseClient,
  taskRow: {
    id: string
    cr_id: string | null
    subject_id: string | null
    department_id?: string | null
    class_id: string | null
    class_ids: string[] | null
  },
  matchedCr: CRProfileRow,
  resolvedClassId: string | null | undefined,
  crList: CRProfileRow[]
): Promise<boolean> {
  const departmentId = matchedCr.department_id
  const studentSectionId = matchedCr.section_id ? String(matchedCr.section_id) : null
  const studentClassId = resolvedClassId ? String(resolvedClassId) : null

  if (matchedCr.id && taskRow.cr_id === matchedCr.id) {
    return true
  }

  // Admin-created / department-scoped tasks
  if (taskRow.department_id && departmentId && taskRow.department_id === departmentId) {
    const hasClassScope =
      Boolean(taskRow.class_id) ||
      (Array.isArray(taskRow.class_ids) && taskRow.class_ids.length > 0)
    if (!hasClassScope) {
      return true
    }
    const targetIds = new Set<string>(
      [taskRow.class_id, ...(Array.isArray(taskRow.class_ids) ? taskRow.class_ids : [])]
        .filter(Boolean)
        .map(String)
    )
    if (
      (studentClassId && targetIds.has(studentClassId)) ||
      (studentSectionId && targetIds.has(studentSectionId))
    ) {
      return true
    }
  }

  if (taskRow.subject_id && departmentId) {
    const { data: subj } = await supabaseAdmin
      .from('subjects')
      .select('id, department_id')
      .eq('id', taskRow.subject_id)
      .maybeSingle()

    if (subj && subj.department_id === departmentId) {
      const hasClassScope =
        Boolean(taskRow.class_id) ||
        (Array.isArray(taskRow.class_ids) && taskRow.class_ids.length > 0)

      if (!hasClassScope) {
        return true
      }

      const targetIds = new Set<string>(
        [taskRow.class_id, ...(Array.isArray(taskRow.class_ids) ? taskRow.class_ids : [])]
          .filter(Boolean)
          .map(String)
      )
      if (
        (studentClassId && targetIds.has(studentClassId)) ||
        (studentSectionId && targetIds.has(studentSectionId))
      ) {
        return true
      }
    }
    return false
  }

  if (!taskRow.subject_id && taskRow.cr_id) {
    const targetIds = new Set<string>(
      [taskRow.class_id, ...(Array.isArray(taskRow.class_ids) ? taskRow.class_ids : [])]
        .filter(Boolean)
        .map(String)
    )
    if (
      (studentClassId && targetIds.has(studentClassId)) ||
      (studentSectionId && targetIds.has(studentSectionId))
    ) {
      return true
    }

    const taskCr = (crList || []).find((c) => c.id === taskRow.cr_id)
    if (
      taskCr &&
      ((studentSectionId && taskCr.section_id === studentSectionId) ||
        (matchedCr.class_name &&
          taskCr.class_name &&
          taskCr.class_name.trim().toLowerCase() === matchedCr.class_name.trim().toLowerCase()))
    ) {
      return true
    }
  }

  return false
}

async function verifyAuthenticatedStudentOwnership(
  supabaseAdmin: SupabaseClient,
  req: Request | undefined,
  canonicalRoll: string
): Promise<Response | null> {
  if (!req) return null
  const authHeader = req.headers.get('Authorization') || req.headers.get('authorization')
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null

  const token = authHeader.slice(7).trim()
  if (!token) return null

  try {
    const { data, error } = await supabaseAdmin.auth.getUser(token)
    if (error || !data?.user) {
      // Anon key or non-user token; student portal uses roll-number resolution
      return null
    }

    const { data: profile } = await supabaseAdmin
      .from('student_profiles')
      .select('roll_number')
      .eq('id', data.user.id)
      .maybeSingle()

    if (profile?.roll_number) {
      const profileRoll = String(profile.roll_number).trim().toUpperCase()
      if (profileRoll !== canonicalRoll.toUpperCase()) {
        return errorResponse('Unauthorized: You can only modify your own response.', 403)
      }
    }
  } catch {
    // Ignore non-user JWT parse errors
  }

  return null
}

export async function handleSubmitFormResponse(
  supabaseAdmin: SupabaseClient,
  rawTaskId: string,
  rawRollNumber: string,
  rawResponseText: string,
  rawFormAnswers?: unknown,
  req?: Request,
  shareToken?: string | null
): Promise<Response> {
  const validated = validateTaskAndRollInputs(rawTaskId, rawRollNumber)
  if ('error' in validated) return validated.error
  const { cleanTaskId, cleanRoll } = validated

  // 1. Resolve authenticated student & class/CR association from database
  const [{ data: crList, error: crErr }, { data: taskRow, error: taskErr }] = await Promise.all([
    supabaseAdmin
      .from('cr_profiles')
      .select(
        'id, name, class_name, department_id, section_id, dept_code, starting_roll_no, ending_roll_no, le_dept_code, le_starting_roll_no, le_ending_roll_no, departments(id, name)'
      ),
    supabaseAdmin
      .from('tasks')
      .select('id, cr_id, subject_id, department_id, class_id, class_ids, response_type, form_schema, form_answer_keys, share_token, share_token_revoked')
      .eq('id', cleanTaskId)
      .maybeSingle(),
  ])

  if (crErr || taskErr) {
    return errorResponse('Unable to connect to academic database. Please try again.', 500, 'database_error')
  }
  if (!taskRow) {
    return errorResponse('Task not found.', 404, 'not_found')
  }
  if (taskRow.response_type !== 'form') {
    return errorResponse('This task does not accept form submissions.', 400)
  }
  if (shareToken) {
    if (taskRow.share_token_revoked || taskRow.share_token !== shareToken.trim()) {
      return errorResponse('This form link has been revoked or is no longer valid.', 403, 'revoked')
    }
  }

  const formSchema = Array.isArray(taskRow.form_schema) ? (taskRow.form_schema as PublicFormQuestion[]) : []
  const hasStructuredForm = formSchema.length > 0

  let cleanResponse = typeof rawResponseText === 'string' ? rawResponseText.trim() : ''
  let sanitizedAnswers: Record<string, any> | null = null
  let evaluation: Record<string, any> | null = null

  if (hasStructuredForm) {
    const evalResult = validateAndEvaluateStudentFormSubmission(
      formSchema,
      (taskRow.form_answer_keys as FormAnswerKeys | null) ?? null,
      rawFormAnswers
    )
    if ('error' in evalResult) {
      return errorResponse(evalResult.error, 400)
    }
    sanitizedAnswers = evalResult.sanitizedAnswers
    cleanResponse = evalResult.summaryText
    evaluation = evalResult.evaluation
  } else {
    if (!cleanResponse) {
      return errorResponse('Please enter your response before submitting.', 400)
    }
    if (cleanResponse.length > 10000) {
      return errorResponse('Response is too long (maximum 10,000 characters).', 400)
    }
  }

  const matched = await resolveStudentAndCR(supabaseAdmin, cleanRoll, (crList || []) as CRProfileRow[])
  if (!matched) {
    return errorResponse('Student not found. Please check your roll number and try again.', 403)
  }

  const { cr: matchedCr, canonicalRoll, classId: resolvedClassId } = matched
  const effectiveClassId = resolvedClassId ? String(resolvedClassId) : ''

  // Verify authenticated student ownership if a user JWT is present
  const ownershipError = await verifyAuthenticatedStudentOwnership(supabaseAdmin, req, canonicalRoll)
  if (ownershipError) return ownershipError

  // 2. Verify student's class is authorized for this specific task assignment
  const isAuthorizedForTask = await verifyTaskAccessForStudent(
    supabaseAdmin,
    taskRow,
    matchedCr,
    resolvedClassId,
    (crList || []) as CRProfileRow[]
  )

  if (!isAuthorizedForTask) {
    return errorResponse('Unauthorized: This task is not assigned to your class.', 403)
  }

  // 3. Check if student already has a submission (resubmission vs first submission)
  const { data: existingSub } = await supabaseAdmin
    .from('task_submissions')
    .select('id, submitted, class_id')
    .eq('task_id', cleanTaskId)
    .eq('roll_number', canonicalRoll)
    .in('class_id', Array.from(new Set([effectiveClassId, ''])))
    .maybeSingle()

  const isResubmission = Boolean(existingSub?.submitted)
  const nowIso = new Date().toISOString()
  const submissionDate = getTodayDateYYYYMMDD()

  // 4. Update existing record if present (prevents duplicate class_id='' vs UUID rows), otherwise atomic upsert
  const submissionPayload = {
    task_id: cleanTaskId,
    roll_number: canonicalRoll,
    class_id: effectiveClassId || existingSub?.class_id || '',
    status: 'completed',
    submitted: true,
    submission_date: submissionDate,
    response_text: cleanResponse,
    form_answers: sanitizedAnswers,
    form_evaluation: evaluation,
    responded_at: nowIso,
    updated_at: nowIso,
  }

  const selectCols =
    'id, task_id, roll_number, class_id, status, submitted, submission_date, response_text, form_answers, form_evaluation, responded_at, created_at, updated_at'

  const { data: savedRow, error: upsertErr } = existingSub?.id
    ? await supabaseAdmin
        .from('task_submissions')
        .update(submissionPayload)
        .eq('id', existingSub.id)
        .select(selectCols)
        .single()
    : await supabaseAdmin
        .from('task_submissions')
        .upsert(submissionPayload, { onConflict: 'task_id,roll_number,class_id' })
        .select(selectCols)
        .single()

  if (upsertErr || !savedRow) {
    return errorResponse(`Failed to save form response: ${upsertErr?.message || 'Database error'}`, 500)
  }

  // 5. Targeted Upstash cache update for this task & student only
  await refreshSubmissionCaches(supabaseAdmin, cleanTaskId, canonicalRoll)

  return jsonResponse({
    success: true,
    isResubmission,
    submission: {
      id: savedRow.id,
      taskId: savedRow.task_id,
      rollNumber: savedRow.roll_number,
      classId: savedRow.class_id,
      status: savedRow.status,
      submitted: savedRow.submitted,
      submissionDate: savedRow.submission_date,
      responseText: savedRow.response_text,
      formAnswers: savedRow.form_answers,
      formEvaluation: sanitizeEvaluationForStudent(savedRow.form_evaluation),
      respondedAt: savedRow.responded_at,
      createdAt: savedRow.created_at,
      updatedAt: savedRow.updated_at,
    },
  })
}

export async function handleDeleteFormResponse(
  supabaseAdmin: SupabaseClient,
  rawTaskId: string,
  rawRollNumber: string,
  req?: Request
): Promise<Response> {
  const validated = validateTaskAndRollInputs(rawTaskId, rawRollNumber)
  if ('error' in validated) return validated.error
  const { cleanTaskId, cleanRoll } = validated

  // 1. Fetch CR profiles and target task in parallel
  const [{ data: crList, error: crErr }, { data: taskRow, error: taskErr }] = await Promise.all([
    supabaseAdmin
      .from('cr_profiles')
      .select(
        'id, name, class_name, department_id, section_id, dept_code, starting_roll_no, ending_roll_no, le_dept_code, le_starting_roll_no, le_ending_roll_no, departments(id, name)'
      ),
    supabaseAdmin
      .from('tasks')
      .select('id, cr_id, subject_id, department_id, class_id, class_ids, response_type')
      .eq('id', cleanTaskId)
      .maybeSingle(),
  ])

  if (crErr || taskErr) {
    return errorResponse('Unable to connect to academic database. Please try again.', 500, 'database_error')
  }
  if (!taskRow) {
    return errorResponse('Task not found.', 404, 'not_found')
  }
  if (taskRow.response_type !== 'form') {
    return errorResponse('Delete response is only supported for Form-based tasks.', 400)
  }

  // 2. Resolve actual student record & class/CR association from database
  const matched = await resolveStudentAndCR(supabaseAdmin, cleanRoll, (crList || []) as CRProfileRow[])
  if (!matched) {
    return errorResponse('Student not found. Please check your roll number and try again.', 403)
  }

  const { cr: matchedCr, canonicalRoll, classId: resolvedClassId } = matched
  const effectiveClassId = resolvedClassId ? String(resolvedClassId) : ''

  // Verify authenticated student ownership if a user JWT is present
  const ownershipError = await verifyAuthenticatedStudentOwnership(supabaseAdmin, req, canonicalRoll)
  if (ownershipError) return ownershipError

  // 4. Verify student's class is authorized for this specific task assignment
  const isAuthorizedForTask = await verifyTaskAccessForStudent(
    supabaseAdmin,
    taskRow,
    matchedCr,
    resolvedClassId,
    (crList || []) as CRProfileRow[]
  )
  if (!isAuthorizedForTask) {
    return errorResponse('Unauthorized: This task is not assigned to your class.', 403)
  }

  // 5. Verify existing submitted response belongs to this student
  const { data: existingSub, error: existingErr } = await supabaseAdmin
    .from('task_submissions')
    .select('id, task_id, roll_number, submitted')
    .eq('task_id', cleanTaskId)
    .eq('roll_number', canonicalRoll)
    .in('class_id', Array.from(new Set([effectiveClassId, ''])))
    .maybeSingle()

  if (existingErr) {
    return errorResponse(`Failed to verify existing response: ${existingErr.message}`, 500)
  }
  if (!existingSub || !existingSub.submitted) {
    return errorResponse('No submitted response found to delete.', 404, 'not_found')
  }

  // 6. Delete ONLY this student's submission record for this task
  const { error: deleteErr } = await supabaseAdmin
    .from('task_submissions')
    .delete()
    .eq('id', existingSub.id)
    .eq('task_id', cleanTaskId)
    .eq('roll_number', canonicalRoll)

  if (deleteErr) {
    return errorResponse(`Failed to delete form response: ${deleteErr.message}`, 500)
  }

  // 7. Targeted Upstash cache update for this task & student only
  await refreshSubmissionCaches(supabaseAdmin, cleanTaskId, canonicalRoll)

  return jsonResponse({
    success: true,
    deleted: true,
    taskId: cleanTaskId,
    rollNumber: canonicalRoll,
  })
}
