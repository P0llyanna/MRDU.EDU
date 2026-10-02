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

/**
 * Formats a YYYY-MM-DD date string (or ISO timestamp) into DD/MM/YYYY format, e.g. "02/10/2026".
 * If dateStr is falsy, returns the provided fallback string (default '—').
 */
export function formatDateDDMMYYYY(
  dateStr: string | null | undefined,
  fallback: string = '—'
): string {
  if (!dateStr) return fallback

  try {
    if (/^\d{4}-\d{2}-\d{2}/.test(dateStr)) {
      const parts = dateStr.slice(0, 10).split('-')
      const year = parts[0]
      const month = parts[1]
      const day = parts[2]
      return `${day}/${month}/${year}`
    }

    const date = new Date(dateStr)
    if (isNaN(date.getTime())) return dateStr

    const day = String(date.getDate()).padStart(2, '0')
    const month = String(date.getMonth() + 1).padStart(2, '0')
    const year = date.getFullYear()
    return `${day}/${month}/${year}`
  } catch {
    return dateStr
  }
}
