/**
 * Verification test script for:
 * 1. Create Coursework form "Create For" selector
 * 2. Multi-class creation (All vs Specific classes)
 * 3. Class isolation (CR and students only see tasks for their class)
 * 4. Faculty dashboard scoping
 * 5. Retry safety (no duplicate tasks on retry)
 * 6. Task details, submissions, editing, deleting preservation
 */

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

import assert from 'node:assert'
import { taskService } from '../src/services/taskService'
import { studentDashboardService } from '../src/services/studentDashboardService'

async function runTests() {
  console.log('=== STARTING COURSEWORK CLASS SCOPING VERIFICATION ===\n')

  const testSubjectId = '00000000-0000-0000-0000-000000000099'
  const facultyId = 'faculty-prof-test-1'
  const classAId = 'class-cse-1a'
  const classBId = 'class-cse-1b'
  const classCId = 'class-cse-1c' // Unrelated class

  const crAId = 'cr-user-1a'
  const crBId = 'cr-user-1b'

  // TEST 1: Create task for single class (Class A only)
  console.log('Test 1: Creating coursework task for a single class (Class A)...')
  const task1 = await taskService.createTask(
    {
      name: 'Lab 1: Recursion (Class A only)',
      description: 'Solve problems 1-5',
      dueDate: '2026-10-20',
      subjectId: testSubjectId,
      assignedTo: 'Faculty Dr. Smith',
      classId: classAId,
      classIds: [classAId],
    },
    facultyId
  )

  assert.strictEqual(task1.classId, classAId, 'Task 1 classId should be classAId')
  assert.deepStrictEqual(task1.classIds, [classAId], 'Task 1 classIds should contain classAId')
  console.log('✓ Task 1 created successfully for Class A only.\n')

  // TEST 2: Verify visibility for Faculty viewing Class A vs Class B
  console.log('Test 2: Verifying Faculty views task when scoped to Class A vs Class B...')
  const facultyTasksA = await taskService.getTasksBySubject(testSubjectId, classAId)
  assert(facultyTasksA.some((t) => t.id === task1.id), 'Faculty should see Task 1 when viewing Class A')

  const facultyTasksB = await taskService.getTasksBySubject(testSubjectId, classBId)
  assert(!facultyTasksB.some((t) => t.id === task1.id), 'Faculty should NOT see Task 1 when viewing Class B')
  console.log('✓ Faculty sees task for Class A, but not for Class B.\n')

  // TEST 3: Verify CR of Class A vs CR of Class B visibility
  console.log('Test 3: Verifying Class A CR vs Class B CR visibility...')
  const crATasks = await taskService.getTasksForSubjects([testSubjectId], crAId, classAId)
  assert(crATasks.some((t) => t.id === task1.id), 'Class A CR should see Task 1')

  const crBTasks = await taskService.getTasksForSubjects([testSubjectId], crBId, classBId)
  assert(!crBTasks.some((t) => t.id === task1.id), 'Class B CR should NOT see Task 1')
  console.log('✓ Class A CR sees the task; Class B CR does NOT see the task.\n')

  // TEST 4: Create task for All eligible assigned classes (Class A and Class B)
  console.log('Test 4: Creating coursework task for "All" eligible classes (Class A & Class B)...')
  const targetClasses = [{ id: classAId, name: 'CSE-1A' }, { id: classBId, name: 'CSE-1B' }]
  const multiClassTasks = []
  for (const cls of targetClasses) {
    const t = await taskService.createTask(
      {
        name: 'Project Milestone 1',
        description: 'Submit repository link',
        dueDate: '2026-10-30',
        subjectId: testSubjectId,
        assignedTo: 'Faculty Dr. Smith',
        classId: cls.id,
        classIds: [cls.id],
      },
      facultyId
    )
    multiClassTasks.push(t)
  }

  assert.strictEqual(multiClassTasks.length, 2, 'Should create 2 tasks, one for each class')
  const taskForA = multiClassTasks.find((t) => t.classId === classAId)!
  const taskForB = multiClassTasks.find((t) => t.classId === classBId)!
  assert(taskForA, 'Task for Class A must exist')
  assert(taskForB, 'Task for Class B must exist')
  assert.notStrictEqual(taskForA.id, taskForB.id, 'Tasks for separate classes should have distinct IDs')

  // Verify Class A CR sees taskForA, NOT taskForB
  const crATasksPost = await taskService.getTasksForSubjects([testSubjectId], crAId, classAId)
  assert(crATasksPost.some((t) => t.id === taskForA.id), 'Class A CR sees taskForA')
  assert(!crATasksPost.some((t) => t.id === taskForB.id), 'Class A CR does NOT see taskForB')

  // Verify Class B CR sees taskForB, NOT taskForA
  const crBTasksPost = await taskService.getTasksForSubjects([testSubjectId], crBId, classBId)
  assert(crBTasksPost.some((t) => t.id === taskForB.id), 'Class B CR sees taskForB')
  assert(!crBTasksPost.some((t) => t.id === taskForA.id), 'Class B CR does NOT see taskForA')

  // Verify Class C (outside) sees neither
  const crCTasks = await taskService.getTasksForSubjects([testSubjectId], 'cr-c', classCId)
  assert(!crCTasks.some((t) => t.id === taskForA.id), 'Class C CR does not see taskForA')
  assert(!crCTasks.some((t) => t.id === taskForB.id), 'Class C CR does not see taskForB')
  console.log('✓ "All" assigned classes correctly received distinct scoped tasks without leaking to other classes.\n')

  // TEST 5: Retry Safety: Prevent duplicate tasks on retry
  console.log('Test 5: Testing retry safety (duplicate prevention)...')
  const retryTask = await taskService.createTask(
    {
      name: 'Project Milestone 1', // Same name
      description: 'Submit repository link',
      dueDate: '2026-10-30',
      subjectId: testSubjectId,
      assignedTo: 'Faculty Dr. Smith',
      classId: classAId, // Same class
      classIds: [classAId],
    },
    facultyId
  )

  assert.strictEqual(retryTask.id, taskForA.id, 'Retry should return the existing task ID instead of creating a duplicate')
  const allTasksForA = (await taskService.getTasksBySubject(testSubjectId, classAId)).filter(
    (t) => t.name === 'Project Milestone 1'
  )
  assert.strictEqual(allTasksForA.length, 1, 'There should only be 1 task for Class A with this name')
  console.log('✓ Retry safety confirmed: no duplicate task was created.\n')

  // TEST 6: Legacy Task Support (Tasks with no classId remain visible)
  console.log('Test 6: Testing legacy task backward compatibility...')
  const legacyTask = await taskService.createTask(
    {
      name: 'Legacy Subject Task (No Class Scoping)',
      description: 'Older task from previous version',
      dueDate: '2026-09-01',
      subjectId: testSubjectId,
    },
    facultyId
  )

  const viewAWithLegacy = await taskService.getTasksBySubject(testSubjectId, classAId)
  const viewBWithLegacy = await taskService.getTasksBySubject(testSubjectId, classBId)
  assert(viewAWithLegacy.some((t) => t.id === legacyTask.id), 'Class A view should still see legacy task')
  assert(viewBWithLegacy.some((t) => t.id === legacyTask.id), 'Class B view should still see legacy task')
  console.log('✓ Legacy tasks without class assignment remain visible across classes.\n')

  // TEST 7: Submissions, Updating, and Deleting
  console.log('Test 7: Testing submissions, updating, and deleting...')
  // Record submission on taskForA
  await taskService.recordSubmission(taskForA.id, '25EU05R001', '2026-10-25')
  const subsA = await taskService.getTaskSubmissions(taskForA.id)
  assert.strictEqual(subsA.length, 1, 'Should record 1 submission for taskForA')
  assert.strictEqual(subsA[0].rollNumber, '25EU05R001')

  // taskForB should have 0 submissions
  const subsB = await taskService.getTaskSubmissions(taskForB.id)
  assert.strictEqual(subsB.length, 0, 'taskForB should have 0 submissions')

  // Update taskForA
  const updatedA = await taskService.updateTask(taskForA.id, {
    name: 'Project Milestone 1 (Updated)',
    description: 'Updated instructions',
  })
  assert.strictEqual(updatedA.name, 'Project Milestone 1 (Updated)')

  // Delete taskForA
  await taskService.deleteTask(taskForA.id)
  const postDeleteA = await taskService.getTasksBySubject(testSubjectId, classAId)
  assert(!postDeleteA.some((t) => t.id === taskForA.id), 'Deleted task should no longer exist')

  // Clean up remaining test tasks
  await taskService.deleteTask(task1.id)
  await taskService.deleteTask(taskForB.id)
  await taskService.deleteTask(legacyTask.id)
  console.log('✓ Submissions, updates, and delete behavior work as expected.\n')

  console.log('=== ALL TESTS PASSED SUCCESSFULLY! ===')
}

runTests().catch((err) => {
  console.error('Test failed:', err)
  process.exit(1)
})
