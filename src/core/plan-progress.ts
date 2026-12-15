import type { PlanTicketText } from './plan-ticket.ts';

/** A plan ticket of a Sub-task as the Stories folder was read: a file directly in its plan folder whose name is a plan ticket's. */
export interface PlanTicket {
  /** The file name, such as `01-calculate-late-fee.md`. */
  name: string;
  /** The absolute path of the file. */
  path: string;
  /** The two digits at the start of the name, as written: `01`. */
  number: string;
  /** The repo its marker line names (`readPlanTicketRepo`); empty with no marker line, or when it could not be read. */
  repo: string;
  /** What its text says; undefined when it could not be read. */
  text: PlanTicketText | undefined;
}

/**
 * What the file a blocker by path points to is, as the Stories folder was read: `done` with the done line; `outside` for an absolute path, or one
 * that goes out of the Stories folder, which is not read.
 */
export type BlockerFile = 'done' | 'notDone' | 'missing' | 'unreadable' | 'outside';

/** `next` while some plan ticket is released, `complete` when all are done, `blocked` when some are not done and none is released. */
export type PlanState = 'next' | 'blocked' | 'complete';

/** How far the plan of a Sub-task is, as the row Plan shows it (DESIGN.md C4). */
export interface PlanProgress {
  done: number;
  total: number;
  state: PlanState;
  /** The next plan ticket released; undefined unless the state is `next`. */
  next: PlanTicket | undefined;
  /** `{done} of {total} done · next {NN}`, `{total} of {total} done` or `{done} of {total} done · blocked`. */
  description: string;
  /** The plan ticket a click on the row opens: the next; blocked, the first not done; all done, the last. */
  opens: PlanTicket;
  /**
   * The title of the plan ticket the row opens; under it, blocked, its blocked-by line as the file writes it, and with a next blocked by a path,
   * the reminder that done there means staged.
   */
  tooltip: string;
}

const isDone = (ticket: PlanTicket): boolean => ticket.text?.done === true;

/**
 * Whether every blocker of the plan ticket is released. A number is released when every plan ticket of the plan with it is done, and blocks when the
 * plan has none; a path is released when its file is done, and blocks otherwise, or when nothing is known of it; free text and a plan ticket that
 * could not be read always block.
 */
function isReleased(ticket: PlanTicket, plan: readonly PlanTicket[], blockerFiles: ReadonlyMap<string, BlockerFile>): boolean {
  const blockers = ticket.text?.blockers;
  if (blockers === undefined || blockers.kind === 'freeText') return false;
  if (blockers.kind === 'none') return true;
  if (!blockers.paths.every((path) => blockerFiles.get(path) === 'done')) return false;
  return blockers.numbers.every((number) => {
    const same = plan.filter((other) => other.number === number);
    return same.length > 0 && same.every(isDone);
  });
}

/** The next waits for another Sub-task when some blocker of it is a path, and done there means staged (DESIGN.md C4). */
const STAGED_REMINDER = 'done means staged, not published';

/** The title of a plan ticket: the first line of its text with text, or its file name with none, or when it could not be read. */
const titleOf = (ticket: PlanTicket): string => ticket.text?.title ?? ticket.name;

/**
 * The progress of a plan, from its plan tickets in the order of the plan (by number, then by name) and what each file their blockers by path point to
 * is, by the path as written; undefined for a plan with no plan ticket, which has no row Plan.
 */
export function planProgressOf(tickets: readonly PlanTicket[], blockerFiles: ReadonlyMap<string, BlockerFile>): PlanProgress | undefined {
  const last = tickets.at(-1);
  if (last === undefined) return undefined;
  const total = tickets.length;
  const done = tickets.filter(isDone).length;
  if (done === total) return { done, total, state: 'complete', next: undefined, description: `${total} of ${total} done`, opens: last, tooltip: titleOf(last) };
  const next = tickets.find((ticket) => !isDone(ticket) && isReleased(ticket, tickets, blockerFiles));
  if (next === undefined) {
    // Some plan ticket is not done, since not all are.
    const first = tickets.find((ticket) => !isDone(ticket)) ?? last;
    const blockedByLine = first.text?.blockedByLine;
    const tooltip = blockedByLine === undefined ? titleOf(first) : `${titleOf(first)}\n${blockedByLine}`;
    return { done, total, state: 'blocked', next: undefined, description: `${done} of ${total} done · blocked`, opens: first, tooltip };
  }
  const fromOutside = next.text?.blockers.kind === 'some' && next.text.blockers.paths.length > 0;
  const tooltip = fromOutside ? `${titleOf(next)}\n${STAGED_REMINDER}` : titleOf(next);
  return { done, total, state: 'next', next, description: `${done} of ${total} done · next ${next.number}`, opens: next, tooltip };
}
