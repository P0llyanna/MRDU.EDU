import "jsr:@supabase/functions-js/edge-runtime.d.ts"
import { createClient } from "jsr:@supabase/supabase-js@2"

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-admin-token',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

const DEV_ADMIN_TOKEN = 'seer_admin_session_auth_dev_token'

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
    const { action = 'create', name, username, password, class_name, role = 'cr', userId } = body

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

      // Check target profile to ensure admin accounts cannot be deleted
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

      // 1. Delete user from auth.users (cascades to cr_profiles, tasks, task_submissions)
      const { error: authDeleteError } = await supabaseAdmin.auth.admin.deleteUser(userId)

      // 2. Explicitly ensure cr_profiles row is deleted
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
      if (!/^[a-z0-9_.-]{3,30}$/.test(cleanUsername)) {
        return new Response(
          JSON.stringify({
            error: 'Username must be 3-30 characters long and contain only letters, numbers, hyphens, periods, or underscores.',
          }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }

      const start = Number(body.starting_roll_no ?? 1)
      const end = Number(body.ending_roll_no ?? 60)
      if (!Number.isInteger(start) || start <= 0) {
        return new Response(
          JSON.stringify({ error: 'First roll number must be a positive integer.' }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }
      if (!Number.isInteger(end) || end <= 0) {
        return new Response(
          JSON.stringify({ error: 'Last roll number must be a positive integer.' }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }
      if (start > end) {
        return new Response(
          JSON.stringify({ error: 'First roll number cannot be greater than last roll number.' }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }
      if (end - start + 1 > 1000) {
        return new Response(
          JSON.stringify({ error: 'Class strength cannot exceed 1000 students.' }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }

      // Check if username taken by another profile
      const { data: existingUser } = await supabaseAdmin
        .from('cr_profiles')
        .select('id')
        .ilike('username', cleanUsername)
        .neq('id', userId)
        .maybeSingle()

      if (existingUser) {
        return new Response(
          JSON.stringify({ error: `Username "${cleanUsername}" is already taken.` }),
          { status: 409, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }

      const cleanName = name.trim()
      const cleanClassName = typeof class_name === 'string' && class_name.trim() ? class_name.trim() : null
      const internalEmail = `${cleanUsername}@seer.app`

      // Update Supabase Auth user email and user_metadata
      const { error: authUpdateError } = await supabaseAdmin.auth.admin.updateUserById(userId, {
        email: internalEmail,
        user_metadata: {
          name: cleanName,
          username: cleanUsername,
          class_name: cleanClassName,
        },
      })

      if (authUpdateError) {
        return new Response(
          JSON.stringify({ error: `Failed to update auth credentials: ${authUpdateError.message}` }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }

      // Update cr_profiles directly using service role
      const { data: updatedProfile, error: updateError } = await supabaseAdmin
        .from('cr_profiles')
        .update({
          name: cleanName,
          username: cleanUsername,
          class_name: cleanClassName,
          starting_roll_no: start,
          ending_roll_no: end,
          updated_at: new Date().toISOString(),
        })
        .eq('id', userId)
        .select('id, name, username, role, class_name, starting_roll_no, ending_roll_no, must_change_password, created_at')
        .single()

      if (updateError || !updatedProfile) {
        return new Response(
          JSON.stringify({ error: `Failed to update profile: ${updateError?.message || 'Database error'}` }),
          { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }

      return new Response(
        JSON.stringify({ success: true, user: updatedProfile }),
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
        JSON.stringify({ error: 'Username is required.' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    const cleanUsername = username.trim().toLowerCase()
    if (!/^[a-z0-9_.-]{3,30}$/.test(cleanUsername)) {
      return new Response(
        JSON.stringify({
          error: 'Username must be 3-30 characters long and contain only letters, numbers, hyphens, periods, or underscores.',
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

    const start = Number(body.starting_roll_no ?? 1)
    const end = Number(body.ending_roll_no ?? 60)
    if (!Number.isInteger(start) || start <= 0) {
      return new Response(
        JSON.stringify({ error: 'First roll number must be a positive integer.' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }
    if (!Number.isInteger(end) || end <= 0) {
      return new Response(
        JSON.stringify({ error: 'Last roll number must be a positive integer.' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }
    if (start > end) {
      return new Response(
        JSON.stringify({ error: 'First roll number cannot be greater than last roll number.' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }
    if (end - start + 1 > 1000) {
      return new Response(
        JSON.stringify({ error: 'Class strength cannot exceed 1000 students.' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    // Check if username already exists in cr_profiles
    const { data: existingProfile } = await supabaseAdmin
      .from('cr_profiles')
      .select('id')
      .ilike('username', cleanUsername)
      .maybeSingle()

    if (existingProfile) {
      return new Response(
        JSON.stringify({ error: `Username "${cleanUsername}" is already taken.` }),
        { status: 409, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    const cleanName = name.trim()
    const cleanClassName = typeof class_name === 'string' && class_name.trim() ? class_name.trim() : null
    const assignedRole = role === 'admin' ? 'admin' : 'cr'
    const internalEmail = `${cleanUsername}@seer.app`

    // Create Supabase Auth user
    const { data: authData, error: authError } = await supabaseAdmin.auth.admin.createUser({
      email: internalEmail,
      password,
      email_confirm: true,
      user_metadata: {
        name: cleanName,
        username: cleanUsername,
        role: assignedRole,
        class_name: cleanClassName,
      },
    })

    if (authError || !authData.user) {
      return new Response(
        JSON.stringify({ error: authError?.message || 'Failed to create auth user.' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    const newUserId = authData.user.id

    // Insert into cr_profiles
    const { data: profileData, error: profileError } = await supabaseAdmin
      .from('cr_profiles')
      .insert({
        id: newUserId,
        name: cleanName,
        username: cleanUsername,
        role: assignedRole,
        class_name: cleanClassName,
        starting_roll_no: start,
        ending_roll_no: end,
        must_change_password: true,
      })
      .select('id, name, username, role, class_name, starting_roll_no, ending_roll_no, must_change_password, created_at')
      .single()

    if (profileError || !profileData) {
      // Rollback Auth user if profile insertion failed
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
