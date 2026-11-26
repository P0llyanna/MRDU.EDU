export const DEFAULT_SUBMIT_TO = 'Class CR';

/**
 * Returns the effective 'Submit to' person name.
 * If empty, null, or 'No assigned', defaults to 'Class CR'.
 */
export function getSubmitTo(val?: string | null): string {
  if (!val || !val.trim() || val.trim() === 'No assigned') {
    return DEFAULT_SUBMIT_TO;
  }
  return val.trim();
}
