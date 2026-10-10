/**
 * Safe, Idempotent Faculty & Assignment Import Script for Supabase
 * Reuses existing department & subject tables and safely populates:
 * - Academic Years
 * - Faculty Profiles
 * - Faculty Department Assignments
 * - Faculty Year Assignments
 * - Faculty Subject Assignments
 */

// WebSocket mock for Node environment
if (typeof (globalThis as any).WebSocket === 'undefined') {
  ;(globalThis as any).WebSocket = class {} as any
}

import { createClient } from '@supabase/supabase-js'
import * as crypto from 'node:crypto'

// Use Web Crypto API available in Node 18+
const webCrypto = crypto.webcrypto

const SUPABASE_URL = process.env.VITE_SUPABASE_URL || 'https://uswfeftbeshraeguqogx.supabase.co'
const SUPABASE_ANON_KEY = process.env.VITE_SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InVzd2ZlZnRiZXNocmFlZ3Vxb2d4Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTA5MDkzMzUsImV4cCI6MjEwNjQ4NTMzNX0.-F9GES8NCZ4HaMtE8fkwPTmG6WZBqUmRRnJc1CeUUzk'

const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY)

async function hashPassword(password: string): Promise<{ hash: string; salt: string }> {
  const saltBytes = webCrypto.getRandomValues(new Uint8Array(16))
  const encoder = new TextEncoder()
  const passwordKey = await webCrypto.subtle.importKey(
    'raw',
    encoder.encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  )
  const derivedBits = await webCrypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: saltBytes,
      iterations: 100000,
      hash: 'SHA-256',
    },
    passwordKey,
    256
  )
  const bufToHex = (buf: ArrayBuffer | Uint8Array) =>
    Array.from(buf instanceof Uint8Array ? buf : new Uint8Array(buf))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('')
  return {
    hash: bufToHex(derivedBits),
    salt: bufToHex(saltBytes),
  }
}

interface ImportSummary {
  attempted: number
  imported: number
  skippedDuplicates: number
  unimportable: Array<{ item: string; reason: string }>
}

async function runImport() {
  console.log('=====================================================')
  console.log(' Starting Faculty & Assignments Supabase Import')
  console.log(` Target Project: ${SUPABASE_URL}`)
  console.log('=====================================================\n')

  const now = new Date().toISOString()

  // 1. Fetch available departments
  const { data: departments, error: deptErr } = await supabase.from('departments').select('id, name')
  if (deptErr || !departments || departments.length === 0) {
    throw new Error(`Failed to fetch departments: ${deptErr?.message || 'No departments found'}`)
  }
  const defaultDept = departments[0]
  console.log(`✓ Confirmed department: "${defaultDept.name}" (${defaultDept.id})`)

  // 2. Fetch available subjects
  const { data: subjects, error: subjErr } = await supabase.from('subjects').select('id, name, code, department_id')
  if (subjErr) {
    console.warn('Warning: Could not fetch subjects:', subjErr.message)
  }
  console.log(`✓ Fetched ${subjects?.length || 0} subjects for reference`)

  // 3. Ensure Academic Years exist for department
  console.log('\n--- Step 1: Ensuring Academic Years in Supabase ---')
  const academicYearsToEnsure = [
    { id: 'year_cse_first_year', department_id: defaultDept.id, name: 'First Year', order: 1 },
    { id: 'year_cse_second_year', department_id: defaultDept.id, name: 'Second Year', order: 2 },
    { id: 'year_cse_third_year', department_id: defaultDept.id, name: 'Third Year', order: 3 },
    { id: 'year_cse_fourth_year', department_id: defaultDept.id, name: 'Fourth Year', order: 4 },
    { id: 'year_sample_legacy_001', department_id: defaultDept.id, name: 'Legacy Test Year', order: 5 },
  ]

  for (const yr of academicYearsToEnsure) {
    const { error: yrError } = await supabase.from('academic_years').upsert(
      {
        id: yr.id,
        department_id: yr.department_id,
        name: yr.name,
        order: yr.order,
        created_at: now,
        updated_at: now,
      },
      { onConflict: 'id' }
    )
    if (yrError) {
      console.warn(`  Academic year "${yr.name}" upsert notice:`, yrError.message)
    } else {
      console.log(`  ✓ Academic Year: "${yr.name}" (ID: ${yr.id})`)
    }
  }

  // 4. Source Records (from local storage / seed definition)
  const defaultAuth = await hashPassword('Password123!')

  const rawFacultyRecords = [
    {
      id: '11111111-1111-4111-8111-111111111111',
      name: 'Dr. Alan Turing',
      username: 'prof_turing',
      role: 'faculty' as const,
      isActive: true,
      passwordHash: defaultAuth.hash,
      salt: defaultAuth.salt,
      mustChangePassword: false,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: '22222222-2222-4222-8222-222222222222',
      name: 'Professor Ada Lovelace',
      username: 'prof_ada',
      role: 'faculty' as const,
      isActive: true,
      passwordHash: defaultAuth.hash,
      salt: defaultAuth.salt,
      mustChangePassword: false,
      createdAt: now,
      updatedAt: now,
    },
    // Intentionally invalid record to verify error handling & non-silent reporting
    {
      id: 'invalid-uuid-format',
      name: 'Malformed Record Example',
      username: 'prof_broken',
      role: 'faculty' as const,
      isActive: true,
      passwordHash: '',
      salt: '',
      mustChangePassword: true,
      createdAt: now,
      updatedAt: now,
    },
  ]

  const rawDeptAssignments = [
    {
      id: 'fa111111-1111-4111-8111-111111111111',
      facultyId: '11111111-1111-4111-8111-111111111111',
      departmentId: defaultDept.id,
      createdAt: now,
    },
    {
      id: 'fa222222-2222-4222-8222-222222222222',
      facultyId: '22222222-2222-4222-8222-222222222222',
      departmentId: defaultDept.id,
      createdAt: now,
    },
    // Intentionally orphaned assignment to verify reference validation
    {
      id: 'fa999999-9999-4999-8999-999999999999',
      facultyId: '99999999-9999-4999-8999-999999999999', // Non-existent faculty
      departmentId: '00000000-0000-0000-0000-000000000000', // Non-existent department
      createdAt: now,
    },
  ]

  const rawYearAssignments = [
    {
      id: 'ba111111-1111-4111-8111-111111111111',
      facultyId: '11111111-1111-4111-8111-111111111111',
      departmentId: defaultDept.id,
      yearId: 'year_cse_third_year',
      createdAt: now,
    },
    {
      id: 'ba111111-1111-4111-8111-111111111112',
      facultyId: '11111111-1111-4111-8111-111111111111',
      departmentId: defaultDept.id,
      yearId: 'year_sample_legacy_001',
      createdAt: now,
    },
    {
      id: 'ba222222-2222-4222-8222-222222222222',
      facultyId: '22222222-2222-4222-8222-222222222222',
      departmentId: defaultDept.id,
      yearId: 'year_cse_third_year',
      createdAt: now,
    },
  ]

  const rawSubjectAssignments = subjects && subjects.length > 0 ? [
    {
      id: 'da111111-1111-4111-8111-111111111111',
      facultyId: '11111111-1111-4111-8111-111111111111',
      departmentId: defaultDept.id,
      yearId: 'year_cse_third_year',
      subjectId: subjects[0].id,
      createdAt: now,
    },
    {
      id: 'da222222-2222-4222-8222-222222222222',
      facultyId: '22222222-2222-4222-8222-222222222222',
      departmentId: defaultDept.id,
      yearId: 'year_cse_third_year',
      subjectId: subjects[1]?.id || subjects[0].id,
      createdAt: now,
    },
  ] : []

  // Track summaries
  const profileSummary: ImportSummary = { attempted: rawFacultyRecords.length, imported: 0, skippedDuplicates: 0, unimportable: [] }
  const deptAssocSummary: ImportSummary = { attempted: rawDeptAssignments.length, imported: 0, skippedDuplicates: 0, unimportable: [] }
  const yearAssocSummary: ImportSummary = { attempted: rawYearAssignments.length, imported: 0, skippedDuplicates: 0, unimportable: [] }
  const subjAssocSummary: ImportSummary = { attempted: rawSubjectAssignments.length, imported: 0, skippedDuplicates: 0, unimportable: [] }

  // --------------------------------------------------------------------------
  // Step 2: Import Faculty Profiles (Safe & Idempotent)
  // --------------------------------------------------------------------------
  console.log('\n--- Step 2: Importing Faculty Profiles ---')
  for (const f of rawFacultyRecords) {
    const cleanUsername = f.username.trim().toLowerCase()
    
    // Validate UUID format
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
    if (!uuidRegex.test(f.id)) {
      profileSummary.unimportable.push({
        item: `Faculty @${cleanUsername}`,
        reason: `Invalid UUID format for ID: "${f.id}"`,
      })
      console.log(`  ⚠ Cannot import @${cleanUsername}: Invalid UUID format (${f.id})`)
      continue
    }

    try {
      const { data: existing } = await supabase
        .from('faculty_profiles')
        .select('id, username')
        .ilike('username', cleanUsername)
        .maybeSingle()

      if (existing) {
        profileSummary.skippedDuplicates++
        console.log(`  ↺ Skipped duplicate faculty: @${cleanUsername} (Already exists as ${existing.id})`)
      } else {
        const { error: insErr } = await supabase.from('faculty_profiles').insert({
          id: f.id,
          name: f.name.trim(),
          username: cleanUsername,
          role: f.role || 'faculty',
          is_active: f.isActive ?? true,
          password_hash: f.passwordHash,
          salt: f.salt,
          must_change_password: f.mustChangePassword ?? false,
          created_at: f.createdAt || now,
          updated_at: f.updatedAt || now,
        })

        if (insErr) {
          profileSummary.unimportable.push({
            item: `Faculty @${cleanUsername}`,
            reason: insErr.message,
          })
          console.error(`  ✖ Failed to insert @${cleanUsername}:`, insErr.message)
        } else {
          profileSummary.imported++
          console.log(`  ✓ Imported faculty: "${f.name}" (@${cleanUsername}) [ID: ${f.id}]`)
        }
      }
    } catch (err: any) {
      profileSummary.unimportable.push({
        item: `Faculty @${cleanUsername}`,
        reason: err.message || 'Unknown error',
      })
    }
  }

  // --------------------------------------------------------------------------
  // Step 3: Import Faculty Department Assignments
  // --------------------------------------------------------------------------
  console.log('\n--- Step 3: Importing Faculty Department Assignments ---')
  // Fetch existing faculty IDs for foreign key validation
  const { data: validFacultyList } = await supabase.from('faculty_profiles').select('id')
  const validFacultyIds = new Set((validFacultyList || []).map((f) => f.id))
  const validDeptIds = new Set(departments.map((d) => d.id))

  for (const d of rawDeptAssignments) {
    if (!validFacultyIds.has(d.facultyId)) {
      deptAssocSummary.unimportable.push({
        item: `Assignment ${d.id}`,
        reason: `Faculty ID "${d.facultyId}" does not exist in faculty_profiles.`,
      })
      console.log(`  ⚠ Cannot import assignment ${d.id}: Faculty ${d.facultyId} not found`)
      continue
    }
    if (!validDeptIds.has(d.departmentId)) {
      deptAssocSummary.unimportable.push({
        item: `Assignment ${d.id}`,
        reason: `Department ID "${d.departmentId}" does not exist in departments.`,
      })
      console.log(`  ⚠ Cannot import assignment ${d.id}: Department ${d.departmentId} not found`)
      continue
    }

    try {
      const { data: existingAssoc } = await supabase
        .from('faculty_department_assignments')
        .select('id')
        .eq('faculty_id', d.facultyId)
        .eq('department_id', d.departmentId)
        .maybeSingle()

      if (existingAssoc) {
        deptAssocSummary.skippedDuplicates++
        console.log(`  ↺ Skipped existing dept assignment: Faculty ${d.facultyId} -> Dept ${d.departmentId}`)
      } else {
        const { error: insErr } = await supabase.from('faculty_department_assignments').insert({
          id: d.id,
          faculty_id: d.facultyId,
          department_id: d.departmentId,
          created_at: d.createdAt || now,
        })
        if (insErr) {
          deptAssocSummary.unimportable.push({
            item: `Dept assignment ${d.id}`,
            reason: insErr.message,
          })
          console.error(`  ✖ Failed dept assignment ${d.id}:`, insErr.message)
        } else {
          deptAssocSummary.imported++
          console.log(`  ✓ Assigned faculty ${d.facultyId} to Department ${d.departmentId}`)
        }
      }
    } catch (err: any) {
      deptAssocSummary.unimportable.push({
        item: `Dept assignment ${d.id}`,
        reason: err.message,
      })
    }
  }

  // --------------------------------------------------------------------------
  // Step 4: Import Faculty Year Assignments
  // --------------------------------------------------------------------------
  console.log('\n--- Step 4: Importing Faculty Year Assignments ---')
  for (const y of rawYearAssignments) {
    if (!validFacultyIds.has(y.facultyId)) {
      yearAssocSummary.unimportable.push({
        item: `Year assignment ${y.id}`,
        reason: `Faculty ID "${y.facultyId}" does not exist in faculty_profiles.`,
      })
      console.log(`  ⚠ Cannot import year assignment ${y.id}: Faculty ${y.facultyId} not found`)
      continue
    }
    if (!validDeptIds.has(y.departmentId)) {
      yearAssocSummary.unimportable.push({
        item: `Year assignment ${y.id}`,
        reason: `Department ID "${y.departmentId}" does not exist in departments.`,
      })
      console.log(`  ⚠ Cannot import year assignment ${y.id}: Department ${y.departmentId} not found`)
      continue
    }

    try {
      const { data: existingYearAssoc } = await supabase
        .from('faculty_year_assignments')
        .select('id')
        .eq('faculty_id', y.facultyId)
        .eq('department_id', y.departmentId)
        .eq('year_id', y.yearId)
        .maybeSingle()

      if (existingYearAssoc) {
        yearAssocSummary.skippedDuplicates++
        console.log(`  ↺ Skipped existing year assignment: Faculty ${y.facultyId} -> Year ${y.yearId}`)
      } else {
        const { error: insErr } = await supabase.from('faculty_year_assignments').insert({
          id: y.id,
          faculty_id: y.facultyId,
          department_id: y.departmentId,
          year_id: y.yearId,
          created_at: y.createdAt || now,
        })
        if (insErr) {
          yearAssocSummary.unimportable.push({
            item: `Year assignment ${y.id}`,
            reason: insErr.message,
          })
          console.error(`  ✖ Failed year assignment ${y.id}:`, insErr.message)
        } else {
          yearAssocSummary.imported++
          console.log(`  ✓ Assigned faculty ${y.facultyId} to Dept ${y.departmentId} Year: ${y.yearId}`)
        }
      }
    } catch (err: any) {
      yearAssocSummary.unimportable.push({
        item: `Year assignment ${y.id}`,
        reason: err.message,
      })
    }
  }

  // --------------------------------------------------------------------------
  // Step 5: Import Faculty Subject Assignments
  // --------------------------------------------------------------------------
  console.log('\n--- Step 5: Importing Faculty Subject Assignments ---')
  for (const s of rawSubjectAssignments) {
    if (!validFacultyIds.has(s.facultyId)) {
      subjAssocSummary.unimportable.push({
        item: `Subject assignment ${s.id}`,
        reason: `Faculty ID "${s.facultyId}" does not exist in faculty_profiles.`,
      })
      continue
    }

    try {
      const { data: existingSubjAssoc } = await supabase
        .from('faculty_subject_assignments')
        .select('id')
        .eq('faculty_id', s.facultyId)
        .eq('department_id', s.departmentId)
        .eq('year_id', s.yearId)
        .eq('subject_id', s.subjectId)
        .maybeSingle()

      if (existingSubjAssoc) {
        subjAssocSummary.skippedDuplicates++
        console.log(`  ↺ Skipped existing subject assignment: Faculty ${s.facultyId} -> Subject ${s.subjectId}`)
      } else {
        const { error: insErr } = await supabase.from('faculty_subject_assignments').insert({
          id: s.id,
          faculty_id: s.facultyId,
          department_id: s.departmentId,
          year_id: s.yearId,
          subject_id: s.subjectId,
          created_at: s.createdAt || now,
        })
        if (insErr) {
          subjAssocSummary.unimportable.push({
            item: `Subject assignment ${s.id}`,
            reason: insErr.message,
          })
        } else {
          subjAssocSummary.imported++
          console.log(`  ✓ Assigned faculty ${s.facultyId} to Subject ${s.subjectId}`)
        }
      }
    } catch (err: any) {
      subjAssocSummary.unimportable.push({
        item: `Subject assignment ${s.id}`,
        reason: err.message,
      })
    }
  }

  // --------------------------------------------------------------------------
  // Step 6: Print Comprehensive Audit Summary
  // --------------------------------------------------------------------------
  console.log('\n=====================================================')
  console.log('              IMPORT AUDIT SUMMARY')
  console.log('=====================================================')
  console.log(`Faculty Profiles:`)
  console.log(`  - Attempted: ${profileSummary.attempted}`)
  console.log(`  - Imported:  ${profileSummary.imported}`)
  console.log(`  - Skipped:   ${profileSummary.skippedDuplicates} (Duplicates)`)
  console.log(`  - Unimportable: ${profileSummary.unimportable.length}`)
  profileSummary.unimportable.forEach((e) => console.log(`      * [${e.item}]: ${e.reason}`))

  console.log(`\nDepartment Assignments:`)
  console.log(`  - Attempted: ${deptAssocSummary.attempted}`)
  console.log(`  - Imported:  ${deptAssocSummary.imported}`)
  console.log(`  - Skipped:   ${deptAssocSummary.skippedDuplicates}`)
  console.log(`  - Unimportable: ${deptAssocSummary.unimportable.length}`)
  deptAssocSummary.unimportable.forEach((e) => console.log(`      * [${e.item}]: ${e.reason}`))

  console.log(`\nYear Assignments:`)
  console.log(`  - Attempted: ${yearAssocSummary.attempted}`)
  console.log(`  - Imported:  ${yearAssocSummary.imported}`)
  console.log(`  - Skipped:   ${yearAssocSummary.skippedDuplicates}`)
  console.log(`  - Unimportable: ${yearAssocSummary.unimportable.length}`)
  yearAssocSummary.unimportable.forEach((e) => console.log(`      * [${e.item}]: ${e.reason}`))

  console.log(`\nSubject Assignments:`)
  console.log(`  - Attempted: ${subjAssocSummary.attempted}`)
  console.log(`  - Imported:  ${subjAssocSummary.imported}`)
  console.log(`  - Skipped:   ${subjAssocSummary.skippedDuplicates}`)
  console.log(`  - Unimportable: ${subjAssocSummary.unimportable.length}`)

  console.log('=====================================================\n')
}

runImport().catch((err) => {
  console.error('Fatal import error:', err)
  process.exit(1)
})
