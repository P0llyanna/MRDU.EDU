import React, { useEffect, useState } from 'react'
import {
  Check,
  Copy,
  Link2,
  Loader2,
  RefreshCw,
  ShieldOff,
} from 'lucide-react'
import { taskApiService } from '../services/api/taskApiService'
import type { Task } from '../types'

export function buildFormShareUrl(shareToken: string): string {
  return `${window.location.origin}/forms/${shareToken}`
}

interface FormShareLinkBoxProps {
  task: Pick<Task, 'id' | 'responseType' | 'shareToken' | 'shareTokenRevoked'>
  canManageLifecycle?: boolean
  onTokenUpdated?: (shareToken: string | null, revoked: boolean) => void
}

export const FormShareLinkBox: React.FC<FormShareLinkBoxProps> = ({
  task,
  canManageLifecycle = false,
  onTokenUpdated,
}) => {
  const [shareToken, setShareToken] = useState<string | null>(task.shareToken ?? null)
  const [isRevoked, setIsRevoked] = useState<boolean>(Boolean(task.shareTokenRevoked))
  const [isLoading, setIsLoading] = useState<boolean>(false)
  const [copied, setCopied] = useState<boolean>(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    setShareToken(task.shareToken ?? null)
    setIsRevoked(Boolean(task.shareTokenRevoked))
    setError(null)
  }, [task.id, task.shareToken, task.shareTokenRevoked])

  if (task.responseType !== 'form') return null

  const shareUrl = shareToken && !isRevoked ? buildFormShareUrl(shareToken) : null

  const handleGenerateOrFetch = async () => {
    try {
      setIsLoading(true)
      setError(null)
      const res = await taskApiService.getOrCreateShareLink(task.id)
      setShareToken(res.shareToken)
      setIsRevoked(res.revoked)
      onTokenUpdated?.(res.shareToken, res.revoked)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load share link.')
    } finally {
      setIsLoading(false)
    }
  }

  const handleCopy = async () => {
    if (!shareUrl) return
    try {
      await navigator.clipboard.writeText(shareUrl)
      setCopied(true)
      setTimeout(() => setCopied(false), 2500)
    } catch {
      setError('Unable to copy to clipboard. Please copy the link manually.')
    }
  }

  const handleRegenerate = async () => {
    if (
      !window.confirm(
        'Regenerate this form link? The previous link will immediately stop working.'
      )
    ) {
      return
    }
    try {
      setIsLoading(true)
      setError(null)
      const res = await taskApiService.regenerateShareLink(task.id)
      setShareToken(res.shareToken)
      setIsRevoked(res.revoked)
      onTokenUpdated?.(res.shareToken, res.revoked)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to regenerate share link.')
    } finally {
      setIsLoading(false)
    }
  }

  const handleRevoke = async () => {
    if (
      !window.confirm(
        'Revoke this shareable form link? Students will no longer be able to open it via the link. Existing submissions will be preserved.'
      )
    ) {
      return
    }
    try {
      setIsLoading(true)
      setError(null)
      const res = await taskApiService.revokeShareLink(task.id)
      setShareToken(res.shareToken)
      setIsRevoked(res.revoked)
      onTokenUpdated?.(res.shareToken, res.revoked)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to revoke share link.')
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <div className="rounded-xl border border-emerald-200/90 bg-emerald-50/40 p-3.5 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Link2 className="w-4 h-4 text-emerald-700 shrink-0" />
          <span className="text-xs font-bold text-slate-900">Shareable Form Link</span>
          {isRevoked ? (
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800 border border-rose-200">
              Revoked
            </span>
          ) : shareUrl ? (
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
              Active
            </span>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {!shareUrl && !isRevoked && (
            <button
              type="button"
              onClick={handleGenerateOrFetch}
              disabled={isLoading}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
            >
              {isLoading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Link2 className="w-3.5 h-3.5" />
              )}
              <span>Share Form</span>
            </button>
          )}

          {canManageLifecycle && (shareUrl || isRevoked) && (
            <button
              type="button"
              onClick={handleRegenerate}
              disabled={isLoading}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer disabled:opacity-60"
              title="Generate a new link and invalidate the old one"
            >
              <RefreshCw className={`w-3 h-3 ${isLoading ? 'animate-spin' : ''}`} />
              <span>{isRevoked ? 'Reactivate / New Link' : 'Regenerate'}</span>
            </button>
          )}

          {canManageLifecycle && shareUrl && !isRevoked && (
            <button
              type="button"
              onClick={handleRevoke}
              disabled={isLoading}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-200 bg-white hover:bg-rose-50 text-xs font-semibold text-rose-700 cursor-pointer disabled:opacity-60"
              title="Revoke shareable link"
            >
              <ShieldOff className="w-3 h-3" />
              <span>Revoke</span>
            </button>
          )}
        </div>
      </div>

      {error && (
        <p className="text-xs font-medium text-rose-700">{error}</p>
      )}

      {isRevoked ? (
        <p className="text-xs text-slate-600">
          This shareable link has been revoked. Students cannot access the form via the old link.
        </p>
      ) : shareUrl ? (
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
          <input
            type="text"
            readOnly
            value={shareUrl}
            onFocus={(e) => e.currentTarget.select()}
            aria-label="Shareable Form URL"
            className="flex-1 px-3 py-1.5 text-xs font-mono rounded-lg border border-slate-200 bg-white text-slate-800 select-all focus:outline-none focus:ring-2 focus:ring-emerald-500"
          />
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-2xs cursor-pointer shrink-0"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5" />
                <span>Copied!</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                <span>Copy Form Link</span>
              </>
            )}
          </button>
        </div>
      ) : null}
    </div>
  )
}
