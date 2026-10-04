const SUPABASE_URL = process.env.VITE_SUPABASE_URL || 'https://uswfeftbeshraeguqogx.supabase.co'
const SUPABASE_ANON_KEY = process.env.VITE_SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InVzd2ZlZnRiZXNocmFlZ3Vxb2d4Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTA5MDkzMzUsImV4cCI6MjEwNjQ4NTMzNX0.-F9GES8NCZ4HaMtE8fkwPTmG6WZBqUmRRnJc1CeUUzk'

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
    throw new Error(`HTTP ${res.status}: ${txt}`)
  }
  return res.json()
}

async function callTaskDetailsRpc(taskId: string, rollNumber: string) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/get_student_task_details`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: SUPABASE_ANON_KEY,
      Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
    },
    body: JSON.stringify({ p_task_id: taskId, p_roll_number: rollNumber }),
  })
  if (!res.ok) {
    const txt = await res.text()
    throw new Error(`HTTP ${res.status}: ${txt}`)
  }
  return res.json()
}

function getSubmitTo(assignedTo: string | null | undefined): string {
  if (!assignedTo || !assignedTo.trim()) return 'Class CR'
  return assignedTo.trim()
}

function isAssignmentOverdue(dueDate: string | null): boolean {
  if (!dueDate) return false
  const now = new Date()
  if (dueDate.includes('T') || dueDate.includes(':')) {
    const dueTime = new Date(dueDate).getTime()
    if (!isNaN(dueTime)) return now.getTime() > dueTime
  }
  const datePart = dueDate.split('T')[0].split(' ')[0]
  const parts = datePart.split('-').map(Number)
  if (parts.length === 3 && !isNaN(parts[0]) && !isNaN(parts[1]) && !isNaN(parts[2])) {
    const dueEndOfDay = new Date(parts[0], parts[1] - 1, parts[2], 23, 59, 59, 999).getTime()
    return now.getTime() > dueEndOfDay
  }
  return false
}

async function runOtherSectionVerification() {
  console.log('🧪 Starting Student Dashboard "Other" Section Verification...\n')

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

  try {
    // ----------------------------------------------------
    // Test 1: Fetch Student Dashboard Data for roll 96
    // ----------------------------------------------------
    console.log('--- Test 1: get_student_dashboard_data for roll 96 ---')
    const res = await callDashboardRpc('96')

    assert(res.found === true, 'get_student_dashboard_data found is true')
    assert(res.student.rollNumber === '25EU05R096', `Canonical roll number: ${res.student.rollNumber}`)
    assert(res.student.departmentName === 'CSE', `Department: ${res.student.departmentName}`)
    assert(res.student.className === 'CSE-B', `Class: ${res.student.className}`)

    // Process tasks and submissions
    const rawTasks = res.tasks || []
    const rawSubmissions = res.submissions || []
    const subMap = new Map<string, any>()
    for (const sub of rawSubmissions) {
      if (sub && sub.taskId) subMap.set(sub.taskId, sub)
    }

    const allTasks = rawTasks.map((t: any) => {
      const sub = subMap.get(t.id)
      const isSubmitted = !!(sub && sub.submitted)
      const isOverdue = !isSubmitted && isAssignmentOverdue(t.dueDate)
      const isGeneral = !t.subjectId
      const subjectName = isGeneral ? 'Other' : (t.subjectName || null)

      let status = 'pending'
      if (isSubmitted) status = 'submitted'
      else if (isOverdue) status = 'overdue'

      return {
        ...t,
        assignedTo: getSubmitTo(t.assignedTo),
        subjectName,
        isSubmitted,
        submissionDate: sub?.submissionDate || null,
        status,
      }
    })

    const otherTasks = allTasks.filter((t: any) => !t.subjectId)
    assert(otherTasks.length >= 2, `General/Other tasks found in DB: ${otherTasks.length} (>= 2)`)

    // Verify task 1: Campus Placement Registration (submitted)
    const task1 = otherTasks.find((t: any) => t.name === 'Campus Placement Registration')
    assert(!!task1, 'General task "Campus Placement Registration" exists in otherTasks')
    if (task1) {
      assert(task1.subjectId === null, 'Task has subjectId === null')
      assert(task1.subjectName === 'Other', `Task subjectName is student-facing "Other" (got: ${task1.subjectName})`)
      assert(task1.assignedTo === 'T&P Cell', `Submit to displays actual name "T&P Cell" (got: ${task1.assignedTo})`)
      assert(task1.isSubmitted === true, 'Task submission isSubmitted === true')
      assert(task1.submissionDate === '2026-10-04', `Submission date matches: ${task1.submissionDate}`)
      assert(task1.status === 'submitted', `Status is "submitted" (got: ${task1.status})`)
    }

    // Verify task 2: College Annual Fest Volunteer Form (overdue, submitTo default)
    const task2 = otherTasks.find((t: any) => t.name === 'College Annual Fest Volunteer Form')
    assert(!!task2, 'General task "College Annual Fest Volunteer Form" exists in otherTasks')
    if (task2) {
      assert(task2.subjectId === null, 'Task has subjectId === null')
      assert(task2.subjectName === 'Other', `Task subjectName is student-facing "Other" (got: ${task2.subjectName})`)
      assert(task2.assignedTo === 'Class CR', `Empty assignedTo defaulted to "Class CR" (got: ${task2.assignedTo})`)
      assert(task2.isSubmitted === false, 'Task submission isSubmitted === false')
      assert(task2.status === 'overdue', `Status is "overdue" since deadline passed (got: ${task2.status})`)
    }

    // Filter verification
    console.log('\n--- Test 2: Filter participation for Other tasks ---')
    const pendingOther = otherTasks.filter((t: any) => !t.isSubmitted)
    const submittedOther = otherTasks.filter((t: any) => t.isSubmitted)
    const overdueOther = otherTasks.filter((t: any) => !t.isSubmitted && t.status === 'overdue')

    assert(submittedOther.some((t: any) => t.id === 'f1111111-2222-3333-4444-555555555555'), 'Submitted filter includes "Campus Placement Registration"')
    assert(overdueOther.some((t: any) => t.id === 'f2222222-3333-4444-5555-666666666666'), 'Overdue filter includes "College Annual Fest Volunteer Form"')
    assert(pendingOther.some((t: any) => t.id === 'f2222222-3333-4444-5555-666666666666'), 'Pending filter includes "College Annual Fest Volunteer Form"')

    // ----------------------------------------------------
    // Test 3: Task Details for General Task 1 (Submitted)
    // ----------------------------------------------------
    console.log('\n--- Test 3: get_student_task_details for General Task (Submitted) ---')
    const td1 = await callTaskDetailsRpc('f1111111-2222-3333-4444-555555555555', '96')

    assert(td1.found === true, 'Task details found is true')
    assert(td1.task.name === 'Campus Placement Registration', `Task name: "${td1.task.name}"`)
    const studentFacingSubject1 = !td1.task.subjectId ? 'Other' : td1.task.subjectName
    assert(studentFacingSubject1 === 'Other', `Student-facing category label is "Other" (got: ${studentFacingSubject1})`)
    assert(getSubmitTo(td1.task.assignedTo) === 'T&P Cell', `Submit to is "T&P Cell"`)
    assert(td1.studentStatus.isSubmitted === true, 'studentStatus.isSubmitted is true')
    assert(td1.studentStatus.submissionDate === '2026-10-04', 'studentStatus.submissionDate is "2026-10-04"')
    assert(td1.stats.totalStudents === 94, `Real class students calculated: ${td1.stats.totalStudents}`)
    assert(td1.stats.submittedCount === 1, `Submitted count is ${td1.stats.submittedCount}`)
    assert(td1.stats.pendingCount === 93, `Pending count is ${td1.stats.pendingCount}`)

    // ----------------------------------------------------
    // Test 4: Task Details for General Task 2 (Overdue)
    // ----------------------------------------------------
    console.log('\n--- Test 4: get_student_task_details for General Task (Overdue) ---')
    const td2 = await callTaskDetailsRpc('f2222222-3333-4444-5555-666666666666', '96')

    assert(td2.found === true, 'Task details found is true')
    assert(td2.task.name === 'College Annual Fest Volunteer Form', `Task name: "${td2.task.name}"`)
    const studentFacingSubject2 = !td2.task.subjectId ? 'Other' : td2.task.subjectName
    assert(studentFacingSubject2 === 'Other', `Student-facing category label is "Other" (got: ${studentFacingSubject2})`)
    assert(getSubmitTo(td2.task.assignedTo) === 'Class CR', `Submit to defaulted to "Class CR"`)
    assert(td2.studentStatus.isSubmitted === false, 'studentStatus.isSubmitted is false')
    assert(isAssignmentOverdue(td2.task.dueDate) === true, 'Task is overdue based on due date')
    assert(td2.stats.totalStudents === 94, `Real class students calculated: ${td2.stats.totalStudents}`)
    assert(td2.stats.submittedCount === 0, `Submitted count is ${td2.stats.submittedCount}`)
    assert(td2.stats.pendingCount === 94, `Pending count is ${td2.stats.pendingCount}`)

    console.log(`\n🎉 Verification Complete: ${passed} passed, ${failed} failed`)
    if (failed > 0) process.exit(1)
  } catch (err) {
    console.error('Test execution failed with error:', err)
    process.exit(1)
  }
}

runOtherSectionVerification()
