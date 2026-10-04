import { supabase } from './supabase'
import type { Student } from '../types'
import type { Database } from '../types/database'
import { getCurrentDateFormatted } from '../utils/date'

type StudentRow = Database['public']['Tables']['students']['Row']

function mapRowToStudent(row: StudentRow): Student {
  return {
    id: row.id,
    classId: row.class_id,
    rollNumber: row.roll_number,
    submitted: row.submitted,
    submissionDate: row.submission_date,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

export const studentService = {
  /**
   * Fetches all students for a given class ID, ordered by roll number ascending.
   */
  async getStudentsByClassId(classId: string): Promise<Student[]> {
    const { data, error } = await supabase
      .from('students')
      .select('*')
      .eq('class_id', classId)
      .order('roll_number', { ascending: true })

    if (error) {
      console.error('Error fetching students:', error)
      throw new Error(`Failed to load student records: ${error.message}`)
    }

    return (data || []).map(mapRowToStudent)
  },

  /**
   * Dynamically generates and persists student records for a roll number range.
   */
  async generateStudentsForClass(
    classId: string,
    startingRollNumber: number,
    endingRollNumber: number
  ): Promise<Student[]> {
    const recordsToInsert = []

    for (let r = startingRollNumber; r <= endingRollNumber; r++) {
      recordsToInsert.push({
        class_id: classId,
        roll_number: String(r),
        submitted: false,
        submission_date: null,
      })
    }

    // Insert in batches of 500 if range is large
    const batchSize = 500
    const insertedRows: StudentRow[] = []

    for (let i = 0; i < recordsToInsert.length; i += batchSize) {
      const chunk = recordsToInsert.slice(i, i + batchSize)
      const { data, error } = await supabase
        .from('students')
        .insert(chunk)
        .select()

      if (error || !data) {
        console.error('Error inserting student records batch:', error)
        throw new Error(
          `Failed to save generated roll numbers: ${error?.message || 'Unknown database error'}`
        )
      }

      insertedRows.push(...data)
    }

    // Return sorted by roll number
    insertedRows.sort((a, b) => a.roll_number.localeCompare(b.roll_number, undefined, { numeric: true }))
    return insertedRows.map(mapRowToStudent)
  },

  /**
   * Toggles the submission status of a student.
   * If submitted -> unmarks, clears submission_date.
   * If not submitted -> marks submitted with today's real date (YYYY-MM-DD).
   */
  async toggleSubmissionStatus(
    studentId: string,
    currentSubmitted: boolean
  ): Promise<Student> {
    const nextSubmitted = !currentSubmitted
    const nextSubmissionDate = nextSubmitted ? getCurrentDateFormatted() : null

    const { data, error } = await supabase
      .from('students')
      .update({
        submitted: nextSubmitted,
        submission_date: nextSubmissionDate,
      })
      .eq('id', studentId)
      .select()
      .single()

    if (error || !data) {
      console.error('Error updating student submission status:', error)
      throw new Error(
        `Failed to update submission status: ${error?.message || 'Database update failed'}`
      )
    }

    return mapRowToStudent(data)
  },
}
