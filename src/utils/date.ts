/**
 * Returns today's actual date formatted as YYYY-MM-DD for database persistence.
 */
export function getCurrentDateFormatted(): string {
  const now = new Date()
  const year = now.getFullYear()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

/**
 * Formats a YYYY-MM-DD string into a readable format, e.g. "02 October 2026".
 */
export function formatDisplayDate(dateStr: string | null): string {
  if (!dateStr) return '—'

  try {
    const [yearStr, monthStr, dayStr] = dateStr.split('-')
    const year = parseInt(yearStr, 10)
    const month = parseInt(monthStr, 10) - 1
    const day = parseInt(dayStr, 10)

    const date = new Date(year, month, day)
    if (isNaN(date.getTime())) return dateStr

    return new Intl.DateTimeFormat('en-GB', {
      day: '2-digit',
      month: 'long',
      year: 'numeric',
    }).format(date)
  } catch {
    return dateStr
  }
}
