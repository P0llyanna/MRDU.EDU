// Browser/Node compatibility setup

if (typeof (globalThis as any).localStorage === 'undefined') {
  const store: Record<string, string> = {}
  ;(globalThis as any).localStorage = {
    getItem: (key: string) => store[key] || null,
    setItem: (key: string, val: string) => {
      store[key] = String(val)
    },
    removeItem: (key: string) => {
      delete store[key]
    },
    clear: () => {
      Object.keys(store).forEach((k) => delete store[k])
    },
  }
}

import { departmentStudentService } from '../services/departmentStudentService'
import { departmentClassService } from '../services/departmentClassService'
import { taskService } from '../services/taskService'
import { getGridRollNumber } from '../utils/rollNumber'
import { supabase } from '../services/supabase'

async function runVerification() {
  console.log('=== STARTING END-TO-END VERIFICATION ===\n')

  // 1. Verify Grid Roll Number Formatter (Regular, Lateral, Transfer)
  console.log('Step 1: Testing Shortened Grid Roll Number formatting...')
  const testCases = [
    { roll: '25EU05R0091', type: 'regular' as const, expected: '091' },
    { roll: '25EU05R0100', type: 'regular' as const, expected: '100' },
    { roll: '25EU05L0001', type: 'lateral' as const, expected: 'L001' },
    { roll: '25EU05L0005', type: 'lateral' as const, expected: 'L005' },
    { roll: '25EU05T0001', type: 'transfer' as const, expected: 'T001' },
    { roll: '25EU05T0005', type: 'transfer' as const, expected: 'T005' },
  ]

  for (const tc of testCases) {
    const formatted = getGridRollNumber(tc.roll, tc.type)
    if (formatted !== tc.expected) {
      throw new Error(`Formatting failed for ${tc.roll}: expected "${tc.expected}", got "${formatted}"`)
    }
  }
  console.log('✓ All shortened grid roll numbers formatted correctly (091, L005, T005).\n')

  // 2. Persist Students Test
  console.log('Step 2: Testing Student Batch Persistence and Retry Safety...')
  const testDeptId = 'dept-test-verify'
  const testYearId = 'year-test-verify'

  // Generate a test cohort: 5 regular, 2 lateral, 2 transfer
  const regularRolls = ['TEST05R0091', 'TEST05R0092', 'TEST05R0093', 'TEST05R0094', 'TEST05R0095']
  const lateralRolls = ['TEST05L0001', 'TEST05L0002']
  const transferRolls = ['TEST05T0001', 'TEST05T0002']

  const allTestRolls = [...regularRolls, ...lateralRolls, ...transferRolls]

  // Cleanup any old test rolls first
  await supabase.from('students').delete().in('roll_number', allTestRolls)
  await departmentStudentService.deleteStudentsForYear(testDeptId, testYearId)

  // Verify Conflict Detection on empty DB
  const initialConflicts = await departmentStudentService.checkConflicts(testDeptId, allTestRolls)
  console.log(`Initial conflicts detected: ${initialConflicts.length} (expected 0)`)
  if (initialConflicts.length > 0) {
    throw new Error('Expected 0 conflicts before insert')
  }

  // Generate & Persist in Supabase shared students table
  const regBatch = await departmentStudentService.addStudentsBatch(
    testDeptId,
    testYearId,
    'regular',
    regularRolls
  )
  const latBatch = await departmentStudentService.addStudentsBatch(
    testDeptId,
    testYearId,
    'lateral',
    lateralRolls
  )
  const transBatch = await departmentStudentService.addStudentsBatch(
    testDeptId,
    testYearId,
    'transfer',
    transferRolls
  )

  const totalSaved = regBatch.addedCount + latBatch.addedCount + transBatch.addedCount
  console.log(`Generated & Saved: ${totalSaved} students across regular, lateral, and transfer.`)
  if (totalSaved !== allTestRolls.length) {
    throw new Error(`Expected ${allTestRolls.length} saved, got ${totalSaved}`)
  }

  // Safe to Retry Test: Detect conflicts on retry
  console.log('Testing Retry Safety with duplicate detection...')
  const retryConflicts = await departmentStudentService.checkConflicts(testDeptId, allTestRolls)
  console.log(`Retry conflicts detected: ${retryConflicts.length} (expected ${allTestRolls.length})`)
  if (retryConflicts.length !== allTestRolls.length) {
    throw new Error(`Expected ${allTestRolls.length} conflicts on retry, got ${retryConflicts.length}`)
  }

  // Retry generation: must detect conflict, return success: false, and not duplicate or overwrite
  const retryReg = await departmentStudentService.addStudentsBatch(
    testDeptId,
    testYearId,
    'regular',
    regularRolls
  )
  console.log(`Retry regular batch result: success = ${retryReg.success}, conflicts = ${retryReg.conflicts?.length || 0}`)
  if (retryReg.success || (retryReg.conflicts?.length || 0) !== regularRolls.length) {
    throw new Error('Retry generation failed to prevent duplicates and report conflicts!')
  }
  console.log('✓ Student persistence and retry safety verified.\n')

  // 3. Class Settings and Membership Test
  console.log('Step 3: Testing Class Settings and Membership Assignment...')
  // Create a test class
  const testClass = await departmentClassService.addClass(testDeptId, testYearId, 'Section Test-A')
  console.log(`Created test class: "${testClass.name}" (ID: ${testClass.id})`)

  // Save class settings with ranges from saved students:
  // Regular: TEST05R0091 to TEST05R0094 (4 students)
  // Lateral: TEST05L0001 to TEST05L0001 (1 student)
  // Transfer: TEST05T0001 to TEST05T0002 (2 students)
  const configuredClass = await departmentClassService.saveClassSettings(
    testDeptId,
    testYearId,
    testClass.id,
    {
      regularFirstRoll: 'TEST05R0091',
      regularLastRoll: 'TEST05R0094',
      lateralFirstRoll: 'TEST05L0001',
      lateralLastRoll: 'TEST05L0001',
      transferFirstRoll: 'TEST05T0001',
      transferLastRoll: 'TEST05T0002',
    }
  )

  console.log(`Configured class student count: ${configuredClass.studentCount} (expected 7)`)
  if (configuredClass.studentCount !== 7) {
    throw new Error(`Expected 7 students in class, got ${configuredClass.studentCount}`)
  }

  // Retrieve students for class
  const classStudents = await departmentClassService.getStudentsForClass(testDeptId, testClass.id)
  console.log(`Retrieved class students: ${classStudents.length} (expected 7)`)
  if (classStudents.length !== 7) {
    throw new Error(`Expected 7 retrieved students, got ${classStudents.length}`)
  }
  console.log('✓ Class settings and membership verified.\n')

  // 4. Share Tasks between CR and Faculty
  console.log('Step 4: Testing Shared Task Visibility & Submissions between CR and Faculty...')
  // Let's create a shared task for a subject
  // Query an existing subject or create a task with subject_id
  const { data: subjects } = await supabase.from('subjects').select('id, name').limit(1)
  const testSubjectId = subjects?.[0]?.id

  if (testSubjectId) {
    console.log(`Using Subject: "${subjects[0].name}" (ID: ${testSubjectId})`)

    // Create a task as CR with a valid UUID
    const testCrId = crypto.randomUUID()
    const crTask = await taskService.createTask(
      {
        name: 'Verification Test Task by CR',
        description: 'Testing shared task visibility',
        subjectId: testSubjectId,
        dueDate: '2026-10-15',
        assignedTo: 'Faculty Test Reviewer',
      },
      testCrId
    )
    console.log(`Task created by CR: "${crTask.name}" (ID: ${crTask.id})`)

    // Faculty retrieves tasks for this subject ID
    const facultyTasks = await taskService.getTasksBySubject(testSubjectId)
    const foundByFaculty = facultyTasks.find((t) => t.id === crTask.id)
    if (!foundByFaculty) {
      throw new Error('Faculty could not find task created by CR for the subject!')
    }
    console.log(`✓ Faculty successfully retrieved task created by CR for subject "${subjects[0].name}".`)

    // CR also retrieves tasks for their subjects
    const crRetrieved = await taskService.getTasksForSubjects([testSubjectId], testCrId)
    const foundByCR = crRetrieved.find((t) => t.id === crTask.id)
    if (!foundByCR) {
      throw new Error('CR could not find shared task!')
    }
    console.log(`✓ CR successfully retrieved shared task.`)

    // Toggle submission for a student
    const testRoll = 'TEST05R0091'
    const toggle1 = await taskService.toggleTaskSubmission(crTask.id, testRoll, false)
    console.log(`Submission recorded for ${testRoll}: submitted = ${toggle1.submitted}`)
    if (!toggle1.submitted) throw new Error('Failed to record submission')

    // Verify submission is visible across both dashboards via getAllSubmissionsForTasks
    const subs = await taskService.getAllSubmissionsForTasks([crTask.id])
    const studentSub = subs.find((s) => s.rollNumber === testRoll)
    if (!studentSub || !studentSub.submitted) {
      throw new Error('Submission not found in shared submissions query!')
    }
    console.log(`✓ Submission for ${testRoll} confirmed in shared submissions query.`)

    // Faculty edits the task details
    const updatedTask = await taskService.updateTask(crTask.id, {
      name: 'Verification Test Task by CR (Updated by Faculty)',
      dueDate: '2026-10-20',
    })
    console.log(`Task updated by Faculty: "${updatedTask.name}", Due: ${updatedTask.dueDate}`)
    if (updatedTask.dueDate !== '2026-10-20') {
      throw new Error('Task update failed!')
    }

    // Toggle submission off
    const toggle2 = await taskService.toggleTaskSubmission(crTask.id, testRoll, true)
    console.log(`Submission unmark for ${testRoll}: submitted = ${toggle2.submitted}`)
    if (toggle2.submitted) throw new Error('Failed to unmark submission')

    // Cleanup test task
    await supabase.from('tasks').delete().eq('id', crTask.id)
    console.log('✓ Shared task lifecycle and cross-dashboard synchronization verified.')
  } else {
    console.log('No subjects table row found, skipping live subject task verification.')
  }

  // Cleanup test students and class
  await supabase.from('students').delete().in('roll_number', allTestRolls)
  await departmentStudentService.deleteStudentsForYear(testDeptId, testYearId)
  await departmentClassService.deleteClass(testDeptId, testYearId, testClass.id)
  console.log('\n✓ Cleaned up test records from database.')

  console.log('\n=== ALL VERIFICATIONS PASSED SUCCESSFULLY! ===')
}

runVerification().catch((err) => {
  console.error('\n❌ Verification Failed:', err)
  ;(globalThis as any).process?.exit(1)
})
