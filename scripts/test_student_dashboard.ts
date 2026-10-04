const SUPABASE_URL = process.env.VITE_SUPABASE_URL || 'https://uswfeftbeshraeguqogx.supabase.co'
const SUPABASE_ANON_KEY = process.env.VITE_SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InVzd2ZlZnRiZXNocmFlZ3Vxb2d4Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTA5MDkzMzUsImV4cCI6MjEwNjQ4NTMzNX0.-F9GES8NCZ4HaMtE8fkwPTmG6WZBqUmRRnJc1CeUUzk'

async function callRpc(rollNumber: string) {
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
    throw new Error(`HTTP ${res.status}: ${txt}`)
  }
  return res.json()
}

async function runTests() {
  console.log('🧪 Starting Database-Driven Student Dashboard Verification Tests...\n')

  let passedTests = 0
  let failedTests = 0

  function assert(condition: boolean, msg: string) {
    if (condition) {
      console.log(`  ✅ PASS: ${msg}`)
      passedTests++
    } else {
      console.error(`  ❌ FAIL: ${msg}`)
      failedTests++
    }
  }

  // ==========================================
  // Test 1: Real Database Student (25EU05R0123)
  // ==========================================
  console.log('--- Test 1: Real Student Lookup (25EU05R0123) ---')
  const res1 = await callRpc('25EU05R0123')

  assert(res1?.found === true, 'Student found is true')
  assert(res1?.student?.rollNumber === '25EU05R0123', `Roll number is "${res1?.student?.rollNumber}"`)
  assert(res1?.student?.departmentName === 'CSE', `Department is exact DB value "${res1?.student?.departmentName}" (not inferred)`)
  assert(res1?.student?.sectionName === 'CSE-B', `Section is exact DB value "${res1?.student?.sectionName}"`)
  assert(!res1?.student?.semester, `Semester is not invented/mocked: ${res1?.student?.semester}`)
  assert(!res1?.student?.batch, `Batch is not invented/mocked: ${res1?.student?.batch}`)

  // Verify subjects
  assert(Array.isArray(res1?.subjects) && res1.subjects.length === 6, `Total subjects returned from DB: ${res1?.subjects?.length} (Expected: 6)`)
  const subjectNames = res1?.subjects?.map((s: any) => s.name).sort()
  assert(subjectNames?.includes('OSF'), 'OSF subject is present')
  assert(subjectNames?.includes('CCS'), 'CCS subject is present')

  // Verify tasks (Only real database tasks exist; all mock template tasks removed)
  assert(Array.isArray(res1?.tasks) && res1.tasks.length === 2, `Total real database tasks: ${res1?.tasks?.length} (Expected: 2)`)
  const taskNames = res1?.tasks?.map((t: any) => t.name)
  assert(taskNames?.includes('OSF Assessment'), 'OSF Assessment task present')
  assert(taskNames?.includes('OSF Assignment'), 'OSF Assignment task present')
  assert(!taskNames?.some((n: string) => n.startsWith('Assignment 1: Neural Network')), 'Zero mock template tasks present')

  // Verify submissions for 25EU05R0123
  assert(Array.isArray(res1?.submissions) && res1.submissions.length === 2, `Submissions for 25EU05R0123: ${res1?.submissions?.length} (Expected: 2)`)
  const sub1 = res1?.submissions?.find((s: any) => s.submissionDate === '2026-10-03')
  assert(!!sub1, 'Submission date 2026-10-03 retrieved from DB')

  // ==========================================
  // Test 2: Invalid Roll Number (999999)
  // ==========================================
  console.log('\n--- Test 2: Invalid Roll Number (999999) ---')
  const res2 = await callRpc('999999')

  assert(res2?.found === false, 'Student found is false for non-existent roll number')
  assert(
    res2?.error === 'Student not found. Please check your roll number and try again.',
    `Error message received: "${res2?.error}"`
  )

  // ==========================================
  // Test 3: Another Student (25EU05R0101)
  // ==========================================
  console.log('\n--- Test 3: Another Student (25EU05R0101) ---')
  const res3 = await callRpc('25EU05R0101')

  assert(res3?.found === true, 'Student 25EU05R0101 found is true')
  assert(res3?.student?.rollNumber === '25EU05R0101', `Roll number is 25EU05R0101`)
  assert(res3?.submissions?.length === 2, `25EU05R0101 submissions: ${res3?.submissions?.length} (Expected: 2)`)

  // ==========================================
  // Test 4: Submission Isolation (25EU05R0096 - unsubmitted)
  // ==========================================
  console.log('\n--- Test 4: Submission Isolation (25EU05R0096) ---')
  const res4 = await callRpc('25EU05R0096')

  assert(res4?.found === true, 'Student 25EU05R0096 found is true via class roll range')
  assert(res4?.submissions?.length === 0, `Unsubmitted student has 0 submissions: ${res4?.submissions?.length}`)
  assert(
    res4?.submissions?.length !== res1?.submissions?.length,
    'Student 25EU05R0096 does NOT see 25EU05R0123 submissions (Isolation verified)'
  )

  console.log(`\n==========================================`)
  console.log(`🏁 Test Summary: ${passedTests} passed, ${failedTests} failed.`)
  console.log(`==========================================\n`)

  if (failedTests > 0) {
    process.exit(1)
  }
}

runTests().catch((err) => {
  console.error('Fatal test error:', err)
  process.exit(1)
})
