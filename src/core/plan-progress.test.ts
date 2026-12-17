import { describe, expect, it } from 'vitest';
import { planProgressOf, type BlockerFile, type PlanTicket } from './plan-progress.ts';
import type { PlanBlockers, PlanTicketText } from './plan-ticket.ts';

const PLAN = '/workspace/z-tickets/ACME-100/ACME-101/tickets';

/** A plan ticket read, by its file name: done or not, what blocks it, and what else its text says. */
function ticket(name: string, done: boolean, blockers: PlanBlockers = { kind: 'none' }, more: Partial<PlanTicketText> = {}): PlanTicket {
  return { name, path: `${PLAN}/${name}`, number: name.slice(0, 2), repo: '', text: { title: undefined, done, doneText: done ? '' : undefined, blockedByLine: undefined, blockers, ...more } };
}

const after = (...numbers: string[]): PlanBlockers => ({ kind: 'some', numbers, paths: [] });

const describeProgress = (tickets: PlanTicket[], blockerFiles = new Map<string, BlockerFile>()): string | undefined => planProgressOf(tickets, blockerFiles)?.description;

const progressOf = (tickets: PlanTicket[]) => planProgressOf(tickets, new Map());

/** The 02 of ACME-101, as the 02 of ACME-102 of the example data writes it. */
const OF_ACME_101 = '../ACME-101/tickets/02-expose-late-fee-in-api.md';
const byPath = (...paths: string[]): PlanBlockers => ({ kind: 'some', numbers: [], paths });

/** The plan of ACME-102 of the example data with its 01 done: its 02 waits for the 02 of ACME-101. */
const ACME_102 = [
  ticket('01-late-fee-row.md', true, { kind: 'none' }, { title: '01: Add a late fee row to the invoice summary' }),
  ticket('02-read-late-fee-from-api.md', false, byPath(OF_ACME_101), {
    title: '02: Read the late fee from the invoice resource',
    blockedByLine: `**Blocked by:** \`${OF_ACME_101}\``,
  }),
];

describe('planProgressOf', () => {
  it('counts the plan of ACME-101 of the example data, none done, with the next 01', () => {
    const progress = progressOf([
      ticket('01-calculate-late-fee.md', false),
      ticket('02-expose-late-fee-in-api.md', false, after('01')),
      ticket('03-round-per-invoice.md', false, after('01')),
      ticket('04-record-fee-on-payment.md', false, after('02')),
    ]);
    expect(progress).toMatchObject({ done: 0, total: 4, state: 'next', description: '0 of 4 done · next 01' });
    expect(progress?.next?.name).toBe('01-calculate-late-fee.md');
  });

  it('counts the plan of ACME-201 of the example data, with 01 done and the next 02', () => {
    const tickets = [ticket('01-status-filter.md', true), ticket('02-keep-filter-in-url.md', false, after('01')), ticket('03-empty-state.md', false, after('01'))];
    expect(progressOf(tickets)).toMatchObject({ done: 1, total: 3, state: 'next', description: '1 of 3 done · next 02' });
  });

  it('says 3 of 3 done, with no next, when the whole plan of three is done', () => {
    const progress = progressOf([ticket('01-a.md', true), ticket('02-b.md', true, after('01')), ticket('03-c.md', true, after('01'))]);
    expect(progress).toMatchObject({ done: 3, total: 3, state: 'complete', description: '3 of 3 done', next: undefined });
  });

  it('gives no progress to a plan with no plan ticket', () => {
    expect(progressOf([])).toBeUndefined();
  });

  it('takes 01 for the next while 02, blocked by 01, waits, and 02 once 01 is done', () => {
    expect(describeProgress([ticket('01-a.md', false), ticket('02-b.md', false, after('01'))])).toBe('0 of 2 done · next 01');
    expect(describeProgress([ticket('01-a.md', true), ticket('02-b.md', false, after('01'))])).toBe('1 of 2 done · next 02');
  });

  it('takes the first plan ticket that is not done and whose blockers are all released, in the order given', () => {
    const tickets = [ticket('01-a.md', true), ticket('02-b.md', false, after('01', '03')), ticket('03-c.md', false, after('01')), ticket('04-d.md', false)];
    expect(describeProgress(tickets)).toBe('1 of 4 done · next 03');
  });

  it('takes 02 for the next when 01 is blocked from outside and 02 has no blocker', () => {
    expect(describeProgress([ticket('01-a.md', false, byPath(OF_ACME_101)), ticket('02-b.md', false)])).toBe('0 of 2 done · next 02');
  });

  it.each<[string, Map<string, BlockerFile>, string]>([
    ['the file is done, even if its work is only staged', new Map([[OF_ACME_101, 'done']]), '1 of 2 done · next 02'],
    ['the file is not done', new Map([[OF_ACME_101, 'notDone']]), '1 of 2 done · blocked'],
    ['the file does not exist', new Map([[OF_ACME_101, 'missing']]), '1 of 2 done · blocked'],
    ['the path is absolute or goes out of the Stories folder', new Map([[OF_ACME_101, 'outside']]), '1 of 2 done · blocked'],
    ['the file cannot be read', new Map([[OF_ACME_101, 'unreadable']]), '1 of 2 done · blocked'],
    ['nothing is known of the file', new Map(), '1 of 2 done · blocked'],
  ])('describes the plan of ACME-102 with its 01 done when the 02 of ACME-101, which its 02 waits for, is so: %s', (_case, blockerFiles, description) => {
    expect(describeProgress(ACME_102, blockerFiles)).toBe(description);
  });

  it('releases a plan ticket blocked by two paths only when both files are done', () => {
    const tickets = [ticket('01-a.md', false, byPath('../ACME-101/tickets/01-a.md', '../ACME-101/tickets/02-b.md'))];
    expect(describeProgress(tickets, new Map([['../ACME-101/tickets/01-a.md', 'done'], ['../ACME-101/tickets/02-b.md', 'notDone']]))).toBe('0 of 1 done · blocked');
    expect(describeProgress(tickets, new Map([['../ACME-101/tickets/01-a.md', 'done'], ['../ACME-101/tickets/02-b.md', 'done']]))).toBe('0 of 1 done · next 01');
  });

  it('releases a plan ticket blocked by a number and a path only when both are released', () => {
    const second = ticket('02-b.md', false, { kind: 'some', numbers: ['01'], paths: [OF_ACME_101] });
    const done = new Map<string, BlockerFile>([[OF_ACME_101, 'done']]);
    expect(planProgressOf([ticket('01-a.md', false), second], done)?.next?.name).toBe('01-a.md');
    expect(planProgressOf([ticket('01-a.md', true), second], new Map([[OF_ACME_101, 'notDone']]))?.next).toBeUndefined();
    expect(planProgressOf([ticket('01-a.md', true), second], done)?.next?.name).toBe('02-b.md');
  });

  it('reminds under the title of the next, when it has a blocker by path, that done means staged, not published', () => {
    expect(planProgressOf(ACME_102, new Map([[OF_ACME_101, 'done']]))?.tooltip).toBe('02: Read the late fee from the invoice resource\ndone means staged, not published');
  });

  it('gives the tooltip no reminder when the next has no blocker by path, even if another plan ticket has one', () => {
    const tickets = [ticket('01-a.md', false, { kind: 'none' }, { title: '01: First' }), ticket('02-b.md', false, byPath(OF_ACME_101), { title: '02: Second' })];
    expect(planProgressOf(tickets, new Map([[OF_ACME_101, 'done']]))?.tooltip).toBe('01: First');
  });

  it('shows, blocked by a path, the title of the first not done and its blocked-by line under it, as in ACME-102', () => {
    expect(planProgressOf(ACME_102, new Map([[OF_ACME_101, 'notDone']]))?.tooltip).toBe(
      `02: Read the late fee from the invoice resource\n**Blocked by:** \`${OF_ACME_101}\``,
    );
  });

  it('keeps a plan ticket blocked by free text blocked', () => {
    expect(describeProgress([ticket('01-a.md', false, { kind: 'freeText' })])).toBe('0 of 1 done · blocked');
  });

  it('keeps blocked a plan ticket blocked by a number that no plan ticket of the plan has, 05 in a plan of 01 to 04', () => {
    const tickets = [ticket('01-a.md', true), ticket('02-b.md', true), ticket('03-c.md', true), ticket('04-d.md', false, after('05'))];
    expect(describeProgress(tickets)).toBe('3 of 4 done · blocked');
  });

  it('releases a blocker by number only when every plan ticket with that number is done', () => {
    expect(describeProgress([ticket('02-a.md', true), ticket('02-b.md', false), ticket('03-c.md', false, after('02'))])).toBe('1 of 3 done · next 02');
    expect(describeProgress([ticket('02-a.md', true), ticket('02-b.md', true), ticket('03-c.md', false, after('02'))])).toBe('2 of 3 done · next 03');
  });

  it('shows next 02 for the first plan ticket 02 by name, and next 02 for the second once the first is done, with both in the total', () => {
    const first = progressOf([ticket('01-a.md', true), ticket('02-a.md', false), ticket('02-b.md', false)]);
    expect(first).toMatchObject({ total: 3, description: '1 of 3 done · next 02' });
    expect(first?.next?.name).toBe('02-a.md');
    const second = progressOf([ticket('01-a.md', true), ticket('02-a.md', true), ticket('02-b.md', false)]);
    expect(second).toMatchObject({ total: 3, description: '2 of 3 done · next 02' });
    expect(second?.next?.name).toBe('02-b.md');
  });

  it('keeps blocked a plan in a loop: two plan tickets that wait for each other, or one that waits for itself', () => {
    expect(describeProgress([ticket('01-a.md', false, after('02')), ticket('02-b.md', false, after('01'))])).toBe('0 of 2 done · blocked');
    expect(describeProgress([ticket('01-a.md', false, after('01'))])).toBe('0 of 1 done · blocked');
  });

  it('counts a plan ticket that could not be read as not done and blocked', () => {
    const unreadable: PlanTicket = { name: '01-a.md', path: `${PLAN}/01-a.md`, number: '01', repo: '', text: undefined };
    expect(planProgressOf([unreadable, ticket('02-b.md', false, after('01'))], new Map())).toMatchObject({ done: 0, total: 2, state: 'blocked', description: '0 of 2 done · blocked' });
    expect(describeProgress([unreadable, ticket('02-b.md', false, { kind: 'none' })])).toBe('0 of 2 done · next 02');
  });

  it.each<[string, PlanTicket[], string, string]>([
    [
      'the next released, as in ACME-101 of the example data',
      [
        ticket('01-calculate-late-fee.md', false, { kind: 'none' }, { title: '01: Calculate the late fee of an overdue invoice' }),
        ticket('02-expose-late-fee-in-api.md', false, after('01'), { title: '02: Expose the late fee in the invoice resource' }),
      ],
      '01-calculate-late-fee.md',
      '01: Calculate the late fee of an overdue invoice',
    ],
    [
      'the first not done, with its blocked-by line under the title, when it is blocked by a number',
      [
        ticket('01-a.md', true, { kind: 'none' }, { title: '01: Add a status filter' }),
        ticket('02-b.md', false, after('05'), { title: '02: Keep the filter in the URL', blockedByLine: '**Blocked by:** 05: Store the filter' }),
        ticket('03-c.md', false, after('02'), { title: '03: Show an empty state', blockedByLine: '**Blocked by:** 02: Keep the filter in the URL' }),
      ],
      '02-b.md',
      '02: Keep the filter in the URL\n**Blocked by:** 05: Store the filter',
    ],
    [
      'the first not done, with its blocked-by line under the title, when it is blocked by free text',
      [ticket('01-a.md', false, { kind: 'freeText' }, { title: '01: Add a status filter', blockedByLine: '**Blocked by:** waiting for the design review' })],
      '01-a.md',
      '01: Add a status filter\n**Blocked by:** waiting for the design review',
    ],
    [
      'the last, when ACME-201 of the example data has its three done',
      [
        ticket('01-status-filter.md', true, { kind: 'none' }, { title: '01: Add a status filter to the invoice list' }),
        ticket('02-keep-filter-in-url.md', true, after('01'), { title: '02: Keep the chosen filter in the URL' }),
        ticket('03-empty-state.md', true, after('01'), { title: '03: Show an empty state when no invoice matches' }),
      ],
      '03-empty-state.md',
      '03: Show an empty state when no invoice matches',
    ],
    ['the next by its file name, when its text has no line with text', [ticket('01-a.md', false)], '01-a.md', '01-a.md'],
    [
      'only the file name of the first not done, when it could not be read',
      [
        ticket('01-a.md', true, { kind: 'none' }, { title: '01: Add a status filter' }),
        { name: '02-b.md', path: `${PLAN}/02-b.md`, number: '02', repo: '', text: undefined },
        ticket('03-c.md', false, after('02'), { title: '03: Show an empty state', blockedByLine: '**Blocked by:** 02' }),
      ],
      '02-b.md',
      '02-b.md',
    ],
    ['only its file name, when the plan is blocked by a plan ticket that could not be read', [{ name: '01-a.md', path: `${PLAN}/01-a.md`, number: '01', repo: '', text: undefined }], '01-a.md', '01-a.md'],
  ])('opens and shows in the tooltip %s', (_case, tickets, opens, tooltip) => {
    const progress = progressOf(tickets);
    expect(progress?.opens).toEqual(tickets.find((one) => one.name === opens));
    expect(progress?.tooltip).toBe(tooltip);
  });
});
