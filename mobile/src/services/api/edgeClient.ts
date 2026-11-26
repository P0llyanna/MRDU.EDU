import { supabase } from '@/services/supabase';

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
    try {
      if ('context' in error && (error as any).context) {
        const errJson = await (error as any).context.json();
        if (errJson?.error) errorMsg = errJson.error;
      }
    } catch {
      // Response body may not be JSON
    }
    throw new Error(errorMsg || `${functionName} operation "${action}" failed.`);
  }

  if (data && data.success === false) {
    throw new Error(data.error || `${functionName} operation "${action}" failed.`);
  }

  return data as T;
}
