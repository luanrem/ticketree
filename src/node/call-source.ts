import type { CallEnvironmentSource, Credential } from '../core/call-environment.ts';
import { firstLineOfFailure } from '../core/first-line.ts';

/** What the source of the environment says for one call: the environment git or gh runs with and the credential that goes with it, or why the source failed and nothing runs. */
export type CallSourceAnswer =
  // `credential` is the one of the source, and none when there was no source.
  | { kind: 'ready'; environment: NodeJS.ProcessEnv; credential?: Credential }
  // `reason` is the first line of the error of the source, which is empty when the error has no text: each adapter says what an empty reason is.
  | { kind: 'failed'; reason: string };

/**
 * Where the environment of a call of the git adapter or of the gh adapter comes from, in one place so that they cannot differ: the source when there is one, and it is asked now, at this call;
 * with no source, the option `env`, or the environment of the process when a test gives none, and no credential. A source that fails does not throw: the failure is the answer, and each adapter makes of it the
 * failure of its own.
 */
export function askCallSource(options: { environment?: CallEnvironmentSource; env?: NodeJS.ProcessEnv }): CallSourceAnswer {
  if (!options.environment) return { kind: 'ready', environment: options.env ?? process.env };
  try {
    const call = options.environment();
    return { kind: 'ready', environment: call.environment, credential: call.credential };
  } catch (error) {
    return { kind: 'failed', reason: firstLineOfFailure(error) };
  }
}
