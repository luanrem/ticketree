import { describe, expect, it } from 'vitest';
import { createExampleDisk } from '../../sim/ports/example-disk.ts';
import { planTicketNumber, readPlanTicket, readPlanTicketRepo, splitDoneText, type PlanTicketText } from './plan-ticket.ts';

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
    ['ACME-100/ACME-101/tickets/01-calculate-late-fee.md', { title: '01: Calculate the late fee of an overdue invoice', done: false, blockedByLine: '**Blocked by:** None (can start immediately)', blockers: { kind: 'none' } }],
    ['ACME-100/ACME-101/tickets/02-expose-late-fee-in-api.md', { title: '02: Expose the late fee in the invoice resource', done: false, blockedByLine: '**Blocked by:** 01: Calculate the late fee of an overdue invoice', blockers: { kind: 'some', numbers: ['01'], paths: [] } }],
    ['ACME-100/ACME-101/tickets/04-record-fee-on-payment.md', { title: '04: Record the late fee when the invoice is paid', done: false, blockedByLine: '**Blocked by:** 02: Expose the late fee in the invoice resource', blockers: { kind: 'some', numbers: ['02'], paths: [] } }],
    ['ACME-100/ACME-102/tickets/02-read-late-fee-from-api.md', { title: '02: Read the late fee from the invoice resource', done: false, blockedByLine: '**Blocked by:** `../ACME-101/tickets/02-expose-late-fee-in-api.md`', blockers: { kind: 'some', numbers: [], paths: ['../ACME-101/tickets/02-expose-late-fee-in-api.md'] } }],
    ['ACME-200/ACME-201/tickets/01-status-filter.md', { title: '01: Add a status filter to the invoice list', done: true, doneText: '2026-11-21, ACME-201: add status filter to the invoice list', blockedByLine: '**Blocked by:** None (can start immediately)', blockers: { kind: 'none' } }],
    ['ACME-200/ACME-201/tickets/02-keep-filter-in-url.md', { title: '02: Keep the chosen filter in the URL', done: false, blockedByLine: '**Blocked by:** 01: Add a status filter to the invoice list', blockers: { kind: 'some', numbers: ['01'], paths: [] } }],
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

  it.each([
    ['text after the marker', '# 01\n\n**Done:** 2026-11-21, ACME-201: add status filter\n', '2026-11-21, ACME-201: add status filter'],
    ['spaces around the text', '# 01\n   **Done:**    2026-11-21, ACME-201: add filter   \n', '2026-11-21, ACME-201: add filter'],
    ['Windows line ends', '# 01\r\n**Done:** 2026-11-21, ACME-201: add filter\r\n', '2026-11-21, ACME-201: add filter'],
    ['two done lines, the first one', '**Done:** 2026-11-21, first\n**Done:** 2026-11-22, second\n', '2026-11-21, first'],
    ['nothing after the marker', '# 01\n\n**Done:**\n', ''],
    ['no done line', '# 01\n', undefined],
    ['a sentence that quotes the marker in the middle of the line', 'Write **Done:** when finished.\n', undefined],
  ])('keeps the text of the done line, with %s', (_case, text, doneText) => {
    expect(read(text).doneText).toBe(doneText);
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
    ['01: Update README.MD', { kind: 'some', numbers: ['01'], paths: [] }],
    ['`../ACME-101/tickets/02-expose-late-fee-in-api.md`', { kind: 'some', numbers: [], paths: ['../ACME-101/tickets/02-expose-late-fee-in-api.md'] }],
    ['`../ACME-101/tickets/02-x.MD`', { kind: 'some', numbers: [], paths: ['../ACME-101/tickets/02-x.MD'] }],
    ['../ACME-101/tickets/02-x.Md', { kind: 'some', numbers: [], paths: ['../ACME-101/tickets/02-x.Md'] }],
    ['../ACME-101/tickets/02-x.mD', { kind: 'some', numbers: [], paths: ['../ACME-101/tickets/02-x.mD'] }],
    ['../ACME-101/tickets/02-expose-late-fee-in-api.md, 01', { kind: 'some', numbers: ['01'], paths: ['../ACME-101/tickets/02-expose-late-fee-in-api.md'] }],
    ['waiting for the design review', { kind: 'freeText' }],
    ['Nonetheless the design review', { kind: 'freeText' }],
    ['123: three digits', { kind: 'freeText' }],
    ['see the notes in design review.md', { kind: 'freeText' }],
    ['see the notes in design review.MD', { kind: 'freeText' }],
    ['', { kind: 'freeText' }],
  ])('reads the blockers of %s', (text, blockers) => {
    expect(read(`**Blocked by:** ${text}\n`).blockers).toEqual(blockers);
  });

  it('reads the blocked-by line of a marker given differently', () => {
    expect(readPlanTicket('Depends on: 02\n**Blocked by:** 01\n', { ...MARKERS, blockedBy: 'Depends on:' }).blockers).toEqual({ kind: 'some', numbers: ['02'], paths: [] });
  });

  it.each([
    ['the heading of a plan ticket', '# 01: Calculate the late fee of an overdue invoice\n\n**Repo:** `billing-api`\n', '01: Calculate the late fee of an overdue invoice'],
    ['a heading of another level, after blank lines', '\n  \n## 02: Keep the chosen filter in the URL  \n', '02: Keep the chosen filter in the URL'],
    ['a first line that is not a heading', 'Rotate the logs\n# 01: Rotate the report logs\n', 'Rotate the logs'],
    ['a heading with Windows line ends', '# 03: Show an empty state when no invoice matches\r\n**Done:**\r\n', '03: Show an empty state when no invoice matches'],
    ['a line with only the #, before the heading', '#\n# 01: Calculate the late fee\n', '01: Calculate the late fee'],
    ['no line with text', '\n   \n#\n', undefined],
    ['an empty file', '', undefined],
  ])('reads the title of %s', (_case, text, title) => {
    expect(read(text).title).toBe(title);
  });

  it('does not throw on text that is not a plan ticket', () => {
    expect(read('\u0000 not a plan ticket �')).toEqual({ title: '\u0000 not a plan ticket �', done: false, doneText: undefined, blockedByLine: undefined, blockers: { kind: 'none' } });
  });
});

describe('splitDoneText', () => {
  it.each([
    ['2026-11-21, ACME-201: add status filter to the invoice list', { date: '2026-11-21', message: 'ACME-201: add status filter to the invoice list' }],
    ['2026-11-21 ACME-201: no comma', { date: '2026-11-21', message: 'ACME-201: no comma' }],
    ['2026-11-21,ACME-201: no space', { date: '2026-11-21', message: 'ACME-201: no space' }],
    ['2026-11-21 ,   ACME-201: spaces around the comma', { date: '2026-11-21', message: 'ACME-201: spaces around the comma' }],
    ['2026-11-24', { date: '2026-11-24', message: '' }],
    ['2026-11-24,', { date: '2026-11-24', message: '' }],
    ['ACME-201: add status filter', { date: undefined, message: 'ACME-201: add status filter' }],
    ['21/11/2026, ACME-201: another date format', { date: undefined, message: '21/11/2026, ACME-201: another date format' }],
    ['2026-11-215, ACME-201: a longer number', { date: undefined, message: '2026-11-215, ACME-201: a longer number' }],
    ['', { date: undefined, message: '' }],
  ])('splits %j into its date and its message', (text, expected) => {
    expect(splitDoneText(text)).toEqual(expected);
  });
});
