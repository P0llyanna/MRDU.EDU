import "jsr:@supabase/functions-js/edge-runtime.d.ts"
import { createClient } from "jsr:@supabase/supabase-js@2"

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-admin-token',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

const DEV_ADMIN_TOKEN = 'seer_admin_session_auth_dev_token'

export function getSectionLabel(index: number): string {
  let label = ''
  let num = index
  while (num >= 0) {
    label = String.fromCharCode((num % 26) + 65) + label
    num = Math.floor(num / 26) - 1
  }
  return label
}

Deno.serve(async (req: Request) => {
  // Handle CORS preflight
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    if (req.method !== 'POST') {
      return new Response(
        JSON.stringify({ error: 'Method not allowed. Only POST is accepted.' }),
        { status: 405, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')

    if (!supabaseUrl || !serviceRoleKey) {
      return new Response(
        JSON.stringify({ error: 'Server misconfiguration: missing Supabase environment variables.' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    })

    // Require Admin Authorization for all actions
    const adminToken = req.headers.get('x-admin-token')
    const authHeader = req.headers.get('authorization')
    let isAuthorized = false

    if (adminToken === DEV_ADMIN_TOKEN) {
      isAuthorized = true
    } else if (authHeader) {
      const token = authHeader.replace(/^Bearer\s+/i, '')
      if (token === DEV_ADMIN_TOKEN) {
        isAuthorized = true
      } else {
        const { data: { user }, error: userError } = await supabaseAdmin.auth.getUser(token)
        if (!userError && user) {
          const role = user.user_metadata?.role
          if (role === 'admin') {
            isAuthorized = true
          }
        }
      }
    }

    if (!isAuthorized) {
      return new Response(
        JSON.stringify({ error: 'Unauthorized: Admin privileges required.' }),
        { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    const body = await req.json()
    const { action = 'create', name, username, password, class_name, role = 'cr', userId, department_id, section_id } = body

    // ----------------------------------------------------
    // Action: create-department
    // ----------------------------------------------------
    if (action === 'create-department') {
      const deptName = typeof body.name === 'string' ? body.name.trim() : ''
      const sectionCount = body.section_count !== undefined ? Number(body.section_count) : 0

      if (!deptName) {
        return new Response(
          JSON.stringify({ error: 'Department name cannot be empty.' }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }

      if (!Number.isInteger(sectionCount) || sectionCount < 0) {
        return new Response(
          JSON.stringify({ error: 'Section count must be a non-negative integer.' }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }

      if (sectionCount > 50) {
        return new Response(
          JSON.stringify({ error: 'Section count cannot exceed 50.' }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }

      // Check if department name already exists
      const { data: existingDept } = await supabaseAdmin
        .from('departments')
        .select('id, name')
        .ilike('name', deptName)
        .maybeSingle()

      if (existingDept) {
        return new Response(
          JSON.stringify({ error: `Department "${deptName}" already exists.` }),
          { status: 409, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }

      // Insert department
      const { data: newDept, error: deptError } = await supabaseAdmin
        .from('departments')
        .insert({
          name: deptName,
          section_count: sectionCount,
          updated_at: new Date().toISOString(),
        })
        .select()
        .single()

      if (deptError || !newDept) {
        return new Response(
          JSON.stringify({ error: `Failed to create department: ${deptError?.message || 'Database error'}` }),
          { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }

      // Generate and insert sections if sectionCount > 0
      let insertedSections: any[] = []
      if (sectionCount > 0) {
        const sectionsToInsert = []
        for (let i = 0; i < sectionCount; i++) {
          const secLabel = getSectionLabel(i)
          sectionsToInsert.push({
            department_id: newDept.id,
            section_name: `${deptName.toUpperCase()}-${secLabel}`,
            updated_at: new Date().toISOString(),
          })
        }

        const { data: inserted, error: sectionsError } = await supabaseAdmin
          .from('department_sections')
          .insert(sectionsToInsert)
          .select()

        if (sectionsError) {
          // Rollback department
          await supabaseAdmin.from('departments').delete().eq('id', newDept.id)
          return new Response(
            JSON.stringify({ error: `Failed to create department sections: ${sectionsError.message}` }),
            { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          )
        }
        insertedSections = inserted || []
      }

      return new Response(
        JSON.stringify({
          success: true,
          department: newDept,
          sections: insertedSections,
        }),
        { status: 201, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    // ----------------------------------------------------
    // Action: update-department
    // ----------------------------------------------------
    if (action === 'update-department') {
      const deptId = body.id
      const newName = typeof body.name === 'string' ? body.name.trim() : null
      const newSectionCount = body.section_count !== undefined ? Number(body.section_count) : null

      if (!deptId) {
        return new Response(
          JSON.stringify({ error: 'Department ID is required.' }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }

      if (newSectionCount !== null && (!Number.isInteger(newSectionCount) || newSectionCount < 0)) {
        return new Response(
          JSON.stringify({ error: 'Section count must be a non-negative integer.' }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }

      const { data: dept, error: getDeptError } = await supabaseAdmin
        .from('departments')
        .select('*')
        .eq('id', deptId)
        .single()

      if (getDeptError || !dept) {
        return new Response(
          JSON.stringify({ error: 'Department not found.' }),
          { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }

      // Check unique name if changing name
      const effectiveName = newName || dept.name
      if (newName && newName !== dept.name) {
        const { data: duplicateDept } = await supabaseAdmin
          .from('departments')
          .select('id')
          .ilike('name', newName)
          .neq('id', deptId)
          .maybeSingle()

        if (duplicateDept) {
          return new Response(
            JSON.stringify({ error: `Department "${newName}" already exists.` }),
            { status: 409, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          )
        }
      }

      // Fetch current sections sorted alphabetically/by creation
      const { data: currentSections = [] } = await supabaseAdmin
        .from('department_sections')
        .select('*')
        .eq('department_id', deptId)
        .order('section_name', { ascending: true })

      const currentCount = currentSections?.length || 0

      // Case 1: Reducing sections safely
      if (newSectionCount !== null && newSectionCount < currentCount) {
        // Sections to remove are from newSectionCount to currentCount - 1
        const sectionsToRemove = (currentSections || []).slice(newSectionCount)
        const removeIds = sectionsToRemove.map((s) => s.id)

        // Check if any CR profile is currently assigned to these sections
        const { data: assignedUsers = [] } = await supabaseAdmin
          .from('cr_profiles')
          .select('id, name, username, class_name, section_id')
          .in('section_id', removeIds)

        if (assignedUsers && assignedUsers.length > 0) {
          const firstBlocked = sectionsToRemove.find((s) =>
            assignedUsers.some((u) => u.section_id === s.id)
          )
          const blockedName = firstBlocked ? firstBlocked.section_name : 'this section'
          return new Response(
            JSON.stringify({
              error: `Cannot remove ${blockedName} because a user is currently assigned to this class. Reassign the user before reducing the number of sections.`,
            }),
            { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          )
        }

        // Safe to delete unused sections
        const { error: delError } = await supabaseAdmin
          .from('department_sections')
          .delete()
          .in('id', removeIds)

        if (delError) {
          return new Response(
            JSON.stringify({ error: `Failed to remove sections: ${delError.message}` }),
            { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          )
        }
      }

      // Case 2: Increasing sections
      if (newSectionCount !== null && newSectionCount > currentCount) {
        const sectionsToInsert = []
        for (let i = currentCount; i < newSectionCount; i++) {
          const secLabel = getSectionLabel(i)
          sectionsToInsert.push({
            department_id: deptId,
            section_name: `${effectiveName}-${secLabel}`,
            updated_at: new Date().toISOString(),
          })
        }

        const { error: insError } = await supabaseAdmin
          .from('department_sections')
          .insert(sectionsToInsert)

        if (insError) {
          return new Response(
            JSON.stringify({ error: `Failed to add new sections: ${insError.message}` }),
            { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          )
        }
      }

      // If department name changed, rename existing sections (if department_sections exists)
      if (newName && newName !== dept.name) {
        try {
          const { data: remainingSections } = await supabaseAdmin
            .from('department_sections')
            .select('*')
            .eq('department_id', deptId)
            .order('section_name', { ascending: true })

          if (remainingSections) {
            for (let i = 0; i < remainingSections.length; i++) {
              const sec = remainingSections[i]
              const secLabel = getSectionLabel(i)
              const updatedSectionName = `${effectiveName}-${secLabel}`
              await supabaseAdmin
                .from('department_sections')
                .update({ section_name: updatedSectionName, updated_at: new Date().toISOString() })
                .eq('id', sec.id)

              // Also update any CR profile assigned to this section
              await supabaseAdmin
                .from('cr_profiles')
                .update({ class_name: updatedSectionName, username: updatedSectionName, updated_at: new Date().toISOString() })
                .eq('section_id', sec.id)
            }
          }
        } catch {
          // department_sections or cr_profiles may not exist
        }
      }

      // Update department
      const { data: updatedDept, error: updateError } = await supabaseAdmin
        .from('departments')
        .update({
          name: effectiveName,
          section_count: newSectionCount !== null ? newSectionCount : dept.section_count,
          updated_at: new Date().toISOString(),
        })
        .eq('id', deptId)
        .select()
        .single()

      if (updateError || !updatedDept) {
        return new Response(
          JSON.stringify({ error: `Failed to update department: ${updateError?.message || 'Database error'}` }),
          { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }

      const { data: finalSections } = await supabaseAdmin
        .from('department_sections')
        .select('*')
        .eq('department_id', deptId)
        .order('section_name', { ascending: true })

      return new Response(
        JSON.stringify({
          success: true,
          department: updatedDept,
          sections: finalSections,
        }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    // ----------------------------------------------------
    // Action: delete-department
    // ----------------------------------------------------
    if (action === 'delete-department') {
      const deptId = body.id
      if (!deptId) {
        return new Response(
          JSON.stringify({ error: 'Department ID is required.' }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }

      // Check if any users are assigned to this department
      const { data: assignedUsers = [] } = await supabaseAdmin
        .from('cr_profiles')
        .select('id')
        .eq('department_id', deptId)

      if (assignedUsers && assignedUsers.length > 0) {
        return new Response(
          JSON.stringify({
            error: 'Cannot delete department because users are currently assigned to it. Reassign or remove the users first.',
          }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }

      const { error: delError } = await supabaseAdmin
        .from('departments')
        .delete()
        .eq('id', deptId)

      if (delError) {
        return new Response(
          JSON.stringify({ error: `Failed to delete department: ${delError.message}` }),
          { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }

      return new Response(
        JSON.stringify({ success: true, message: 'Department deleted successfully.' }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    // ----------------------------------------------------
    // Action: create-subject
    // ----------------------------------------------------
    if (action === 'create-subject') {
      const deptId = body.department_id
      const subjectName = typeof body.name === 'string' ? body.name.trim() : ''
      const subjectCode = typeof body.code === 'string' && body.code.trim() ? body.code.trim() : null

      if (!deptId) {
        return new Response(
          JSON.stringify({ error: 'Department ID is required.' }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }
      if (!subjectName) {
        return new Response(
          JSON.stringify({ error: 'Subject name cannot be empty.' }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }

      // Check duplicate subject in same department
      const { data: existingSubject } = await supabaseAdmin
        .from('subjects')
        .select('id')
        .eq('department_id', deptId)
        .ilike('name', subjectName)
        .maybeSingle()

      if (existingSubject) {
        return new Response(
          JSON.stringify({ error: `Subject "${subjectName}" already exists in this department.` }),
          { status: 409, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }

      const { data: newSubject, error: subError } = await supabaseAdmin
        .from('subjects')
        .insert({
          department_id: deptId,
          name: subjectName,
          code: subjectCode,
          updated_at: new Date().toISOString(),
        })
        .select()
        .single()

      if (subError || !newSubject) {
        return new Response(
          JSON.stringify({ error: `Failed to create subject: ${subError?.message || 'Database error'}` }),
          { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }

      return new Response(
        JSON.stringify({ success: true, subject: newSubject }),
        { status: 201, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    // ----------------------------------------------------
    // Action: update-subject
    // ----------------------------------------------------
    if (action === 'update-subject') {
      const subId = body.id
      const subjectName = typeof body.name === 'string' ? body.name.trim() : ''
      const subjectCode = typeof body.code === 'string' && body.code.trim() ? body.code.trim() : null

      if (!subId) {
        return new Response(
          JSON.stringify({ error: 'Subject ID is required.' }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }
      if (!subjectName) {
        return new Response(
          JSON.stringify({ error: 'Subject name cannot be empty.' }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }

      const { data: currentSubject } = await supabaseAdmin
        .from('subjects')
        .select('*')
        .eq('id', subId)
        .single()

      if (!currentSubject) {
        return new Response(
          JSON.stringify({ error: 'Subject not found.' }),
          { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }

      // Check duplicate in same department
      const { data: duplicateSubject } = await supabaseAdmin
        .from('subjects')
        .select('id')
        .eq('department_id', currentSubject.department_id)
        .ilike('name', subjectName)
        .neq('id', subId)
        .maybeSingle()

      if (duplicateSubject) {
        return new Response(
          JSON.stringify({ error: `Subject "${subjectName}" already exists in this department.` }),
          { status: 409, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }

      const { data: updatedSubject, error: updateError } = await supabaseAdmin
        .from('subjects')
        .update({
          name: subjectName,
          code: subjectCode,
          updated_at: new Date().toISOString(),
        })
        .eq('id', subId)
        .select()
        .single()

      if (updateError || !updatedSubject) {
        return new Response(
          JSON.stringify({ error: `Failed to update subject: ${updateError?.message || 'Database error'}` }),
          { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }

      return new Response(
        JSON.stringify({ success: true, subject: updatedSubject }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    // ----------------------------------------------------
    // Action: delete-subject
    // ----------------------------------------------------
    if (action === 'delete-subject') {
      const subId = body.id
      if (!subId) {
        return new Response(
          JSON.stringify({ error: 'Subject ID is required.' }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }

      const { error: delError } = await supabaseAdmin
        .from('subjects')
        .delete()
        .eq('id', subId)

      if (delError) {
        return new Response(
          JSON.stringify({ error: `Failed to delete subject: ${delError.message}` }),
          { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }

      return new Response(
        JSON.stringify({ success: true, message: 'Subject deleted successfully.' }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    // 1. Reset Temporary Password Action
    if (action === 'reset-password') {
      if (!userId || !password) {
        return new Response(
          JSON.stringify({ error: 'User ID and new temporary password are required.' }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }
      if (typeof password !== 'string' || password.length < 6) {
        return new Response(
          JSON.stringify({ error: 'Password must be at least 6 characters long.' }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }

      const { error: resetAuthError } = await supabaseAdmin.auth.admin.updateUserById(userId, {
        password,
        email_confirm: true,
      })
      if (resetAuthError) {
        return new Response(
          JSON.stringify({ error: `Failed to reset password: ${resetAuthError.message}` }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }

      await supabaseAdmin
        .from('cr_profiles')
        .update({ must_change_password: true, updated_at: new Date().toISOString() })
        .eq('id', userId)

      return new Response(
        JSON.stringify({ success: true, message: 'Temporary password reset successfully.' }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    // 1b. Delete CR Account Action
    if (action === 'delete') {
      if (!userId) {
        return new Response(
          JSON.stringify({ error: 'User ID is required for deleting CR account.' }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }

      const { data: targetProfile } = await supabaseAdmin
        .from('cr_profiles')
        .select('id, username, role')
        .eq('id', userId)
        .maybeSingle()

      if (targetProfile && targetProfile.role === 'admin') {
        return new Response(
          JSON.stringify({ error: 'Administrator accounts cannot be deleted.' }),
          { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }

      const { error: authDeleteError } = await supabaseAdmin.auth.admin.deleteUser(userId)
      const { error: profileDeleteError } = await supabaseAdmin
        .from('cr_profiles')
        .delete()
        .eq('id', userId)

      if (authDeleteError && profileDeleteError) {
        return new Response(
          JSON.stringify({ error: `Failed to delete CR user: ${authDeleteError?.message || profileDeleteError?.message}` }),
          { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }

      return new Response(
        JSON.stringify({
          success: true,
          message: targetProfile?.username
            ? `CR account "@${targetProfile.username}" deleted successfully.`
            : 'CR account deleted successfully.',
        }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    // Helper for validating LE range
    const parseLERange = () => {
      const rawDept = typeof body.le_dept_code === 'string' ? body.le_dept_code.trim().toUpperCase() : null
      const rawStart = body.le_starting_roll_no != null ? String(body.le_starting_roll_no).trim() : ''
      const rawEnd = body.le_ending_roll_no != null ? String(body.le_ending_roll_no).trim() : ''

      if (!rawDept && !rawStart && !rawEnd) {
        return { leDeptCode: null, leStart: null, leEnd: null, error: null }
      }

      if (!rawDept) {
        return { leDeptCode: null, leStart: null, leEnd: null, error: 'Department Lateral Entry Code is required if specifying Lateral Entry students.' }
      }
      if (!rawStart || !rawEnd) {
        return { leDeptCode: null, leStart: null, leEnd: null, error: 'Both LE Starting and Final roll numbers must be provided if specifying Lateral Entry students.' }
      }

      const leStartNum = parseInt(rawStart, 10)
      const leEndNum = parseInt(rawEnd, 10)
      if (isNaN(leStartNum) || leStartNum < 0 || !/^\d+$/.test(rawStart)) {
        return { leDeptCode: null, leStart: null, leEnd: null, error: 'LE Starting roll number must be a valid non-negative number.' }
      }
      if (isNaN(leEndNum) || leEndNum < 0 || !/^\d+$/.test(rawEnd)) {
        return { leDeptCode: null, leStart: null, leEnd: null, error: 'LE Final roll number must be a valid non-negative number.' }
      }
      if (leStartNum > leEndNum) {
        return { leDeptCode: null, leStart: null, leEnd: null, error: 'LE Starting roll number cannot be greater than LE Final roll number.' }
      }
      if (leEndNum - leStartNum + 1 > 500) {
        return { leDeptCode: null, leStart: null, leEnd: null, error: 'Lateral Entry student count cannot exceed 500 students.' }
      }
      return { leDeptCode: rawDept, leStart: rawStart, leEnd: rawEnd, error: null }
    }

    // 2. Admin Update CR Action
    if (action === 'update') {
      if (!userId) {
        return new Response(
          JSON.stringify({ error: 'User ID is required for updating CR profile.' }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }
      if (!name || typeof name !== 'string' || !name.trim()) {
        return new Response(
          JSON.stringify({ error: 'Full name is required.' }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }
      if (!username || typeof username !== 'string' || !username.trim()) {
        return new Response(
          JSON.stringify({ error: 'Username is required.' }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }
      const cleanUsername = username.trim().toLowerCase()
      if (!/^[a-z0-9_.-]{2,50}$/.test(cleanUsername)) {
        return new Response(
          JSON.stringify({
            error: 'Username must be 2-50 characters long and contain only letters, numbers, hyphens, periods, or underscores.',
          }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }

      const cleanDeptCode = typeof body.dept_code === 'string' && body.dept_code.trim()
        ? body.dept_code.trim().toUpperCase()
        : null
      const startStr = body.starting_roll_no != null ? String(body.starting_roll_no).trim() : ''
      const endStr = body.ending_roll_no != null ? String(body.ending_roll_no).trim() : ''

      if (!cleanDeptCode) {
        return new Response(
          JSON.stringify({ error: 'Department code cannot be empty.' }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }

      const start = parseInt(startStr, 10)
      const end = parseInt(endStr, 10)
      if (isNaN(start) || start < 0 || !/^\d+$/.test(startStr)) {
        return new Response(
          JSON.stringify({ error: 'Starting roll number must be a valid non-negative number.' }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }
      if (isNaN(end) || end < 0 || !/^\d+$/.test(endStr)) {
        return new Response(
          JSON.stringify({ error: 'Final roll number must be a valid non-negative number.' }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }
      if (start > end) {
        return new Response(
          JSON.stringify({ error: 'Starting roll number cannot be greater than final roll number.' }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }
      if (end - start + 1 > 1000) {
        return new Response(
          JSON.stringify({ error: 'Class strength cannot exceed 1000 students.' }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }

      const { leDeptCode, leStart, leEnd, error: leError } = parseLERange()
      if (leError) {
        return new Response(
          JSON.stringify({ error: leError }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }

      // Check section assignment uniqueness if section_id is provided
      if (section_id) {
        const { data: sectionUser } = await supabaseAdmin
          .from('cr_profiles')
          .select('id, username')
          .eq('section_id', section_id)
          .neq('id', userId)
          .maybeSingle()

        if (sectionUser) {
          return new Response(
            JSON.stringify({ error: 'This class already has a user assigned.' }),
            { status: 409, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          )
        }
      }

      // Check username uniqueness
      const { data: existingUser } = await supabaseAdmin
        .from('cr_profiles')
        .select('id')
        .ilike('username', cleanUsername)
        .neq('id', userId)
        .maybeSingle()

      if (existingUser) {
        return new Response(
          JSON.stringify({ error: 'This class already has a user assigned.' }),
          { status: 409, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }

      // Fetch current profile to detect roll configuration changes
      const { data: currentProfile } = await supabaseAdmin
        .from('cr_profiles')
        .select('*')
        .eq('id', userId)
        .single()

      const cleanName = name.trim()
      const cleanClassName = typeof class_name === 'string' && class_name.trim() ? class_name.trim() : null
      const displayUsername = username.trim()
      const internalEmail = `${cleanUsername}@seer.app`

      const { error: authUpdateError } = await supabaseAdmin.auth.admin.updateUserById(userId, {
        email: internalEmail,
        email_confirm: true,
        user_metadata: {
          name: cleanName,
          username: displayUsername,
          class_name: cleanClassName,
          department_id: department_id || null,
          section_id: section_id || null,
        },
      })

      if (authUpdateError) {
        return new Response(
          JSON.stringify({ error: `Failed to update auth credentials: ${authUpdateError.message}` }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }

      // Critical Requirement 8: If roll number configuration changed, reset all submissions for this CR's tasks
      const rollConfigChanged =
        body.resetSubmissions === true ||
        (currentProfile && (
          (currentProfile.dept_code ?? '') !== (cleanDeptCode ?? '') ||
          String(currentProfile.starting_roll_no ?? '') !== startStr ||
          String(currentProfile.ending_roll_no ?? '') !== endStr ||
          (currentProfile.le_dept_code ?? '') !== (leDeptCode ?? '') ||
          String(currentProfile.le_starting_roll_no ?? '') !== String(leStart ?? '') ||
          String(currentProfile.le_ending_roll_no ?? '') !== String(leEnd ?? '')
        ))

      if (rollConfigChanged) {
        const { data: crTasks } = await supabaseAdmin
          .from('tasks')
          .select('id')
          .eq('cr_id', userId)

        if (crTasks && crTasks.length > 0) {
          const taskIds = crTasks.map((t) => t.id)
          await supabaseAdmin
            .from('task_submissions')
            .delete()
            .in('task_id', taskIds)
        }
      }

      const { data: updatedProfile, error: updateError } = await supabaseAdmin
        .from('cr_profiles')
        .update({
          name: cleanName,
          username: displayUsername,
          class_name: cleanClassName,
          department_id: department_id || null,
          section_id: section_id || null,
          dept_code: cleanDeptCode,
          starting_roll_no: startStr,
          ending_roll_no: endStr,
          le_dept_code: leDeptCode,
          le_starting_roll_no: leStart,
          le_ending_roll_no: leEnd,
          updated_at: new Date().toISOString(),
        })
        .eq('id', userId)
        .select('*')
        .single()

      if (updateError || !updatedProfile) {
        return new Response(
          JSON.stringify({ error: `Failed to update profile: ${updateError?.message || 'Database error'}` }),
          { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }

      return new Response(
        JSON.stringify({ success: true, user: updatedProfile, submissionsReset: rollConfigChanged }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    // 3. Default action: Create CR Account
    if (!name || typeof name !== 'string' || !name.trim()) {
      return new Response(
        JSON.stringify({ error: 'Full name is required.' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    if (!username || typeof username !== 'string' || !username.trim()) {
      return new Response(
        JSON.stringify({ error: 'Class / Username is required.' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    const cleanUsername = username.trim().toLowerCase()
    if (!/^[a-z0-9_.-]{2,50}$/.test(cleanUsername)) {
      return new Response(
        JSON.stringify({
          error: 'Username must be 2-50 characters long and contain only letters, numbers, hyphens, periods, or underscores.',
        }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    if (!password || typeof password !== 'string' || password.length < 6) {
      return new Response(
        JSON.stringify({ error: 'Initial temporary password must be at least 6 characters long.' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    const cleanDeptCode = typeof body.dept_code === 'string' && body.dept_code.trim()
      ? body.dept_code.trim().toUpperCase()
      : null
    const startStr = body.starting_roll_no != null ? String(body.starting_roll_no).trim() : ''
    const endStr = body.ending_roll_no != null ? String(body.ending_roll_no).trim() : ''

    if (!cleanDeptCode) {
      return new Response(
        JSON.stringify({ error: 'Department code cannot be empty.' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    const start = parseInt(startStr, 10)
    const end = parseInt(endStr, 10)
    if (isNaN(start) || start < 0 || !/^\d+$/.test(startStr)) {
      return new Response(
        JSON.stringify({ error: 'Starting roll number must be a valid non-negative number.' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }
    if (isNaN(end) || end < 0 || !/^\d+$/.test(endStr)) {
      return new Response(
        JSON.stringify({ error: 'Final roll number must be a valid non-negative number.' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }
    if (start > end) {
      return new Response(
        JSON.stringify({ error: 'Starting roll number cannot be greater than final roll number.' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }
    if (end - start + 1 > 1000) {
      return new Response(
        JSON.stringify({ error: 'Class strength cannot exceed 1000 students.' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    const { leDeptCode, leStart, leEnd, error: leError } = parseLERange()
    if (leError) {
      return new Response(
        JSON.stringify({ error: leError }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    // Check if section is already assigned
    if (section_id) {
      const { data: sectionTaken } = await supabaseAdmin
        .from('cr_profiles')
        .select('id, username')
        .eq('section_id', section_id)
        .maybeSingle()

      if (sectionTaken) {
        return new Response(
          JSON.stringify({ error: 'This class already has a user assigned.' }),
          { status: 409, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }
    }

    // Check if username already taken
    const { data: existingProfile } = await supabaseAdmin
      .from('cr_profiles')
      .select('id')
      .ilike('username', cleanUsername)
      .maybeSingle()

    if (existingProfile) {
      return new Response(
        JSON.stringify({ error: 'This class already has a user assigned.' }),
        { status: 409, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    const cleanName = name.trim()
    const cleanClassName = typeof class_name === 'string' && class_name.trim() ? class_name.trim() : username.trim()
    const displayUsername = username.trim()
    const assignedRole = role === 'admin' ? 'admin' : 'cr'
    const internalEmail = `${cleanUsername}@seer.app`

    const { data: authData, error: authError } = await supabaseAdmin.auth.admin.createUser({
      email: internalEmail,
      password,
      email_confirm: true,
      user_metadata: {
        name: cleanName,
        username: displayUsername,
        role: assignedRole,
        class_name: cleanClassName,
        department_id: department_id || null,
        section_id: section_id || null,
      },
    })

    if (authError || !authData.user) {
      return new Response(
        JSON.stringify({ error: authError?.message || 'Failed to create auth user.' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    const newUserId = authData.user.id

    const { data: profileData, error: profileError } = await supabaseAdmin
      .from('cr_profiles')
      .insert({
        id: newUserId,
        name: cleanName,
        username: displayUsername,
        role: assignedRole,
        class_name: cleanClassName,
        department_id: department_id || null,
        section_id: section_id || null,
        dept_code: cleanDeptCode,
        starting_roll_no: startStr,
        ending_roll_no: endStr,
        le_dept_code: leDeptCode,
        le_starting_roll_no: leStart,
        le_ending_roll_no: leEnd,
        must_change_password: true,
      })
      .select('*')
      .single()

    if (profileError || !profileData) {
      await supabaseAdmin.auth.admin.deleteUser(newUserId)
      return new Response(
        JSON.stringify({ error: `Failed to create profile: ${profileError?.message || 'Unknown database error'}` }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    return new Response(
      JSON.stringify({
        success: true,
        user: profileData,
      }),
      { status: 201, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Internal server error'
    return new Response(
      JSON.stringify({ error: message }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  }
})
