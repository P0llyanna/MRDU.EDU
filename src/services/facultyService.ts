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

export const FACULTY_PROFILES_KEY = 'seer_faculty_profiles'
export const FACULTY_SESSION_KEY = 'seer_faculty_session'
export const FACULTY_DEPT_ASSIGNMENTS_KEY = 'seer_faculty_department_assignments'
export const FACULTY_YEAR_ASSIGNMENTS_KEY = 'seer_faculty_year_assignments'
export const FACULTY_SUBJ_ASSIGNMENTS_KEY = 'seer_faculty_subject_assignments'
export const FACULTY_CLASS_ASSIGNMENTS_KEY = 'seer_faculty_class_assignments'

export interface StoredFacultyRecord {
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

export interface StoredDeptAssignment {
  id: string
  facultyId: string
  departmentId: string
  createdAt: string
}

export interface StoredYearAssignment {
  id: string
  facultyId: string
  departmentId: string
  yearId: string
  createdAt: string
}

export interface StoredSubjAssignment {
  id: string
  facultyId: string
  departmentId: string
  yearId: string
  subjectId: string
  createdAt: string
}

export interface StoredClassAssignment {
  id: string
  facultyId: string
  departmentId: string
  yearId: string
  classId: string
  createdAt: string
}

export function getStoredProfiles(): StoredFacultyRecord[] {
  try {
    if (typeof localStorage === 'undefined') return []
    const raw = localStorage.getItem(FACULTY_PROFILES_KEY)
    if (!raw) return []
    return JSON.parse(raw)
  } catch (err) {
    console.error('Failed to parse faculty profiles from storage:', err)
    return []
  }
}

export function saveStoredProfiles(profiles: StoredFacultyRecord[]): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(FACULTY_PROFILES_KEY, JSON.stringify(profiles))
    }
  } catch (err) {
    console.error('Failed to save faculty profiles to storage:', err)
  }
}

export function getStoredDeptAssignments(): StoredDeptAssignment[] {
  try {
    if (typeof localStorage === 'undefined') return []
    const raw = localStorage.getItem(FACULTY_DEPT_ASSIGNMENTS_KEY)
    return raw ? JSON.parse(raw) : []
  } catch {
    return []
  }
}

export function saveStoredDeptAssignments(items: StoredDeptAssignment[]): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(FACULTY_DEPT_ASSIGNMENTS_KEY, JSON.stringify(items))
    }
  } catch {
    // Ignore
  }
}

export function getStoredYearAssignments(): StoredYearAssignment[] {
  try {
    if (typeof localStorage === 'undefined') return []
    const raw = localStorage.getItem(FACULTY_YEAR_ASSIGNMENTS_KEY)
    return raw ? JSON.parse(raw) : []
  } catch {
    return []
  }
}

export function saveStoredYearAssignments(items: StoredYearAssignment[]): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(FACULTY_YEAR_ASSIGNMENTS_KEY, JSON.stringify(items))
    }
  } catch {
    // Ignore
  }
}

export function getStoredSubjAssignments(): StoredSubjAssignment[] {
  try {
    if (typeof localStorage === 'undefined') return []
    const raw = localStorage.getItem(FACULTY_SUBJ_ASSIGNMENTS_KEY)
    return raw ? JSON.parse(raw) : []
  } catch {
    return []
  }
}

export function saveStoredSubjAssignments(items: StoredSubjAssignment[]): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(FACULTY_SUBJ_ASSIGNMENTS_KEY, JSON.stringify(items))
    }
  } catch {
    // Ignore
  }
}

export function getStoredClassAssignments(): StoredClassAssignment[] {
  try {
    if (typeof localStorage === 'undefined') return []
    const raw = localStorage.getItem(FACULTY_CLASS_ASSIGNMENTS_KEY)
    return raw ? JSON.parse(raw) : []
  } catch {
    return []
  }
}

export function saveStoredClassAssignments(items: StoredClassAssignment[]): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(FACULTY_CLASS_ASSIGNMENTS_KEY, JSON.stringify(items))
    }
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
export function hydrateFacultyProfile(
  rec: StoredFacultyRecord,
  deptAssignments: StoredDeptAssignment[] = getStoredDeptAssignments(),
  yearAssignments: StoredYearAssignment[] = getStoredYearAssignments(),
  subjAssignments: StoredSubjAssignment[] = getStoredSubjAssignments(),
  classAssignments: StoredClassAssignment[] = getStoredClassAssignments()
): FacultyProfile {
  const dAssocs = deptAssignments.filter((d) => d.facultyId === rec.id)
  const yAssocs = yearAssignments.filter((y) => y.facultyId === rec.id)
  const sAssocs = subjAssignments.filter((s) => s.facultyId === rec.id)
  const cAssocs = classAssignments.filter((c) => c.facultyId === rec.id)

  const departmentIds = Array.from(new Set(dAssocs.map((d) => d.departmentId)))
  const yearIds = Array.from(new Set(yAssocs.map((y) => y.yearId)))
  const subjectIds = Array.from(new Set(sAssocs.map((s) => s.subjectId)))
  const classIds = Array.from(new Set(cAssocs.map((c) => c.classId)))

  // Build unified assignment list
  const assignments: FacultyAssignment[] = []

  for (const deptId of departmentIds) {
    const dYears = yAssocs.filter((y) => y.departmentId === deptId)

    for (const y of dYears) {
      const ySubs = sAssocs.filter((s) => s.departmentId === deptId && s.yearId === y.yearId)
      const yClasses = cAssocs.filter((c) => c.departmentId === deptId && c.yearId === y.yearId)

      for (const s of ySubs) {
        if (yClasses.length > 0) {
          for (const c of yClasses) {
            assignments.push({
              departmentId: deptId,
              yearId: y.yearId,
              subjectId: s.subjectId,
              classId: c.classId,
            })
          }
        } else {
          assignments.push({
            departmentId: deptId,
            yearId: y.yearId,
            subjectId: s.subjectId,
          })
        }
      }

      if (ySubs.length === 0 && yClasses.length > 0) {
        for (const c of yClasses) {
          assignments.push({
            departmentId: deptId,
            yearId: y.yearId,
            classId: c.classId,
          })
        }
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
   * Supabase database is the primary source of truth.
   */
  async getFacultyList(): Promise<FacultyProfile[]> {
    try {
      const [profilesRes, deptsRes, yearsRes, subjsRes, classesRes] = await Promise.all([
        supabase.from('faculty_profiles').select('*').order('name', { ascending: true }),
        supabase.from('faculty_department_assignments').select('*'),
        supabase.from('faculty_year_assignments').select('*'),
        supabase.from('faculty_subject_assignments').select('*'),
        supabase.from('faculty_class_assignments').select('*'),
      ])

      if (!profilesRes.error && profilesRes.data) {
        const deptAssocs: StoredDeptAssignment[] = (deptsRes.data || []).map((r: any) => ({
          id: r.id,
          facultyId: r.faculty_id,
          departmentId: r.department_id,
          createdAt: r.created_at,
        }))
        const yearAssocs: StoredYearAssignment[] = (yearsRes.data || []).map((r: any) => ({
          id: r.id,
          facultyId: r.faculty_id,
          departmentId: r.department_id,
          yearId: r.year_id,
          createdAt: r.created_at,
        }))
        const subjAssocs: StoredSubjAssignment[] = (subjsRes.data || []).map((r: any) => ({
          id: r.id,
          facultyId: r.faculty_id,
          departmentId: r.department_id,
          yearId: r.year_id,
          subjectId: r.subject_id,
          createdAt: r.created_at,
        }))
        const classAssocs: StoredClassAssignment[] = (classesRes.data || []).map((r: any) => ({
          id: r.id,
          facultyId: r.faculty_id,
          departmentId: r.department_id,
          yearId: r.year_id,
          classId: r.class_id,
          createdAt: r.created_at,
        }))

        return profilesRes.data
          .map((row: any) => {
            const rec: StoredFacultyRecord = {
              id: row.id,
              name: row.name,
              username: row.username,
              role: 'faculty',
              isActive: row.is_active,
              passwordHash: row.password_hash || '',
              salt: row.salt || '',
              mustChangePassword: row.must_change_password ?? false,
              createdAt: row.created_at,
              updatedAt: row.updated_at,
            }
            return hydrateFacultyProfile(rec, deptAssocs, yearAssocs, subjAssocs, classAssocs)
          })
          .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }))
      }
    } catch (err) {
      console.warn('[FacultyService] Database list error, falling back to storage:', err)
    }

    // Fallback if table not ready
    const records = getStoredProfiles()
    return records
      .map((r) => hydrateFacultyProfile(r))
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }))
  },

  /**
   * Retrieves a single faculty profile by ID.
   * Supabase database is the primary source of truth.
   */
  async getFacultyById(id: string): Promise<FacultyProfile | null> {
    if (!id) return null
    try {
      const { data: row, error } = await supabase
        .from('faculty_profiles')
        .select('*')
        .eq('id', id)
        .maybeSingle()

      if (!error && row) {
        const [deptsRes, yearsRes, subjsRes, classesRes] = await Promise.all([
          supabase.from('faculty_department_assignments').select('*').eq('faculty_id', id),
          supabase.from('faculty_year_assignments').select('*').eq('faculty_id', id),
          supabase.from('faculty_subject_assignments').select('*').eq('faculty_id', id),
          supabase.from('faculty_class_assignments').select('*').eq('faculty_id', id),
        ])

        const deptAssocs: StoredDeptAssignment[] = (deptsRes.data || []).map((r: any) => ({
          id: r.id,
          facultyId: r.faculty_id,
          departmentId: r.department_id,
          createdAt: r.created_at,
        }))
        const yearAssocs: StoredYearAssignment[] = (yearsRes.data || []).map((r: any) => ({
          id: r.id,
          facultyId: r.faculty_id,
          departmentId: r.department_id,
          yearId: r.year_id,
          createdAt: r.created_at,
        }))
        const subjAssocs: StoredSubjAssignment[] = (subjsRes.data || []).map((r: any) => ({
          id: r.id,
          facultyId: r.faculty_id,
          departmentId: r.department_id,
          yearId: r.year_id,
          subjectId: r.subject_id,
          createdAt: r.created_at,
        }))
        const classAssocs: StoredClassAssignment[] = (classesRes.data || []).map((r: any) => ({
          id: r.id,
          facultyId: r.faculty_id,
          departmentId: r.department_id,
          yearId: r.year_id,
          classId: r.class_id,
          createdAt: r.created_at,
        }))

        const rec: StoredFacultyRecord = {
          id: row.id,
          name: row.name,
          username: row.username,
          role: 'faculty',
          isActive: row.is_active,
          passwordHash: row.password_hash || '',
          salt: row.salt || '',
          mustChangePassword: row.must_change_password ?? false,
          createdAt: row.created_at,
          updatedAt: row.updated_at,
        }
        return hydrateFacultyProfile(rec, deptAssocs, yearAssocs, subjAssocs, classAssocs)
      }
    } catch {
      // Fallback
    }

    const all = await this.getFacultyList()
    return all.find((f) => f.id === id) || null
  },

  /**
   * Retrieves a faculty profile by username.
   * Supabase database is the primary source of truth.
   */
  async getFacultyByUsername(username: string): Promise<FacultyProfile | null> {
    const cleanUser = username.trim().toLowerCase()
    if (!cleanUser) return null
    try {
      const { data: row, error } = await supabase
        .from('faculty_profiles')
        .select('*')
        .ilike('username', cleanUser)
        .maybeSingle()

      if (!error && row) {
        return this.getFacultyById(row.id)
      }
    } catch {
      // Fallback
    }

    const all = await this.getFacultyList()
    return all.find((f) => f.username.toLowerCase() === cleanUser) || null
  },

  /**
   * Validates username uniqueness across faculty and CR profiles.
   */
  async checkUsernameUnique(username: string, excludeFacultyId?: string): Promise<boolean> {
    const cleanUser = username.trim().toLowerCase()
    if (!cleanUser) return false

    // 1. Check against faculty profiles in Supabase
    try {
      let query = supabase
        .from('faculty_profiles')
        .select('id')
        .ilike('username', cleanUser)
      if (excludeFacultyId) {
        query = query.neq('id', excludeFacultyId)
      }
      const { data } = await query.maybeSingle()
      if (data) return false
    } catch {
      // Fallback
    }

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
   * Persists directly to Supabase public.faculty_profiles and assignment relationship tables.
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

    // Persist to Supabase
    try {
      const { data: createdProfile, error: profileErr } = await supabase
        .from('faculty_profiles')
        .insert({
          id: facultyId,
          name: cleanName,
          username: cleanUsername,
          role: 'faculty',
          is_active: true,
          password_hash: hash,
          salt,
          must_change_password: false,
          created_at: now,
          updated_at: now,
        })
        .select()
        .single()

      if (!profileErr && createdProfile) {
        await this.saveAssignmentsForFaculty(facultyId, input.departmentIds, input.assignments)
        return (await this.getFacultyById(facultyId)) || hydrateFacultyProfile(newRecord)
      }

      if (profileErr && profileErr.code !== 'PGRST205') {
        throw new Error(`Failed to save faculty profile to database: ${profileErr.message}`)
      }
    } catch (err: any) {
      if (err.message && !err.message.includes('PGRST205')) {
        throw err
      }
    }

    // Fallback
    const profiles = getStoredProfiles()
    profiles.push(newRecord)
    saveStoredProfiles(profiles)
    await this.saveAssignmentsForFaculty(facultyId, input.departmentIds, input.assignments)

    return hydrateFacultyProfile(newRecord)
  },

  /**
   * Updates an existing faculty member's profile and assignments.
   * Persists directly to Supabase public.faculty_profiles.
   */
  async updateFaculty(id: string, input: UpdateFacultyInput): Promise<FacultyProfile> {
    const existing = await this.getFacultyById(id)
    if (!existing) {
      throw new Error('Faculty account not found.')
    }

    let updatedName = existing.name
    if (input.name !== undefined) {
      const cleanName = input.name.trim()
      if (!cleanName) {
        throw new Error('Faculty name cannot be empty.')
      }
      updatedName = cleanName
    }

    let updatedUsername = existing.username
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
      if (cleanUsername !== existing.username.toLowerCase()) {
        const isUnique = await this.checkUsernameUnique(cleanUsername, id)
        if (!isUnique) {
          throw new Error(`The username "@${cleanUsername}" is already taken.`)
        }
        updatedUsername = cleanUsername
      }
    }

    let updatedIsActive = existing.isActive
    if (input.isActive !== undefined) {
      updatedIsActive = Boolean(input.isActive)
    }

    let updatedHash = existing.passwordHash
    let updatedSalt = existing.salt
    if (input.password !== undefined && input.password.trim()) {
      if (input.password.length < 6) {
        throw new Error('Password must be at least 6 characters long.')
      }
      const { hash, salt } = await hashPassword(input.password)
      updatedHash = hash
      updatedSalt = salt
    }

    const now = new Date().toISOString()

    try {
      const { error: updateErr } = await supabase
        .from('faculty_profiles')
        .update({
          name: updatedName,
          username: updatedUsername,
          is_active: updatedIsActive,
          password_hash: updatedHash,
          salt: updatedSalt,
          updated_at: now,
        })
        .eq('id', id)

      if (!updateErr) {
        if (input.departmentIds && input.assignments) {
          await this.saveAssignmentsForFaculty(id, input.departmentIds, input.assignments)
        }
        return (await this.getFacultyById(id))!
      }

      if (updateErr && updateErr.code !== 'PGRST205') {
        throw new Error(`Failed to update faculty profile in database: ${updateErr.message}`)
      }
    } catch (err: any) {
      if (err.message && !err.message.includes('PGRST205')) {
        throw err
      }
    }

    // Fallback
    const profiles = getStoredProfiles()
    const index = profiles.findIndex((p) => p.id === id)
    if (index !== -1) {
      profiles[index] = {
        ...profiles[index],
        name: updatedName,
        username: updatedUsername,
        isActive: updatedIsActive,
        passwordHash: updatedHash || profiles[index].passwordHash,
        salt: updatedSalt || profiles[index].salt,
        updatedAt: now,
      }
      saveStoredProfiles(profiles)
    }

    if (input.departmentIds && input.assignments) {
      await this.saveAssignmentsForFaculty(id, input.departmentIds, input.assignments)
    }

    return (await this.getFacultyById(id))!
  },

  /**
   * Helper to persist relational assignments for a faculty member.
   * Persists to Supabase relationship tables with safe fallback.
   */
  async saveAssignmentsForFaculty(
    facultyId: string,
    departmentIds: string[],
    assignments: FacultyAssignment[]
  ): Promise<void> {
    const now = new Date().toISOString()

    // 1. Prepare department records
    const deptRows = departmentIds.map((deptId) => ({
      faculty_id: facultyId,
      department_id: deptId,
      created_at: now,
    }))

    // 2. Prepare year records
    const yearSet = new Set<string>()
    const yearRows: any[] = []
    for (const a of assignments) {
      if (a.yearId) {
        const key = `${a.departmentId}:${a.yearId}`
        if (!yearSet.has(key)) {
          yearSet.add(key)
          yearRows.push({
            faculty_id: facultyId,
            department_id: a.departmentId,
            year_id: a.yearId,
            created_at: now,
          })
        }
      }
    }

    // 3. Prepare subject records
    const subjSet = new Set<string>()
    const subjRows: any[] = []
    for (const a of assignments) {
      if (a.subjectId && a.yearId) {
        const key = `${a.departmentId}:${a.yearId}:${a.subjectId}`
        if (!subjSet.has(key)) {
          subjSet.add(key)
          subjRows.push({
            faculty_id: facultyId,
            department_id: a.departmentId,
            year_id: a.yearId,
            subject_id: a.subjectId,
            created_at: now,
          })
        }
      }
    }

    // 4. Prepare class records
    const classSet = new Set<string>()
    const classRows: any[] = []
    for (const a of assignments) {
      if (a.classId && a.yearId) {
        const key = `${a.departmentId}:${a.yearId}:${a.classId}`
        if (!classSet.has(key)) {
          classSet.add(key)
          classRows.push({
            faculty_id: facultyId,
            department_id: a.departmentId,
            year_id: a.yearId,
            class_id: a.classId,
            created_at: now,
          })
        }
      }
    }

    // Database persistence
    try {
      // Clear existing assignments for faculty
      await Promise.all([
        supabase.from('faculty_department_assignments').delete().eq('faculty_id', facultyId),
        supabase.from('faculty_year_assignments').delete().eq('faculty_id', facultyId),
        supabase.from('faculty_subject_assignments').delete().eq('faculty_id', facultyId),
        supabase.from('faculty_class_assignments').delete().eq('faculty_id', facultyId),
      ])

      // Insert new assignments
      const promises: PromiseLike<any>[] = []
      if (deptRows.length > 0) promises.push(supabase.from('faculty_department_assignments').insert(deptRows))
      if (yearRows.length > 0) promises.push(supabase.from('faculty_year_assignments').insert(yearRows))
      if (subjRows.length > 0) promises.push(supabase.from('faculty_subject_assignments').insert(subjRows))
      if (classRows.length > 0) promises.push(supabase.from('faculty_class_assignments').insert(classRows))
      const results = await Promise.all(promises)
      for (const res of results) {
        if (res?.error && res.error.code !== 'PGRST205') {
          console.warn('[FacultyService] Database save assignment warning:', res.error)
        }
      }
    } catch (err) {
      console.warn('[FacultyService] Database save assignments failed, keeping storage fallback:', err)
    }

    // Fallback store update
    const allDepts = getStoredDeptAssignments().filter((d) => d.facultyId !== facultyId)
    const newDepts: StoredDeptAssignment[] = deptRows.map((r) => ({
      id: generateId('fdept'),
      facultyId: r.faculty_id,
      departmentId: r.department_id,
      createdAt: r.created_at,
    }))
    saveStoredDeptAssignments([...allDepts, ...newDepts])

    const allYears = getStoredYearAssignments().filter((y) => y.facultyId !== facultyId)
    const newYears: StoredYearAssignment[] = yearRows.map((r) => ({
      id: generateId('fyr'),
      facultyId: r.faculty_id,
      departmentId: r.department_id,
      yearId: r.year_id,
      createdAt: r.created_at,
    }))
    saveStoredYearAssignments([...allYears, ...newYears])

    const allSubjs = getStoredSubjAssignments().filter((s) => s.facultyId !== facultyId)
    const newSubjs: StoredSubjAssignment[] = subjRows.map((r) => ({
      id: generateId('fsub'),
      facultyId: r.faculty_id,
      departmentId: r.department_id,
      yearId: r.year_id,
      subjectId: r.subject_id,
      createdAt: r.created_at,
    }))
    saveStoredSubjAssignments([...allSubjs, ...newSubjs])

    const allClasses = getStoredClassAssignments().filter((c) => c.facultyId !== facultyId)
    const newClasses: StoredClassAssignment[] = classRows.map((r) => ({
      id: generateId('fcls'),
      facultyId: r.faculty_id,
      departmentId: r.department_id,
      yearId: r.year_id,
      classId: r.class_id,
      createdAt: r.created_at,
    }))
    saveStoredClassAssignments([...allClasses, ...newClasses])
  },

  /**
   * Toggles active/deactivated status for a faculty account.
   */
  async toggleFacultyStatus(id: string, setActive?: boolean): Promise<FacultyProfile> {
    const existing = await this.getFacultyById(id)
    if (!existing) {
      throw new Error('Faculty account not found.')
    }

    const nextStatus = setActive !== undefined ? setActive : !existing.isActive

    try {
      await supabase
        .from('faculty_profiles')
        .update({
          is_active: nextStatus,
          updated_at: new Date().toISOString(),
        })
        .eq('id', id)
    } catch (err) {
      console.warn('Database error toggling faculty status:', err)
    }

    const profiles = getStoredProfiles()
    const index = profiles.findIndex((p) => p.id === id)
    if (index !== -1) {
      profiles[index] = {
        ...profiles[index],
        isActive: nextStatus,
        updatedAt: new Date().toISOString(),
      }
      saveStoredProfiles(profiles)
    }

    // If deactivated, clear any active session for this user
    if (!nextStatus) {
      const activeSession = this.getCurrentFacultySession()
      if (activeSession && activeSession.id === id) {
        this.clearFacultySession()
      }
    }

    return (await this.getFacultyById(id))!
  },

  /**
   * Admin resets a faculty member's credentials.
   */
  async resetFacultyPassword(id: string, newPassword: string): Promise<void> {
    if (!newPassword || newPassword.length < 6) {
      throw new Error('New password must be at least 6 characters long.')
    }

    const { hash, salt } = await hashPassword(newPassword)
    const now = new Date().toISOString()

    try {
      await supabase
        .from('faculty_profiles')
        .update({
          password_hash: hash,
          salt,
          must_change_password: false,
          updated_at: now,
        })
        .eq('id', id)
    } catch (err) {
      console.warn('Database error resetting faculty password:', err)
    }

    const profiles = getStoredProfiles()
    const index = profiles.findIndex((p) => p.id === id)
    if (index !== -1) {
      profiles[index] = {
        ...profiles[index],
        passwordHash: hash,
        salt,
        mustChangePassword: false,
        updatedAt: now,
      }
      saveStoredProfiles(profiles)
    }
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

    const faculty = await this.getFacultyById(facultyId)
    if (!faculty) {
      throw new Error('Faculty account not found.')
    }

    if (!faculty.passwordHash || !faculty.salt) {
      throw new Error('Faculty account does not have credentials configured.')
    }

    const isValid = await verifyPassword(currentPassword, faculty.passwordHash, faculty.salt)
    if (!isValid) {
      throw new Error('Current password is incorrect.')
    }

    const { hash, salt } = await hashPassword(newPassword)
    const now = new Date().toISOString()

    try {
      await supabase
        .from('faculty_profiles')
        .update({
          password_hash: hash,
          salt,
          must_change_password: false,
          updated_at: now,
        })
        .eq('id', facultyId)
    } catch (err) {
      console.warn('Database error changing faculty password:', err)
    }

    const profiles = getStoredProfiles()
    const index = profiles.findIndex((p) => p.id === facultyId)
    if (index !== -1) {
      profiles[index] = {
        ...profiles[index],
        passwordHash: hash,
        salt,
        mustChangePassword: false,
        updatedAt: now,
      }
      saveStoredProfiles(profiles)
    }

    // Update active session
    const active = this.getCurrentFacultySession()
    if (active && active.id === facultyId) {
      const refreshed = await this.getFacultyById(facultyId)
      if (refreshed) {
        this.setFacultySession(refreshed)
      }
    }
  },

  /**
   * Deletes a faculty member and all their assignments.
   */
  async deleteFaculty(id: string): Promise<void> {
    try {
      await supabase.from('faculty_profiles').delete().eq('id', id)
      await Promise.all([
        supabase.from('faculty_department_assignments').delete().eq('faculty_id', id),
        supabase.from('faculty_year_assignments').delete().eq('faculty_id', id),
        supabase.from('faculty_subject_assignments').delete().eq('faculty_id', id),
        supabase.from('faculty_class_assignments').delete().eq('faculty_id', id),
      ])
    } catch (err) {
      console.warn('Database error deleting faculty:', err)
    }

    const profiles = getStoredProfiles()
    saveStoredProfiles(profiles.filter((p) => p.id !== id))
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

    const faculty = await this.getFacultyByUsername(cleanUser)
    if (!faculty) {
      throw new Error('Invalid username or password.')
    }

    if (!faculty.isActive) {
      throw new Error('This faculty account has been deactivated. Please contact an administrator.')
    }

    if (!faculty.passwordHash || !faculty.salt) {
      throw new Error('Invalid username or password.')
    }

    const isMatch = await verifyPassword(password, faculty.passwordHash, faculty.salt)
    if (!isMatch) {
      throw new Error('Invalid username or password.')
    }

    this.setFacultySession(faculty)
    return faculty
  },

  /**
   * Gets current authenticated faculty session from localStorage.
   * (Client session cache)
   */
  getCurrentFacultySession(): FacultyProfile | null {
    try {
      if (typeof localStorage === 'undefined') return null
      const raw = localStorage.getItem(FACULTY_SESSION_KEY)
      if (!raw) return null
      const parsed = JSON.parse(raw)
      return parsed
    } catch {
      return null
    }
  },

  /**
   * Sets current authenticated faculty session cache.
   */
  setFacultySession(faculty: FacultyProfile): void {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(FACULTY_SESSION_KEY, JSON.stringify(faculty))
      }
    } catch (err) {
      console.error('Failed to set faculty session:', err)
    }
  },

  /**
   * Clears faculty session upon sign-out.
   */
  clearFacultySession(): void {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.removeItem(FACULTY_SESSION_KEY)
      }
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
