const SUPABASE_URL = process.env.VITE_SUPABASE_URL || 'https://uswfeftbeshraeguqogx.supabase.co'
const SUPABASE_ANON_KEY =
  process.env.VITE_SUPABASE_ANON_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InVzd2ZlZnRiZXNocmFlZ3Vxb2d4Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTA5MDkzMzUsImV4cCI6MjEwNjQ4NTMzNX0.-F9GES8NCZ4HaMtE8fkwPTmG6WZBqUmRRnJc1CeUUzk'

async function callDashboardRpc(rollNumber: string) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/get_student_dashboard_data`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: SUPABASE_ANON_KEY,
      Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
    },
    body: JSON.stringify({ p_roll_number: rollNumber }),
  })
  if (!res.ok) {
    const txt = await res.text()
    throw new Error(`Dashboard RPC HTTP ${res.status}: ${txt}`)
  }
  return res.json()
}

async function callTaskDetailsRpc(taskId: string, rollNumber?: string | null) {
  const body: any = { p_task_id: taskId }
  if (rollNumber !== undefined && rollNumber !== null) {
    body.p_roll_number = rollNumber
  }
  const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/get_student_task_details`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: SUPABASE_ANON_KEY,
      Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
    },
    body: JSON.stringify(body),
  })
  if (!res.ok) {
    const txt = await res.text()
    throw new Error(`TaskDetails RPC HTTP ${res.status}: ${txt}`)
  }
  return res.json()
}

async function main() {
  console.log('🔍 Testing Student Dashboard & Task Details Flow...\n')
  let passed = 0
  let failed = 0

  function assert(condition: boolean, msg: string) {
    if (condition) {
      console.log(`  ✅ PASS: ${msg}`)
      passed++
    } else {
      console.error(`  ❌ FAIL: ${msg}`)
      failed++
    }
  }

  const rollNumber = '25EU05R123'
  console.log(`--- Step 1: Fetching Student Dashboard for ${rollNumber} ---`)
  const dashData = await callDashboardRpc(rollNumber)
  assert(dashData.found === true, 'Dashboard returned found: true')
  assert(dashData.student?.rollNumber === '25EU05R123', `Student roll: ${dashData.student?.rollNumber}`)
  assert(dashData.student?.className === 'CSE-B', `Class: ${dashData.student?.className}`)

  const tasks: any[] = dashData.tasks || []
  assert(tasks.length > 0, `Total tasks available on dashboard: ${tasks.length}`)

  console.log('\n--- Step 2: Testing Task Details retrieval for every single dashboard task ---')
  for (const t of tasks) {
    const details = await callTaskDetailsRpc(t.id, rollNumber)
    assert(details.found === true, `Task "${t.name}" (${t.id}) fetched successfully`)
    assert(details.task?.id === t.id, `Task ID matches: ${details.task?.id}`)
    assert(details.task?.name === t.name, `Task name matches: ${details.task?.name}`)
    assert(typeof details.task?.assignedTo === 'string' && details.task?.assignedTo.length > 0, `Assigned to: ${details.task?.assignedTo}`)
    assert(details.stats?.totalStudents > 0, `Total students: ${details.stats?.totalStudents}`)
    assert(typeof details.stats?.submittedCount === 'number', `Submitted count: ${details.stats?.submittedCount}`)
    assert(typeof details.stats?.pendingCount === 'number', `Pending count: ${details.stats?.pendingCount}`)
    assert(details.stats?.submittedCount + details.stats?.pendingCount === details.stats?.totalStudents, `Math checks out: submitted (${details.stats?.submittedCount}) + pending (${details.stats?.pendingCount}) == total (${details.stats?.totalStudents})`)
  }

  console.log('\n--- Step 3: Testing Task Details retrieval WITHOUT roll parameter (anonymous view) ---')
  const sampleTaskId = tasks[0].id
  const anonDetails = await callTaskDetailsRpc(sampleTaskId, null)
  assert(anonDetails.found === true, 'Anonymous task details fetched without roll')
  assert(anonDetails.studentStatus?.isSubmitted === false, 'Anonymous viewer is not marked as submitted')

  console.log('\n--- Step 4: Testing Student Submission Verification (Student 151) ---')
  // We know 25EU05R151 submitted OSF Lab PPT (a9f05d8d-93aa-40ba-a68c-4939ba02afcf)
  const osfLabTask = tasks.find((t) => t.id === 'a9f05d8d-93aa-40ba-a68c-4939ba02afcf')
  if (osfLabTask) {
    const subDetails = await callTaskDetailsRpc(osfLabTask.id, '25EU05R151')
    assert(subDetails.studentStatus?.isSubmitted === true, 'Student 25EU05R151 is marked as submitted')
    assert(subDetails.studentStatus?.status === 'submitted', 'Status is "submitted"')
    assert(!!subDetails.studentStatus?.submissionDate, `Submission date recorded: ${subDetails.studentStatus?.submissionDate}`)

    const unsubmittedDetails = await callTaskDetailsRpc(osfLabTask.id, '25EU05R123')
    assert(unsubmittedDetails.studentStatus?.isSubmitted === false, 'Student 25EU05R123 is NOT marked as submitted')
  }

  console.log('\n--- Step 5: Testing Invalid / Non-existent Task ID handling ---')
  try {
    const notFoundRes = await callTaskDetailsRpc('00000000-0000-0000-0000-000000000000', rollNumber)
    assert(notFoundRes.found === false, 'Non-existent UUID returns found: false')
    assert(notFoundRes.error === 'Task not found.', 'Error message is "Task not found."')
  } catch (e: any) {
    assert(false, `Unexpected error on non-existent task: ${e.message}`)
  }

  console.log(`\n🎉 Verification finished: ${passed} passed, ${failed} failed.`)
  if (failed > 0) process.exit(1)
}

main().catch((err) => {
  console.error('Fatal error running verify script:', err)
  process.exit(1)
})
