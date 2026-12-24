import { apiErrorBody } from './api.js';
import { isDemoReadOnlyError } from './demo-errors.js';
import { errorMessage } from './format.js';

/** Why an action failed, in the server's words; none for a demo refusal, which Demo Mode says itself. */
export function failureText(error: unknown): string | undefined {
  if (!error || isDemoReadOnlyError(error)) return undefined;
  return apiErrorBody(error)?.message ?? errorMessage(error);
}
