import "jsr:@supabase/functions-js/edge-runtime.d.ts"
import { createClient } from "jsr:@supabase/supabase-js@2"
import { corsHeaders, errorResponse } from "./utils/response.ts"
import { authorizeAcademicCaller } from "./middleware/authorization.ts"
import { handleGetDepartments, handleGetSections } from "./handlers/departments.ts"
import {
  handleAddYear,
  handleDeleteYear,
  handleGetYearsByDepartment,
  handleUpdateYear,
} from "./handlers/academicYears.ts"
import {
  handleAddClass,
  handleDeleteClass,
  handleDeleteClassesForYear,
  handleGetAllClassesForDepartment,
  handleGetClassById,
  handleGetClassByName,
  handleGetClasses,
  handleGetStudentsForClass,
  handleSaveClassSettings,
  handleUpdateClass,
} from "./handlers/classes.ts"
import {
  handleAddYearSubject,
  handleCreateSubject,
  handleDeleteSubject,
  handleDeleteSubjectsForYear,
  handleGetSubjects,
  handleGetYearSubjects,
  handleUpdateSubject,
} from "./handlers/subjects.ts"
import {
  handleAddStudentsBatch,
  handleAssignStudentsToClass,
  handleBulkUpdateStudentNames,
  handleCheckConflicts,
  handleDeleteStudent,
  handleDeleteStudentsForYear,
  handleGetStudentsByDepartment,
  handleGetStudentsByDepartmentAndYear,
  handleUnassignStudentsFromClass,
  handleUpdateStudent,
} from "./handlers/students.ts"

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')

    if (!supabaseUrl || !serviceRoleKey) {
      return errorResponse('Server misconfiguration: missing Supabase environment variables.', 500)
    }

    const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    })

    const auth = await authorizeAcademicCaller(req, supabaseAdmin, serviceRoleKey)
    if (!auth.ctx) {
      return errorResponse(auth.error || 'Unauthorized.', auth.status || 401)
    }

    const url = new URL(req.url)
    let body: Record<string, any> = {}
    if (req.method === 'POST' || req.method === 'PUT' || req.method === 'PATCH' || req.method === 'DELETE') {
      try {
        const text = await req.text()
        if (text) body = JSON.parse(text)
      } catch {
        return errorResponse('Invalid JSON request body.', 400)
      }
    }

    const action = String(body.action || url.searchParams.get('action') || '')

    switch (action) {
      // Departments & Sections
      case 'get-departments':
        return await handleGetDepartments(supabaseAdmin, auth.ctx)
      case 'get-sections':
        return await handleGetSections(supabaseAdmin, auth.ctx, body.departmentId)

      // Academic Years
      case 'get-years-by-department':
        return await handleGetYearsByDepartment(supabaseAdmin, auth.ctx, String(body.departmentId || ''))
      case 'add-year':
        return await handleAddYear(supabaseAdmin, auth.ctx, String(body.departmentId || ''), String(body.name || ''))
      case 'update-year':
        return await handleUpdateYear(
          supabaseAdmin,
          auth.ctx,
          String(body.departmentId || ''),
          String(body.yearId || ''),
          String(body.newName || '')
        )
      case 'delete-year':
        return await handleDeleteYear(
          supabaseAdmin,
          auth.ctx,
          String(body.departmentId || ''),
          String(body.yearId || '')
        )

      // Classes
      case 'get-classes':
        return await handleGetClasses(
          supabaseAdmin,
          auth.ctx,
          String(body.departmentId || ''),
          String(body.yearId || '')
        )
      case 'get-all-classes-for-department':
        return await handleGetAllClassesForDepartment(supabaseAdmin, auth.ctx, String(body.departmentId || ''))
      case 'get-class-by-name':
        return await handleGetClassByName(
          supabaseAdmin,
          auth.ctx,
          String(body.departmentId || ''),
          String(body.className || '')
        )
      case 'get-class-by-id':
        return await handleGetClassById(
          supabaseAdmin,
          auth.ctx,
          String(body.departmentId || ''),
          String(body.classId || '')
        )
      case 'get-students-for-class':
        return await handleGetStudentsForClass(
          supabaseAdmin,
          auth.ctx,
          String(body.departmentId || ''),
          String(body.classId || '')
        )
      case 'add-class':
        return await handleAddClass(
          supabaseAdmin,
          auth.ctx,
          String(body.departmentId || ''),
          String(body.yearId || ''),
          String(body.name || '')
        )
      case 'update-class':
        return await handleUpdateClass(
          supabaseAdmin,
          auth.ctx,
          String(body.departmentId || ''),
          String(body.yearId || ''),
          String(body.classId || ''),
          String(body.newName || '')
        )
      case 'save-class-settings':
        return await handleSaveClassSettings(
          supabaseAdmin,
          auth.ctx,
          String(body.departmentId || ''),
          String(body.yearId || ''),
          String(body.classId || ''),
          body.settings || {}
        )
      case 'delete-class':
        return await handleDeleteClass(
          supabaseAdmin,
          auth.ctx,
          String(body.departmentId || ''),
          String(body.yearId || ''),
          String(body.classId || '')
        )
      case 'delete-classes-for-year':
        return await handleDeleteClassesForYear(
          supabaseAdmin,
          auth.ctx,
          String(body.departmentId || ''),
          String(body.yearId || '')
        )

      // Subjects
      case 'get-subjects':
        return await handleGetSubjects(supabaseAdmin, auth.ctx, body.departmentId)
      case 'get-year-subjects':
        return await handleGetYearSubjects(
          supabaseAdmin,
          auth.ctx,
          String(body.departmentId || ''),
          String(body.yearId || '')
        )
      case 'create-subject':
        return await handleCreateSubject(
          supabaseAdmin,
          auth.ctx,
          String(body.departmentId || ''),
          String(body.name || ''),
          body.code ?? null
        )
      case 'add-year-subject':
        return await handleAddYearSubject(
          supabaseAdmin,
          auth.ctx,
          String(body.departmentId || ''),
          String(body.yearId || ''),
          String(body.name || ''),
          body.code ?? null
        )
      case 'update-subject':
        return await handleUpdateSubject(
          supabaseAdmin,
          auth.ctx,
          String(body.id || ''),
          String(body.name || ''),
          body.code ?? null
        )
      case 'delete-subject':
        return await handleDeleteSubject(
          supabaseAdmin,
          auth.ctx,
          String(body.id || ''),
          body.departmentId ? String(body.departmentId) : undefined
        )
      case 'delete-subjects-for-year':
        return await handleDeleteSubjectsForYear(
          supabaseAdmin,
          auth.ctx,
          String(body.departmentId || ''),
          String(body.yearId || '')
        )

      // Students (Department Roster)
      case 'get-students-by-department':
        return await handleGetStudentsByDepartment(supabaseAdmin, auth.ctx, String(body.departmentId || ''))
      case 'get-students-by-department-year':
        return await handleGetStudentsByDepartmentAndYear(
          supabaseAdmin,
          auth.ctx,
          String(body.departmentId || ''),
          String(body.yearId || '')
        )
      case 'check-conflicts':
        return await handleCheckConflicts(
          supabaseAdmin,
          auth.ctx,
          String(body.departmentId || ''),
          Array.isArray(body.rollNumbers) ? body.rollNumbers : []
        )
      case 'add-students-batch':
        return await handleAddStudentsBatch(
          supabaseAdmin,
          auth.ctx,
          String(body.departmentId || ''),
          String(body.yearId || ''),
          String(body.entryType || 'regular'),
          Array.isArray(body.rollNumbers) ? body.rollNumbers : []
        )
      case 'update-student':
        return await handleUpdateStudent(
          supabaseAdmin,
          auth.ctx,
          String(body.departmentId || ''),
          String(body.studentId || ''),
          body.updates || {}
        )
      case 'bulk-update-student-names':
        return await handleBulkUpdateStudentNames(
          supabaseAdmin,
          auth.ctx,
          String(body.departmentId || ''),
          String(body.yearId || ''),
          Array.isArray(body.entries) ? body.entries : []
        )
      case 'delete-student':
        return await handleDeleteStudent(
          supabaseAdmin,
          auth.ctx,
          String(body.departmentId || ''),
          String(body.studentId || '')
        )
      case 'delete-students-for-year':
      case 'clear-students-for-year':
        return await handleDeleteStudentsForYear(
          supabaseAdmin,
          auth.ctx,
          String(body.departmentId || ''),
          String(body.yearId || ''),
          body.entryType ? String(body.entryType) : undefined
        )
      case 'assign-students-to-class':
        return await handleAssignStudentsToClass(
          supabaseAdmin,
          auth.ctx,
          String(body.departmentId || ''),
          String(body.yearId || ''),
          String(body.classId || ''),
          Array.isArray(body.studentIds) ? body.studentIds : []
        )
      case 'unassign-students-from-class':
        return await handleUnassignStudentsFromClass(supabaseAdmin, auth.ctx, String(body.classId || ''))

      default:
        return errorResponse(`Unknown action: "${action}"`, 404)
    }
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Internal server error'
    return errorResponse(message, 500)
  }
})
