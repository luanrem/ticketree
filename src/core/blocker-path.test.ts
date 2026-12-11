import { describe, expect, it } from 'vitest';
import { blockerPath } from './blocker-path.ts';

const STORIES = '/workspace/z-tickets';
const ACME_102 = `${STORIES}/ACME-100/ACME-102`;

describe('blockerPath', () => {
  it.each<[string, string, string | undefined]>([
    ['the 02 of ACME-101, from the folder of ACME-102', '../ACME-101/tickets/02-expose-late-fee-in-api.md', `${STORIES}/ACME-100/ACME-101/tickets/02-expose-late-fee-in-api.md`],
    ['a plan ticket of the Sub-task itself', 'tickets/01-late-fee-row.md', `${ACME_102}/tickets/01-late-fee-row.md`],
    ['a path with . and with a .. that comes back', './tickets/../tickets/01-late-fee-row.md', `${ACME_102}/tickets/01-late-fee-row.md`],
    ['a plan ticket of a Sub-task of another Story', '../../ACME-200/ACME-201/tickets/01-status-filter.md', `${STORIES}/ACME-200/ACME-201/tickets/01-status-filter.md`],
    ['a file right in the Stories folder', '../../notes.md', `${STORIES}/notes.md`],
    ['a path that goes out of the Stories folder', '../../../README.md', undefined],
    ['a path that goes out and comes back into the Stories folder', '../../../z-tickets/ACME-100/ACME-101/tickets/02-expose-late-fee-in-api.md', undefined],
    ['an absolute path', '/workspace/z-tickets/ACME-100/ACME-101/tickets/02-expose-late-fee-in-api.md', undefined],
    ['an absolute path with a drive letter', 'C:/workspace/z-tickets/ACME-100/ACME-101/tickets/02-expose-late-fee-in-api.md', undefined],
    ['an absolute path with a backslash', '\\workspace\\notes.md', undefined],
  ])('gives for %s the path of the file, or nothing', (_case, written, path) => {
    expect(blockerPath(ACME_102, STORIES, written)).toBe(path);
  });
});
