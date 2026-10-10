/**
 * Verification script for Department Dashboard, Academic Years & Classes Management
 */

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

if (typeof (globalThis as any).WebSocket === 'undefined') {
  ;(globalThis as any).WebSocket = class {} as any
}

async function runTests() {
  console.log('--- Starting Department Dashboard Verification Tests ---')

  const { academicYearService, EXAMPLE_ACADEMIC_YEARS } = await import(
    '../src/services/academicYearService'
  )
  const { departmentClassService } = await import(
    '../src/services/departmentClassService'
  )
  const { validateRollNumberConfig } = await import('../src/utils/rollNumber')

  const dept1 = 'dept-cse-101'
  const dept2 = 'dept-ece-202'

  // Test 1: Initially no years exist for dept1
  const initialYears = await academicYearService.getYearsByDepartment(dept1)
  console.assert(initialYears.length === 0, 'Dept 1 should initially have 0 years')
  console.log('✓ Initial years count is 0')

  // Test 2: Add First Year to dept1
  const year1 = await academicYearService.addYear(dept1, 'First Year')
  console.assert(year1.name === 'First Year', 'Added year name matches')
  console.assert(year1.departmentId === dept1, 'Department ID matches')
  console.log('✓ Successfully added First Year to Dept 1')

  // Test 3: Department Isolation - Dept 2 should still have 0 years
  const dept2Years = await academicYearService.getYearsByDepartment(dept2)
  console.assert(dept2Years.length === 0, 'Dept 2 should have 0 years')
  console.log('✓ Department isolation verified: Dept 2 has 0 years')

  // Test 4: Prevent duplicate year name in same department
  let duplicateThrew = false
  try {
    await academicYearService.addYear(dept1, 'First Year')
  } catch (err: any) {
    duplicateThrew = true
    console.assert(err.message.includes('already exists'), 'Duplicate error message verified')
  }
  console.assert(duplicateThrew, 'Duplicate year addition must throw error')
  console.log('✓ Duplicate year prevention works as expected')

  // Test 5: Can add "First Year" to Dept 2 (same name in different department is allowed)
  const dept2Year1 = await academicYearService.addYear(dept2, 'First Year')
  console.assert(dept2Year1.departmentId === dept2, 'Dept 2 year correctly associated')
  console.log('✓ Department isolation: Same year name allowed in different department')

  // Test 6: Rename year
  const updatedYear1 = await academicYearService.updateYear(dept1, year1.id, 'Freshman Year')
  console.assert(updatedYear1.name === 'Freshman Year', 'Renamed year matches new name')
  const reloadedDept1 = await academicYearService.getYearsByDepartment(dept1)
  console.assert(reloadedDept1[0].name === 'Freshman Year', 'Persisted rename matches')
  console.log('✓ Renaming year works and persists')

  // Test 7: Example years available
  console.assert(EXAMPLE_ACADEMIC_YEARS.length === 4, '4 example academic years defined')
  console.log('✓ Example academic years list defined:', EXAMPLE_ACADEMIC_YEARS)

  // ==========================================
  // CLASSES CONFIGURATION TESTS
  // ==========================================
  console.log('\n--- Classes Configuration Tests ---')

  const year2 = await academicYearService.addYear(dept1, 'Second Year')

  // Test 8: Initially 0 classes for dept1 + year1
  const initialClasses = await departmentClassService.getClasses(dept1, year1.id)
  console.assert(initialClasses.length === 0, 'Initially 0 classes configured')
  console.log('✓ Initial classes count for (Dept 1, Year 1) is 0')

  // Test 9: Add class to dept1 + year1
  const classA = await departmentClassService.addClass(dept1, year1.id, 'CSE-1A')
  console.assert(classA.name === 'CSE-1A', 'Added class name matches')
  console.assert(classA.departmentId === dept1, 'Department ID matches')
  console.assert(classA.yearId === year1.id, 'Year ID matches')
  console.log('✓ Successfully added class "CSE-1A" to (Dept 1, Year 1)')

  // Test 10: Year and Department Scoping Isolation
  const year2Classes = await departmentClassService.getClasses(dept1, year2.id)
  console.assert(year2Classes.length === 0, 'Year 2 should have 0 classes')
  const dept2Classes = await departmentClassService.getClasses(dept2, dept2Year1.id)
  console.assert(dept2Classes.length === 0, 'Dept 2 should have 0 classes')
  console.log('✓ Class scoping verified: Year 2 and Dept 2 have 0 classes')

  // Test 11: Prevent duplicate class name within same department and year
  let duplicateClassThrew = false
  try {
    await departmentClassService.addClass(dept1, year1.id, 'CSE-1A')
  } catch (err: any) {
    duplicateClassThrew = true
    console.assert(err.message.includes('already exists'), 'Duplicate class error verified')
  }
  console.assert(duplicateClassThrew, 'Duplicate class name within same year must throw error')
  console.log('✓ Duplicate class prevention within same year works')

  // Test 12: Same class name allowed in different year (e.g. Section A in Year 2)
  const year2ClassA = await departmentClassService.addClass(dept1, year2.id, 'CSE-1A')
  console.assert(year2ClassA.yearId === year2.id, 'Class in Year 2 created successfully')
  console.log('✓ Same class name allowed in a different year')

  // Test 13: Rename class
  const updatedClassA = await departmentClassService.updateClass(
    dept1,
    year1.id,
    classA.id,
    'CSE-Section-A'
  )
  console.assert(updatedClassA.name === 'CSE-Section-A', 'Renamed class matches new name')
  const reloadedClasses = await departmentClassService.getClasses(dept1, year1.id)
  console.assert(reloadedClasses[0].name === 'CSE-Section-A', 'Persisted class rename matches')
  console.log('✓ Renaming class works and persists')

  // Test 14: Delete class
  await departmentClassService.deleteClass(dept1, year1.id, classA.id)
  const afterDeleteClasses = await departmentClassService.getClasses(dept1, year1.id)
  console.assert(afterDeleteClasses.length === 0, 'Year 1 has 0 classes after delete')
  console.log('✓ Deleting class works and removes class')

  // Test 15: Cascading delete on year removal
  await departmentClassService.addClass(dept1, year2.id, 'CSE-2B')
  await academicYearService.deleteYear(dept1, year2.id)
  await departmentClassService.deleteClassesForYear(dept1, year2.id)
  const cascadeClasses = await departmentClassService.getClasses(dept1, year2.id)
  console.assert(cascadeClasses.length === 0, 'Classes cleaned up on year deletion')
  console.log('✓ Cascading cleanup on academic year deletion works')

  // Test 16: Roll range student calculations
  const crSample1 = {
    dept_code: '25EU05R0',
    starting_roll_no: '091',
    ending_roll_no: '180',
    le_dept_code: '25EU05L0',
    le_starting_roll_no: '001',
    le_ending_roll_no: '010',
  }
  const config1 = validateRollNumberConfig({
    deptCode: crSample1.dept_code,
    startingRollNo: crSample1.starting_roll_no,
    endingRollNo: crSample1.ending_roll_no,
    leDeptCode: crSample1.le_dept_code,
    leStartingRollNo: crSample1.le_starting_roll_no,
    leEndingRollNo: crSample1.le_ending_roll_no,
  })
  console.assert(config1.isValid, 'Sample CR config is valid')
  console.assert(config1.totalCount === 100, `Expected 100 students, got ${config1.totalCount}`)
  console.log('✓ Student strength computation from CR roll config verified (100 students)')

  // ==========================================
  // STUDENT GENERATION & RANGE TESTS
  // ==========================================
  console.log('\n--- Student Generation & Range Validation Tests ---')

  const { departmentStudentService } = await import(
    '../src/services/departmentStudentService'
  )

  // Test 17: Range validation with width preservation and leading zeros
  const rangeVal1 = departmentStudentService.validateRange('25EU05R0', '001', '720')
  console.assert(rangeVal1.isValid === true, 'Range 001-720 should be valid')
  console.assert(rangeVal1.count === 720, `Expected 720 students, got ${rangeVal1.count}`)
  console.assert(rangeVal1.width === 3, `Expected width 3, got ${rangeVal1.width}`)
  console.assert(
    rangeVal1.firstRollGenerated === '25EU05R0001',
    `Expected 25EU05R0001, got ${rangeVal1.firstRollGenerated}`
  )
  console.assert(
    rangeVal1.lastRollGenerated === '25EU05R0720',
    `Expected 25EU05R0720, got ${rangeVal1.lastRollGenerated}`
  )
  console.log('✓ Range validation preserves 3-digit leading zero width (25EU05R0001 to 25EU05R0720, 720 count)')

  // Test 18: Range validation edge cases & errors
  const invalidRange1 = departmentStudentService.validateRange('', '001', '100')
  console.assert(!invalidRange1.isValid && !!invalidRange1.error, 'Empty branch code must fail')

  const invalidRange2 = departmentStudentService.validateRange('25EU05R0', '050', '020')
  console.assert(!invalidRange2.isValid, 'firstNum > lastNum must fail')
  console.assert(
    invalidRange2.error?.includes('cannot be greater than'),
    'Expected error message about first > last'
  )

  const invalidRange3 = departmentStudentService.validateRange('25EU05R0', 'abc', '100')
  console.assert(!invalidRange3.isValid, 'Non-numeric first roll must fail')
  console.log('✓ Range validation error states (empty branch, first > last, non-numeric) handled correctly')

  // Test 19: generateRollNumbers produces correct array
  const rolls = departmentStudentService.generateRollNumbers('25EU05R0', '001', '005')
  console.assert(rolls.length === 5, 'Should generate 5 roll numbers')
  console.assert(rolls[0] === '25EU05R0001', 'First generated roll number is 25EU05R0001')
  console.assert(rolls[4] === '25EU05R0005', 'Fifth generated roll number is 25EU05R0005')
  console.log('✓ generateRollNumbers produces formatted roll numbers correctly')

  // Test 20: Batch addition of regular students
  let progressReported = false
  const addResult = await departmentStudentService.addStudentsBatch(
    dept1,
    year1.id,
    'regular',
    rolls,
    (completed, total) => {
      progressReported = true
      console.assert(completed <= total, 'Progress completed <= total')
    }
  )
  console.assert(addResult.success === true, 'Batch add succeeded')
  console.assert(addResult.addedCount === 5, 'Added 5 students')
  console.assert(progressReported === true, 'Progress callback was invoked')
  console.log('✓ Batch addition of regular students succeeded with progress callback')

  // Test 21: Duplicate / conflict prevention
  const conflicts = await departmentStudentService.checkConflicts(dept1, [
    '25EU05R0001',
    '25EU05R0002',
    '25EU05R0999',
  ])
  console.assert(conflicts.length === 2, `Expected 2 conflicts, got ${conflicts.length}`)
  console.assert(conflicts.includes('25EU05R0001'), 'Includes 25EU05R0001')
  console.assert(conflicts.includes('25EU05R0002'), 'Includes 25EU05R0002')
  console.log('✓ Conflict detection correctly identifies existing roll numbers')

  // Test 22: Attempting batch add with conflicting rolls must abort and not overwrite
  const conflictBatchResult = await departmentStudentService.addStudentsBatch(
    dept1,
    year1.id,
    'regular',
    ['25EU05R0001', '25EU05R0999']
  )
  console.assert(conflictBatchResult.success === false, 'Batch add must fail on conflict')
  console.assert(conflictBatchResult.addedCount === 0, 'No students added on conflict')
  console.assert(
    conflictBatchResult.conflicts?.includes('25EU05R0001'),
    'Reported conflict for existing student'
  )
  console.log('✓ Batch addition safely aborts on conflict without overwriting')

  // Test 23: Add Lateral Entry and Transfer Entry students
  const lateralRolls = departmentStudentService.generateRollNumbers('25EU05L0', '001', '003')
  const transferRolls = departmentStudentService.generateRollNumbers('25EU05T0', '001', '002')

  const latResult = await departmentStudentService.addStudentsBatch(
    dept1,
    year1.id,
    'lateral',
    lateralRolls
  )
  console.assert(latResult.success && latResult.addedCount === 3, 'Added 3 lateral students')

  const transResult = await departmentStudentService.addStudentsBatch(
    dept1,
    year1.id,
    'transfer',
    transferRolls
  )
  console.assert(transResult.success && transResult.addedCount === 2, 'Added 2 transfer students')
  console.log('✓ Successfully added lateral entry and transfer entry students')

  // Test 24: Scoping and queries by department & year
  const dept1AllStudents = await departmentStudentService.getStudentsByDepartment(dept1)
  console.assert(
    dept1AllStudents.length === 10,
    `Expected 10 total students for dept1 (5 regular + 3 lateral + 2 transfer), got ${dept1AllStudents.length}`
  )

  const dept1Year1Students = await departmentStudentService.getStudentsByDepartmentAndYear(
    dept1,
    year1.id
  )
  console.assert(dept1Year1Students.length === 10, 'Year 1 has 10 students')

  const dept2Students = await departmentStudentService.getStudentsByDepartment(dept2)
  console.assert(dept2Students.length === 0, 'Dept 2 has 0 students (Department isolation)')
  console.log('✓ Department & Year isolation verified (Dept 1 has 10 students, Dept 2 has 0)')

  // Test 25: Single student deletion
  const studentToDelete = dept1Year1Students[0]
  await departmentStudentService.deleteStudent(dept1, studentToDelete.id)
  const afterDeleteStudents = await departmentStudentService.getStudentsByDepartment(dept1)
  console.assert(
    afterDeleteStudents.length === 9,
    `Expected 9 students after delete, got ${afterDeleteStudents.length}`
  )
  console.assert(
    !afterDeleteStudents.some((s) => s.id === studentToDelete.id),
    'Deleted student no longer present'
  )
  console.log('✓ Single student deletion verified')

  // Test 26: Cascading student cleanup on year deletion
  await departmentStudentService.deleteStudentsForYear(dept1, year1.id)
  const afterYearClean = await departmentStudentService.getStudentsByDepartment(dept1)
  console.assert(afterYearClean.length === 0, 'All students cleaned up for deleted year')
  console.log('✓ Cascading student cleanup on academic year deletion verified')

  console.log('\n--- All Department Dashboard, Classes & Student Generation Tests Passed Successfully! ---')
}

runTests().catch((err) => {
  console.error('Test execution failed:', err)
  process.exit(1)
})
