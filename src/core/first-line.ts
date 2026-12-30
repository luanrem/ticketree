import { withoutSecret } from './no-access.ts';
import { pathFailureLine } from './output-lines.ts';
import { SHOW_OUTPUT, type Warning } from './warning.ts';

/**
 * The first line of an error that has text, with no space at its ends: what every notice and every line of the output channel shows of
 * an error. It reads the message of an `Error` and the text of any other value; a message with no text gives an empty text. A line
 * ends at `\n` or `\r\n`, and leading blank lines are skipped.
 */
export function firstLineOf(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  return message.split(/\r?\n/).map((line) => line.trim()).find((line) => line !== '') ?? '';
}

/**
 * The line that says what a failure was, which is what every line of failure of the output channel shows of an error: the first line with text of `firstLineOf`, with no user and no password in
 * any address, so that no token is written there. A failure with no text gives an empty text.
 */
export function firstLineOfFailure(error: unknown): string {
  return withoutSecret(firstLineOf(error));
}

/**
 * What a failure of git says when it says nothing a person can read: a git that ran and wrote nothing, in any request of the adapter, or a refusal with no line, or only lines of
 * advice.
 */
export const GIT_FAILED = 'git failed';

/**
 * The line that says what a refusal of git was, which is what the notice and the output channel show of it. Git opens a refusal to fast-forward with lines of advice
 * (`hint: Diverging branches can't be fast-forwarded, you need to either:`) and says the error itself, `fatal: Not possible to fast-forward, aborting.`, after them. So it is the
 * first line with text that does not start with `hint:`, with no space at its ends, whose lines end at `\n` or `\r\n`, of the error with no user and no password in an address;
 * an error with no such line is `git failed`.
 */
export function firstLineOfRefusal(output: string): string {
  return withoutSecret(output).split(/\r?\n/).map((line) => line.trim()).find((line) => line !== '' && !line.startsWith('hint:')) ?? GIT_FAILED;
}

/**
 * The lines of a refusal of git that the output channel gets under its first line: the whole error with no user and no password in an address, with no `hint:` line and no
 * blank line at its ends, one for each line of the error, whose lines end at `\n` or `\r\n`. An error of nothing but hints, or of nothing at all, has none.
 */
export function linesOfRefusal(output: string): string[] {
  const lines = withoutSecret(output)
    .split(/\r?\n/)
    .filter((line) => !line.trim().startsWith('hint:'));
  while (lines[0]?.trim() === '') lines.shift();
  while (lines.at(-1)?.trim() === '') lines.pop();
  return lines;
}

/**
 * The error notice (DESIGN.md C11) of a step of git that refused, or that did not run, on the worktree of a Sub-task: `{verb} failed in {repo} ({shortKey}). {line}`, with the button `Show output`,
 * where the line is the one `firstLineOfRefusal` chooses from the error as git said it. The output channel gets `{folder}: {line}` and then the whole error, no `hint:` line and no blank line at
 * its ends, one line of the channel for each line of the error (`linesOfRefusal`), so that what blocked the step is there. Every line is cleaned of the user and the password of an address.
 */
export function refusalWarning(verb: string, target: { repo: string; shortKey: string; worktree: string }, output: string): Warning {
  const line = firstLineOfRefusal(output);
  return { text: `${verb} failed in ${target.repo} (${target.shortKey}). ${line}`, button: SHOW_OUTPUT, outputLine: pathFailureLine(target.worktree, line), moreOutputLines: linesOfRefusal(output) };
}
