/**
 * The first line of an error that has text, with no space at its ends: what every notice and every line of the output channel shows of
 * an error. It reads the message of an `Error` and the text of any other value; a message with no text gives an empty text. A line
 * ends at `\n` or `\r\n`, and a blank line before the first one with text, as a message that starts with a break has, is skipped.
 */
export function firstLineOf(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  return message.split(/\r?\n/).map((line) => line.trim()).find((line) => line !== '') ?? '';
}
