import { supabase } from './supabase'
import type {
  FacultyProfile,
  FacultyAssignment,
  CreateFacultyInput,
  UpdateFacultyInput,
  FacultyDashboardData,
} from '../types/faculty'
import { hashPassword, verifyPassword } from '../utils/crypto'
import { departmentService } from './departmentService'
import { academicYearService } from './academicYearService'
import { departmentClassService } from './departmentClassService'
import { departmentSubjectService } from './departmentSubjectService'

const FACULTY_PROFILES_KEY = 'seer_faculty_profiles'
const FACULTY_SESSION_KEY = 'seer_faculty_session'
const FACULTY_DEPT_ASSIGNMENTS_KEY = 'seer_faculty_department_assignments'
const FACULTY_YEAR_ASSIGNMENTS_KEY = 'seer_faculty_year_assignments'
const FACULTY_SUBJ_ASSIGNMENTS_KEY = 'seer_faculty_subject_assignments'
const FACULTY_CLASS_ASSIGNMENTS_KEY = 'seer_faculty_class_assignments'

interface StoredFacultyRecord {
  id: string
  name: string
  username: string
  role: 'faculty'
  isActive: boolean
  passwordHash: string
  salt: string
  mustChangePassword: boolean
  createdAt: string
  updatedAt: string
}

interface StoredDeptAssignment {
  id: string
  facultyId: string
  departmentId: string
  createdAt: string
}

interface StoredYearAssignment {
  id: string
  facultyId: string
  departmentId: string
  yearId: string
  createdAt: string
}

interface StoredSubjAssignment {
  id: string
  facultyId: string
  departmentId: string
  yearId: string
  subjectId: string
  createdAt: string
}

interface StoredClassAssignment {
  id: string
  facultyId: string
  departmentId: string
  yearId: string
  classId: string
  createdAt: string
}

function getStoredProfiles(): StoredFacultyRecord[] {
  try {
    const raw = localStorage.getItem(FACULTY_PROFILES_KEY)
    if (!raw) return []
    return JSON.parse(raw)
  } catch (err) {
    console.error('Failed to parse faculty profiles from storage:', err)
    return []
  }
}

function saveStoredProfiles(profiles: StoredFacultyRecord[]): void {
  try {
    localStorage.setItem(FACULTY_PROFILES_KEY, JSON.stringify(profiles))
  } catch (err) {
    console.error('Failed to save faculty profiles to storage:', err)
  }
}

function getStoredDeptAssignments(): StoredDeptAssignment[] {
  try {
    const raw = localStorage.getItem(FACULTY_DEPT_ASSIGNMENTS_KEY)
    return raw ? JSON.parse(raw) : []
  } catch {
    return []
  }
}

function saveStoredDeptAssignments(items: StoredDeptAssignment[]): void {
  try {
    localStorage.setItem(FACULTY_DEPT_ASSIGNMENTS_KEY, JSON.stringify(items))
  } catch {
    // Ignore
  }
}

function getStoredYearAssignments(): StoredYearAssignment[] {
  try {
    const raw = localStorage.getItem(FACULTY_YEAR_ASSIGNMENTS_KEY)
    return raw ? JSON.parse(raw) : []
  } catch {
    return []
  }
}

function saveStoredYearAssignments(items: StoredYearAssignment[]): void {
  try {
    localStorage.setItem(FACULTY_YEAR_ASSIGNMENTS_KEY, JSON.stringify(items))
  } catch {
    // Ignore
  }
}

function getStoredSubjAssignments(): StoredSubjAssignment[] {
  try {
    const raw = localStorage.getItem(FACULTY_SUBJ_ASSIGNMENTS_KEY)
    return raw ? JSON.parse(raw) : []
  } catch {
    return []
  }
}

function saveStoredSubjAssignments(items: StoredSubjAssignment[]): void {
  try {
    localStorage.setItem(FACULTY_SUBJ_ASSIGNMENTS_KEY, JSON.stringify(items))
  } catch {
    // Ignore
  }
}

function getStoredClassAssignments(): StoredClassAssignment[] {
  try {
    const raw = localStorage.getItem(FACULTY_CLASS_ASSIGNMENTS_KEY)
    return raw ? JSON.parse(raw) : []
  } catch {
    return []
  }
}

function saveStoredClassAssignments(items: StoredClassAssignment[]): void {
  try {
    localStorage.setItem(FACULTY_CLASS_ASSIGNMENTS_KEY, JSON.stringify(items))
  } catch {
    // Ignore
  }
}

function generateId(prefix: string = 'fac'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `${prefix}_${Math.random().toString(36).substring(2, 9)}_${Date.now().toString(36)}`
}

/**
 * Hydrates a stored faculty record with its relationship assignments.
 */
function hydrateFacultyProfile(rec: StoredFacultyRecord): FacultyProfile {
  const deptAssignments = getStoredDeptAssignments().filter((d) => d.facultyId === rec.id)
  const yearAssignments = getStoredYearAssignments().filter((y) => y.facultyId === rec.id)
  const subjAssignments = getStoredSubjAssignments().filter((s) => s.facultyId === rec.id)
  const classAssignments = getStoredClassAssignments().filter((c) => c.facultyId === rec.id)

  const departmentIds = Array.from(new Set(deptAssignments.map((d) => d.departmentId)))
  const yearIds = Array.from(new Set(yearAssignments.map((y) => y.yearId)))
  const subjectIds = Array.from(new Set(subjAssignments.map((s) => s.subjectId)))
  const classIds = Array.from(new Set(classAssignments.map((c) => c.classId)))

  // Build unified assignment list
  const assignments: FacultyAssignment[] = []

  for (const deptId of departmentIds) {
    const dYears = yearAssignments.filter((y) => y.departmentId === deptId)
    for (const y of dYears) {
      const ySubs = subjAssignments.filter((s) => s.departmentId === deptId && s.yearId === y.yearId)
      const yClasses = classAssignments.filter((c) => c.departmentId === deptId && c.yearId === y.yearId)

      for (const s of ySubs) {
        assignments.push({
          departmentId: deptId,
          yearId: y.yearId,
          subjectId: s.subjectId,
        })
      }
      for (const c of yClasses) {
        assignments.push({
          departmentId: deptId,
          yearId: y.yearId,
          classId: c.classId,
        })
      }

      if (ySubs.length === 0 && yClasses.length === 0) {
        assignments.push({
          departmentId: deptId,
          yearId: y.yearId,
        })
      }
    }

    if (dYears.length === 0) {
      assignments.push({
        departmentId: deptId,
        yearId: '',
      })
    }
  }

  return {
    id: rec.id,
    name: rec.name,
    username: rec.username,
    role: 'faculty',
    isActive: rec.isActive,
    passwordHash: rec.passwordHash,
    salt: rec.salt,
    mustChangePassword: rec.mustChangePassword,
    departmentIds,
    yearIds,
    subjectIds,
    classIds,
    assignments,
    createdAt: rec.createdAt,
    updatedAt: rec.updatedAt,
  }
}

export const facultyService = {
  /**
   * Lists all faculty profiles with their assignments.
   */
  async getFacultyList(): Promise<FacultyProfile[]> {
    const records = getStoredProfiles()
    return records
      .map(hydrateFacultyProfile)
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }))
  },

  /**
   * Retrieves a single faculty profile by ID.
   */
  async getFacultyById(id: string): Promise<FacultyProfile | null> {
    if (!id) return null
    const records = getStoredProfiles()
    const rec = records.find((r) => r.id === id)
    if (!rec) return null
    return hydrateFacultyProfile(rec)
  },

  /**
   * Retrieves a faculty profile by username.
   */
  async getFacultyByUsername(username: string): Promise<FacultyProfile | null> {
    const cleanUser = username.trim().toLowerCase()
    if (!cleanUser) return null
    const records = getStoredProfiles()
    const rec = records.find((r) => r.username.toLowerCase() === cleanUser)
    if (!rec) return null
    return hydrateFacultyProfile(rec)
  },

  /**
   * Validates username uniqueness across faculty and CR profiles.
   */
  async checkUsernameUnique(username: string, excludeFacultyId?: string): Promise<boolean> {
    const cleanUser = username.trim().toLowerCase()
    if (!cleanUser) return false

    // 1. Check against faculty profiles
    const facultyRecords = getStoredProfiles()
    const duplicateFaculty = facultyRecords.some(
      (f) => f.username.toLowerCase() === cleanUser && f.id !== excludeFacultyId
    )
    if (duplicateFaculty) {
      return false
    }

    // 2. Check against database CR profiles
    try {
      const { data: cr } = await supabase
        .from('cr_profiles')
        .select('id')
        .ilike('username', cleanUser)
        .maybeSingle()

      if (cr) {
        return false
      }
    } catch {
      // If table unavailable, proceed with faculty check
    }

    return true
  },

  /**
   * Creates a new faculty account with secure PBKDF2 password hashing and relational assignments.
   */
  async createFaculty(input: CreateFacultyInput): Promise<FacultyProfile> {
    const cleanName = input.name?.trim()
    const cleanUsername = input.username?.trim().toLowerCase()
    const rawPassword = input.password

    if (!cleanName) {
      throw new Error('Faculty name cannot be empty.')
    }
    if (!cleanUsername) {
      throw new Error('Username cannot be empty.')
    }
    if (!/^[a-z0-9_.-]{2,50}$/.test(cleanUsername)) {
      throw new Error(
        'Username must be 2-50 characters long and contain only lowercase letters, numbers, hyphens, periods, or underscores.'
      )
    }
    if (!rawPassword || rawPassword.length < 6) {
      throw new Error('Initial password must be at least 6 characters long.')
    }

    const isUnique = await this.checkUsernameUnique(cleanUsername)
    if (!isUnique) {
      throw new Error(`The username "@${cleanUsername}" is already taken. Please choose another username.`)
    }

    if (!input.departmentIds || input.departmentIds.length === 0) {
      throw new Error('At least one department must be assigned to the faculty member.')
    }

    // Hash password with secure PBKDF2
    const { hash, salt } = await hashPassword(rawPassword)

    const facultyId = generateId('faculty')
    const now = new Date().toISOString()

    const newRecord: StoredFacultyRecord = {
      id: facultyId,
      name: cleanName,
      username: cleanUsername,
      role: 'faculty',
      isActive: true,
      passwordHash: hash,
      salt,
      mustChangePassword: false,
      createdAt: now,
      updatedAt: now,
    }

    // Save profile
    const profiles = getStoredProfiles()
    profiles.push(newRecord)
    saveStoredProfiles(profiles)

    // Save relationship assignments
    this.saveAssignmentsForFaculty(facultyId, input.departmentIds, input.assignments)

    return hydrateFacultyProfile(newRecord)
  },

  /**
   * Updates an existing faculty member's profile and assignments.
   */
  async updateFaculty(id: string, input: UpdateFacultyInput): Promise<FacultyProfile> {
    const profiles = getStoredProfiles()
    const index = profiles.findIndex((p) => p.id === id)
    if (index === -1) {
      throw new Error('Faculty account not found.')
    }

    const current = profiles[index]

    let updatedName = current.name
    if (input.name !== undefined) {
      const cleanName = input.name.trim()
      if (!cleanName) {
        throw new Error('Faculty name cannot be empty.')
      }
      updatedName = cleanName
    }

    let updatedUsername = current.username
    if (input.username !== undefined) {
      const cleanUsername = input.username.trim().toLowerCase()
      if (!cleanUsername) {
        throw new Error('Username cannot be empty.')
      }
      if (!/^[a-z0-9_.-]{2,50}$/.test(cleanUsername)) {
        throw new Error(
          'Username must be 2-50 characters long and contain only lowercase letters, numbers, hyphens, periods, or underscores.'
        )
      }
      if (cleanUsername !== current.username.toLowerCase()) {
        const isUnique = await this.checkUsernameUnique(cleanUsername, id)
        if (!isUnique) {
          throw new Error(`The username "@${cleanUsername}" is already taken.`)
        }
        updatedUsername = cleanUsername
      }
    }

    let updatedIsActive = current.isActive
    if (input.isActive !== undefined) {
      updatedIsActive = Boolean(input.isActive)
    }

    let updatedHash = current.passwordHash
    let updatedSalt = current.salt
    if (input.password !== undefined && input.password.trim()) {
      if (input.password.length < 6) {
        throw new Error('Password must be at least 6 characters long.')
      }
      const { hash, salt } = await hashPassword(input.password)
      updatedHash = hash
      updatedSalt = salt
    }

    const updatedRecord: StoredFacultyRecord = {
      ...current,
      name: updatedName,
      username: updatedUsername,
      isActive: updatedIsActive,
      passwordHash: updatedHash,
      salt: updatedSalt,
      updatedAt: new Date().toISOString(),
    }

    profiles[index] = updatedRecord
    saveStoredProfiles(profiles)

    // Update assignments if provided
    if (input.departmentIds && input.assignments) {
      this.saveAssignmentsForFaculty(id, input.departmentIds, input.assignments)
    }

    return hydrateFacultyProfile(updatedRecord)
  },

  /**
   * Helper to persist relational assignments for a faculty member.
   */
  saveAssignmentsForFaculty(
    facultyId: string,
    departmentIds: string[],
    assignments: FacultyAssignment[]
  ): void {
    const now = new Date().toISOString()

    // 1. Department assignments
    const allDepts = getStoredDeptAssignments().filter((d) => d.facultyId !== facultyId)
    const newDepts: StoredDeptAssignment[] = departmentIds.map((deptId) => ({
      id: generateId('fdept'),
      facultyId,
      departmentId: deptId,
      createdAt: now,
    }))
    saveStoredDeptAssignments([...allDepts, ...newDepts])

    // 2. Year assignments
    const allYears = getStoredYearAssignments().filter((y) => y.facultyId !== facultyId)
    const yearSet = new Set<string>()
    const newYears: StoredYearAssignment[] = []
    for (const a of assignments) {
      if (a.yearId) {
        const key = `${a.departmentId}:${a.yearId}`
        if (!yearSet.has(key)) {
          yearSet.add(key)
          newYears.push({
            id: generateId('fyr'),
            facultyId,
            departmentId: a.departmentId,
            yearId: a.yearId,
            createdAt: now,
          })
        }
      }
    }
    saveStoredYearAssignments([...allYears, ...newYears])

    // 3. Subject assignments
    const allSubjs = getStoredSubjAssignments().filter((s) => s.facultyId !== facultyId)
    const subjSet = new Set<string>()
    const newSubjs: StoredSubjAssignment[] = []
    for (const a of assignments) {
      if (a.subjectId && a.yearId) {
        const key = `${a.departmentId}:${a.yearId}:${a.subjectId}`
        if (!subjSet.has(key)) {
          subjSet.add(key)
          newSubjs.push({
            id: generateId('fsub'),
            facultyId,
            departmentId: a.departmentId,
            yearId: a.yearId,
            subjectId: a.subjectId,
            createdAt: now,
          })
        }
      }
    }
    saveStoredSubjAssignments([...allSubjs, ...newSubjs])

    // 4. Class assignments
    const allClasses = getStoredClassAssignments().filter((c) => c.facultyId !== facultyId)
    const classSet = new Set<string>()
    const newClasses: StoredClassAssignment[] = []
    for (const a of assignments) {
      if (a.classId && a.yearId) {
        const key = `${a.departmentId}:${a.yearId}:${a.classId}`
        if (!classSet.has(key)) {
          classSet.add(key)
          newClasses.push({
            id: generateId('fcls'),
            facultyId,
            departmentId: a.departmentId,
            yearId: a.yearId,
            classId: a.classId,
            createdAt: now,
          })
        }
      }
    }
    saveStoredClassAssignments([...allClasses, ...newClasses])
  },

  /**
   * Toggles active/deactivated status for a faculty account.
   */
  async toggleFacultyStatus(id: string, setActive?: boolean): Promise<FacultyProfile> {
    const profiles = getStoredProfiles()
    const index = profiles.findIndex((p) => p.id === id)
    if (index === -1) {
      throw new Error('Faculty account not found.')
    }

    const current = profiles[index]
    const nextStatus = setActive !== undefined ? setActive : !current.isActive

    profiles[index] = {
      ...current,
      isActive: nextStatus,
      updatedAt: new Date().toISOString(),
    }
    saveStoredProfiles(profiles)

    // If deactivated, clear any active session for this user
    if (!nextStatus) {
      const activeSession = this.getCurrentFacultySession()
      if (activeSession && activeSession.id === id) {
        this.clearFacultySession()
      }
    }

    return hydrateFacultyProfile(profiles[index])
  },

  /**
   * Admin resets a faculty member's credentials.
   */
  async resetFacultyPassword(id: string, newPassword: string): Promise<void> {
    if (!newPassword || newPassword.length < 6) {
      throw new Error('New password must be at least 6 characters long.')
    }

    const profiles = getStoredProfiles()
    const index = profiles.findIndex((p) => p.id === id)
    if (index === -1) {
      throw new Error('Faculty account not found.')
    }

    const { hash, salt } = await hashPassword(newPassword)
    profiles[index] = {
      ...profiles[index],
      passwordHash: hash,
      salt,
      mustChangePassword: false,
      updatedAt: new Date().toISOString(),
    }
    saveStoredProfiles(profiles)
  },

  /**
   * Faculty member changes their own password.
   */
  async changeOwnPassword(
    facultyId: string,
    currentPassword: string,
    newPassword: string
  ): Promise<void> {
    if (!currentPassword) {
      throw new Error('Current password is required.')
    }
    if (!newPassword || newPassword.length < 6) {
      throw new Error('New password must be at least 6 characters long.')
    }

    const profiles = getStoredProfiles()
    const index = profiles.findIndex((p) => p.id === facultyId)
    if (index === -1) {
      throw new Error('Faculty account not found.')
    }

    const faculty = profiles[index]
    const isValid = await verifyPassword(currentPassword, faculty.passwordHash, faculty.salt)
    if (!isValid) {
      throw new Error('Current password is incorrect.')
    }

    const { hash, salt } = await hashPassword(newPassword)
    profiles[index] = {
      ...faculty,
      passwordHash: hash,
      salt,
      mustChangePassword: false,
      updatedAt: new Date().toISOString(),
    }
    saveStoredProfiles(profiles)

    // Update active session
    const active = this.getCurrentFacultySession()
    if (active && active.id === facultyId) {
      this.setFacultySession(hydrateFacultyProfile(profiles[index]))
    }
  },

  /**
   * Deletes a faculty member and all their assignments.
   */
  async deleteFaculty(id: string): Promise<void> {
    const profiles = getStoredProfiles()
    const filtered = profiles.filter((p) => p.id !== id)
    if (filtered.length === profiles.length) {
      throw new Error('Faculty account not found.')
    }
    saveStoredProfiles(filtered)

    // Remove assignments
    saveStoredDeptAssignments(getStoredDeptAssignments().filter((d) => d.facultyId !== id))
    saveStoredYearAssignments(getStoredYearAssignments().filter((y) => y.facultyId !== id))
    saveStoredSubjAssignments(getStoredSubjAssignments().filter((s) => s.facultyId !== id))
    saveStoredClassAssignments(getStoredClassAssignments().filter((c) => c.facultyId !== id))

    const activeSession = this.getCurrentFacultySession()
    if (activeSession && activeSession.id === id) {
      this.clearFacultySession()
    }
  },

  /**
   * Authenticates a faculty member using their username and password.
   * Rejects if account is deactivated or credentials are invalid.
   */
  async signIn(username: string, password: string): Promise<FacultyProfile> {
    const cleanUser = username.trim().toLowerCase()
    if (!cleanUser || !password) {
      throw new Error('Please enter both username and password.')
    }

    const profiles = getStoredProfiles()
    const rec = profiles.find((p) => p.username.toLowerCase() === cleanUser)

    if (!rec) {
      throw new Error('Invalid username or password.')
    }

    if (!rec.isActive) {
      throw new Error('This faculty account has been deactivated. Please contact an administrator.')
    }

    const isMatch = await verifyPassword(password, rec.passwordHash, rec.salt)
    if (!isMatch) {
      throw new Error('Invalid username or password.')
    }

    const hydrated = hydrateFacultyProfile(rec)
    this.setFacultySession(hydrated)
    return hydrated
  },

  /**
   * Gets current authenticated faculty session from localStorage.
   */
  getCurrentFacultySession(): FacultyProfile | null {
    try {
      const raw = localStorage.getItem(FACULTY_SESSION_KEY)
      if (!raw) return null
      const parsed = JSON.parse(raw)
      // Check if still exists and active in store
      const profiles = getStoredProfiles()
      const current = profiles.find((p) => p.id === parsed.id)
      if (!current || !current.isActive) {
        this.clearFacultySession()
        return null
      }
      return hydrateFacultyProfile(current)
    } catch {
      return null
    }
  },

  /**
   * Sets current authenticated faculty session.
   */
  setFacultySession(faculty: FacultyProfile): void {
    try {
      localStorage.setItem(FACULTY_SESSION_KEY, JSON.stringify(faculty))
    } catch (err) {
      console.error('Failed to set faculty session:', err)
    }
  },

  /**
   * Clears faculty session upon sign-out.
   */
  clearFacultySession(): void {
    try {
      localStorage.removeItem(FACULTY_SESSION_KEY)
    } catch {
      // Ignore
    }
  },

  /**
   * Backend authorization verification: ensures faculty member is assigned to the department.
   */
  async verifyDepartmentAccess(facultyId: string, departmentId: string): Promise<boolean> {
    const faculty = await this.getFacultyById(facultyId)
    if (!faculty || !faculty.isActive) return false
    return faculty.departmentIds.includes(departmentId)
  },

  /**
   * Backend authorization verification: ensures faculty member is assigned to the subject.
   */
  async verifySubjectAccess(facultyId: string, subjectId: string): Promise<boolean> {
    const faculty = await this.getFacultyById(facultyId)
    if (!faculty || !faculty.isActive) return false
    return faculty.subjectIds.includes(subjectId)
  },

  /**
   * Backend authorization verification: ensures faculty member is assigned to the class.
   */
  async verifyClassAccess(facultyId: string, classId: string): Promise<boolean> {
    const faculty = await this.getFacultyById(facultyId)
    if (!faculty || !faculty.isActive) return false
    return faculty.classIds.includes(classId)
  },

  /**
   * Fetches only the authorized data for the signed-in faculty dashboard.
   * Faculty cannot view or edit any unassigned departments, years, subjects, or classes.
   */
  async getAuthorizedDashboardData(facultyId: string): Promise<FacultyDashboardData> {
    const faculty = await this.getFacultyById(facultyId)
    if (!faculty) {
      throw new Error('Faculty profile not found.')
    }
    if (!faculty.isActive) {
      throw new Error('This faculty account has been deactivated. Please contact an administrator.')
    }

    // 1. Fetch authorized departments
    const allDepts = await departmentService.getDepartments()
    const authorizedDepartments = allDepts
      .filter((d) => faculty.departmentIds.includes(d.id))
      .map((d) => ({ id: d.id, name: d.name }))

    // 2. Fetch authorized years
    const authorizedYears: { id: string; departmentId: string; name: string }[] = []
    for (const dept of authorizedDepartments) {
      const deptYears = await academicYearService.getYearsByDepartment(dept.id)
      for (const y of deptYears) {
        if (faculty.yearIds.includes(y.id)) {
          authorizedYears.push({
            id: y.id,
            departmentId: dept.id,
            name: y.name,
          })
        }
      }
    }

    // 3. Fetch authorized subjects
    const authorizedSubjects: {
      id: string
      departmentId: string
      yearId: string
      name: string
      code: string | null
    }[] = []

    for (const yr of authorizedYears) {
      const subjectsForYear = await departmentSubjectService.getSubjects(yr.departmentId, yr.id)
      for (const sub of subjectsForYear) {
        if (faculty.subjectIds.includes(sub.id)) {
          authorizedSubjects.push({
            id: sub.id,
            departmentId: yr.departmentId,
            yearId: yr.id,
            name: sub.name,
            code: sub.code || null,
          })
        }
      }
    }

    // 4. Fetch authorized classes
    const authorizedClasses: {
      id: string
      departmentId: string
      yearId: string
      name: string
      studentCount?: number
    }[] = []

    for (const yr of authorizedYears) {
      const classesForYear = await departmentClassService.getClasses(yr.departmentId, yr.id)
      for (const cls of classesForYear) {
        if (faculty.classIds.includes(cls.id)) {
          authorizedClasses.push({
            id: cls.id,
            departmentId: yr.departmentId,
            yearId: yr.id,
            name: cls.name,
            studentCount: cls.studentCount || 0,
          })
        }
      }
    }

    return {
      faculty,
      departments: authorizedDepartments,
      years: authorizedYears,
      subjects: authorizedSubjects,
      classes: authorizedClasses,
    }
  },
}
