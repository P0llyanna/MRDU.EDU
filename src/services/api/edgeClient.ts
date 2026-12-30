import { supabase } from '../supabase'

export class EdgeApiError extends Error {
  code?: string
  conflict?: boolean
  session?: any
  status?: number

  constructor(
    message: string,
    details?: { code?: string; conflict?: boolean; session?: any; status?: number }
  ) {
    super(message)
    this.name = 'EdgeApiError'
    this.code = details?.code
    this.conflict = details?.conflict
    this.session = details?.session
    this.status = details?.status
  }
}

const TOKEN_EXPIRY_BUFFER_MS = 30_000

let inFlightRefresh: Promise<string | null> | null = null
const sessionInvalidatedListeners = new Set<() => void>()

/**
 * Registers a listener invoked when an Edge API call fails with an unrecoverable
 * authentication error (401 after refresh attempt).
 */
export function onAuthSessionInvalidated(listener: () => void): () => void {
  sessionInvalidatedListeners.add(listener)
  return () => {
    sessionInvalidatedListeners.delete(listener)
  }
}

function notifyAuthSessionInvalidated(): void {
  for (const listener of sessionInvalidatedListeners) {
    try {
      listener()
    } catch (err) {
      console.error('Error in auth session invalidated listener:', err)
    }
  }
}

/**
 * Deduplicates concurrent Supabase session refresh calls so parallel API requests
 * share a single refresh operation and receive the same fresh access token.
 */
export async function refreshAccessToken(): Promise<string | null> {
  if (inFlightRefresh) {
    return inFlightRefresh
  }

  inFlightRefresh = (async () => {
    try {
      const { data, error } = await supabase.auth.refreshSession()
      if (error || !data.session?.access_token) {
        return null
      }
      return data.session.access_token
    } catch {
      return null
    } finally {
      inFlightRefresh = null
    }
  })()

  return inFlightRefresh
}

/**
 * Returns a valid access token from the active Supabase session, refreshing
 * proactively if the token is expired or within the expiry buffer window.
 */
export async function getValidAccessToken(forceRefresh = false): Promise<string | null> {
  if (forceRefresh) {
    return refreshAccessToken()
  }

  const { data: sessionData, error } = await supabase.auth.getSession()
  if (error || !sessionData.session) {
    return null
  }

  const session = sessionData.session
  const expiresAtMs = session.expires_at ? session.expires_at * 1000 : 0
  if (!session.access_token || (expiresAtMs > 0 && expiresAtMs <= Date.now() + TOKEN_EXPIRY_BUFFER_MS)) {
    return refreshAccessToken()
  }

  return session.access_token
}

function isAuthFailure(status: number | undefined, message: string): boolean {
  if (status === 401) return true
  const lower = message.toLowerCase()
  return (
    lower.includes('invalid or expired authentication session') ||
    lower.includes('missing authorization header') ||
    lower.includes('invalid authorization header')
  )
}

/**
 * Invokes a Supabase Edge Function with the caller's active Supabase Auth JWT attached,
 * proactively refreshing expiring tokens and retrying once on 401 authentication errors.
 */
export async function invokeEdgeApi<T = any>(
  functionName: 'faculty-api' | 'academic-api' | 'task-api' | 'admin-api',
  action: string,
  payload: Record<string, any> = {},
  customToken?: string
): Promise<T> {
  const executeRequest = async (token: string | null | undefined) => {
    const { data, error } = await supabase.functions.invoke(functionName, {
      body: {
        action,
        ...payload,
      },
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    })

    if (error) {
      let errorMsg = error.message
      let errJson: any = null
      let status: number | undefined
      try {
        if ('context' in error && (error as any).context) {
          const ctx = (error as any).context
          if (typeof ctx.status === 'number') {
            status = ctx.status
          }
          errJson = await ctx.json()
          if (errJson?.error) errorMsg = errJson.error
        }
      } catch {
        // Response body may not be JSON
      }
      throw new EdgeApiError(errorMsg || `${functionName} operation "${action}" failed.`, {
        code: errJson?.code,
        conflict: errJson?.conflict,
        session: errJson?.session,
        status,
      })
    }

    if (data && data.success === false) {
      throw new EdgeApiError(data.error || `${functionName} operation "${action}" failed.`, {
        code: data.code,
        conflict: data.conflict,
        session: data.session,
      })
    }

    return data as T
  }

  const initialToken = customToken || (await getValidAccessToken())

  try {
    return await executeRequest(initialToken)
  } catch (err) {
    if (
      !customToken &&
      err instanceof EdgeApiError &&
      isAuthFailure(err.status, err.message)
    ) {
      const refreshedToken = await refreshAccessToken()
      if (refreshedToken) {
        try {
          return await executeRequest(refreshedToken)
        } catch (retryErr) {
          if (
            retryErr instanceof EdgeApiError &&
            isAuthFailure(retryErr.status, retryErr.message)
          ) {
            notifyAuthSessionInvalidated()
          }
          throw retryErr
        }
      }
      notifyAuthSessionInvalidated()
    }
    throw err
  }
}
