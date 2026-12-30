import ExcelJS from 'exceljs'
import type {
  AdminTaskReportSection,
  AdminTaskReportStudent,
  FormQuestion,
  Student,
  StudentFormAnswers,
  FormEvaluationSummary,
  Task,
} from '../types'
import { formatDateDDMMYYYY } from './date'
import { sanitizeFileName } from './csvExport'

export type ExcelFilterType = 'all' | 'submitted' | 'pending'

interface DynamicFormColumn {
  key: string
  header: string
  width: number
  extract: (params: {
    submitted: boolean
    responseText?: string | null
    formAnswers?: StudentFormAnswers | null
    formEvaluation?: FormEvaluationSummary | null
  }) => string
}

function sanitizeWorksheetName(name: string): string {
  const cleaned = name.replace(/[/*?:[\]\\]/g, ' ').replace(/\s+/g, ' ').trim()
  return (cleaned || 'Form_Responses').slice(0, 31)
}

function sanitizeUniqueWorksheetName(name: string, usedLowerNames: Set<string>): string {
  const base = sanitizeWorksheetName(name || 'Section')
  if (!usedLowerNames.has(base.toLowerCase())) {
    usedLowerNames.add(base.toLowerCase())
    return base
  }
  let counter = 2
  while (counter < 1000) {
    const suffix = ` (${counter})`
    const candidate = `${base.slice(0, Math.max(1, 31 - suffix.length))}${suffix}`
    if (!usedLowerNames.has(candidate.toLowerCase())) {
      usedLowerNames.add(candidate.toLowerCase())
      return candidate
    }
    counter++
  }
  return base
}

function escapeTSVCell(value: string): string {
  if (/[\t\n\r"]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`
  }
  return value
}

/**
 * Builds dynamic Excel/TSV columns from a task's structured formSchema (if present),
 * or falls back to a single "Student Response" column for legacy Form tasks.
 */
export function buildFormColumns(task?: Pick<Task, 'responseType' | 'formSchema'> | null): DynamicFormColumn[] {
  if (!task || task.responseType !== 'form') {
    return []
  }

  const schema = Array.isArray(task.formSchema) ? (task.formSchema as FormQuestion[]) : []
  if (schema.length === 0) {
    return [
      {
        key: 'response',
        header: 'Student Response',
        width: 55,
        extract: ({ submitted, responseText }) => (submitted ? responseText || '' : '—'),
      },
    ]
  }

  const cols: DynamicFormColumn[] = []
  let hasAnyGraded = false

  for (const q of schema) {
    const isGraded = q.type === 'single_choice_graded' || q.type === 'multiple_choice_graded'
    if (isGraded) hasAnyGraded = true

    cols.push({
      key: `q_${q.id}`,
      header: q.prompt,
      width: 32,
      extract: ({ submitted, formAnswers, responseText }) => {
        if (!submitted) return '—'
        const ans = formAnswers?.[q.id]
        if (!ans) return responseText || '—'
        if (q.type === 'text') return ans.textAnswer || '—'
        if (ans.selectedOptionLabels && ans.selectedOptionLabels.length > 0) {
          return ans.selectedOptionLabels.join(', ')
        }
        if (ans.selectedOptionIds && ans.selectedOptionIds.length > 0) {
          const labels = ans.selectedOptionIds
            .map((oid) => q.options?.find((o) => o.id === oid)?.label || oid)
            .filter(Boolean)
          if (labels.length > 0) return labels.join(', ')
        }
        return '—'
      },
    })

    // Conditional text columns for any option with conditionalText enabled
    for (const opt of q.options || []) {
      if (opt.conditionalText?.enabled) {
        cols.push({
          key: `q_${q.id}_cond_${opt.id}`,
          header: `${opt.conditionalText.label} (${opt.label})`,
          width: 34,
          extract: ({ submitted, formAnswers }) => {
            if (!submitted) return ''
            const cond = formAnswers?.[q.id]?.conditionalTexts?.[opt.id]
            return cond?.text || ''
          },
        })
      }
    }

    if (isGraded) {
      cols.push({
        key: `q_${q.id}_grade`,
        header: `${q.prompt} — Result`,
        width: 20,
        extract: ({ submitted, formEvaluation }) => {
          if (!submitted) return '—'
          const res = formEvaluation?.results?.[q.id]
          if (!res) return '—'
          return `${res.isCorrect ? 'Correct' : 'Incorrect'} (${res.earnedMarks}/${res.maxMarks})`
        },
      })
    }
  }

  if (hasAnyGraded) {
    cols.push({
      key: 'total_score',
      header: 'Total Score',
      width: 16,
      extract: ({ submitted, formEvaluation }) => {
        if (!submitted || !formEvaluation) return '—'
        return `${formEvaluation.totalScore} / ${formEvaluation.maxScore}`
      },
    })
  }

  return cols
}

function applyWorksheetFormatting(worksheet: ExcelJS.Worksheet): void {
  const headerRow = worksheet.getRow(1)
  headerRow.font = { bold: true, color: { argb: 'FF065F46' }, size: 11 }
  headerRow.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FFECFDF5' },
  }
  headerRow.alignment = { vertical: 'middle', horizontal: 'left', wrapText: true }
  headerRow.height = 26

  const totalCols = worksheet.columns?.length || worksheet.columnCount || 1
  worksheet.views = [{ state: 'frozen', ySplit: 1 }]
  if (totalCols > 0) {
    worksheet.autoFilter = {
      from: { row: 1, column: 1 },
      to: { row: 1, column: totalCols },
    }
  }

  // Preserve Roll Number column as text (including leading zeros)
  const rollCol = worksheet.getColumn('rollNumber')
  if (rollCol) {
    rollCol.numFmt = '@'
  }

  // Auto-adjust column widths within readable bounds based on header & cell content
  worksheet.columns?.forEach((col, idx) => {
    const baseWidth = typeof col.width === 'number' ? col.width : 18
    let maxLen = baseWidth
    col.eachCell?.({ includeEmpty: false }, (cell, rowNum) => {
      const val = cell.value == null ? '' : String(cell.value)
      const longestLine = val.split('\n').reduce((m, line) => Math.max(m, line.length), 0)
      const padded = rowNum === 1 ? longestLine + 4 : longestLine + 3
      if (padded > maxLen) maxLen = padded
    })
    const targetCol = worksheet.getColumn(idx + 1)
    targetCol.width = Math.min(Math.max(baseWidth, maxLen), 55)
  })

  worksheet.eachRow((row, rowNumber) => {
    if (rowNumber > 1) {
      row.alignment = { vertical: 'top', wrapText: true }
    }
    row.eachCell((cell, colNumber) => {
      cell.border = {
        top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        right: { style: 'thin', color: { argb: 'FFE2E8F0' } },
      }
      if (rowNumber > 1 && colNumber === 1) {
        cell.numFmt = '@'
      }
    })
  })
}

function triggerWorkbookDownload(workbook: ExcelJS.Workbook, filename: string): Promise<void> {
  return workbook.xlsx.writeBuffer().then((buffer) => {
    const blob = new Blob([buffer], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.setAttribute('href', url)
    link.setAttribute('download', filename)
    link.style.display = 'none'
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    setTimeout(() => URL.revokeObjectURL(url), 250)
  })
}

function styleAndDownloadWorkbook(
  workbook: ExcelJS.Workbook,
  worksheet: ExcelJS.Worksheet,
  filename: string
): Promise<void> {
  applyWorksheetFormatting(worksheet)
  return triggerWorkbookDownload(workbook, filename)
}

async function copyTextToClipboard(text: string): Promise<void> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text)
    return
  }
  const textarea = document.createElement('textarea')
  textarea.value = text
  textarea.setAttribute('readonly', '')
  textarea.style.position = 'fixed'
  textarea.style.opacity = '0'
  document.body.appendChild(textarea)
  textarea.select()
  document.execCommand('copy')
  document.body.removeChild(textarea)
}

/**
 * Generates and downloads a genuine .xlsx Excel workbook for Form task submissions (CR / Faculty class-level).
 */
export async function downloadFormTaskExcel(params: {
  taskName: string
  task?: Task | null
  className?: string | null
  filter: ExcelFilterType
  students: Student[]
}): Promise<void> {
  const { taskName, task, className, filter, students } = params
  const dynamicCols = buildFormColumns(task || { responseType: 'form', formSchema: null })

  const workbook = new ExcelJS.Workbook()
  workbook.creator = 'seeR CR Task Tracker'
  workbook.created = new Date()

  const sheetName = sanitizeWorksheetName(className ? `${taskName} - ${className}` : taskName)
  const worksheet = workbook.addWorksheet(sheetName)

  worksheet.columns = [
    { header: 'Roll Number', key: 'rollNumber', width: 20 },
    { header: 'Student Name', key: 'studentName', width: 26 },
    { header: 'Submission Status', key: 'status', width: 18 },
    ...dynamicCols.map((c) => ({ header: c.header, key: c.key, width: c.width })),
    { header: 'Submitted On', key: 'submittedOn', width: 18 },
  ]

  for (const student of students) {
    const isSubmitted = Boolean(student.submitted)
    const formattedDate =
      isSubmitted && student.submissionDate ? formatDateDDMMYYYY(student.submissionDate, '—') : '—'

    const rowData: Record<string, string> = {
      rollNumber: String(student.rollNumber),
      studentName: student.name?.trim() || '—',
      status: isSubmitted ? 'Submitted' : 'Pending',
      submittedOn: formattedDate,
    }
    for (const col of dynamicCols) {
      rowData[col.key] = col.extract({
        submitted: isSubmitted,
        responseText: student.responseText,
        formAnswers: student.formAnswers,
        formEvaluation: student.formEvaluation,
      })
    }
    worksheet.addRow(rowData)
  }

  const filterSuffix = filter === 'submitted' ? 'Submitted' : filter === 'pending' ? 'Pending' : 'All'
  const baseName = sanitizeFileName(taskName)
  const classPart = className ? `_${sanitizeFileName(className)}` : ''
  await styleAndDownloadWorkbook(workbook, worksheet, `${baseName}${classPart}_${filterSuffix}.xlsx`)
}

/**
 * Copies Form task rows as TSV for Excel / Google Sheets (CR / Faculty class-level).
 */
export async function copyFormTaskTSV(students: Student[], task?: Task | null): Promise<void> {
  const dynamicCols = buildFormColumns(task || { responseType: 'form', formSchema: null })
  const headers = [
    'Roll Number',
    'Student Name',
    'Submission Status',
    ...dynamicCols.map((c) => c.header),
    'Submitted On',
  ]
  const lines = [headers.map(escapeTSVCell).join('\t')]

  for (const student of students) {
    const isSubmitted = Boolean(student.submitted)
    const formattedDate =
      isSubmitted && student.submissionDate ? formatDateDDMMYYYY(student.submissionDate, '—') : '—'

    lines.push(
      [
        escapeTSVCell(String(student.rollNumber)),
        escapeTSVCell(student.name?.trim() || '—'),
        escapeTSVCell(isSubmitted ? 'Submitted' : 'Pending'),
        ...dynamicCols.map((col) =>
          escapeTSVCell(
            col.extract({
              submitted: isSubmitted,
              responseText: student.responseText,
              formAnswers: student.formAnswers,
              formEvaluation: student.formEvaluation,
            })
          )
        ),
        escapeTSVCell(formattedDate),
      ].join('\t')
    )
  }

  await copyTextToClipboard(lines.join('\n'))
}

/**
 * Builds a genuine multi-worksheet .xlsx workbook where each assigned section
 * has its own dedicated worksheet tab with consistent columns and formatting.
 */
export function buildAdminCombinedTaskWorkbook(params: {
  task: Task
  sections: AdminTaskReportSection[]
  filter: ExcelFilterType
  searchQuery?: string
}): ExcelJS.Workbook {
  const { task, sections, filter, searchQuery = '' } = params
  const dynamicCols = buildFormColumns(task)

  const workbook = new ExcelJS.Workbook()
  workbook.creator = 'seeR Admin Portal'
  workbook.created = new Date()

  const usedSheetNames = new Set<string>()
  const q = searchQuery.trim().toLowerCase()

  const targetSections = sections.length > 0 ? sections : []
  for (const sec of targetSections) {
    const sheetName = sanitizeUniqueWorksheetName(sec.className, usedSheetNames)
    const worksheet = workbook.addWorksheet(sheetName)

    worksheet.columns = [
      { header: 'Roll Number', key: 'rollNumber', width: 20 },
      { header: 'Student Name', key: 'studentName', width: 26 },
      { header: 'Status', key: 'status', width: 16 },
      ...dynamicCols.map((c) => ({ header: c.header, key: c.key, width: c.width })),
      { header: 'Submitted On', key: 'submittedOn', width: 18 },
    ]

    const filteredStudents = (sec.students || []).filter((st) => {
      if (filter === 'submitted' && !st.submitted) return false
      if (filter === 'pending' && st.submitted) return false
      if (q) {
        const matchesRoll = st.rollNumber.toLowerCase().includes(q)
        const matchesName = (st.name || '').toLowerCase().includes(q)
        const matchesSec = st.className.toLowerCase().includes(q)
        if (!matchesRoll && !matchesName && !matchesSec) return false
      }
      return true
    })

    for (const st of filteredStudents) {
      const isSubmitted = Boolean(st.submitted)
      const formattedDate =
        isSubmitted && st.submissionDate ? formatDateDDMMYYYY(st.submissionDate, '—') : '—'

      const rowData: Record<string, string> = {
        rollNumber: String(st.rollNumber),
        studentName: st.name?.trim() || '—',
        status: isSubmitted ? 'Submitted' : 'Pending',
        submittedOn: formattedDate,
      }
      for (const col of dynamicCols) {
        rowData[col.key] = col.extract({
          submitted: isSubmitted,
          responseText: st.responseText,
          formAnswers: st.formAnswers,
          formEvaluation: st.formEvaluation,
        })
      }
      const addedRow = worksheet.addRow(rowData)
      const rollCell = addedRow.getCell('rollNumber')
      rollCell.value = String(st.rollNumber)
      rollCell.numFmt = '@'
      const statusCell = addedRow.getCell('status')
      statusCell.font = {
        bold: true,
        color: { argb: isSubmitted ? 'FF065F46' : 'FF92400E' },
      }
    }

    applyWorksheetFormatting(worksheet)
  }

  if (workbook.worksheets.length === 0) {
    const fallbackSheet = workbook.addWorksheet('Report')
    fallbackSheet.columns = [
      { header: 'Roll Number', key: 'rollNumber', width: 20 },
      { header: 'Student Name', key: 'studentName', width: 26 },
      { header: 'Status', key: 'status', width: 16 },
      ...dynamicCols.map((c) => ({ header: c.header, key: c.key, width: c.width })),
      { header: 'Submitted On', key: 'submittedOn', width: 18 },
    ]
    applyWorksheetFormatting(fallbackSheet)
  }

  return workbook
}

/**
 * Admin & authorized Faculty: Generates and downloads a multi-sheet .xlsx workbook
 * with one separate worksheet per assigned section.
 */
export async function downloadAdminCombinedTaskExcel(params: {
  task: Task
  sectionLabel: string
  filter: ExcelFilterType
  sections: AdminTaskReportSection[]
  searchQuery?: string
}): Promise<void> {
  const { task, sectionLabel, filter, sections, searchQuery } = params
  const workbook = buildAdminCombinedTaskWorkbook({
    task,
    sections,
    filter,
    searchQuery,
  })

  const filterSuffix = filter === 'submitted' ? 'Submitted' : filter === 'pending' ? 'Pending' : 'All'
  const baseName = sanitizeFileName(task.name)
  const secPart = sanitizeFileName(sectionLabel)
  await triggerWorkbookDownload(workbook, `${baseName}_${secPart}_${filterSuffix}.xlsx`)
}

/**
 * Admin-only: Copies combined multi-section task rows as TSV for Excel / Google Sheets.
 */
export async function copyAdminCombinedTaskTSV(
  task: Task,
  rows: AdminTaskReportStudent[]
): Promise<void> {
  const dynamicCols = buildFormColumns(task)
  const headers = [
    'Section',
    'Roll Number',
    'Student Name',
    'Status',
    ...dynamicCols.map((c) => c.header),
    'Submitted On',
  ]
  const lines = [headers.map(escapeTSVCell).join('\t')]

  for (const st of rows) {
    const isSubmitted = Boolean(st.submitted)
    const formattedDate =
      isSubmitted && st.submissionDate ? formatDateDDMMYYYY(st.submissionDate, '—') : '—'

    lines.push(
      [
        escapeTSVCell(st.className),
        escapeTSVCell(String(st.rollNumber)),
        escapeTSVCell(st.name?.trim() || '—'),
        escapeTSVCell(isSubmitted ? 'Submitted' : 'Pending'),
        ...dynamicCols.map((col) =>
          escapeTSVCell(
            col.extract({
              submitted: isSubmitted,
              responseText: st.responseText,
              formAnswers: st.formAnswers,
              formEvaluation: st.formEvaluation,
            })
          )
        ),
        escapeTSVCell(formattedDate),
      ].join('\t')
    )
  }

  await copyTextToClipboard(lines.join('\n'))
}
