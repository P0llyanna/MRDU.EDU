import React, { useState, useEffect } from 'react'
import { Copy, Check } from 'lucide-react'
import {
  copyTextToClipboard,
  formatRollNumbersForClipboard,
} from '../utils/clipboardRollNumbers'

interface CopyRollNumbersButtonProps {
  statusTab: 'submitted' | 'pending'
  taskName: string
  orderedRollNumbers: Array<string | number>
}

export const CopyRollNumbersButton: React.FC<CopyRollNumbersButtonProps> = ({
  statusTab,
  taskName,
  orderedRollNumbers,
}) => {
  const [feedback, setFeedback] = useState<'idle' | 'copied' | 'empty' | 'error'>('idle')

  useEffect(() => {
    setFeedback('idle')
  }, [statusTab, taskName, orderedRollNumbers.length])

  useEffect(() => {
    if (feedback === 'idle') return
    const timer = setTimeout(() => setFeedback('idle'), 2000)
    return () => clearTimeout(timer)
  }, [feedback])

  const handleCopy = async () => {
    const { text, count } = formatRollNumbersForClipboard(
      statusTab,
      taskName,
      orderedRollNumbers
    )

    if (count === 0) {
      setFeedback('empty')
      return
    }

    const ok = await copyTextToClipboard(text)
    setFeedback(ok ? 'copied' : 'error')
  }

  const label =
    feedback === 'copied'
      ? 'Copied!'
      : feedback === 'empty'
      ? 'No roll numbers'
      : feedback === 'error'
      ? 'Copy failed'
      : `Copy ${statusTab === 'submitted' ? 'Submitted' : 'Not Submitted'}`

  return (
    <button
      type="button"
      onClick={handleCopy}
      title={
        orderedRollNumbers.length === 0
          ? `No ${statusTab === 'submitted' ? 'submitted' : 'not submitted'} students to copy`
          : `Copy last 3 digits of all ${orderedRollNumbers.length} ${
              statusTab === 'submitted' ? 'submitted' : 'not submitted'
            } roll numbers`
      }
      aria-label={label}
      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-xs font-semibold transition-all cursor-pointer shrink-0 ${
        feedback === 'copied'
          ? 'bg-emerald-50 border-emerald-300 text-emerald-700'
          : feedback === 'empty' || feedback === 'error'
          ? 'bg-amber-50 border-amber-300 text-amber-700'
          : 'bg-white hover:bg-slate-50 border-slate-200 hover:border-slate-300 text-slate-700 shadow-2xs'
      }`}
    >
      {feedback === 'copied' ? (
        <Check className="w-3.5 h-3.5 text-emerald-600" />
      ) : (
        <Copy className="w-3.5 h-3.5 text-slate-500" />
      )}
      <span>{label}</span>
    </button>
  )
}
