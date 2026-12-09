/**
 * Extracts the final 3 digits from a student roll number while preserving leading zeros.
 * Returns null if the roll number is empty or unexpectedly formatted.
 */
export function extractLastThreeDigits(rollNumber: string | number | null | undefined): string | null {
  if (rollNumber === null || rollNumber === undefined) return null
  const clean = String(rollNumber).trim()
  if (!clean || !/^[A-Za-z0-9_-]+$/.test(clean)) return null

  if (/\d{3}$/.test(clean)) {
    return clean.slice(-3)
  }

  if (/^\d{1,2}$/.test(clean)) {
    return clean.padStart(3, '0')
  }

  return null
}

/**
 * Formats the clipboard payload for Submitted or Not Submitted roll numbers.
 * Format:
 *   Submitted <Task Name>
 *   001, 002, 005
 */
export function formatRollNumbersForClipboard(
  statusTab: 'submitted' | 'pending',
  taskName: string,
  orderedRollNumbers: Array<string | number>
): { text: string; count: number } {
  const cleanTaskName = (taskName || 'Task').trim() || 'Task'
  const headingPrefix = statusTab === 'submitted' ? 'Submitted' : 'Not Submitted'
  const extracted = orderedRollNumbers
    .map((r) => extractLastThreeDigits(r))
    .filter((v): v is string => v !== null)

  return {
    text: `${headingPrefix} ${cleanTaskName}\n${extracted.join(', ')}`,
    count: extracted.length,
  }
}

/**
 * Copies text to the system clipboard using the Clipboard API with an execCommand fallback.
 */
export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(text)
      return true
    } catch {
      // Fall through to textarea fallback
    }
  }

  if (typeof document !== 'undefined') {
    const textarea = document.createElement('textarea')
    textarea.value = text
    textarea.setAttribute('readonly', '')
    textarea.style.position = 'fixed'
    textarea.style.opacity = '0'
    textarea.style.pointerEvents = 'none'
    document.body.appendChild(textarea)
    textarea.select()
    try {
      const ok = document.execCommand('copy')
      document.body.removeChild(textarea)
      return ok
    } catch {
      document.body.removeChild(textarea)
      return false
    }
  }

  return false
}
