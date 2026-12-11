import { describe, expect, it } from 'vitest';
import { createExampleDisk } from '../../sim/ports/example-disk.ts';
import { planTicketNumber, readPlanTicket, readPlanTicketRepo, type PlanTicketText } from './plan-ticket.ts';

const MARKER = '**Repo:**';

describe('readPlanTicketRepo', () => {
  it('reads the repo from the marker line, without the backticks', () => {
    expect(readPlanTicketRepo('# 01: Calculate\n\n**Repo:** `billing-api`\n\n**Sub-task:** `ACME-101`\n', MARKER)).toBe('billing-api');
  });

  it('reads the repo from a marker line that has no backticks', () => {
    expect(readPlanTicketRepo('**Repo:** billing-api\n', MARKER)).toBe('billing-api');
  });

  it('leaves the repo blank when the plan ticket has no marker line', () => {
    expect(readPlanTicketRepo('# 01: Calculate\n\n**Sub-task:** `ACME-101`\n', MARKER)).toBe('');
  });

  it('leaves the repo blank for an empty plan ticket', () => {
    expect(readPlanTicketRepo('', MARKER)).toBe('');
  });

  it('leaves the repo blank when the marker line says nothing', () => {
    expect(readPlanTicketRepo('**Repo:**\n**Repo:**   \n**Repo:** ``\n', MARKER)).toBe('');
  });

  it('reads the first marker line when there are two', () => {
    expect(readPlanTicketRepo('**Repo:** `web-app`\n**Repo:** `billing-api`\n', MARKER)).toBe('web-app');
  });

  it('reads the line of a marker that is configured differently', () => {
    expect(readPlanTicketRepo('**Repo:** `billing-api`\nRepository: `web-app`\n', 'Repository:')).toBe('web-app');
  });

  it('does not read a line that only has the marker in the middle', () => {
    expect(readPlanTicketRepo('Do not forget **Repo:** `billing-api`\n', MARKER)).toBe('');
  });

  it('reads a marker line with leading spaces and Windows line ends', () => {
    expect(readPlanTicketRepo('# 01\r\n  **Repo:**   `billing-api`  \r\n', MARKER)).toBe('billing-api');
  });

  it('keeps only what is inside the backticks when text follows them', () => {
    expect(readPlanTicketRepo('**Repo:** `billing-api` (main)\n', MARKER)).toBe('billing-api');
  });

  it('does not throw on a backtick that is never closed or on text that is not a plan ticket', () => {
    expect(readPlanTicketRepo('**Repo:** `billing-api\n', MARKER)).toBe('billing-api');
    expect(readPlanTicketRepo('\u0000 not a plan ticket �', MARKER)).toBe('');
  });

  it('reads nothing when the marker is blank', () => {
    expect(readPlanTicketRepo('**Repo:** `billing-api`\n', '')).toBe('');
  });
});

describe('planTicketNumber', () => {
  it.each([
    ['01-calculate-late-fee.md', '01'],
    ['02-a.md', '02'],
    ['00-.md', '00'],
    ['10-upper-case-extension.MD', '10'],
    ['07-mixed.Md', '07'],
  ])('takes %s for a plan ticket numbered %s', (name, number) => {
    expect(planTicketNumber(name)).toBe(number);
  });

  it.each([['README.md'], ['01-notes.txt'], ['1-intro.md'], ['001-three-digits.md'], ['01_underscore.md'], ['01-no-extension'], ['01-x.md.bak'], ['ab-letters.md']])(
    'does not take %s for a plan ticket',
    (name) => {
      expect(planTicketNumber(name)).toBeUndefined();
    },
  );
});

describe('readPlanTicket', () => {
  const MARKERS = { done: '**Done:**', blockedBy: '**Blocked by:**' };
  const read = (text: string): PlanTicketText => readPlanTicket(text, MARKERS);
  const example = async (path: string): Promise<string> => (await createExampleDisk('/workspace').readText(`/workspace/z-tickets/${path}`)) ?? '';

  it.each([
    ['ACME-100/ACME-101/tickets/01-calculate-late-fee.md', { done: false, blockedByLine: '**Blocked by:** None (can start immediately)', blockers: { kind: 'none' } }],
    ['ACME-100/ACME-101/tickets/02-expose-late-fee-in-api.md', { done: false, blockedByLine: '**Blocked by:** 01: Calculate the late fee of an overdue invoice', blockers: { kind: 'some', numbers: ['01'], paths: [] } }],
    ['ACME-100/ACME-101/tickets/04-record-fee-on-payment.md', { done: false, blockedByLine: '**Blocked by:** 02: Expose the late fee in the invoice resource', blockers: { kind: 'some', numbers: ['02'], paths: [] } }],
    ['ACME-100/ACME-102/tickets/02-read-late-fee-from-api.md', { done: false, blockedByLine: '**Blocked by:** `../ACME-101/tickets/02-expose-late-fee-in-api.md`', blockers: { kind: 'some', numbers: [], paths: ['../ACME-101/tickets/02-expose-late-fee-in-api.md'] } }],
    ['ACME-200/ACME-201/tickets/01-status-filter.md', { done: true, blockedByLine: '**Blocked by:** None (can start immediately)', blockers: { kind: 'none' } }],
    ['ACME-200/ACME-201/tickets/02-keep-filter-in-url.md', { done: false, blockedByLine: '**Blocked by:** 01: Add a status filter to the invoice list', blockers: { kind: 'some', numbers: ['01'], paths: [] } }],
  ])('reads the example plan ticket %s', async (path, expected) => {
    expect(read(await example(path))).toEqual(expected);
  });

  it.each([
    ['a done line at the end of the file', '# 01\n\n**Done:** 2026-11-21, ACME-201: add status filter\n', true],
    ['a done line in the middle of the file', '# 01\n**Done:** 2026-11-21\n\n- [x] Returns zero\n', true],
    ['an indented done line', '# 01\n\n   **Done:** 2026-11-21\n', true],
    ['a done line with nothing after the marker', '# 01\n\n**Done:**\n', true],
    ['a done line with Windows line ends', '# 01\r\n**Done:** 2026-11-21\r\n', true],
    ['a sentence that quotes the marker in the middle of the line', '# 01\n\nWrite **Done:** when it is finished.\n', false],
    ['no done line', '# 01\n\n**Status:** ready-for-agent\n', false],
    ['an empty file', '', false],
  ])('tells whether a plan ticket is done, with %s', (_case, text, done) => {
    expect(read(text).done).toBe(done);
  });

  it('reads the done line of a marker given differently', () => {
    expect(readPlanTicket('**Done:** 2026-11-21\n', { ...MARKERS, done: '**Completed:**' }).done).toBe(false);
    expect(readPlanTicket('**Completed:** 2026-11-21\n', { ...MARKERS, done: '**Completed:**' }).done).toBe(true);
  });

  it('reads the first blocked-by line, with its text without the spaces around it, when there are two', () => {
    expect(read('  **Blocked by:**   01: First  \n**Blocked by:** 02: Second\n')).toMatchObject({ blockedByLine: '**Blocked by:**   01: First', blockers: { kind: 'some', numbers: ['01'], paths: [] } });
  });

  it('gives no blocker and no blocked-by line to a plan ticket with no blocked-by line', () => {
    expect(read('# 01\n\nWrite the **Blocked by:** line later.\n')).toMatchObject({ blockedByLine: undefined, blockers: { kind: 'none' } });
  });

  it.each([['None (can start immediately)'], ['none'], ['NONE.'], ['None'], ['none, really']])('takes %s for no blocker', (text) => {
    expect(read(`**Blocked by:** ${text}\n`).blockers).toEqual({ kind: 'none' });
  });

  it.each([
    ['01: Rotate logs older than 30 days', { kind: 'some', numbers: ['01'], paths: [] }],
    ['01: Calculate the late fee, 03: Round the late fee', { kind: 'some', numbers: ['01', '03'], paths: [] }],
    ['01; 02', { kind: 'some', numbers: ['01', '02'], paths: [] }],
    ['`02`', { kind: 'some', numbers: ['02'], paths: [] }],
    ['01: Calculate the late fee, rounded per invoice', { kind: 'some', numbers: ['01'], paths: [] }],
    ['01: Update README.md', { kind: 'some', numbers: ['01'], paths: [] }],
    ['`../ACME-101/tickets/02-expose-late-fee-in-api.md`', { kind: 'some', numbers: [], paths: ['../ACME-101/tickets/02-expose-late-fee-in-api.md'] }],
    ['../ACME-101/tickets/02-expose-late-fee-in-api.md, 01', { kind: 'some', numbers: ['01'], paths: ['../ACME-101/tickets/02-expose-late-fee-in-api.md'] }],
    ['waiting for the design review', { kind: 'freeText' }],
    ['Nonetheless the design review', { kind: 'freeText' }],
    ['123: three digits', { kind: 'freeText' }],
    ['see the notes in design review.md', { kind: 'freeText' }],
    ['', { kind: 'freeText' }],
  ])('reads the blockers of %s', (text, blockers) => {
    expect(read(`**Blocked by:** ${text}\n`).blockers).toEqual(blockers);
  });

  it('reads the blocked-by line of a marker given differently', () => {
    expect(readPlanTicket('Depends on: 02\n**Blocked by:** 01\n', { ...MARKERS, blockedBy: 'Depends on:' }).blockers).toEqual({ kind: 'some', numbers: ['02'], paths: [] });
  });

  it('does not throw on text that is not a plan ticket', () => {
    expect(read('\u0000 not a plan ticket �')).toEqual({ done: false, blockedByLine: undefined, blockers: { kind: 'none' } });
  });
});
