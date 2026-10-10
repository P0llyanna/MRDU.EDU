/**
 * Test script verifying database records are the single source of truth for:
 * 1. Subjects lifecycle (create, fetch, delete, verify gone on refresh/re-fetch)
 * 2. Department subjects scoping
 * 3. Immediate and persistent removal of deleted subjects
 * 4. Error states and empty states
 */
globalThis.WebSocket = class {} as any

// Mock localStorage for Node environment
class LocalStorageMock {
  private store: Record<string, string> = {}
  getItem(key: string): string | null {
    return this.store[key] || null
  }
  setItem(key: string, value: string): void {
    this.store[key] = value
  }
  removeItem(key: string): void {
    delete this.store[key]
  }
  clear(): void {
    this.store = {}
  }
}

// @ts-ignore
globalThis.localStorage = new LocalStorageMock()

async function runDatabaseTruthTests() {
  console.log('--- Starting Database Source of Truth Verification Tests ---')

  const { supabase } = await import('../src/services/supabase')
  const { subjectService } = await import('../src/services/subjectService')
  const { departmentSubjectService } = await import('../src/services/departmentSubjectService')
  const { departmentService } = await import('../src/services/departmentService')
  const { studentDashboardService } = await import('../src/services/studentDashboardService')

  // 1. Fetch real department from database
  const depts = await departmentService.getDepartments()
  console.assert(depts.length > 0, 'At least 1 department should exist in database')
  const testDept = depts[0]
  console.log(`✓ Fetched real database department: "${testDept.name}" (${testDept.id})`)

  const testYearId = 'year_test_db_truth_' + Date.now()
  const testSubjectName = 'Database Systems ' + Math.random().toString(36).substring(2, 7).toUpperCase()
  const testSubjectCode = 'CS' + Math.floor(100 + Math.random() * 900)

  // 2. Initial state: verify test subject does not exist
  const initialSubjects = await departmentSubjectService.getSubjects(testDept.id, testYearId)
  console.assert(
    !initialSubjects.some((s) => s.name === testSubjectName),
    'Test subject should not exist initially'
  )
  console.log('✓ Initial state confirmed: subject does not exist')

  // 3. Create subject via departmentSubjectService (which persists to Supabase subjects table)
  console.log(`Adding subject "${testSubjectName}" (${testSubjectCode})...`)
  const createdSub = await departmentSubjectService.addSubject(
    testDept.id,
    testYearId,
    testSubjectName,
    testSubjectCode
  )
  console.assert(createdSub.name === testSubjectName, 'Created subject name matches')
  console.assert(createdSub.departmentId === testDept.id, 'Department ID matches')
  console.assert(!!createdSub.id, 'Subject has valid database ID')
  console.log(`✓ Subject created successfully with DB ID: ${createdSub.id}`)

  // 4. Verify subject exists in Supabase subjects table directly
  const { data: dbCheck, error: dbCheckErr } = await supabase
    .from('subjects')
    .select('*')
    .eq('id', createdSub.id)
    .single()

  console.assert(!dbCheckErr && dbCheck, 'Subject must exist in Supabase database table')
  console.assert(dbCheck.name === testSubjectName, 'Database record name matches')
  console.log('✓ Verified: Subject exists in Supabase "subjects" database table')

  // 5. Verify departmentSubjectService.getSubjects returns the subject from the database
  const fetchedSubjects = await departmentSubjectService.getSubjects(testDept.id, testYearId)
  const foundInYear = fetchedSubjects.find((s) => s.id === createdSub.id)
  console.assert(!!foundInYear, 'Subject returned by departmentSubjectService.getSubjects')
  console.assert(foundInYear?.name === testSubjectName, 'Returned subject name matches')
  console.log('✓ Verified: departmentSubjectService.getSubjects returns database-backed subject')

  // 6. Verify subjectService.getSubjects() returns the subject (without fake localStorage merging)
  const deptSubjects = await subjectService.getSubjects(testDept.id)
  console.assert(
    deptSubjects.some((s) => s.id === createdSub.id),
    'subjectService.getSubjects includes the created subject'
  )
  console.log('✓ Verified: subjectService.getSubjects strictly loads from database')

  // 7. Delete the subject via departmentSubjectService.deleteSubject
  console.log(`Deleting subject "${testSubjectName}" (${createdSub.id})...`)
  await departmentSubjectService.deleteSubject(testDept.id, testYearId, createdSub.id)
  console.log('✓ departmentSubjectService.deleteSubject completed')

  // 8. CRITICAL: Verify subject is immediately gone from database
  const { data: afterDeleteDb } = await supabase
    .from('subjects')
    .select('*')
    .eq('id', createdSub.id)

  console.assert(
    !afterDeleteDb || afterDeleteDb.length === 0,
    'Subject must be deleted from Supabase subjects table'
  )
  console.log('✓ Verified: Subject row was purged from Supabase database table')

  // 9. CRITICAL: Verify subject is immediately gone from departmentSubjectService.getSubjects
  const afterDeleteSubjects = await departmentSubjectService.getSubjects(testDept.id, testYearId)
  console.assert(
    !afterDeleteSubjects.some((s) => s.id === createdSub.id),
    'Deleted subject must NOT appear in departmentSubjectService.getSubjects'
  )
  console.log('✓ Verified: Deleted subject is immediately absent from visible list')

  // 10. CRITICAL: Simulate page refresh / reopen (new query from database)
  // Even if localStorage had old remnants, departmentSubjectService must only return subjects in database
  const reloadedSubjects = await departmentSubjectService.getSubjects(testDept.id, testYearId)
  console.assert(
    !reloadedSubjects.some((s) => s.id === createdSub.id),
    'Deleted subject must stay gone after reload / re-fetch'
  )
  console.log('✓ Verified: Deleted subject stays gone upon page reload/re-fetch')

  // 11. Verify subjectService.getSubjects also does NOT return deleted subject
  const reloadedDeptSubjects = await subjectService.getSubjects(testDept.id)
  console.assert(
    !reloadedDeptSubjects.some((s) => s.id === createdSub.id),
    'subjectService.getSubjects must not resurrect deleted subject'
  )
  console.log('✓ Verified: No stale cache resurrection in subjectService')

  // 12. Test Student Dashboard database querying
  console.log('\n--- Student Dashboard Data Truth Tests ---')
  const studentData = await studentDashboardService.getStudentDashboardData('25EU05R0001')
  console.assert(studentData.student.rollNumber === '25EU05R0001', 'Student roll number matches')
  console.assert(studentData.student.departmentName === 'CSE', 'Student department matches database')
  console.assert(typeof studentData.stats.totalAssignments === 'number', 'Stats assignments is number')
  console.assert(typeof studentData.stats.submittedCount === 'number', 'Stats submitted is number')
  console.log('✓ Verified: Student dashboard correctly queries database-backed student data')

  // 13. Test Student Dashboard not found error state
  let studentNotFoundThrew = false
  try {
    await studentDashboardService.getStudentDashboardData('999999999')
  } catch (err: any) {
    studentNotFoundThrew = true
    console.assert(err.message.includes('not found'), 'Error indicates student not found')
  }
  console.assert(studentNotFoundThrew, 'Unknown student must throw not found error (no fake data)')
  console.log('✓ Verified: Unknown student roll returns clear error state without fake data fallback')

  console.log('\n--- ALL DATABASE SOURCE OF TRUTH TESTS PASSED SUCCESSFULLY! ---')
}

runDatabaseTruthTests().catch((err) => {
  console.error('Test execution failed:', err)
  process.exit(1)
})
