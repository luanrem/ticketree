import { describe, expect, it } from 'vitest';
import { fileDiffOf, leftAddress, leftOf, OPEN_DIFF } from './file-diff.ts';
import type { ChangedFile } from './ports.ts';

const WORKTREE = '/workspace/z-tickets/ACME-100/ACME-101/billing-api';

function file(path: string, code: string, oldPath?: string): ChangedFile {
  return { path, oldPath, code };
}

describe('the diff of a changed file', () => {
  it('compares the last commit, on the left, with the file of the worktree, on the right, for a file that was changed', () => {
    expect(fileDiffOf(WORKTREE, '101', file('src/late-fee.ts', 'M '))).toEqual({
      worktree: WORKTREE,
      left: { kind: 'lastCommit', path: 'src/late-fee.ts' },
      path: 'src/late-fee.ts',
      right: `${WORKTREE}/src/late-fee.ts`,
      title: 'late-fee.ts · 101 (last commit ↔ disk)',
    });
  });

  it.each([' M', 'M ', 'MM', 'T ', ' T'])('puts the last commit on the left for the code "%s", a file that is in the last commit and on the disk', (code) => {
    expect(fileDiffOf(WORKTREE, '101', file('src/late-fee.ts', code))?.left).toEqual({ kind: 'lastCommit', path: 'src/late-fee.ts' });
  });

  it.each(['??', 'A ', 'AM', ' A'])('puts an empty side on the left for the code "%s", a new file that the last commit does not have', (code) => {
    expect(fileDiffOf(WORKTREE, '101', file('src/late-fee.test.ts', code))?.left).toEqual({ kind: 'empty' });
  });

  it('takes the name of the file for the title without the folders, and the short key of the Sub-task', () => {
    expect(fileDiffOf(WORKTREE, '202', file('src/deep/er/filters.tsx', ' M'))?.title).toBe('filters.tsx · 202 (last commit ↔ disk)');
    expect(fileDiffOf(WORKTREE, '202', file('README.md', ' M'))?.title).toBe('README.md · 202 (last commit ↔ disk)');
  });

  it('gives a file with a space or an accent in the name as it is, on the right and in the title', () => {
    const diff = fileDiffOf(WORKTREE, '101', file('docs/relatório final.md', '??'));
    expect([diff?.right, diff?.title]).toEqual([`${WORKTREE}/docs/relatório final.md`, 'relatório final.md · 101 (last commit ↔ disk)']);
  });

  it.each([' D', 'D ', 'AD', 'R ', 'RM', 'C ', 'UU', 'AA', 'DD', 'AU', 'UA', 'DU', 'UD'])(
    'gives no diff yet for the code "%s": a deleted, renamed or conflicted file is not in this ticket',
    (code) => {
      expect(fileDiffOf(WORKTREE, '101', file('src/late-fee.ts', code, code.includes('R') || code.includes('C') ? 'src/old.ts' : undefined))).toBeUndefined();
    },
  );

  it('names the command of the click and the button, with the text of the button', () => {
    expect(OPEN_DIFF).toEqual({ command: 'ticketree.openDiff', title: 'Open diff' });
  });
});

describe('the address of the left side of a diff', () => {
  const lastCommit = fileDiffOf(WORKTREE, '101', file('src/late-fee.ts', 'M '));
  const empty = fileDiffOf(WORKTREE, '101', file('src/late-fee.test.ts', 'A '));

  it('has its own scheme and ends with the path of the file, so that the editor knows the language', () => {
    expect(lastCommit && leftAddress(lastCommit)).toMatchObject({ scheme: 'ticketree-commit', path: '/src/late-fee.ts' });
    expect(empty && leftAddress(empty)).toMatchObject({ scheme: 'ticketree-commit', path: '/src/late-fee.test.ts' });
  });

  it('gives back the worktree and the path of the last commit that it was made from', () => {
    const address = lastCommit && leftAddress(lastCommit);
    expect(address && leftOf(address)).toEqual({ kind: 'lastCommit', worktree: WORKTREE, path: 'src/late-fee.ts' });
  });

  it('gives back an empty side from the address of one', () => {
    const address = empty && leftAddress(empty);
    expect(address && leftOf(address)).toEqual({ kind: 'empty' });
  });

  it('keeps a worktree path with a space, an accent and a percent sign as it is', () => {
    const worktree = '/work space/ação 100%/billing-api';
    const diff = fileDiffOf(worktree, '101', file('src/a b.ts', ' M'));
    const address = diff && leftAddress(diff);
    expect(address && leftOf(address)).toEqual({ kind: 'lastCommit', worktree, path: 'src/a b.ts' });
  });

  it('says nothing about an address of another scheme', () => {
    expect(leftOf({ scheme: 'file', path: '/src/late-fee.ts', query: WORKTREE })).toBeUndefined();
  });

  it('says nothing about an address of its own scheme that names no path', () => {
    expect(leftOf({ scheme: 'ticketree-commit', path: '/', query: WORKTREE })).toBeUndefined();
  });
});
