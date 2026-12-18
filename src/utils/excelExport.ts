import ExcelJS from 'exceljs'
import type { Student } from '../types'
import { formatDateDDMMYYYY } from './date'
import { sanitizeFileName } from './csvExport'

export type ExcelFilterType = 'all' | 'submitted' | 'pending'

function sanitizeWorksheetName(name: string): string {
  const cleaned = name.replace(/[/*?:[\]\\]/g, ' ').replace(/\s+/g, ' ').trim()
  return (cleaned || 'Form_Responses').slice(0, 31)
}

function escapeTSVCell(value: string): string {
  if (/[\t\n\r"]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`
  }
  return value
}

/**
 * Generates and downloads a genuine .xlsx Excel workbook for Form task submissions.
 * Respects the active filter (All, Submitted, Pending) and preserves full student responses.
 */
export async function downloadFormTaskExcel(params: {
  taskName: string
  className?: string | null
  filter: ExcelFilterType
  students: Student[]
}): Promise<void> {
  const { taskName, className, filter, students } = params

  const workbook = new ExcelJS.Workbook()
  workbook.creator = 'seeR CR Task Tracker'
  workbook.created = new Date()

  const sheetName = sanitizeWorksheetName(
    className ? `${taskName} - ${className}` : taskName
  )
  const worksheet = workbook.addWorksheet(sheetName)

  worksheet.columns = [
    { header: 'Roll Number', key: 'rollNumber', width: 20 },
    { header: 'Submission Status', key: 'status', width: 20 },
    { header: 'Submitted On', key: 'submittedOn', width: 18 },
    { header: 'Student Response', key: 'response', width: 65 },
  ]

  // Style header row
  const headerRow = worksheet.getRow(1)
  headerRow.font = { bold: true, color: { argb: 'FF065F46' }, size: 11 }
  headerRow.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FFECFDF5' },
  }
  headerRow.alignment = { vertical: 'middle', horizontal: 'left' }
  headerRow.height = 24

  students.forEach((student) => {
    const isSubmitted = Boolean(student.submitted)
    const formattedDate =
      isSubmitted && student.submissionDate
        ? formatDateDDMMYYYY(student.submissionDate, '—')
        : '—'
    const responseText = isSubmitted ? (student.responseText || '') : ''

    const row = worksheet.addRow({
      rollNumber: String(student.rollNumber),
      status: isSubmitted ? 'Submitted' : 'Pending',
      submittedOn: formattedDate,
      response: responseText,
    })

    row.alignment = { vertical: 'top', wrapText: true }
  })

  // Apply subtle borders to all cells
  worksheet.eachRow((row) => {
    row.eachCell((cell) => {
      cell.border = {
        top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        right: { style: 'thin', color: { argb: 'FFE2E8F0' } },
      }
    })
  })

  const buffer = await workbook.xlsx.writeBuffer()
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')

  const filterSuffix =
    filter === 'submitted' ? 'Submitted' : filter === 'pending' ? 'Pending' : 'All'
  const baseName = sanitizeFileName(taskName)
  const classPart = className ? `_${sanitizeFileName(className)}` : ''
  link.setAttribute('href', url)
  link.setAttribute('download', `${baseName}${classPart}_${filterSuffix}.xlsx`)
  link.style.display = 'none'

  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  setTimeout(() => URL.revokeObjectURL(url), 250)
}

/**
 * Formats currently displayed Form task rows as Tab-Separated Values (TSV)
 * and copies them to the clipboard for direct pasting into Excel or Google Sheets.
 */
export async function copyFormTaskTSV(students: Student[]): Promise<void> {
  const headers = ['Roll Number', 'Submission Status', 'Submitted On', 'Student Response']
  const lines = [headers.map(escapeTSVCell).join('\t')]

  for (const student of students) {
    const isSubmitted = Boolean(student.submitted)
    const formattedDate =
      isSubmitted && student.submissionDate
        ? formatDateDDMMYYYY(student.submissionDate, '—')
        : '—'
    const responseText = isSubmitted ? (student.responseText || '') : '—'

    lines.push(
      [
        escapeTSVCell(String(student.rollNumber)),
        escapeTSVCell(isSubmitted ? 'Submitted' : 'Pending'),
        escapeTSVCell(formattedDate),
        escapeTSVCell(responseText),
      ].join('\t')
    )
  }

  const tsv = lines.join('\n')

  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(tsv)
    return
  }

  const textarea = document.createElement('textarea')
  textarea.value = tsv
  textarea.setAttribute('readonly', '')
  textarea.style.position = 'fixed'
  textarea.style.opacity = '0'
  document.body.appendChild(textarea)
  textarea.select()
  const ok = document.execCommand('copy')
  document.body.removeChild(textarea)
  if (!ok) {
    throw new Error('Clipboard copy failed.')
  }
}
