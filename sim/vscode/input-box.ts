import type { InputBoxMessage } from './state.ts';
import { InputBoxValidationSeverity } from './types.ts';

/** What `validateInput` answered, as the message under the box: a text is an error, and an `InputBoxValidationMessage` has the severity it says; no text, or none at all, is no message. */
export function messageOfValidation(answer: unknown): InputBoxMessage | undefined {
  if (typeof answer === 'string') return answer === '' ? undefined : { text: answer, severity: InputBoxValidationSeverity.Error };
  if (typeof answer !== 'object' || answer === null || !('message' in answer) || typeof answer.message !== 'string' || answer.message === '') return undefined;
  const severity = 'severity' in answer && typeof answer.severity === 'number' ? answer.severity : InputBoxValidationSeverity.Error;
  return { text: answer.message, severity: severity as InputBoxValidationSeverity };
}
