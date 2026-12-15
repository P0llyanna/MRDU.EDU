import "jsr:@supabase/functions-js/edge-runtime.d.ts"
import { createClient } from "jsr:@supabase/supabase-js@2"
import { verifyRedisConnection } from "../_shared/redis.ts"
import { cacheGet, cacheKeys, getCacheFailures, invalidateCache } from "../_shared/cache.ts"
import { prewarmStudentCaches } from "../_shared/prewarm.ts"

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
}

function jsonResponse(data: any, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

function errorResponse(message: string, status = 400): Response {
  return jsonResponse({ error: message, success: false }, status)
}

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
  // 1. Handle CORS preflight
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')

    if (!supabaseUrl || !serviceRoleKey) {
      return errorResponse('Server misconfiguration: missing Supabase environment variables.', 500)
    }

    const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    })

    // 2. Strict Admin Authorization Check
    const authHeader = req.headers.get('authorization')
    if (!authHeader) {
      return errorResponse('Missing Authorization header.', 401)
    }

    const token = authHeader.replace(/^Bearer\s+/i, '')
    let isAdmin = false

    if (token === serviceRoleKey) {
      isAdmin = true
    } else {
      const { data: { user: callerUser }, error: userError } = await supabaseAdmin.auth.getUser(token)

      if (userError || !callerUser) {
        return errorResponse('Invalid or expired authentication session.', 401)
      }

      // Role verification: must be admin
      if (callerUser.app_metadata?.role === 'admin') {
        isAdmin = true
      } else {
        const { data: adminProfile } = await supabaseAdmin
          .from('cr_profiles')
          .select('role')
          .eq('id', callerUser.id)
          .maybeSingle()
        if (adminProfile?.role === 'admin') {
          isAdmin = true
        }
      }
    }

    if (!isAdmin) {
      return errorResponse('Unauthorized: Administrator privileges required.', 403)
    }

    // 3. Parse Request URL & Body
    const url = new URL(req.url)
    const pathParts = url.pathname.replace(/^\/admin-api\/?/, '').replace(/^\/functions\/v1\/admin-api\/?/, '').split('/').filter(Boolean)
    const resource = pathParts[0] || ''
    const subId = pathParts[1] || ''
    const subAction = pathParts[2] || ''

    let body: any = {}
    if (req.method === 'POST' || req.method === 'PUT' || req.method === 'PATCH' || req.method === 'DELETE') {
      try {
        const text = await req.text()
        if (text) body = JSON.parse(text)
      } catch {
        // Body was empty or non-JSON
      }
    }

    const action = body.action || url.searchParams.get('action') || ''

    // =========================================================================
    // DOMAIN 1: CR USERS
    // =========================================================================

    // 1.1 List CR Users
    if ((req.method === 'GET' && (resource === 'cr-users' || action === 'get-cr-profiles')) || action === 'get-cr-profiles') {
      const [{ data, error }, { data: deptClasses = [] }] = await Promise.all([
        supabaseAdmin
          .from('cr_profiles')
          .select('*, departments(name)')
          .or('role.is.null,role.neq.admin')
          .order('created_at', { ascending: false }),
        supabaseAdmin
          .from('department_classes')
          .select('id, department_id, name, student_count, assigned_roll_numbers'),
      ])

      if (error) {
        return errorResponse(`Failed to load CR users: ${error.message}`, 500)
      }

      const profiles = (data || []).map((row: any) => {
        const matchedClass = (deptClasses || []).find(
          (dc: any) =>
            dc.department_id === row.department_id &&
            row.class_name &&
            String(dc.name).trim().toLowerCase() === String(row.class_name).trim().toLowerCase()
        )
        const allocatedCount = matchedClass
          ? (typeof matchedClass.student_count === 'number'
              ? matchedClass.student_count
              : Array.isArray(matchedClass.assigned_roll_numbers)
                ? matchedClass.assigned_roll_numbers.length
                : 0)
          : null

        return {
          id: row.id,
          name: row.name,
          username: row.username,
          role: row.role,
          class_name: row.class_name,
          class_id: matchedClass?.id || null,
          allocated_student_count: allocatedCount,
          department_id: row.department_id,
          section_id: row.section_id,
          department_name: row.departments?.name || null,
          dept_code: row.dept_code || null,
          starting_roll_no: row.starting_roll_no,
          ending_roll_no: row.ending_roll_no,
          le_dept_code: row.le_dept_code || null,
          le_starting_roll_no: row.le_starting_roll_no,
          le_ending_roll_no: row.le_ending_roll_no,
          must_change_password: row.must_change_password,
          created_at: row.created_at,
          updated_at: row.updated_at,
        }
      })

      return jsonResponse({ success: true, data: profiles })
    }

    // 1.2 Create CR User
    if ((req.method === 'POST' && (resource === 'cr-users' || action === 'create-cr-user')) && !subId) {
      const { name, username, password, class_name, class_id, department_id, section_id, dept_code, starting_roll_no, ending_roll_no, le_dept_code, le_starting_roll_no, le_ending_roll_no } = body

      if (!name || typeof name !== 'string' || !name.trim()) {
        return errorResponse('Full name is required.')
      }
      if (!password || typeof password !== 'string' || password.length < 6) {
        return errorResponse('Temporary password must be at least 6 characters.')
      }

      let resolvedDepartmentId: string | null = department_id || null
      let resolvedClassName: string = typeof class_name === 'string' ? class_name.trim() : ''
      let resolvedSectionId: string | null = null

      if (class_id) {
        const { data: classRow, error: classErr } = await supabaseAdmin
          .from('department_classes')
          .select('id, department_id, name')
          .eq('id', class_id)
          .maybeSingle()

        if (classErr || !classRow) {
          return errorResponse('Selected class does not exist in Department & Classes.', 404)
        }
        if (resolvedDepartmentId && classRow.department_id !== resolvedDepartmentId) {
          return errorResponse('Selected class does not belong to the selected department.', 400)
        }
        resolvedDepartmentId = classRow.department_id
        resolvedClassName = classRow.name
      } else if (resolvedDepartmentId && resolvedClassName) {
        const { data: classRow } = await supabaseAdmin
          .from('department_classes')
          .select('id, department_id, name')
          .eq('department_id', resolvedDepartmentId)
          .ilike('name', resolvedClassName)
          .maybeSingle()

        if (classRow) {
          resolvedClassName = classRow.name
        }
      }

      const rawUsername = (typeof username === 'string' && username.trim()) ? username.trim() : resolvedClassName
      if (!rawUsername) {
        return errorResponse('Class / Username is required.')
      }
      if (!resolvedClassName) {
        resolvedClassName = rawUsername
      }

      // Resolve optional department_sections FK safely (never insert department_classes.id into section_id)
      if (resolvedDepartmentId && resolvedClassName) {
        const { data: matchingSec } = await supabaseAdmin
          .from('department_sections')
          .select('id')
          .eq('department_id', resolvedDepartmentId)
          .ilike('section_name', resolvedClassName)
          .maybeSingle()
        if (matchingSec?.id) {
          resolvedSectionId = matchingSec.id
        }
      }
      if (!resolvedSectionId && section_id) {
        const { data: explicitSec } = await supabaseAdmin
          .from('department_sections')
          .select('id')
          .eq('id', section_id)
          .maybeSingle()
        if (explicitSec?.id) {
          resolvedSectionId = explicitSec.id
        }
      }

      const cleanUsername = rawUsername.toLowerCase()
      const internalEmail = `${cleanUsername}@seer.app`

      // Check username collision or existing CR for this class in cr_profiles
      const { data: existingCR } = await supabaseAdmin
        .from('cr_profiles')
        .select('id')
        .ilike('username', cleanUsername)
        .maybeSingle()

      if (existingCR) {
        return errorResponse('A CR user with this class/username already exists.', 409)
      }

      if (resolvedDepartmentId && resolvedClassName) {
        const { data: classTaken } = await supabaseAdmin
          .from('cr_profiles')
          .select('id')
          .eq('department_id', resolvedDepartmentId)
          .ilike('class_name', resolvedClassName)
          .maybeSingle()

        if (classTaken) {
          return errorResponse('This class already has a CR assigned.', 409)
        }
      }

      // Create Supabase Auth user
      const { data: authData, error: authError } = await supabaseAdmin.auth.admin.createUser({
        email: internalEmail,
        password,
        email_confirm: true,
        user_metadata: {
          name: name.trim(),
          username: rawUsername,
          role: 'cr',
          class_name: resolvedClassName,
          department_id: resolvedDepartmentId,
          section_id: resolvedSectionId,
        },
        app_metadata: {
          role: 'cr',
          must_change_password: true,
        },
      })

      if (authError || !authData.user) {
        return errorResponse(`Failed to create Auth account: ${authError?.message || 'Unknown error'}`, 400)
      }

      const newUserId = authData.user.id

      // Insert profile in cr_profiles
      const { data: newProfile, error: profileError } = await supabaseAdmin
        .from('cr_profiles')
        .insert({
          id: newUserId,
          name: name.trim(),
          username: rawUsername,
          role: 'cr',
          class_name: resolvedClassName,
          department_id: resolvedDepartmentId,
          section_id: resolvedSectionId,
          dept_code: dept_code ? String(dept_code).trim().toUpperCase() : null,
          starting_roll_no: starting_roll_no != null && String(starting_roll_no).trim() !== '' ? String(starting_roll_no).trim() : null,
          ending_roll_no: ending_roll_no != null && String(ending_roll_no).trim() !== '' ? String(ending_roll_no).trim() : null,
          le_dept_code: le_dept_code ? String(le_dept_code).trim().toUpperCase() : null,
          le_starting_roll_no: le_starting_roll_no != null && String(le_starting_roll_no).trim() !== '' ? String(le_starting_roll_no).trim() : null,
          le_ending_roll_no: le_ending_roll_no != null && String(le_ending_roll_no).trim() !== '' ? String(le_ending_roll_no).trim() : null,
          must_change_password: true,
        })
        .select()
        .single()

      if (profileError || !newProfile) {
        await supabaseAdmin.auth.admin.deleteUser(newUserId)
        return errorResponse(`Failed to create CR profile: ${profileError?.message || 'Database error'}`, 500)
      }

      await invalidateCache({
        epochs: [
          resolvedDepartmentId
            ? cacheKeys.deptEpoch(resolvedDepartmentId)
            : cacheKeys.globalEpoch(),
        ],
      })

      return jsonResponse({ success: true, user: newProfile }, 201)
    }

    // 1.3 Update CR User
    if ((req.method === 'PUT' && resource === 'cr-users') || action === 'update-cr-user') {
      const targetId = subId || body.userId
      if (!targetId) return errorResponse('CR User ID is required.')

      const { name, username, class_name, class_id, department_id, section_id, dept_code, starting_roll_no, ending_roll_no, le_dept_code, le_starting_roll_no, le_ending_roll_no, resetSubmissions } = body

      let resolvedDepartmentId = department_id
      let resolvedClassName = class_name
      let resolvedSectionId = section_id

      if (class_id) {
        const { data: classRow, error: classErr } = await supabaseAdmin
          .from('department_classes')
          .select('id, department_id, name')
          .eq('id', class_id)
          .maybeSingle()

        if (classErr || !classRow) {
          return errorResponse('Selected class does not exist in Department & Classes.', 404)
        }
        if (resolvedDepartmentId && classRow.department_id !== resolvedDepartmentId) {
          return errorResponse('Selected class does not belong to the selected department.', 400)
        }
        resolvedDepartmentId = classRow.department_id
        resolvedClassName = classRow.name

        const { data: matchingSec } = await supabaseAdmin
          .from('department_sections')
          .select('id')
          .eq('department_id', resolvedDepartmentId)
          .ilike('section_name', resolvedClassName)
          .maybeSingle()
        resolvedSectionId = matchingSec?.id || null
      } else if (resolvedSectionId) {
        const { data: explicitSec } = await supabaseAdmin
          .from('department_sections')
          .select('id')
          .eq('id', resolvedSectionId)
          .maybeSingle()
        if (!explicitSec) {
          resolvedSectionId = null
        }
      }

      const finalUsername = username ? username.trim() : (resolvedClassName ? String(resolvedClassName).trim() : undefined)
      const cleanUsername = finalUsername ? finalUsername.toLowerCase() : undefined

      if (cleanUsername) {
        const { data: existingCR } = await supabaseAdmin
          .from('cr_profiles')
          .select('id')
          .ilike('username', cleanUsername)
          .neq('id', targetId)
          .maybeSingle()

        if (existingCR) {
          return errorResponse('Another CR user with this class/username already exists.', 409)
        }
      }

      // Update Auth credentials if username changed
      if (cleanUsername && finalUsername) {
        await supabaseAdmin.auth.admin.updateUserById(targetId, {
          email: `${cleanUsername}@seer.app`,
          user_metadata: {
            name: name?.trim(),
            username: finalUsername,
            class_name: resolvedClassName || finalUsername,
            department_id: resolvedDepartmentId || null,
            section_id: resolvedSectionId || null,
          },
        })
      }

      // If resetSubmissions requested, delete submissions for this CR's tasks
      if (resetSubmissions) {
        const { data: crTasks } = await supabaseAdmin.from('tasks').select('id').eq('cr_id', targetId)
        if (crTasks && crTasks.length > 0) {
          const taskIds = crTasks.map((t) => t.id)
          await supabaseAdmin.from('task_submissions').delete().in('task_id', taskIds)
        }
      }

      const updatePayload: any = { updated_at: new Date().toISOString() }
      if (name) updatePayload.name = name.trim()
      if (finalUsername) updatePayload.username = finalUsername
      if (resolvedClassName !== undefined) updatePayload.class_name = resolvedClassName
      if (resolvedDepartmentId !== undefined) updatePayload.department_id = resolvedDepartmentId
      if (resolvedSectionId !== undefined) updatePayload.section_id = resolvedSectionId
      if (dept_code !== undefined) updatePayload.dept_code = dept_code ? String(dept_code).trim().toUpperCase() : null
      if (starting_roll_no !== undefined) updatePayload.starting_roll_no = starting_roll_no != null && String(starting_roll_no).trim() !== '' ? String(starting_roll_no).trim() : null
      if (ending_roll_no !== undefined) updatePayload.ending_roll_no = ending_roll_no != null && String(ending_roll_no).trim() !== '' ? String(ending_roll_no).trim() : null
      if (le_dept_code !== undefined) updatePayload.le_dept_code = le_dept_code ? String(le_dept_code).trim().toUpperCase() : null
      if (le_starting_roll_no !== undefined) updatePayload.le_starting_roll_no = le_starting_roll_no != null && String(le_starting_roll_no).trim() !== '' ? String(le_starting_roll_no).trim() : null
      if (le_ending_roll_no !== undefined) updatePayload.le_ending_roll_no = le_ending_roll_no != null && String(le_ending_roll_no).trim() !== '' ? String(le_ending_roll_no).trim() : null

      const { data: updatedProfile, error: updateError } = await supabaseAdmin
        .from('cr_profiles')
        .update(updatePayload)
        .eq('id', targetId)
        .select()
        .single()

      if (updateError) {
        return errorResponse(`Failed to update CR profile: ${updateError.message}`, 500)
      }

      await invalidateCache({
        epochs: [
          updatedProfile?.department_id
            ? cacheKeys.deptEpoch(updatedProfile.department_id)
            : cacheKeys.globalEpoch(),
        ],
      })

      return jsonResponse({ success: true, user: updatedProfile })
    }

    // 1.4 Reset CR Password
    if ((req.method === 'POST' && (subAction === 'reset-password' || action === 'reset-cr-password'))) {
      const targetId = subId || body.userId
      const newPassword = body.password || body.newTempPassword
      if (!targetId || !newPassword || newPassword.length < 6) {
        return errorResponse('User ID and valid temporary password (>= 6 chars) are required.')
      }

      const { error: authError } = await supabaseAdmin.auth.admin.updateUserById(targetId, {
        password: newPassword,
        email_confirm: true,
      })
      if (authError) {
        return errorResponse(`Failed to update password in Auth: ${authError.message}`, 400)
      }

      await supabaseAdmin
        .from('cr_profiles')
        .update({ must_change_password: true, updated_at: new Date().toISOString() })
        .eq('id', targetId)

      return jsonResponse({ success: true, message: 'CR password reset successfully.' })
    }

    // 1.5 Delete CR User
    if ((req.method === 'DELETE' && resource === 'cr-users') || action === 'delete-cr-user') {
      const targetId = subId || body.userId
      if (!targetId) return errorResponse('CR User ID is required.')

      // Guard against deleting admin account
      const { data: checkProfile } = await supabaseAdmin.from('cr_profiles').select('role').eq('id', targetId).maybeSingle()
      if (checkProfile?.role === 'admin') {
        return errorResponse('Administrator accounts cannot be deleted.', 403)
      }

      await supabaseAdmin.auth.admin.deleteUser(targetId)
      await supabaseAdmin.from('cr_profiles').delete().eq('id', targetId)

      await invalidateCache({ epochs: [cacheKeys.globalEpoch()] })

      return jsonResponse({ success: true, message: 'CR user deleted successfully.' })
    }

    // 1.6 Reset Class Roll Submissions
    if (subAction === 'reset-submissions' || action === 'reset-cr-submissions') {
      const targetId = subId || body.crId || body.userId
      if (!targetId) return errorResponse('CR User ID is required.')

      const { data: crTasks } = await supabaseAdmin.from('tasks').select('id').eq('cr_id', targetId)
      if (crTasks && crTasks.length > 0) {
        const taskIds = crTasks.map((t) => t.id)
        await supabaseAdmin.from('task_submissions').delete().in('task_id', taskIds)
        await invalidateCache({
          keys: taskIds.map((id) => cacheKeys.taskSubmissions(id)),
          epochs: [
            ...taskIds.map((id) => cacheKeys.taskEpoch(id)),
            cacheKeys.globalEpoch(),
          ],
        })
      }

      return jsonResponse({ success: true, message: 'Submissions reset successfully.' })
    }

    // =========================================================================
    // DOMAIN 2: DEPARTMENTS & SECTIONS
    // =========================================================================

    // 2.1 Get Departments
    if ((req.method === 'GET' && resource === 'departments') || action === 'get-departments') {
      const { data, error } = await supabaseAdmin.from('departments').select('*').order('name', { ascending: true })
      if (error) return errorResponse(error.message, 500)
      return jsonResponse({ success: true, data: data || [] })
    }

    // 2.2 Get Sections
    if ((req.method === 'GET' && resource === 'sections') || action === 'get-sections') {
      const deptId = url.searchParams.get('departmentId') || body.departmentId
      let query = supabaseAdmin.from('department_sections').select('*').order('section_name', { ascending: true })
      if (deptId) query = query.eq('department_id', deptId)
      const { data, error } = await query
      if (error) return errorResponse(error.message, 500)
      return jsonResponse({ success: true, data: data || [] })
    }

    // 2.3 Create Department
    if ((req.method === 'POST' && resource === 'departments') || action === 'create-department') {
      const deptName = typeof body.name === 'string' ? body.name.trim() : ''
      const deptCode = body.code ? String(body.code).trim().toUpperCase() : null
      const sectionCount = body.section_count !== undefined ? Number(body.section_count) : 0

      if (!deptName) return errorResponse('Department name cannot be empty.')

      // Check duplicate
      const { data: existingDept } = await supabaseAdmin.from('departments').select('id').ilike('name', deptName).maybeSingle()
      if (existingDept) return errorResponse(`Department "${deptName}" already exists.`, 409)

      const { data: newDept, error: deptError } = await supabaseAdmin
        .from('departments')
        .insert({
          name: deptName,
          code: deptCode,
          section_count: sectionCount,
          updated_at: new Date().toISOString(),
        })
        .select()
        .single()

      if (deptError || !newDept) {
        return errorResponse(`Failed to create department: ${deptError?.message || 'Database error'}`, 500)
      }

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
        const { data: sections } = await supabaseAdmin.from('department_sections').insert(sectionsToInsert).select()
        insertedSections = sections || []
      }

      return jsonResponse({ success: true, department: newDept, sections: insertedSections }, 201)
    }

    // 2.4 Update Department
    if ((req.method === 'PUT' && resource === 'departments') || action === 'update-department') {
      const deptId = subId || body.id
      if (!deptId) return errorResponse('Department ID is required.')

      const cleanName = body.name ? body.name.trim() : undefined
      const cleanCode = body.code !== undefined ? (body.code ? String(body.code).trim().toUpperCase() : null) : undefined
      const newSectionCount = body.section_count !== undefined ? Number(body.section_count) : undefined

      const updateData: any = { updated_at: new Date().toISOString() }
      if (cleanName) updateData.name = cleanName
      if (cleanCode !== undefined) updateData.code = cleanCode
      if (newSectionCount !== undefined) updateData.section_count = newSectionCount

      const { data: updatedDept, error: updateError } = await supabaseAdmin
        .from('departments')
        .update(updateData)
        .eq('id', deptId)
        .select()
        .single()

      if (updateError || !updatedDept) {
        return errorResponse(`Failed to update department: ${updateError?.message || 'Database error'}`, 500)
      }

      // Fetch current sections
      const { data: sections = [] } = await supabaseAdmin
        .from('department_sections')
        .select('*')
        .eq('department_id', deptId)
        .order('section_name', { ascending: true })

      return jsonResponse({ success: true, department: updatedDept, sections: sections || [] })
    }

    // 2.5 Delete Department
    if ((req.method === 'DELETE' && resource === 'departments') || action === 'delete-department') {
      const deptId = subId || body.id
      if (!deptId) return errorResponse('Department ID is required.')

      // Check assigned CR users
      const { data: assignedUsers = [] } = await supabaseAdmin.from('cr_profiles').select('id').eq('department_id', deptId)
      if (assignedUsers && assignedUsers.length > 0) {
        return errorResponse('Cannot delete department because CR users are currently assigned to it.', 400)
      }

      // Check assigned Faculty
      const { data: assignedFaculty = [] } = await supabaseAdmin.from('faculty_department_assignments').select('id').eq('department_id', deptId)
      if (assignedFaculty && assignedFaculty.length > 0) {
        return errorResponse('Cannot delete department because faculty members are assigned to it.', 400)
      }

      const { error: delError } = await supabaseAdmin.from('departments').delete().eq('id', deptId)
      if (delError) return errorResponse(delError.message, 500)

      return jsonResponse({ success: true, message: 'Department deleted successfully.' })
    }

    // =========================================================================
    // DOMAIN 3: FACULTY MANAGEMENT (SUPABASE AUTH DRIVEN)
    // =========================================================================

    const buildHydratedFacultyProfile = (
      row: any,
      depts: any[],
      years: any[],
      subjs: any[],
      classes: any[]
    ) => {
      const facId = row.id
      const userDepts = depts.filter((d: any) => d.faculty_id === facId).map((d: any) => d.department_id)
      const userYears = years
        .filter((y: any) => y.faculty_id === facId)
        .map((y: any) => ({ deptId: y.department_id, yearId: y.year_id }))
      const userSubjs = subjs
        .filter((s: any) => s.faculty_id === facId)
        .map((s: any) => ({ deptId: s.department_id, yearId: s.year_id, subjectId: s.subject_id }))
      const userClasses = classes
        .filter((c: any) => c.faculty_id === facId)
        .map((c: any) => ({ deptId: c.department_id, yearId: c.year_id, classId: c.class_id }))

      const assignments: any[] = []
      for (const s of userSubjs) {
        assignments.push({ departmentId: s.deptId, yearId: s.yearId, subjectId: s.subjectId })
      }
      for (const c of userClasses) {
        assignments.push({ departmentId: c.deptId, yearId: c.yearId, classId: c.classId })
      }
      for (const y of userYears) {
        const hasDetail =
          userSubjs.some((s: any) => s.deptId === y.deptId && s.yearId === y.yearId) ||
          userClasses.some((c: any) => c.deptId === y.deptId && c.yearId === y.yearId)
        if (!hasDetail) {
          assignments.push({ departmentId: y.deptId, yearId: y.yearId })
        }
      }

      return {
        id: row.id,
        name: row.name,
        username: row.username,
        role: 'faculty',
        isActive: row.is_active,
        departmentIds: [...new Set(userDepts)],
        yearIds: userYears,
        subjectIds: userSubjs,
        classIds: userClasses,
        assignments,
        mustChangePassword: row.must_change_password ?? false,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      }
    }

    const fetchHydratedFaculty = async (row: any) => {
      const [dRes, yRes, sRes, cRes] = await Promise.all([
        supabaseAdmin.from('faculty_department_assignments').select('*').eq('faculty_id', row.id),
        supabaseAdmin.from('faculty_year_assignments').select('*').eq('faculty_id', row.id),
        supabaseAdmin.from('faculty_subject_assignments').select('*').eq('faculty_id', row.id),
        supabaseAdmin.from('faculty_class_assignments').select('*').eq('faculty_id', row.id),
      ])
      const readErr = dRes.error || yRes.error || sRes.error || cRes.error
      if (readErr) {
        return { error: readErr.message, faculty: null }
      }
      return {
        error: null,
        faculty: buildHydratedFacultyProfile(
          row,
          dRes.data || [],
          yRes.data || [],
          sRes.data || [],
          cRes.data || []
        ),
      }
    }

    // 3.1 List Faculty
    if ((req.method === 'GET' && resource === 'faculty') || action === 'get-faculty') {
      const [profilesRes, deptsRes, yearsRes, subjsRes, classesRes] = await Promise.all([
        supabaseAdmin.from('faculty_profiles').select('*').order('name', { ascending: true }),
        supabaseAdmin.from('faculty_department_assignments').select('*'),
        supabaseAdmin.from('faculty_year_assignments').select('*'),
        supabaseAdmin.from('faculty_subject_assignments').select('*'),
        supabaseAdmin.from('faculty_class_assignments').select('*'),
      ])

      const fetchErr =
        profilesRes.error || deptsRes.error || yearsRes.error || subjsRes.error || classesRes.error
      if (fetchErr) {
        return errorResponse(`Failed to fetch faculty list: ${fetchErr.message}`, 500)
      }

      const depts = deptsRes.data || []
      const years = yearsRes.data || []
      const subjs = subjsRes.data || []
      const classes = classesRes.data || []

      const facultyList = (profilesRes.data || []).map((row: any) =>
        buildHydratedFacultyProfile(row, depts, years, subjs, classes)
      )

      return jsonResponse({ success: true, data: facultyList })
    }

    // 3.2 Create Faculty Account via Supabase Auth Admin API
    if ((req.method === 'POST' && resource === 'faculty') || action === 'create-faculty') {
      const { name, username, password, departmentIds = [], assignments = [] } = body

      if (!name || typeof name !== 'string' || !name.trim()) {
        return errorResponse('Faculty name is required.')
      }
      if (!username || typeof username !== 'string' || !username.trim()) {
        return errorResponse('Username is required.')
      }
      if (!password || typeof password !== 'string' || password.length < 6) {
        return errorResponse('Password must be at least 6 characters long.')
      }

      const cleanUsername = username.trim().toLowerCase()
      const internalEmail = `${cleanUsername}@faculty.seer.app`

      // Check unique username in faculty_profiles
      const { data: existingFaculty } = await supabaseAdmin
        .from('faculty_profiles')
        .select('id')
        .ilike('username', cleanUsername)
        .maybeSingle()

      if (existingFaculty) {
        return errorResponse('A faculty member with this username already exists.', 409)
      }

      // Step 1: Create user in Supabase Auth via Admin API
      const { data: authData, error: authError } = await supabaseAdmin.auth.admin.createUser({
        email: internalEmail,
        password,
        email_confirm: true,
        user_metadata: {
          name: name.trim(),
          username: cleanUsername,
          role: 'faculty',
        },
        app_metadata: {
          role: 'faculty',
          must_change_password: false,
        },
      })

      if (authError || !authData.user) {
        return errorResponse(`Failed to create Auth account for faculty: ${authError?.message || 'Unknown error'}`, 400)
      }

      const authUserId = authData.user.id

      // Step 2: Insert into faculty_profiles linking user_id
      const { data: newProfile, error: profileError } = await supabaseAdmin
        .from('faculty_profiles')
        .insert({
          user_id: authUserId,
          name: name.trim(),
          username: cleanUsername,
          role: 'faculty',
          is_active: true,
          must_change_password: false,
        })
        .select()
        .single()

      if (profileError || !newProfile) {
        // Rollback Auth user
        await supabaseAdmin.auth.admin.deleteUser(authUserId)
        return errorResponse(`Failed to create faculty profile in database: ${profileError?.message || 'Database error'}`, 500)
      }

      const facultyId = newProfile.id

      // Step 3: Insert assignment matrices
      try {
        if (departmentIds.length > 0) {
          const deptInserts = departmentIds.map((deptId: string) => ({
            faculty_id: facultyId,
            department_id: deptId,
          }))
          await supabaseAdmin.from('faculty_department_assignments').insert(deptInserts)
        }

        const yearInserts: any[] = []
        const subjInserts: any[] = []
        const classInserts: any[] = []

        for (const ass of assignments) {
          if (ass.yearId && !yearInserts.some((y) => y.department_id === ass.departmentId && y.year_id === ass.yearId)) {
            yearInserts.push({
              faculty_id: facultyId,
              department_id: ass.departmentId,
              year_id: ass.yearId,
            })
          }
          if (ass.subjectId) {
            subjInserts.push({
              faculty_id: facultyId,
              department_id: ass.departmentId,
              year_id: ass.yearId,
              subject_id: ass.subjectId,
            })
          }
          if (ass.classId) {
            classInserts.push({
              faculty_id: facultyId,
              department_id: ass.departmentId,
              year_id: ass.yearId,
              class_id: ass.classId,
            })
          }
        }

        if (yearInserts.length > 0) await supabaseAdmin.from('faculty_year_assignments').insert(yearInserts)
        if (subjInserts.length > 0) await supabaseAdmin.from('faculty_subject_assignments').insert(subjInserts)
        if (classInserts.length > 0) await supabaseAdmin.from('faculty_class_assignments').insert(classInserts)
      } catch (err: unknown) {
        console.error('Error inserting assignments for faculty:', err)
      }

      const hydrated = await fetchHydratedFaculty(newProfile)
      if (hydrated.error || !hydrated.faculty) {
        return errorResponse(`Faculty created, but failed to load assignments: ${hydrated.error || 'Database error'}`, 500)
      }

      return jsonResponse({
        success: true,
        faculty: hydrated.faculty,
      }, 201)
    }

    // 3.3 Update Faculty Account (does NOT modify password; use reset-faculty-password for password resets)
    if ((req.method === 'PUT' && resource === 'faculty') || action === 'update-faculty') {
      const targetId = subId || body.id
      if (!targetId) return errorResponse('Faculty ID is required.')

      const { name, username, departmentIds = [], assignments = [] } = body
      const cleanName = typeof name === 'string' ? name.trim() : ''
      const cleanUsername = typeof username === 'string' ? username.trim().toLowerCase() : undefined

      if (name !== undefined && !cleanName) {
        return errorResponse('Faculty name cannot be empty.')
      }

      if (cleanUsername !== undefined) {
        if (!cleanUsername || !/^[a-z0-9_.-]{2,50}$/.test(cleanUsername)) {
          return errorResponse(
            'Username must be 2-50 characters with only lowercase letters, numbers, underscores, hyphens, or dots.'
          )
        }
      }

      // Fetch existing profile to find user_id and current values for rollback
      const { data: currentProfile, error: fetchErr } = await supabaseAdmin
        .from('faculty_profiles')
        .select('*')
        .eq('id', targetId)
        .single()
      if (fetchErr || !currentProfile) return errorResponse('Faculty profile not found.', 404)

      const nextName = cleanName || currentProfile.name
      const nextUsername = cleanUsername || currentProfile.username
      const usernameChanged = nextUsername !== currentProfile.username.toLowerCase()

      // Enforce username uniqueness across faculty_profiles
      if (cleanUsername) {
        const { data: existingUsername } = await supabaseAdmin
          .from('faculty_profiles')
          .select('id')
          .ilike('username', cleanUsername)
          .neq('id', targetId)
          .maybeSingle()

        if (existingUsername) {
          return errorResponse(`Username "@${cleanUsername}" is already taken by another faculty member.`, 409)
        }
      }

      // Update Supabase Auth user (email & metadata only — NEVER touch password)
      let authUpdated = false
      if (currentProfile.user_id) {
        const authUpdates: Record<string, any> = {}
        if (usernameChanged) {
          authUpdates.email = `${nextUsername}@faculty.seer.app`
          authUpdates.email_confirm = true
        }
        if (cleanName || usernameChanged) {
          authUpdates.user_metadata = {
            name: nextName,
            username: nextUsername,
            role: 'faculty',
          }
        }
        if (Object.keys(authUpdates).length > 0) {
          const { error: authUpdateErr } = await supabaseAdmin.auth.admin.updateUserById(
            currentProfile.user_id,
            authUpdates
          )
          if (authUpdateErr) {
            const status = authUpdateErr.message?.toLowerCase().includes('already') ? 409 : 400
            return errorResponse(`Failed to update authentication username: ${authUpdateErr.message}`, status)
          }
          authUpdated = true
        }
      }

      // Update database profile
      const updateData: Record<string, any> = {
        name: nextName,
        username: nextUsername,
        updated_at: new Date().toISOString(),
      }

      const { data: updatedProfile, error: profileErr } = await supabaseAdmin
        .from('faculty_profiles')
        .update(updateData)
        .eq('id', targetId)
        .select()
        .single()

      if (profileErr || !updatedProfile) {
        // Rollback Auth email/metadata if DB update failed
        if (authUpdated && currentProfile.user_id) {
          await supabaseAdmin.auth.admin.updateUserById(currentProfile.user_id, {
            email: `${currentProfile.username.toLowerCase()}@faculty.seer.app`,
            email_confirm: true,
            user_metadata: {
              name: currentProfile.name,
              username: currentProfile.username,
              role: 'faculty',
            },
          }).catch(() => {})
        }
        return errorResponse(profileErr?.message || 'Failed to update faculty profile.', 500)
      }

      // Replace assignments cleanly with deduplication
      const delResults = await Promise.all([
        supabaseAdmin.from('faculty_department_assignments').delete().eq('faculty_id', targetId),
        supabaseAdmin.from('faculty_year_assignments').delete().eq('faculty_id', targetId),
        supabaseAdmin.from('faculty_subject_assignments').delete().eq('faculty_id', targetId),
        supabaseAdmin.from('faculty_class_assignments').delete().eq('faculty_id', targetId),
      ])
      const delErr = delResults.find((r) => r.error)?.error
      if (delErr) {
        return errorResponse(`Failed to clear previous assignments: ${delErr.message}`, 500)
      }

      const uniqueDeptIds = Array.from(new Set((departmentIds as string[]).filter(Boolean)))
      if (uniqueDeptIds.length > 0) {
        const { error: deptInsErr } = await supabaseAdmin.from('faculty_department_assignments').insert(
          uniqueDeptIds.map((d: string) => ({ faculty_id: targetId, department_id: d }))
        )
        if (deptInsErr) {
          return errorResponse(`Failed to save department assignments: ${deptInsErr.message}`, 500)
        }
      }

      const yearInserts: any[] = []
      const subjInserts: any[] = []
      const classInserts: any[] = []

      for (const ass of assignments) {
        if (!ass.departmentId) continue
        if (ass.yearId && !yearInserts.some((y) => y.department_id === ass.departmentId && y.year_id === ass.yearId)) {
          yearInserts.push({ faculty_id: targetId, department_id: ass.departmentId, year_id: ass.yearId })
        }
        if (
          ass.subjectId &&
          ass.yearId &&
          !subjInserts.some(
            (s) => s.department_id === ass.departmentId && s.year_id === ass.yearId && s.subject_id === ass.subjectId
          )
        ) {
          subjInserts.push({
            faculty_id: targetId,
            department_id: ass.departmentId,
            year_id: ass.yearId,
            subject_id: ass.subjectId,
          })
        }
        if (
          ass.classId &&
          ass.yearId &&
          !classInserts.some(
            (c) => c.department_id === ass.departmentId && c.year_id === ass.yearId && c.class_id === ass.classId
          )
        ) {
          classInserts.push({
            faculty_id: targetId,
            department_id: ass.departmentId,
            year_id: ass.yearId,
            class_id: ass.classId,
          })
        }
      }

      if (yearInserts.length > 0) {
        const { error: yErr } = await supabaseAdmin.from('faculty_year_assignments').insert(yearInserts)
        if (yErr) return errorResponse(`Failed to save year assignments: ${yErr.message}`, 500)
      }
      if (subjInserts.length > 0) {
        const { error: sErr } = await supabaseAdmin.from('faculty_subject_assignments').insert(subjInserts)
        if (sErr) return errorResponse(`Failed to save subject assignments: ${sErr.message}`, 500)
      }
      if (classInserts.length > 0) {
        const { error: cErr } = await supabaseAdmin.from('faculty_class_assignments').insert(classInserts)
        if (cErr) return errorResponse(`Failed to save class assignments: ${cErr.message}`, 500)
      }

      const hydrated = await fetchHydratedFaculty(updatedProfile)
      if (hydrated.error || !hydrated.faculty) {
        return errorResponse(`Faculty updated, but failed to load assignments: ${hydrated.error || 'Database error'}`, 500)
      }

      return jsonResponse({
        success: true,
        faculty: hydrated.faculty,
      })
    }

    // 3.4 Toggle Faculty Status
    if ((req.method === 'PATCH' && subAction === 'status') || action === 'toggle-faculty-status') {
      const targetId = subId || body.id
      if (!targetId) return errorResponse('Faculty ID is required.')

      const { data: faculty } = await supabaseAdmin.from('faculty_profiles').select('id, is_active, user_id').eq('id', targetId).single()
      if (!faculty) return errorResponse('Faculty member not found.', 404)

      const nextActive = body.setActive !== undefined ? Boolean(body.setActive) : !faculty.is_active

      const { data: updated, error } = await supabaseAdmin
        .from('faculty_profiles')
        .update({ is_active: nextActive, updated_at: new Date().toISOString() })
        .eq('id', targetId)
        .select()
        .single()

      if (error) return errorResponse(error.message, 500)

      // If deactivated, optionally ban user in Supabase Auth
      if (faculty.user_id) {
        try {
          await supabaseAdmin.auth.admin.updateUserById(faculty.user_id, {
            ban_duration: nextActive ? 'none' : '876000h', // 100 years if deactivated
          })
        } catch (banErr) {
          console.warn('Could not update ban status in Auth:', banErr)
        }
      }

      return jsonResponse({ success: true, faculty: updated })
    }

    // 3.5 Reset Faculty Password
    if ((req.method === 'POST' && subAction === 'reset-password') || action === 'reset-faculty-password') {
      const targetId = subId || body.id
      const newPassword = body.newPassword || body.password
      if (!targetId || !newPassword || newPassword.length < 6) {
        return errorResponse('Faculty ID and valid password (>= 6 chars) are required.')
      }

      const { data: faculty } = await supabaseAdmin.from('faculty_profiles').select('id, username, user_id').eq('id', targetId).single()
      if (!faculty) return errorResponse('Faculty member not found.', 404)

      // If faculty doesn't have an auth user yet, create it
      if (!faculty.user_id) {
        const internalEmail = `${faculty.username.toLowerCase()}@faculty.seer.app`
        const { data: authUser, error: authErr } = await supabaseAdmin.auth.admin.createUser({
          email: internalEmail,
          password: newPassword,
          email_confirm: true,
          user_metadata: { username: faculty.username, role: 'faculty' },
          app_metadata: { role: 'faculty', must_change_password: false },
        })
        if (authErr || !authUser.user) return errorResponse(`Auth creation failed: ${authErr?.message}`, 500)

        await supabaseAdmin.from('faculty_profiles').update({ user_id: authUser.user.id }).eq('id', targetId)
      } else {
        const { error: resetErr } = await supabaseAdmin.auth.admin.updateUserById(faculty.user_id, {
          password: newPassword,
        })
        if (resetErr) return errorResponse(resetErr.message, 400)
      }

      return jsonResponse({ success: true, message: 'Password reset successfully in Supabase Auth.' })
    }

    // 3.6 Delete Faculty Member
    if ((req.method === 'DELETE' && resource === 'faculty') || action === 'delete-faculty') {
      const targetId = subId || body.id
      if (!targetId) return errorResponse('Faculty ID is required.')

      const { data: faculty } = await supabaseAdmin.from('faculty_profiles').select('id, user_id').eq('id', targetId).single()
      if (!faculty) return errorResponse('Faculty member not found.', 404)

      // Delete Auth user
      if (faculty.user_id) {
        try {
          await supabaseAdmin.auth.admin.deleteUser(faculty.user_id)
        } catch (err) {
          console.warn('Could not delete Auth user:', err)
        }
      }

      // Delete faculty-only notifications, assignments, and profile
      // (Do NOT delete tasks, task_submissions, or class/CR notifications)
      const cleanupResults = await Promise.all([
        supabaseAdmin
          .from('notifications')
          .delete()
          .eq('faculty_id', targetId)
          .eq('recipient_type', 'faculty'),
        supabaseAdmin.from('faculty_department_assignments').delete().eq('faculty_id', targetId),
        supabaseAdmin.from('faculty_year_assignments').delete().eq('faculty_id', targetId),
        supabaseAdmin.from('faculty_subject_assignments').delete().eq('faculty_id', targetId),
        supabaseAdmin.from('faculty_class_assignments').delete().eq('faculty_id', targetId),
      ])

      const cleanupErr = cleanupResults.find((r) => r.error)?.error
      if (cleanupErr) {
        return errorResponse(`Failed to clean up faculty records: ${cleanupErr.message}`, 500)
      }

      const { error: delProfileErr } = await supabaseAdmin
        .from('faculty_profiles')
        .delete()
        .eq('id', targetId)
      if (delProfileErr) {
        return errorResponse(`Failed to delete faculty profile: ${delProfileErr.message}`, 500)
      }

      return jsonResponse({ success: true, message: 'Faculty member deleted successfully.' })
    }

    // 3.7 Migrate Existing 22 Faculty Accounts to Supabase Auth
    if (action === 'migrate-existing-faculty') {
      const defaultPassword = body.defaultPassword || 'Faculty@2026!'

      // Fetch all faculty profiles without a user_id
      const { data: unmigratedFaculty, error: listErr } = await supabaseAdmin
        .from('faculty_profiles')
        .select('*')
        .is('user_id', null)

      if (listErr) return errorResponse(`Failed to query unmigrated faculty: ${listErr.message}`, 500)

      const results = {
        total: (unmigratedFaculty || []).length,
        created: 0,
        linked: 0,
        errors: [] as any[],
      }

      for (const fac of (unmigratedFaculty || [])) {
        const internalEmail = `${fac.username.toLowerCase()}@faculty.seer.app`

        try {
          // Check if Auth user with this email already exists
          let authUserId: string | null = null
          const { data: existingUser } = await supabaseAdmin.auth.admin.getUserByEmail(internalEmail).catch(() => ({ data: null }))

          if (existingUser?.user) {
            authUserId = existingUser.user.id
          } else {
            const { data: newAuth, error: createErr } = await supabaseAdmin.auth.admin.createUser({
              email: internalEmail,
              password: defaultPassword,
              email_confirm: true,
              user_metadata: {
                name: fac.name,
                username: fac.username,
                role: 'faculty',
              },
              app_metadata: {
                role: 'faculty',
                must_change_password: false,
              },
            })

            if (createErr || !newAuth.user) {
              results.errors.push({ username: fac.username, error: createErr?.message || 'Create failed' })
              continue
            }

            authUserId = newAuth.user.id
            results.created++
          }

          // Link user_id to faculty_profiles
          await supabaseAdmin
            .from('faculty_profiles')
            .update({
              user_id: authUserId,
              must_change_password: false,
              updated_at: new Date().toISOString(),
            })
            .eq('id', fac.id)

          results.linked++
        } catch (err: unknown) {
          const msg = err instanceof Error ? err.message : 'Unknown error'
          results.errors.push({ username: fac.username, error: msg })
        }
      }

      return jsonResponse({ success: true, results })
    }

    // =========================================================================
    // DOMAIN 4: FACULTY ASSIGNMENT OPTIONS (YEARS, SUBJECTS, CLASSES)
    // =========================================================================

    if ((req.method === 'GET' && resource === 'options') || action.startsWith('get-options-')) {
      const type = pathParts[1] || body.type || url.searchParams.get('type') || ''
      const deptId = body.departmentId || url.searchParams.get('departmentId') || ''
      const yearId = body.yearId || url.searchParams.get('yearId') || ''

      if (type === 'years' || action === 'get-options-years') {
        const { data, error } = await supabaseAdmin
          .from('academic_years')
          .select('*')
          .eq('department_id', deptId)
          .order('order', { ascending: true })
          .order('created_at', { ascending: true })

        if (error) return errorResponse(error.message, 500)
        return jsonResponse({ success: true, data: data || [] })
      }

      if (type === 'subjects' || action === 'get-options-subjects') {
        const academicYearId = body.academicYearId || yearId
        const [subjectsRes, assocRes] = await Promise.all([
          supabaseAdmin
            .from('subjects')
            .select('*')
            .eq('department_id', deptId)
            .order('name', { ascending: true }),
          academicYearId
            ? supabaseAdmin
                .from('department_year_subjects')
                .select('subject_id')
                .eq('department_id', deptId)
                .eq('year_id', academicYearId)
            : Promise.resolve({ data: [] as any[], error: null }),
        ])

        if (subjectsRes.error) return errorResponse(subjectsRes.error.message, 500)
        const allSubjects = subjectsRes.data || []
        const mappedIds = (assocRes.data || []).map((r: any) => r.subject_id)

        if (academicYearId && mappedIds.length > 0) {
          const idSet = new Set(mappedIds)
          return jsonResponse({
            success: true,
            data: allSubjects.filter((s: any) => idSet.has(s.id)),
          })
        }

        return jsonResponse({ success: true, data: allSubjects })
      }

      if (type === 'classes' || action === 'get-options-classes') {
        const { data, error } = await supabaseAdmin
          .from('department_classes')
          .select('*')
          .eq('department_id', deptId)
          .eq('year_id', yearId)

        if (error) return errorResponse(error.message, 500)
        return jsonResponse({ success: true, data: data || [] })
      }
    }

    // =========================================================================
    // DOMAIN 5: LOCAL DATA BATCH MIGRATION
    // =========================================================================

    if (resource === 'migrate' || action === 'migrate-local-admin-data') {
      const {
        departmentsMeta = {},
        academicYears = {},
        classes = {},
        yearSubjects = {},
        students = {},
        facultyProfiles = [],
        facultyDeptAssignments = [],
        facultyYearAssignments = [],
        facultySubjAssignments = [],
        facultyClassAssignments = [],
      } = body

      const migratedCounts: Record<string, number> = {}

      // Batch persist departments metadata
      for (const [deptId, meta] of Object.entries(departmentsMeta)) {
        if (deptId && meta) {
          await supabaseAdmin
            .from('departments')
            .update({
              name: (meta as any).name,
              code: (meta as any).code,
              updated_at: new Date().toISOString(),
            })
            .eq('id', deptId)
        }
      }
      migratedCounts.departmentsMeta = Object.keys(departmentsMeta).length

      // Batch persist academic years
      let yearsCount = 0
      for (const [_deptId, yrList] of Object.entries(academicYears)) {
        if (Array.isArray(yrList)) {
          for (const yr of yrList) {
            await supabaseAdmin.from('academic_years').upsert({
              id: yr.id,
              department_id: yr.departmentId,
              name: yr.name,
              order: yr.order ?? 0,
              updated_at: new Date().toISOString(),
            })
            yearsCount++
          }
        }
      }
      migratedCounts.academicYears = yearsCount

      // Batch persist classes
      let classesCount = 0
      for (const [_key, clsList] of Object.entries(classes)) {
        if (Array.isArray(clsList)) {
          for (const c of clsList) {
            await supabaseAdmin.from('department_classes').upsert({
              id: c.id,
              department_id: c.departmentId,
              year_id: c.yearId,
              name: c.name,
              dept_code: c.deptCode,
              starting_roll_no: c.startingRollNo,
              ending_roll_no: c.endingRollNo,
              le_dept_code: c.leDeptCode,
              le_starting_roll_no: c.leStartingRollNo,
              le_ending_roll_no: c.leEndingRollNo,
              updated_at: new Date().toISOString(),
            })
            classesCount++
          }
        }
      }
      migratedCounts.classes = classesCount

      return jsonResponse({
        success: true,
        migratedCounts,
        timestamp: new Date().toISOString(),
      })
    }

    // =========================================================================
    // DOMAIN 5: SHARED REDIS CACHE MANAGEMENT & PREWARMING (ADMIN ONLY)
    // =========================================================================

    if (action === 'test-redis' || (req.method === 'GET' && resource === 'test-redis')) {
      const result = await verifyRedisConnection()
      return jsonResponse({ success: result.ok, ...result }, result.ok ? 200 : 503)
    }

    if (action === 'prewarm-cache' || (req.method === 'POST' && resource === 'prewarm-cache')) {
      const report = await prewarmStudentCaches(supabaseAdmin, {
        departmentId: body.departmentId ? String(body.departmentId) : undefined,
        yearId: body.yearId ? String(body.yearId) : undefined,
        batchSize: body.batchSize ? Number(body.batchSize) : undefined,
        includeDashboards: body.includeDashboards !== false,
      })
      return jsonResponse({ success: report.ok, report }, report.ok ? 200 : 500)
    }

    if (action === 'cache-status' || (req.method === 'GET' && resource === 'cache-status')) {
      const [lastPrewarm, activeCycle, failures] = await Promise.all([
        cacheGet(cacheKeys.prewarmStatus()),
        cacheGet(cacheKeys.activeCycle()),
        getCacheFailures(25),
      ])
      return jsonResponse({ success: true, lastPrewarm, activeCycle, failures })
    }

    return errorResponse(`Endpoint not found: ${req.method} ${url.pathname}`, 404)
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Internal server error'
    return errorResponse(message, 500)
  }
})
