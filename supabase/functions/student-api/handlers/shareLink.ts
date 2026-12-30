import type { SupabaseClient } from "jsr:@supabase/supabase-js@2"
import { jsonResponse, errorResponse } from "../utils/response.ts"
import { resolveStudentAndCR, type CRProfileRow } from "../utils/rollMatcher.ts"
import { verifyTaskAccessForStudent } from "./formSubmission.ts"
import { handleGetTaskDetails } from "./taskDetails.ts"

const SHARE_TOKEN_REGEX = /^[A-Za-z0-9_-]{8,128}$/

export async function handleResolveShareToken(
  supabaseAdmin: SupabaseClient,
  rawShareToken: string,
  rawRollNumber?: string | null
): Promise<Response> {
  const cleanToken = (rawShareToken || '').trim()
  if (!cleanToken || !SHARE_TOKEN_REGEX.test(cleanToken)) {
    return errorResponse('Form link is invalid or no longer exists.', 404, 'not_found')
  }

  const { data: taskRow, error: taskErr } = await supabaseAdmin
    .from('tasks')
    .select('id, cr_id, subject_id, department_id, class_id, class_ids, response_type, share_token, share_token_revoked')
    .eq('share_token', cleanToken)
    .maybeSingle()

  if (taskErr) {
    return errorResponse('Unable to connect to academic database. Please try again.', 500, 'database_error')
  }
  if (!taskRow || taskRow.response_type !== 'form') {
    return errorResponse('Form link is invalid or no longer exists.', 404, 'not_found')
  }
  if (taskRow.share_token_revoked) {
    return errorResponse('This form link has been revoked by an administrator.', 403, 'revoked')
  }

  const cleanRoll = rawRollNumber ? rawRollNumber.trim() : ''
  if (!cleanRoll) {
    // Unauthenticated pre-check: confirm token is valid without exposing any form contents
    return jsonResponse({
      success: true,
      valid: true,
      revoked: false,
      requiresAuth: true,
    })
  }

  if (cleanRoll.length > 64 || !/^[a-zA-Z0-9_-]+$/.test(cleanRoll)) {
    return errorResponse('Invalid roll number format.', 400)
  }

  const { data: crList, error: crErr } = await supabaseAdmin
    .from('cr_profiles')
    .select(
      'id, name, class_name, department_id, section_id, dept_code, starting_roll_no, ending_roll_no, le_dept_code, le_starting_roll_no, le_ending_roll_no, departments(id, name)'
    )

  if (crErr) {
    return errorResponse('Unable to connect to academic database. Please try again.', 500, 'database_error')
  }

  const resolved = await resolveStudentAndCR(supabaseAdmin, cleanRoll, (crList || []) as CRProfileRow[])
  if (!resolved || !resolved.cr) {
    return errorResponse('Student not found. Please sign in with a valid roll number.', 404, 'not_found')
  }

  const { cr: matchedCr, canonicalRoll, classId: resolvedClassId } = resolved

  const hasAccess = await verifyTaskAccessForStudent(
    supabaseAdmin,
    taskRow,
    matchedCr,
    resolvedClassId,
    (crList || []) as CRProfileRow[]
  )

  if (!hasAccess) {
    return errorResponse(
      'You are not authorised to access this form. Please contact your CR or administrator.',
      403,
      'unauthorized'
    )
  }

  return await handleGetTaskDetails(supabaseAdmin, taskRow.id, canonicalRoll)
}
