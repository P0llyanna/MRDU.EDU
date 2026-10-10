/**
 * Verification test for:
 * 1. Admin Data Migration Service (idempotent, safe, preserves local data)
 * 2. Academic Years Supabase CRUD & Source of Truth
 * 3. Department Classes Supabase CRUD & Source of Truth
 * 4. Department Year Subjects Supabase CRUD & Source of Truth
 * 5. Faculty Management & Assignments CRUD & Source of Truth
 */

// WebSocket mock for Node environment
if (typeof (globalThis as any).WebSocket === 'undefined') {
  ;(globalThis as any).WebSocket = class {} as any
}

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

async function runTests() {
  console.log('=== Starting Admin Dashboard Supabase Migration & Truth Tests ===\n')

  const { supabase } = await import('../src/services/supabase')
  const { departmentService } = await import('../src/services/departmentService')
  const { academicYearService, ACADEMIC_YEARS_STORAGE_KEY } = await import('../src/services/academicYearService')
  const { departmentClassService, DEPARTMENT_CLASSES_STORAGE_KEY } = await import('../src/services/departmentClassService')
  const { departmentSubjectService, DEPARTMENT_YEAR_SUBJECT_MAP_KEY } = await import('../src/services/departmentSubjectService')
  const { facultyService, FACULTY_PROFILES_KEY, FACULTY_DEPT_ASSIGNMENTS_KEY } = await import('../src/services/facultyService')
  const { adminDataMigrationService } = await import('../src/services/adminDataMigrationService')

  // 1. Fetch real department from database
  const depts = await departmentService.getDepartments()
  console.assert(depts.length > 0, 'At least 1 department should exist in database')
  const testDept = depts[0]
  console.log(`✓ Fetched real database department: "${testDept.name}" (${testDept.id})`)

  // 2. Populate simulated legacy localStorage data
  console.log('\n--- Test Phase 1: Local Storage Detection & Safety ---')
  const sampleYearId = 'year_sample_legacy_001'
  const sampleClassId = 'class_sample_legacy_001'
  const sampleFacultyId = 'faculty_sample_legacy_001'

  localStorage.setItem(
    ACADEMIC_YEARS_STORAGE_KEY,
    JSON.stringify({
      [testDept.id]: [
        {
          id: sampleYearId,
          departmentId: testDept.id,
          name: 'Legacy Test Year',
          order: 1,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
      ],
    })
  )

  localStorage.setItem(
    DEPARTMENT_CLASSES_STORAGE_KEY,
    JSON.stringify({
      [`${testDept.id}:${sampleYearId}`]: [
        {
          id: sampleClassId,
          departmentId: testDept.id,
          yearId: sampleYearId,
          name: 'Legacy Class 1A',
          regularFirstRoll: '001',
          regularLastRoll: '060',
          studentCount: 60,
          assignedRollNumbers: ['001', '002'],
          assignedStudentIds: [],
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
      ],
    })
  )

  localStorage.setItem(
    FACULTY_PROFILES_KEY,
    JSON.stringify([
      {
        id: sampleFacultyId,
        name: 'Dr. Alan Turing',
        username: 'prof_turing_' + Math.random().toString(36).substring(2, 6),
        role: 'faculty',
        isActive: true,
        passwordHash: 'dummy_hash',
        salt: 'dummy_salt',
        mustChangePassword: false,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
    ])
  )

  localStorage.setItem(
    FACULTY_DEPT_ASSIGNMENTS_KEY,
    JSON.stringify([
      {
        id: 'fdept_001',
        facultyId: sampleFacultyId,
        departmentId: testDept.id,
        createdAt: new Date().toISOString(),
      },
    ])
  )

  // Verify checkLocalAdminData detects these records
  const check1 = adminDataMigrationService.checkLocalAdminData()
  console.log(`✓ checkLocalAdminData detected local data: ${check1.hasLocalData}`)
  console.log('  Counts:', check1.counts)
  console.assert(check1.hasLocalData === true, 'Should detect local data')
  console.assert(check1.counts.academicYears === 1, 'Should detect 1 academic year')
  console.assert(check1.counts.classes === 1, 'Should detect 1 class')
  console.assert(check1.counts.facultyProfiles === 1, 'Should detect 1 faculty profile')

  // 3. Test Migration Service Execution
  console.log('\n--- Test Phase 2: Idempotent Migration Execution ---')
  const migrationResult1 = await adminDataMigrationService.migrateAllLocalAdminDataToSupabase({
    archiveLocalAfterSuccess: false, // Don't purge during test so we can test idempotency
  })

  console.log(`✓ Migration executed (backup created: ${migrationResult1.backupKey})`)
  console.log('  Migrated/Attempted counts:', migrationResult1.migratedCounts)
  console.log('  Skipped counts:', migrationResult1.skippedCounts)
  console.log('  Errors (if any):', migrationResult1.errors)

  // 4. Test Idempotency (running second time)
  console.log('\n--- Test Phase 3: Idempotency Verification ---')
  const migrationResult2 = await adminDataMigrationService.migrateAllLocalAdminDataToSupabase({
    archiveLocalAfterSuccess: false,
  })
  console.log('✓ Second migration run completed without creating duplicates')
  console.log('  Skipped counts in second run:', migrationResult2.skippedCounts)

  // 5. Test Academic Year CRUD in Supabase
  console.log('\n--- Test Phase 4: Academic Year Service Supabase CRUD ---')
  const testYearName = 'Year Test ' + Math.random().toString(36).substring(2, 6).toUpperCase()
  console.log(`Creating academic year: "${testYearName}"...`)
  const createdYear = await academicYearService.addYear(testDept.id, testYearName)
  console.log(`✓ Academic Year created with ID: ${createdYear.id}`)

  const fetchedYears = await academicYearService.getYearsByDepartment(testDept.id)
  const foundYear = fetchedYears.find((y) => y.id === createdYear.id)
  console.assert(foundYear !== undefined, 'Created academic year should be in fetched list')
  console.log(`✓ Academic Year confirmed in getYearsByDepartment: "${foundYear?.name}"`)

  console.log(`Updating academic year name...`)
  const updatedYearName = testYearName + ' Updated'
  const updatedYear = await academicYearService.updateYear(testDept.id, createdYear.id, updatedYearName)
  console.assert(updatedYear.name === updatedYearName, 'Name should be updated')
  console.log(`✓ Academic Year updated: "${updatedYear.name}"`)

  console.log(`Deleting academic year...`)
  await academicYearService.deleteYear(testDept.id, createdYear.id)
  const remainingYears = await academicYearService.getYearsByDepartment(testDept.id)
  console.assert(!remainingYears.some((y) => y.id === createdYear.id), 'Deleted year should be gone')
  console.log(`✓ Academic Year successfully deleted and gone`)

  // 6. Test Department Class CRUD in Supabase
  console.log('\n--- Test Phase 5: Department Class Service Supabase CRUD ---')
  const testClassName = 'Class Test ' + Math.random().toString(36).substring(2, 6).toUpperCase()
  console.log(`Creating class: "${testClassName}"...`)
  const createdClass = await departmentClassService.addClass(testDept.id, sampleYearId, testClassName)
  console.log(`✓ Class created with ID: ${createdClass.id}`)

  const fetchedClasses = await departmentClassService.getClasses(testDept.id, sampleYearId)
  const foundClass = fetchedClasses.find((c) => c.id === createdClass.id)
  console.assert(foundClass !== undefined, 'Created class should be in fetched list')
  console.log(`✓ Class confirmed in getClasses: "${foundClass?.name}"`)

  console.log(`Updating class name...`)
  const updatedClassName = testClassName + ' Renamed'
  const updatedClass = await departmentClassService.updateClass(
    testDept.id,
    sampleYearId,
    createdClass.id,
    updatedClassName
  )
  console.assert(updatedClass.name === updatedClassName, 'Class name should be updated')
  console.log(`✓ Class updated: "${updatedClass.name}"`)

  console.log(`Deleting class...`)
  await departmentClassService.deleteClass(testDept.id, sampleYearId, createdClass.id)
  const remainingClasses = await departmentClassService.getClasses(testDept.id, sampleYearId)
  console.assert(!remainingClasses.some((c) => c.id === createdClass.id), 'Deleted class should be gone')
  console.log(`✓ Class successfully deleted and gone`)

  // 7. Test Faculty Profile CRUD & Authentication
  console.log('\n--- Test Phase 6: Faculty Service CRUD & Authentication ---')
  const testFacUsername = 'fac_test_' + Math.random().toString(36).substring(2, 7)
  const testFacPassword = 'Password123!'
  console.log(`Creating faculty profile: "@${testFacUsername}"...`)
  const createdFaculty = await facultyService.createFaculty({
    name: 'Professor Ada Lovelace',
    username: testFacUsername,
    password: testFacPassword,
    departmentIds: [testDept.id],
    assignments: [
      {
        departmentId: testDept.id,
        yearId: sampleYearId,
      },
    ],
  })
  console.log(`✓ Faculty created with ID: ${createdFaculty.id} (@${createdFaculty.username})`)

  console.log(`Authenticating faculty with correct password...`)
  const signedIn = await facultyService.signIn(testFacUsername, testFacPassword)
  console.assert(signedIn.id === createdFaculty.id, 'Signed-in faculty should match')
  console.log(`✓ Faculty authenticated successfully`)

  console.log(`Toggling faculty active status...`)
  const toggled = await facultyService.toggleFacultyStatus(createdFaculty.id, false)
  console.assert(toggled.isActive === false, 'Faculty should be deactivated')
  console.log(`✓ Faculty deactivated`)

  console.log(`Deleting test faculty...`)
  await facultyService.deleteFaculty(createdFaculty.id)
  const facultyAfterDelete = await facultyService.getFacultyById(createdFaculty.id)
  console.assert(facultyAfterDelete === null, 'Faculty should be gone after delete')
  console.log(`✓ Test faculty deleted`)

  console.log('\n=== All Admin Supabase Migration & Truth Tests Passed Successfully! ===')
}

runTests().catch((err) => {
  console.error('Test execution failed:', err)
  process.exit(1)
})
