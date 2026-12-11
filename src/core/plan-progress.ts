import type { PlanTicketText } from './plan-ticket.ts';

/** A plan ticket of a Sub-task as the Stories folder was read: a file directly in its plan folder whose name is a plan ticket's. */
export interface PlanTicket {
  /** The file name, such as `01-calculate-late-fee.md`. */
  name: string;
  /** The absolute path of the file. */
  path: string;
  /** The two digits at the start of the name, as written: `01`. */
  number: string;
  /** What its text says; undefined when it could not be read. */
  text: PlanTicketText | undefined;
}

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
}

const isDone = (ticket: PlanTicket): boolean => ticket.text?.done === true;

/**
 * Whether every blocker of the plan ticket is released. A number is released when every plan ticket of the plan with it is done, and blocks when the
 * plan has none; a path, free text and a plan ticket that could not be read always block.
 */
function isReleased(ticket: PlanTicket, plan: readonly PlanTicket[]): boolean {
  const blockers = ticket.text?.blockers;
  if (blockers === undefined || blockers.kind === 'freeText') return false;
  if (blockers.kind === 'none') return true;
  if (blockers.paths.length > 0) return false;
  return blockers.numbers.every((number) => {
    const same = plan.filter((other) => other.number === number);
    return same.length > 0 && same.every(isDone);
  });
}

/** The progress of a plan, from its plan tickets in the order of the plan (by number, then by name); undefined for a plan with no plan ticket, which has no row Plan. */
export function planProgressOf(tickets: readonly PlanTicket[]): PlanProgress | undefined {
  if (tickets.length === 0) return undefined;
  const total = tickets.length;
  const done = tickets.filter(isDone).length;
  if (done === total) return { done, total, state: 'complete', next: undefined, description: `${total} of ${total} done` };
  const next = tickets.find((ticket) => !isDone(ticket) && isReleased(ticket, tickets));
  if (next === undefined) return { done, total, state: 'blocked', next: undefined, description: `${done} of ${total} done · blocked` };
  return { done, total, state: 'next', next, description: `${done} of ${total} done · next ${next.number}` };
}
