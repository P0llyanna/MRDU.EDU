import { supabase } from '@/services/supabase';

export class EdgeApiError extends Error {
  code?: string;
  conflict?: boolean;
  session?: any;

  constructor(message: string, details?: { code?: string; conflict?: boolean; session?: any }) {
    super(message);
    this.name = 'EdgeApiError';
    this.code = details?.code;
    this.conflict = details?.conflict;
    this.session = details?.session;
  }
}

/**
 * Invokes a Supabase Edge Function with the caller's active Supabase Auth JWT attached
 * and normalizes error payloads across all mobile API services.
 */
export async function invokeEdgeApi<T = any>(
  functionName: 'faculty-api' | 'academic-api' | 'task-api' | 'admin-api',
  action: string,
  payload: Record<string, any> = {},
  customToken?: string
): Promise<T> {
  const { data: sessionData } = await supabase.auth.getSession();
  const token = customToken || sessionData.session?.access_token;

  const { data, error } = await supabase.functions.invoke(functionName, {
    body: {
      action,
      ...payload,
    },
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
  });

  if (error) {
    let errorMsg = error.message;
    let errJson: any = null;
    try {
      if ('context' in error && (error as any).context) {
        errJson = await (error as any).context.json();
        if (errJson?.error) errorMsg = errJson.error;
      }
    } catch {
      // Response body may not be JSON
    }
    throw new EdgeApiError(errorMsg || `${functionName} operation "${action}" failed.`, {
      code: errJson?.code,
      conflict: errJson?.conflict,
      session: errJson?.session,
    });
  }

  if (data && data.success === false) {
    throw new EdgeApiError(data.error || `${functionName} operation "${action}" failed.`, {
      code: data.code,
      conflict: data.conflict,
      session: data.session,
    });
  }

  return data as T;
}
