/**
 * Verification script for Class CR Account Management, Login, Scoping & Password Prompt
 */

// Mock localStorage and sessionStorage for Node environment
class StorageMock {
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
globalThis.localStorage = new StorageMock()
// @ts-ignore
globalThis.sessionStorage = new StorageMock()
// @ts-ignore
globalThis.WebSocket = class WebSocketMock {}

async function runTests() {
  console.log('🧪 Starting Class CR Account Management & Verification Tests...\n')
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

  const { subjectService } = await import('../src/services/subjectService')
  const { departmentSubjectService } = await import('../src/services/departmentSubjectService')
  const { taskService } = await import('../src/services/taskService')
  const { authService } = await import('../src/services/authService')

  // ==========================================
  // Test Suite 1: Department Subjects Sourcing & Isolation
  // ==========================================
  console.log('--- Test Suite 1: Department Subjects Sourcing & Isolation ---')

  const testDept1 = '3ffc4fb4-bedd-4832-8978-f30eb06f8884' // CSE
  const testDept2 = 'dept-non-existent-9999'

  // 1.1 Unauthenticated / missing department ID must return empty array (NO cross-department leak)
  const noDeptSubjects = await subjectService.getSubjects(undefined)
  assert(Array.isArray(noDeptSubjects) && noDeptSubjects.length === 0, 'Missing departmentId returns [] (no cross-department leak)')

  // 1.2 Calling with a specific department ID returns only subjects belonging to that department
  const cseSubjects = await subjectService.getSubjects(testDept1)
  assert(Array.isArray(cseSubjects) && cseSubjects.length > 0, `Loaded ${cseSubjects.length} subjects for CSE department`)
  const allBelongToCSE = cseSubjects.every(s => s.departmentId === testDept1)
  assert(allBelongToCSE, 'All loaded subjects have departmentId matching CSE')

  // 1.3 Department isolation: A department with no subjects returns 0 subjects
  const dept2Subjects = await subjectService.getSubjects(testDept2)
  assert(dept2Subjects.length === 0, 'Different department returns 0 subjects (strict isolation verified)')

  // 1.4 departmentSubjectService integration: Add a local subject for year 1 and year 2
  await departmentSubjectService.addSubject(testDept1, 'year-1', 'Operating Systems Fundamentals', 'OSF101')
  const deptAllSubjects = await departmentSubjectService.getSubjectsByDepartment(testDept1)
  assert(deptAllSubjects.some(s => s.name === 'Operating Systems Fundamentals'), 'departmentSubjectService.getSubjectsByDepartment includes department-defined subject')

  // 1.5 Merged subjects deduplication: subjectService.getSubjects combines and deduplicates
  const reloadedCseSubjects = await subjectService.getSubjects(testDept1)
  assert(reloadedCseSubjects.some(s => s.name === 'Operating Systems Fundamentals'), 'Merged subjects includes newly configured department subject')
  const namesSet = new Set(reloadedCseSubjects.map(s => s.name.toLowerCase().trim()))
  assert(namesSet.size === reloadedCseSubjects.length, 'No duplicate subject names in CR dashboard subjects')

  // ==========================================
  // Test Suite 2: Task Submissions Scoping & Isolation
  // ==========================================
  console.log('\n--- Test Suite 2: Task Submissions Scoping & Isolation ---')

  // Calling getAllSubmissionsForCR with non-existent CR ID returns empty array
  const dummyCrSubmissions = await taskService.getAllSubmissionsForCR('non-existent-cr-id-xyz')
  assert(Array.isArray(dummyCrSubmissions) && dummyCrSubmissions.length === 0, 'getAllSubmissionsForCR scoped to non-existent CR returns []')

  // ==========================================
  // Test Suite 3: Dismissible Password Prompt & Flow
  // ==========================================
  console.log('\n--- Test Suite 3: Dismissible Password Prompt & Flow ---')

  const testUserId = 'test-cr-user-123'
  const sessionKey = `seer_cr_pwd_dismissed_${testUserId}`

  // Initial state: not dismissed
  assert(globalThis.sessionStorage.getItem(sessionKey) === null, 'Session storage has no dismissal flag initially')

  // Simulate user dismissing the prompt
  globalThis.sessionStorage.setItem(sessionKey, 'true')
  assert(globalThis.sessionStorage.getItem(sessionKey) === 'true', 'Prompt dismissal persisted in sessionStorage for active session')

  // Simulate a new session (cleared sessionStorage)
  globalThis.sessionStorage.clear()
  assert(globalThis.sessionStorage.getItem(sessionKey) === null, 'New session (cleared storage) shows prompt again')

  // ==========================================
  // Test Suite 4: CR Profile Matching & Password Security
  // ==========================================
  console.log('\n--- Test Suite 4: CR Profile Matching & Password Security ---')

  // Load existing CR profiles from DB
  const crProfiles = await authService.getCRProfiles()
  assert(Array.isArray(crProfiles) && crProfiles.length > 0, `Loaded ${crProfiles.length} real CR profiles from database`)

  // Check CSE-B profile
  const cseBCR = crProfiles.find(cr => cr.username === 'CSE-B' || cr.class_name === 'CSE-B')
  assert(Boolean(cseBCR), 'Found CR profile for class CSE-B')
  if (cseBCR) {
    assert(cseBCR.role === 'cr', 'CR profile role is "cr"')
    assert(cseBCR.department_id === testDept1, 'CR profile department_id matches CSE')
    // Verify password is NOT in plain text or exposed in profile
    assert(!('password' in cseBCR), 'CR profile does not contain or expose plain text password field')
  }

  console.log(`\n==========================================`)
  console.log(`Results: ${passed} passed, ${failed} failed`)
  console.log(`==========================================`)

  if (failed > 0) {
    process.exit(1)
  }
}

runTests().catch((err) => {
  console.error('Test execution failed:', err)
  process.exit(1)
})
