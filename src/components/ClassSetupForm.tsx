import React, { useState } from 'react'
import { Sparkles, Users, ArrowRight, AlertCircle, Loader2 } from 'lucide-react'

interface ClassSetupFormProps {
  onSubmit: (startingRollNumber: number, endingRollNumber: number) => Promise<void>
  isLoading: boolean
  error?: string | null
}

export const ClassSetupForm: React.FC<ClassSetupFormProps> = ({
  onSubmit,
  isLoading,
  error: externalError,
}) => {
  const [startingInput, setStartingInput] = useState<string>('91')
  const [endingInput, setEndingInput] = useState<string>('180')
  const [validationError, setValidationError] = useState<string | null>(null)

  const startingNum = parseInt(startingInput.trim(), 10)
  const endingNum = parseInt(endingInput.trim(), 10)

  const isValidStart = !isNaN(startingNum) && startingNum > 0
  const isValidEnd = !isNaN(endingNum) && endingNum > 0
  const isValidRange = isValidStart && isValidEnd && startingNum <= endingNum
  const calculatedCount = isValidRange ? endingNum - startingNum + 1 : 0

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setValidationError(null)

    if (!isValidStart) {
      setValidationError('Starting roll number must be a valid positive integer.')
      return
    }

    if (!isValidEnd) {
      setValidationError('Ending roll number must be a valid positive integer.')
      return
    }

    if (startingNum > endingNum) {
      setValidationError(
        'Starting roll number must be less than or equal to ending roll number.'
      )
      return
    }

    if (calculatedCount > 1000) {
      setValidationError(
        'For performance reasons, maximum range allowed is 1,000 students at a time.'
      )
      return
    }

    await onSubmit(startingNum, endingNum)
  }

  return (
    <div className="max-w-xl mx-auto my-8 px-4">
      <div className="bg-white rounded-2xl shadow-xl shadow-slate-200/60 border border-slate-200/80 overflow-hidden">
        {/* Card Header */}
        <div className="bg-gradient-to-r from-emerald-600 to-teal-700 p-6 sm:p-8 text-white">
          <div className="w-12 h-12 rounded-xl bg-white/10 backdrop-blur-sm flex items-center justify-center mb-4 border border-white/20">
            <Sparkles className="w-6 h-6 text-white" />
          </div>
          <h2 className="text-2xl font-bold tracking-tight">
            First-Time Class Setup
          </h2>
          <p className="text-emerald-100 text-sm mt-1">
            Configure your class roll number range. All student roll numbers will be dynamically generated and persisted in Supabase.
          </p>
        </div>

        {/* Card Form */}
        <form onSubmit={handleSubmit} className="p-6 sm:p-8 space-y-6">
          {(validationError || externalError) && (
            <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm flex items-start gap-3">
              <AlertCircle className="w-5 h-5 flex-shrink-0 text-rose-500 mt-0.5" />
              <div>
                <p className="font-semibold">Setup Error</p>
                <p>{validationError || externalError}</p>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="startingRoll"
                className="block text-xs font-semibold uppercase tracking-wider text-slate-700 mb-1.5"
              >
                Starting Roll Number
              </label>
              <input
                id="startingRoll"
                type="number"
                min="1"
                step="1"
                placeholder="e.g. 91"
                value={startingInput}
                onChange={(e) => setStartingInput(e.target.value)}
                disabled={isLoading}
                required
                className="w-full px-4 py-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 transition-all font-medium text-slate-800 disabled:bg-slate-100"
              />
              <span className="text-[11px] text-slate-500 mt-1 block">
                First student's roll number
              </span>
            </div>

            <div>
              <label
                htmlFor="endingRoll"
                className="block text-xs font-semibold uppercase tracking-wider text-slate-700 mb-1.5"
              >
                Ending Roll Number
              </label>
              <input
                id="endingRoll"
                type="number"
                min="1"
                step="1"
                placeholder="e.g. 180"
                value={endingInput}
                onChange={(e) => setEndingInput(e.target.value)}
                disabled={isLoading}
                required
                className="w-full px-4 py-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 transition-all font-medium text-slate-800 disabled:bg-slate-100"
              />
              <span className="text-[11px] text-slate-500 mt-1 block">
                Last student's roll number
              </span>
            </div>
          </div>

          {/* Dynamic Preview */}
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between text-sm">
            <div className="flex items-center gap-2.5 text-slate-700">
              <Users className="w-5 h-5 text-emerald-600" />
              <span>Calculated Total Students:</span>
            </div>
            <span className="font-bold text-base text-slate-900 bg-white px-3 py-1 rounded-lg border border-slate-200">
              {isValidRange ? `${calculatedCount} students` : '—'}
            </span>
          </div>

          <button
            type="submit"
            disabled={isLoading || !isValidRange}
            className="w-full inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white font-semibold shadow-lg shadow-emerald-600/30 transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed disabled:shadow-none"
          >
            {isLoading ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" />
                <span>Generating & Persisting in Supabase...</span>
              </>
            ) : (
              <>
                <span>Initialize Class Dashboard</span>
                <ArrowRight className="w-5 h-5" />
              </>
            )}
          </button>
        </form>
      </div>
    </div>
  )
}
