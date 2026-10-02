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
export function generateTaskCSV(students: Student[]): string {
  const header = 'Roll Number,Submitted On'
  const rows = students.map((student) => {
    const formattedDate =
      student.submitted && student.submissionDate
        ? formatDateDDMMYYYY(student.submissionDate, '')
        : ''
    return `${student.rollNumber},${formattedDate}`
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
