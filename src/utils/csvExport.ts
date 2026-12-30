import type { Student } from '../types'
import { formatDateDDMMYYYY } from './date'

/**
 * Sanitizes a string for use as a safe file name across Mac, Windows, and Linux.
 * Removes/replaces characters like / \ ? % * : | " < > and control characters.
 */
export function sanitizeFileName(name: string): string {
  const sanitized = name
    .replace(/[/\\?%*:|"<>]/g, '-')
    .replace(/\s+/g, ' ')
    .trim()

  return sanitized || 'Task_Submissions'
}

/**
 * Generates CSV content conforming to the exact specification:
 * Header: Roll Number,Submitted On
 * Rows: <Roll Number>,<DD/MM/YYYY or empty>
 *
 * Example:
 * Roll Number,Submitted On
 * 1,
 * 2,
 * 3,02/10/2026
 * 91,02/10/2026
 * 92,
 */
function escapeCSVField(value: string): string {
  if (/[,"\n\r]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`
  }
  return value
}

export function generateTaskCSV(students: Student[]): string {
  const header = 'Roll Number,Student Name,Submitted On'
  const rows = students.map((student) => {
    const formattedDate =
      student.submitted && student.submissionDate
        ? formatDateDDMMYYYY(student.submissionDate, '')
        : ''
    const studentName = student.name?.trim() || '—'
    return `${escapeCSVField(String(student.rollNumber))},${escapeCSVField(studentName)},${escapeCSVField(formattedDate)}`
  })

  return [header, ...rows].join('\r\n')
}

/**
 * Triggers a browser download of the task submissions as a CSV file.
 * Filename is <taskName>.csv (sanitized).
 */
export function downloadTaskCSV(taskName: string, students: Student[]): void {
  try {
    const csvContent = generateTaskCSV(students)
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    const filename = `${sanitizeFileName(taskName)}.csv`

    link.setAttribute('href', url)
    link.setAttribute('download', filename)
    link.style.display = 'none'

    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)

    setTimeout(() => URL.revokeObjectURL(url), 200)
  } catch (err) {
    console.error('Failed to generate or download CSV:', err)
    throw new Error('Failed to generate CSV file for download.')
  }
}

/**
 * Generates consolidated CSV content for an entire subject with all its tasks/assignments:
 * Header: Roll Number,Assignment 1,Assignment 2,...
 * Rows: <Roll Number>,<Date 1>,<Date 2>,...
 */
export function generateSubjectCSV(
  tasks: { id: string; name: string }[],
  rollNumbers: (number | string)[],
  submissionsMap: Map<string, { submitted: boolean; submissionDate: string | null }>
): string {
  const headers = [
    'Roll Number',
    ...tasks.map((t) => `"${t.name.replace(/"/g, '""')}"`),
  ].join(',')

  const rows = rollNumbers.map((roll) => {
    const dates = tasks.map((task) => {
      const sub = submissionsMap.get(`${task.id}_${roll}`)
      if (sub && sub.submitted && sub.submissionDate) {
        return formatDateDDMMYYYY(sub.submissionDate, '')
      }
      return ''
    })
    return [`"${roll}"`, ...dates].join(',')
  })

  return [headers, ...rows].join('\r\n')
}

/**
 * Triggers a browser download of the consolidated subject spreadsheet as a CSV file.
 * Filename is <subjectName>_Submission_Sheet.csv.
 */
export function downloadSubjectCSV(
  subjectName: string,
  tasks: { id: string; name: string }[],
  rollNumbers: (number | string)[],
  submissionsMap: Map<string, { submitted: boolean; submissionDate: string | null }>
): void {
  try {
    const csvContent = generateSubjectCSV(tasks, rollNumbers, submissionsMap)
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    const filename = `${sanitizeFileName(subjectName)}_Submission_Sheet.csv`

    link.setAttribute('href', url)
    link.setAttribute('download', filename)
    link.style.display = 'none'

    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)

    setTimeout(() => URL.revokeObjectURL(url), 200)
  } catch (err) {
    console.error('Failed to generate or download Subject CSV:', err)
    throw new Error('Failed to generate Subject CSV file for download.')
  }
}

