import { supabase } from './supabase'
import { ACADEMIC_YEARS_STORAGE_KEY } from './academicYearService'
import { DEPARTMENT_CLASSES_STORAGE_KEY } from './departmentClassService'
import { DEPARTMENT_YEAR_SUBJECT_MAP_KEY } from './departmentSubjectService'
import {
  FACULTY_PROFILES_KEY,
  FACULTY_DEPT_ASSIGNMENTS_KEY,
  FACULTY_YEAR_ASSIGNMENTS_KEY,
  FACULTY_SUBJ_ASSIGNMENTS_KEY,
  FACULTY_CLASS_ASSIGNMENTS_KEY,
  type StoredFacultyRecord,
  type StoredDeptAssignment,
  type StoredYearAssignment,
  type StoredSubjAssignment,
  type StoredClassAssignment,
} from './facultyService'
import type { AcademicYear, DepartmentClass, DepartmentStudent } from '../types'

const DEPT_META_KEY = 'seer_departments_metadata'
const DEPARTMENT_STUDENTS_STORAGE_KEY = 'seer_department_students'
const TASK_CLASS_STORE_KEY = 'seer_task_class_associations'
export const MIGRATION_LAST_RESULT_KEY = 'seer_admin_migration_last_result'

export interface MigrationSummary {
  hasLocalData: boolean
  counts: {
    departmentsMeta: number
    academicYears: number
    classes: number
    yearSubjects: number
    students: number
    facultyProfiles: number
    facultyDeptAssignments: number
    facultyYearAssignments: number
    facultySubjAssignments: number
    facultyClassAssignments: number
    taskClassAssociations: number
  }
}

export interface MigrationResult {
  success: boolean
  timestamp: string
  migratedCounts: {
    departmentsMeta: number
    academicYears: number
    classes: number
    yearSubjects: number
    students: number
    facultyProfiles: number
    facultyDeptAssignments: number
    facultyYearAssignments: number
    facultySubjAssignments: number
    facultyClassAssignments: number
    taskClassAssociations: number
  }
  skippedCounts: {
    departmentsMeta: number
    academicYears: number
    classes: number
    yearSubjects: number
    students: number
    facultyProfiles: number
    facultyDeptAssignments: number
    facultyYearAssignments: number
    facultySubjAssignments: number
    facultyClassAssignments: number
    taskClassAssociations: number
  }
  errors: {
    key: string
    item: string
    error: string
  }[]
  backupKey?: string
}

function safeGetJson<T>(key: string, defaultValue: T): T {
  try {
    if (typeof localStorage === 'undefined') return defaultValue
    const raw = localStorage.getItem(key)
    if (!raw) return defaultValue
    return JSON.parse(raw) as T
  } catch (err) {
    console.error(`Failed to parse ${key} from storage:`, err)
    return defaultValue
  }
}

export const adminDataMigrationService = {
  /**
   * Inspects browser localStorage to detect any unmigrated admin records.
   */
  checkLocalAdminData(): MigrationSummary {
    const deptMeta = safeGetJson<Record<string, any>>(DEPT_META_KEY, {})
    const academicYears = safeGetJson<Record<string, AcademicYear[]>>(ACADEMIC_YEARS_STORAGE_KEY, {})
    const classes = safeGetJson<Record<string, DepartmentClass[]>>(DEPARTMENT_CLASSES_STORAGE_KEY, {})
    const yearSubjects = safeGetJson<Record<string, string[]>>(DEPARTMENT_YEAR_SUBJECT_MAP_KEY, {})
    const students = safeGetJson<Record<string, DepartmentStudent[]>>(DEPARTMENT_STUDENTS_STORAGE_KEY, {})
    const facultyProfiles = safeGetJson<StoredFacultyRecord[]>(FACULTY_PROFILES_KEY, [])
    const facultyDeptAssocs = safeGetJson<StoredDeptAssignment[]>(FACULTY_DEPT_ASSIGNMENTS_KEY, [])
    const facultyYearAssocs = safeGetJson<StoredYearAssignment[]>(FACULTY_YEAR_ASSIGNMENTS_KEY, [])
    const facultySubjAssocs = safeGetJson<StoredSubjAssignment[]>(FACULTY_SUBJ_ASSIGNMENTS_KEY, [])
    const facultyClassAssocs = safeGetJson<StoredClassAssignment[]>(FACULTY_CLASS_ASSIGNMENTS_KEY, [])
    const taskAssocs = safeGetJson<Record<string, any>>(TASK_CLASS_STORE_KEY, {})

    const deptYearsCount = Object.values(academicYears).reduce((acc, y) => acc + (Array.isArray(y) ? y.length : 0), 0)
    const classesCount = Object.values(classes).reduce((acc, c) => acc + (Array.isArray(c) ? c.length : 0), 0)
    const yearSubjectsCount = Object.values(yearSubjects).reduce((acc, s) => acc + (Array.isArray(s) ? s.length : 0), 0)
    const studentsCount = Object.values(students).reduce((acc, st) => acc + (Array.isArray(st) ? st.length : 0), 0)

    const counts = {
      departmentsMeta: Object.keys(deptMeta).length,
      academicYears: deptYearsCount,
      classes: classesCount,
      yearSubjects: yearSubjectsCount,
      students: studentsCount,
      facultyProfiles: facultyProfiles.length,
      facultyDeptAssignments: facultyDeptAssocs.length,
      facultyYearAssignments: facultyYearAssocs.length,
      facultySubjAssignments: facultySubjAssocs.length,
      facultyClassAssignments: facultyClassAssocs.length,
      taskClassAssociations: Object.keys(taskAssocs).length,
    }

    const totalRecords = Object.values(counts).reduce((a, b) => a + b, 0)

    return {
      hasLocalData: totalRecords > 0,
      counts,
    }
  },

  /**
   * Safely and idempotently imports all local admin data to Supabase.
   * Preserves all records and relationship references.
   * Creates a local backup before making any changes.
   */
  async migrateAllLocalAdminDataToSupabase(options?: {
    archiveLocalAfterSuccess?: boolean
    onProgress?: (step: string, current: number, total: number) => void
  }): Promise<MigrationResult> {
    const archiveLocal = options?.archiveLocalAfterSuccess ?? true
    const now = new Date().toISOString()
    const backupTimestamp = Date.now()
    const backupKey = `seer_admin_data_backup_${backupTimestamp}`

    // 1. Create safety backup snapshot in localStorage
    const snapshot = {
      timestamp: now,
      [DEPT_META_KEY]: safeGetJson(DEPT_META_KEY, {}),
      [ACADEMIC_YEARS_STORAGE_KEY]: safeGetJson(ACADEMIC_YEARS_STORAGE_KEY, {}),
      [DEPARTMENT_CLASSES_STORAGE_KEY]: safeGetJson(DEPARTMENT_CLASSES_STORAGE_KEY, {}),
      [DEPARTMENT_YEAR_SUBJECT_MAP_KEY]: safeGetJson(DEPARTMENT_YEAR_SUBJECT_MAP_KEY, {}),
      [DEPARTMENT_STUDENTS_STORAGE_KEY]: safeGetJson(DEPARTMENT_STUDENTS_STORAGE_KEY, {}),
      [FACULTY_PROFILES_KEY]: safeGetJson(FACULTY_PROFILES_KEY, []),
      [FACULTY_DEPT_ASSIGNMENTS_KEY]: safeGetJson(FACULTY_DEPT_ASSIGNMENTS_KEY, []),
      [FACULTY_YEAR_ASSIGNMENTS_KEY]: safeGetJson(FACULTY_YEAR_ASSIGNMENTS_KEY, []),
      [FACULTY_SUBJ_ASSIGNMENTS_KEY]: safeGetJson(FACULTY_SUBJ_ASSIGNMENTS_KEY, []),
      [FACULTY_CLASS_ASSIGNMENTS_KEY]: safeGetJson(FACULTY_CLASS_ASSIGNMENTS_KEY, []),
      [TASK_CLASS_STORE_KEY]: safeGetJson(TASK_CLASS_STORE_KEY, {}),
    }

    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(backupKey, JSON.stringify(snapshot))
      }
    } catch (err) {
      console.warn('Could not store local migration backup:', err)
    }

    const result: MigrationResult = {
      success: true,
      timestamp: now,
      backupKey,
      migratedCounts: {
        departmentsMeta: 0,
        academicYears: 0,
        classes: 0,
        yearSubjects: 0,
        students: 0,
        facultyProfiles: 0,
        facultyDeptAssignments: 0,
        facultyYearAssignments: 0,
        facultySubjAssignments: 0,
        facultyClassAssignments: 0,
        taskClassAssociations: 0,
      },
      skippedCounts: {
        departmentsMeta: 0,
        academicYears: 0,
        classes: 0,
        yearSubjects: 0,
        students: 0,
        facultyProfiles: 0,
        facultyDeptAssignments: 0,
        facultyYearAssignments: 0,
        facultySubjAssignments: 0,
        facultyClassAssignments: 0,
        taskClassAssociations: 0,
      },
      errors: [],
    }

    // ----------------------------------------------------
    // Step 1: Department Metadata (code, no_auto_sections)
    // ----------------------------------------------------
    options?.onProgress?.('Migrating Department metadata...', 1, 7)
    const deptMetaStore = safeGetJson<Record<string, any>>(DEPT_META_KEY, {})
    for (const [deptId, meta] of Object.entries(deptMetaStore)) {
      try {
        const updatePayload: any = {}
        if (meta.code !== undefined && meta.code !== null) updatePayload.code = meta.code
        if (meta.noAutoSections !== undefined) updatePayload.no_auto_sections = meta.noAutoSections
        if (meta.name) updatePayload.name = meta.name

        if (Object.keys(updatePayload).length > 0) {
          const { error } = await supabase.from('departments').update(updatePayload).eq('id', deptId)
          if (error) {
            result.errors.push({
              key: DEPT_META_KEY,
              item: `Department ${deptId}`,
              error: error.message,
            })
          } else {
            result.migratedCounts.departmentsMeta++
          }
        } else {
          result.skippedCounts.departmentsMeta++
        }
      } catch (err: any) {
        result.errors.push({
          key: DEPT_META_KEY,
          item: `Department ${deptId}`,
          error: err.message || 'Unknown error',
        })
      }
    }

    // ----------------------------------------------------
    // Step 2: Academic Years (public.academic_years)
    // ----------------------------------------------------
    options?.onProgress?.('Migrating Academic Years...', 2, 7)
    const academicYearsStore = safeGetJson<Record<string, AcademicYear[]>>(ACADEMIC_YEARS_STORAGE_KEY, {})
    for (const [deptId, years] of Object.entries(academicYearsStore)) {
      if (!Array.isArray(years)) continue
      for (const y of years) {
        try {
          // Check if already in Supabase
          const { data: existing } = await supabase
            .from('academic_years')
            .select('id, name')
            .eq('department_id', deptId)
            .ilike('name', y.name.trim())
            .maybeSingle()

          if (existing) {
            result.skippedCounts.academicYears++
          } else {
            const { error: insertErr } = await supabase.from('academic_years').insert({
              id: y.id,
              department_id: deptId,
              name: y.name.trim(),
              order: y.order ?? 0,
              created_at: y.createdAt || now,
              updated_at: y.updatedAt || now,
            })

            if (insertErr) {
              result.errors.push({
                key: ACADEMIC_YEARS_STORAGE_KEY,
                item: `Year "${y.name}" in dept ${deptId}`,
                error: insertErr.message,
              })
            } else {
              result.migratedCounts.academicYears++
            }
          }
        } catch (err: any) {
          result.errors.push({
            key: ACADEMIC_YEARS_STORAGE_KEY,
            item: `Year "${y.name}"`,
            error: err.message || 'Unknown error',
          })
        }
      }
    }

    // ----------------------------------------------------
    // Step 3: Department Classes (public.department_classes)
    // ----------------------------------------------------
    options?.onProgress?.('Migrating Classes...', 3, 7)
    const classesStore = safeGetJson<Record<string, DepartmentClass[]>>(DEPARTMENT_CLASSES_STORAGE_KEY, {})
    for (const classes of Object.values(classesStore)) {
      if (!Array.isArray(classes)) continue
      for (const cls of classes) {
        try {
          // Ensure backing class_configurations row exists
          await supabase.from('class_configurations').upsert(
            {
              id: cls.id,
              starting_roll_number: 1,
              ending_roll_number: cls.studentCount || 1,
              is_active: true,
              updated_at: cls.updatedAt || now,
            },
            { onConflict: 'id' }
          )

          // Check if already in department_classes
          const { data: existingClass } = await supabase
            .from('department_classes')
            .select('id')
            .eq('id', cls.id)
            .maybeSingle()

          const classPayload = {
            id: cls.id,
            department_id: cls.departmentId,
            year_id: cls.yearId,
            name: cls.name.trim(),
            regular_first_roll: cls.regularFirstRoll || null,
            regular_last_roll: cls.regularLastRoll || null,
            lateral_first_roll: cls.lateralFirstRoll || null,
            lateral_last_roll: cls.lateralLastRoll || null,
            transfer_first_roll: cls.transferFirstRoll || null,
            transfer_last_roll: cls.transferLastRoll || null,
            student_count: cls.studentCount ?? 0,
            assigned_roll_numbers: cls.assignedRollNumbers || [],
            assigned_student_ids: cls.assignedStudentIds || [],
            created_at: cls.createdAt || now,
            updated_at: cls.updatedAt || now,
          }

          if (existingClass) {
            // Update to ensure settings are preserved
            const { error: updErr } = await supabase
              .from('department_classes')
              .update(classPayload)
              .eq('id', cls.id)
            if (updErr) {
              result.errors.push({
                key: DEPARTMENT_CLASSES_STORAGE_KEY,
                item: `Class "${cls.name}"`,
                error: updErr.message,
              })
            } else {
              result.skippedCounts.classes++
            }
          } else {
            const { error: insErr } = await supabase
              .from('department_classes')
              .insert(classPayload)

            if (insErr) {
              result.errors.push({
                key: DEPARTMENT_CLASSES_STORAGE_KEY,
                item: `Class "${cls.name}"`,
                error: insErr.message,
              })
            } else {
              result.migratedCounts.classes++
            }
          }
        } catch (err: any) {
          result.errors.push({
            key: DEPARTMENT_CLASSES_STORAGE_KEY,
            item: `Class "${cls.name}"`,
            error: err.message || 'Unknown error',
          })
        }
      }
    }

    // ----------------------------------------------------
    // Step 4: Year Subject Mappings (public.department_year_subjects)
    // ----------------------------------------------------
    options?.onProgress?.('Migrating Subject Year Associations...', 4, 7)
    const yearSubjectsStore = safeGetJson<Record<string, string[]>>(DEPARTMENT_YEAR_SUBJECT_MAP_KEY, {})
    for (const [key, subjectIds] of Object.entries(yearSubjectsStore)) {
      if (!Array.isArray(subjectIds)) continue
      const [deptId, yrId] = key.split(':')
      if (!deptId || !yrId) continue

      for (const subjId of subjectIds) {
        try {
          const { error: assocErr } = await supabase.from('department_year_subjects').upsert(
            {
              department_id: deptId,
              year_id: yrId,
              subject_id: subjId,
              created_at: now,
            },
            { onConflict: 'department_id,year_id,subject_id' }
          )

          if (assocErr) {
            result.errors.push({
              key: DEPARTMENT_YEAR_SUBJECT_MAP_KEY,
              item: `Subject ${subjId} for year ${yrId}`,
              error: assocErr.message,
            })
          } else {
            result.migratedCounts.yearSubjects++
          }
        } catch (err: any) {
          result.errors.push({
            key: DEPARTMENT_YEAR_SUBJECT_MAP_KEY,
            item: `Subject ${subjId}`,
            error: err.message || 'Unknown error',
          })
        }
      }
    }

    // ----------------------------------------------------
    // Step 5: Department Students (public.students)
    // ----------------------------------------------------
    options?.onProgress?.('Migrating Students...', 5, 7)
    const studentsStore = safeGetJson<Record<string, DepartmentStudent[]>>(DEPARTMENT_STUDENTS_STORAGE_KEY, {})
    for (const [deptId, studentList] of Object.entries(studentsStore)) {
      if (!Array.isArray(studentList)) continue
      for (const s of studentList) {
        try {
          // Check if student exists in DB
          const { data: existingStudent } = await supabase
            .from('students')
            .select('id, department_id, year_id, class_id')
            .eq('roll_number', s.rollNumber)
            .maybeSingle()

          if (existingStudent) {
            // Update metadata columns
            const { error: updErr } = await supabase
              .from('students')
              .update({
                department_id: deptId,
                year_id: s.yearId,
                entry_type: s.entryType || 'regular',
                name: s.name || '',
                contact: s.contact || '',
                class_id: s.classId || existingStudent.class_id || null,
                updated_at: s.updatedAt || now,
              })
              .eq('id', existingStudent.id)

            if (updErr) {
              result.errors.push({
                key: DEPARTMENT_STUDENTS_STORAGE_KEY,
                item: `Student ${s.rollNumber}`,
                error: updErr.message,
              })
            } else {
              result.migratedCounts.students++
            }
          } else {
            const { error: insErr } = await supabase.from('students').insert({
              id: s.id,
              department_id: deptId,
              year_id: s.yearId,
              roll_number: s.rollNumber,
              entry_type: s.entryType || 'regular',
              name: s.name || '',
              contact: s.contact || '',
              class_id: s.classId || null,
              submitted: false,
              submission_date: null,
              created_at: s.createdAt || now,
              updated_at: s.updatedAt || now,
            })

            if (insErr) {
              result.errors.push({
                key: DEPARTMENT_STUDENTS_STORAGE_KEY,
                item: `Student ${s.rollNumber}`,
                error: insErr.message,
              })
            } else {
              result.migratedCounts.students++
            }
          }
        } catch (err: any) {
          result.errors.push({
            key: DEPARTMENT_STUDENTS_STORAGE_KEY,
            item: `Student ${s.rollNumber}`,
            error: err.message || 'Unknown error',
          })
        }
      }
    }

    // ----------------------------------------------------
    // Step 6: Faculty Profiles and Assignments
    // ----------------------------------------------------
    options?.onProgress?.('Migrating Faculty Accounts & Assignments...', 6, 7)
    const facultyProfiles = safeGetJson<StoredFacultyRecord[]>(FACULTY_PROFILES_KEY, [])
    for (const f of facultyProfiles) {
      try {
        const { data: existingFaculty } = await supabase
          .from('faculty_profiles')
          .select('id')
          .ilike('username', f.username.trim().toLowerCase())
          .maybeSingle()

        if (existingFaculty) {
          result.skippedCounts.facultyProfiles++
        } else {
          const { error: facErr } = await supabase.from('faculty_profiles').insert({
            id: f.id,
            name: f.name.trim(),
            username: f.username.trim().toLowerCase(),
            role: 'faculty',
            is_active: f.isActive ?? true,
            password_hash: f.passwordHash,
            salt: f.salt,
            must_change_password: f.mustChangePassword ?? false,
            created_at: f.createdAt || now,
            updated_at: f.updatedAt || now,
          })

          if (facErr) {
            result.errors.push({
              key: FACULTY_PROFILES_KEY,
              item: `Faculty @${f.username}`,
              error: facErr.message,
            })
          } else {
            result.migratedCounts.facultyProfiles++
          }
        }
      } catch (err: any) {
        result.errors.push({
          key: FACULTY_PROFILES_KEY,
          item: `Faculty @${f.username}`,
          error: err.message || 'Unknown error',
        })
      }
    }

    // Faculty Dept Assignments
    const facultyDeptAssocs = safeGetJson<StoredDeptAssignment[]>(FACULTY_DEPT_ASSIGNMENTS_KEY, [])
    for (const d of facultyDeptAssocs) {
      try {
        const { error: dErr } = await supabase.from('faculty_department_assignments').upsert(
          {
            id: d.id,
            faculty_id: d.facultyId,
            department_id: d.departmentId,
            created_at: d.createdAt || now,
          },
          { onConflict: 'faculty_id,department_id' }
        )
        if (dErr) {
          result.errors.push({
            key: FACULTY_DEPT_ASSIGNMENTS_KEY,
            item: `Faculty dept assignment ${d.id}`,
            error: dErr.message,
          })
        } else {
          result.migratedCounts.facultyDeptAssignments++
        }
      } catch (err: any) {
        result.errors.push({
          key: FACULTY_DEPT_ASSIGNMENTS_KEY,
          item: `Faculty dept assignment ${d.id}`,
          error: err.message || 'Unknown error',
        })
      }
    }

    // Faculty Year Assignments
    const facultyYearAssocs = safeGetJson<StoredYearAssignment[]>(FACULTY_YEAR_ASSIGNMENTS_KEY, [])
    for (const y of facultyYearAssocs) {
      try {
        const { error: yErr } = await supabase.from('faculty_year_assignments').upsert(
          {
            id: y.id,
            faculty_id: y.facultyId,
            department_id: y.departmentId,
            year_id: y.yearId,
            created_at: y.createdAt || now,
          },
          { onConflict: 'faculty_id,department_id,year_id' }
        )
        if (yErr) {
          result.errors.push({
            key: FACULTY_YEAR_ASSIGNMENTS_KEY,
            item: `Faculty year assignment ${y.id}`,
            error: yErr.message,
          })
        } else {
          result.migratedCounts.facultyYearAssignments++
        }
      } catch (err: any) {
        result.errors.push({
          key: FACULTY_YEAR_ASSIGNMENTS_KEY,
          item: `Faculty year assignment ${y.id}`,
          error: err.message || 'Unknown error',
        })
      }
    }

    // Faculty Subject Assignments
    const facultySubjAssocs = safeGetJson<StoredSubjAssignment[]>(FACULTY_SUBJ_ASSIGNMENTS_KEY, [])
    for (const s of facultySubjAssocs) {
      try {
        const { error: sErr } = await supabase.from('faculty_subject_assignments').upsert(
          {
            id: s.id,
            faculty_id: s.facultyId,
            department_id: s.departmentId,
            year_id: s.yearId,
            subject_id: s.subjectId,
            created_at: s.createdAt || now,
          },
          { onConflict: 'faculty_id,department_id,year_id,subject_id' }
        )
        if (sErr) {
          result.errors.push({
            key: FACULTY_SUBJ_ASSIGNMENTS_KEY,
            item: `Faculty subj assignment ${s.id}`,
            error: sErr.message,
          })
        } else {
          result.migratedCounts.facultySubjAssignments++
        }
      } catch (err: any) {
        result.errors.push({
          key: FACULTY_SUBJ_ASSIGNMENTS_KEY,
          item: `Faculty subj assignment ${s.id}`,
          error: err.message || 'Unknown error',
        })
      }
    }

    // Faculty Class Assignments
    const facultyClassAssocs = safeGetJson<StoredClassAssignment[]>(FACULTY_CLASS_ASSIGNMENTS_KEY, [])
    for (const c of facultyClassAssocs) {
      try {
        const { error: cErr } = await supabase.from('faculty_class_assignments').upsert(
          {
            id: c.id,
            faculty_id: c.facultyId,
            department_id: c.departmentId,
            year_id: c.yearId,
            class_id: c.classId,
            created_at: c.createdAt || now,
          },
          { onConflict: 'faculty_id,department_id,year_id,class_id' }
        )
        if (cErr) {
          result.errors.push({
            key: FACULTY_CLASS_ASSIGNMENTS_KEY,
            item: `Faculty class assignment ${c.id}`,
            error: cErr.message,
          })
        } else {
          result.migratedCounts.facultyClassAssignments++
        }
      } catch (err: any) {
        result.errors.push({
          key: FACULTY_CLASS_ASSIGNMENTS_KEY,
          item: `Faculty class assignment ${c.id}`,
          error: err.message || 'Unknown error',
        })
      }
    }

    // ----------------------------------------------------
    // Step 7: Task Class Associations (public.tasks)
    // ----------------------------------------------------
    options?.onProgress?.('Migrating Task Class associations...', 7, 7)
    const taskAssocsStore = safeGetJson<Record<string, any>>(TASK_CLASS_STORE_KEY, {})
    for (const [taskId, assoc] of Object.entries(taskAssocsStore)) {
      try {
        if (assoc?.classId || assoc?.classIds) {
          const classId = assoc.classId || (Array.isArray(assoc.classIds) && assoc.classIds[0]) || null
          const classIds = Array.isArray(assoc.classIds) ? assoc.classIds : classId ? [classId] : []
          const { error: taskErr } = await supabase
            .from('tasks')
            .update({ class_id: classId, class_ids: classIds })
            .eq('id', taskId)

          if (taskErr) {
            result.errors.push({
              key: TASK_CLASS_STORE_KEY,
              item: `Task ${taskId}`,
              error: taskErr.message,
            })
          } else {
            result.migratedCounts.taskClassAssociations++
          }
        }
      } catch (err: any) {
        result.errors.push({
          key: TASK_CLASS_STORE_KEY,
          item: `Task ${taskId}`,
          error: err.message || 'Unknown error',
        })
      }
    }

    result.success = result.errors.length === 0

    // Save migration result report
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(MIGRATION_LAST_RESULT_KEY, JSON.stringify(result))

        // Clean up legacy keys if requested and successful or mostly successful
        if (archiveLocal && result.errors.length === 0) {
          localStorage.removeItem(DEPT_META_KEY)
          localStorage.removeItem(ACADEMIC_YEARS_STORAGE_KEY)
          localStorage.removeItem(DEPARTMENT_CLASSES_STORAGE_KEY)
          localStorage.removeItem(DEPARTMENT_YEAR_SUBJECT_MAP_KEY)
          localStorage.removeItem(DEPARTMENT_STUDENTS_STORAGE_KEY)
          localStorage.removeItem(FACULTY_PROFILES_KEY)
          localStorage.removeItem(FACULTY_DEPT_ASSIGNMENTS_KEY)
          localStorage.removeItem(FACULTY_YEAR_ASSIGNMENTS_KEY)
          localStorage.removeItem(FACULTY_SUBJ_ASSIGNMENTS_KEY)
          localStorage.removeItem(FACULTY_CLASS_ASSIGNMENTS_KEY)
          localStorage.removeItem(TASK_CLASS_STORE_KEY)
        }
      }
    } catch {
      // Ignore
    }

    return result
  },

  /**
   * Retrieves the last migration execution result, if any.
   */
  getLastMigrationResult(): MigrationResult | null {
    return safeGetJson<MigrationResult | null>(MIGRATION_LAST_RESULT_KEY, null)
  },
}
