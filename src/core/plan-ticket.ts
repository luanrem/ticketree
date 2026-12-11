/**
 * The repo a plan ticket names: the text after the marker line (`**Repo:** \`billing-api\``), without the backticks.
 * Skills write the file, so a plan ticket with no marker line, or nothing after it, gives an empty string and nothing throws.
 */
export function readPlanTicketRepo(text: string, marker: string): string {
  if (marker === '') return '';
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed.startsWith(marker)) continue;
    const rest = trimmed.slice(marker.length).trim();
    // What a skill writes after the repo, like a branch in parentheses, is not part of its name.
    return rest.startsWith('`') ? (rest.slice(1).split('`')[0] ?? '').trim() : rest;
  }
  return '';
}

/** Two digits, a hyphen and the rest, ending in `.md` in any case: `01-calculate-late-fee.md`. */
const PLAN_TICKET_NAME = /^(\d\d)-.*\.md$/i;

/** The number of a plan ticket as its name writes it (`01`); undefined for a file name that is not a plan ticket, such as `README.md` or `1-intro.md`. */
export function planTicketNumber(name: string): string | undefined {
  return PLAN_TICKET_NAME.exec(name)?.[1];
}

/** The markers a plan ticket is read by: the start of its done line and of its blocked-by line. */
export interface PlanMarkers {
  done: string;
  blockedBy: string;
}

/** The markers the skills write, which the plan tickets are read by while they are not settings. */
export const DEFAULT_PLAN_MARKERS: PlanMarkers = { done: '**Done:**', blockedBy: '**Blocked by:**' };

/** What blocks a plan ticket, from its blocked-by line. */
export type PlanBlockers =
  /** No blocked-by line, or one that says `none`. */
  | { kind: 'none' }
  /** The numbers of plan tickets of the same plan (`01`), and the paths of files (`../ACME-101/tickets/02-expose-late-fee-in-api.md`), as written. */
  | { kind: 'some'; numbers: string[]; paths: string[] }
  /** A blocked-by line in which no piece is a blocker, such as `waiting for the design review`. It blocks. */
  | { kind: 'freeText' };

/** What the text of a plan ticket says about its progress. */
export interface PlanTicketText {
  /** The first line with text, without the `#` and the spaces at its start; undefined with no line with text, where the file name stands for it. */
  title: string | undefined;
  /** Some line starts with the done marker. */
  done: boolean;
  /** The blocked-by line as the file writes it, without the spaces around it; undefined with no blocked-by line. */
  blockedByLine: string | undefined;
  blockers: PlanBlockers;
}

/** The first line that, without its leading spaces, starts with the marker; undefined with none, or with a blank marker, which every line would start with. */
function lineStartingWith(lines: string[], marker: string): string | undefined {
  if (marker === '') return undefined;
  return lines.find((line) => line.trimStart().startsWith(marker))?.trim();
}

/** `none` in any case, alone or followed by what is not a letter: `None (can start immediately)`, `NONE.`, and not `Nonetheless`. */
const NO_BLOCKER = /^none(?!\p{L})/iu;

/** Two digits at the start that no third digit follows: `01: Calculate the late fee`, and not `123`. */
const PLAN_TICKET_REFERENCE = /^(\d\d)(?!\d)/;

function blockersOf(text: string): PlanBlockers {
  if (NO_BLOCKER.test(text)) return { kind: 'none' };
  const numbers: string[] = [];
  const paths: string[] = [];
  for (const piece of text.split(/[,;]/)) {
    const bare = piece.trim().replace(/^`+|`+$/g, '').trim();
    const number = PLAN_TICKET_REFERENCE.exec(bare)?.[1];
    if (number !== undefined) numbers.push(number);
    // A title that cites a file starts with a number and is taken by it above; a path is written with no space.
    else if (bare.endsWith('.md') && !/\s/.test(bare)) paths.push(bare);
  }
  // A piece with no blocker is a title or text, unless no piece has one: a comma in a title must not block the plan.
  return numbers.length === 0 && paths.length === 0 ? { kind: 'freeText' } : { kind: 'some', numbers, paths };
}

/**
 * Reads a plan ticket from its text: its title, whether it is done, its blocked-by line and what blocks it (docs/reference/file-formats.md).
 * Skills write the file, so text that is not a plan ticket reads as not done and not blocked, and nothing throws.
 */
export function readPlanTicket(text: string, markers: PlanMarkers): PlanTicketText {
  const lines = text.split(/\r?\n/);
  const title = lines.map((line) => line.replace(/^[\s#]+/, '').trimEnd()).find((line) => line !== '');
  const done = markers.done !== '' && lines.some((line) => line.trimStart().startsWith(markers.done));
  const blockedByLine = lineStartingWith(lines, markers.blockedBy);
  const blockers = blockedByLine === undefined ? { kind: 'none' as const } : blockersOf(blockedByLine.slice(markers.blockedBy.length).trim());
  return { title, done, blockedByLine, blockers };
}
