import { describe, expect, it } from 'vitest';
import { fileDiffOf, leftAddress, leftOf, OPEN_DIFF, rightAddress, unreadableDiff, type DiffCopy } from './file-diff.ts';
import type { ChangedFile } from './ports.ts';

const WORKTREE = '/workspace/z-tickets/ACME-100/ACME-101/billing-api';

/** A primary worktree, whose name on the screen is its short key. */
function copyOf(worktree: string, shortKey: string, repo: string): DiffCopy {
  return { worktree, shortKey, name: shortKey, repo };
}

function file(path: string, code: string, oldPath?: string): ChangedFile {
  return { path, oldPath, code };
}

describe('the diff of a changed file', () => {
  it('compares the last commit, on the left, with the file of the worktree, on the right, for a file that was changed', () => {
    expect(fileDiffOf(copyOf(WORKTREE, '101', 'billing-api'), file('src/late-fee.ts', 'M '))).toEqual({
      worktree: WORKTREE,
      left: { kind: 'lastCommit', path: 'src/late-fee.ts' },
      path: 'src/late-fee.ts',
      right: { kind: 'disk', path: `${WORKTREE}/src/late-fee.ts` },
      title: 'late-fee.ts · 101 (last commit ↔ disk)',
      repo: 'billing-api',
      shortKey: '101',
    });
  });

  it.each([' M', 'M ', 'MM', 'T ', ' T'])('puts the last commit on the left for the code "%s", a file that is in the last commit and on the disk', (code) => {
    expect(fileDiffOf(copyOf(WORKTREE, '101', 'billing-api'), file('src/late-fee.ts', code))?.left).toEqual({ kind: 'lastCommit', path: 'src/late-fee.ts' });
  });

  it.each(['??', 'A ', 'AM', ' A'])('puts an empty side on the left for the code "%s", a new file that the last commit does not have', (code) => {
    expect(fileDiffOf(copyOf(WORKTREE, '101', 'billing-api'), file('src/late-fee.test.ts', code))?.left).toEqual({ kind: 'empty' });
  });

  it('puts the name of an extra copy in the title, and keeps its short key for the notice', () => {
    const diff = fileDiffOf({ worktree: WORKTREE, shortKey: '101', name: '101/web-app', repo: 'web-app' }, file('src/invoice.tsx', ' M'));
    expect(diff?.title).toBe('invoice.tsx · 101/web-app (last commit ↔ disk)');
    expect(diff && unreadableDiff(diff, 'fatal: x').text).toBe('Could not open the diff of src/invoice.tsx in web-app (101).');
  });

  it('takes the name of the file for the title without the folders, and the short key of the Sub-task', () => {
    expect(fileDiffOf(copyOf(WORKTREE, '202', 'shared-types'), file('src/deep/er/filters.tsx', ' M'))?.title).toBe('filters.tsx · 202 (last commit ↔ disk)');
    expect(fileDiffOf(copyOf(WORKTREE, '202', 'shared-types'), file('README.md', ' M'))?.title).toBe('README.md · 202 (last commit ↔ disk)');
  });

  it('gives a file with a space or an accent in the name as it is, on the right and in the title', () => {
    const diff = fileDiffOf(copyOf(WORKTREE, '101', 'billing-api'), file('docs/relatório final.md', '??'));
    expect([diff?.right, diff?.title]).toEqual([{ kind: 'disk', path: `${WORKTREE}/docs/relatório final.md` }, 'relatório final.md · 101 (last commit ↔ disk)']);
  });

  it.each(['UU', 'AA', 'DD', 'AU', 'UA', 'DU', 'UD', 'C ', 'CM'])('gives no diff yet for the code "%s": a conflicted or copied file is not in this feature', (code) => {
    expect(fileDiffOf(copyOf(WORKTREE, '101', 'billing-api'), file('src/late-fee.ts', code, code.includes('C') ? 'src/old.ts' : undefined))).toBeUndefined();
  });

  it.each([' D', 'D ', 'MD'])('puts the last commit on the left and an empty side on the right for the code "%s", a file that was deleted', (code) => {
    const diff = fileDiffOf(copyOf(WORKTREE, '101', 'billing-api'), file('src/late-fee.ts', code));
    expect([diff?.left, diff?.right]).toEqual([{ kind: 'lastCommit', path: 'src/late-fee.ts' }, { kind: 'empty' }]);
  });

  it('keeps the path and the title of a deleted file as the file had them', () => {
    const diff = fileDiffOf(copyOf(WORKTREE, '101', 'billing-api'), file('src/late-fee.ts', ' D'));
    expect([diff?.path, diff?.title]).toEqual(['src/late-fee.ts', 'late-fee.ts · 101 (last commit ↔ disk)']);
  });

  it('puts an empty side on both sides for a file that was staged as new and then deleted, which the last commit never had', () => {
    const diff = fileDiffOf(copyOf(WORKTREE, '101', 'billing-api'), file('src/late-fee.ts', 'AD'));
    expect([diff?.left, diff?.right]).toEqual([{ kind: 'empty' }, { kind: 'empty' }]);
  });

  it.each(['R ', 'RM'])('puts the last commit by the old path on the left and the file of the worktree by the new path on the right for the code "%s", a renamed file', (code) => {
    expect(fileDiffOf(copyOf(WORKTREE, '101', 'billing-api'), file('src/late-fees.ts', code, 'src/late-fee.ts'))).toEqual({
      worktree: WORKTREE,
      left: { kind: 'lastCommit', path: 'src/late-fee.ts' },
      path: 'src/late-fees.ts',
      right: { kind: 'disk', path: `${WORKTREE}/src/late-fees.ts` },
      title: 'late-fees.ts · 101 (last commit ↔ disk)',
      repo: 'billing-api',
      shortKey: '101',
    });
  });

  it('names the new file in the title of a renamed file that moved to another folder', () => {
    expect(fileDiffOf(copyOf(WORKTREE, '101', 'billing-api'), file('lib/fees/rate.ts', 'R ', 'src/late-fee.ts'))?.title).toBe('rate.ts · 101 (last commit ↔ disk)');
  });

  it('puts an empty side on the right of a renamed file that was then deleted from the disk, still with the old path on the left', () => {
    const diff = fileDiffOf(copyOf(WORKTREE, '101', 'billing-api'), file('src/late-fees.ts', 'RD', 'src/late-fee.ts'));
    expect([diff?.left, diff?.right]).toEqual([{ kind: 'lastCommit', path: 'src/late-fee.ts' }, { kind: 'empty' }]);
  });

  it('names the command of the click and the button, with the text of the button', () => {
    expect(OPEN_DIFF).toEqual({ command: 'ticketree.openDiff', title: 'Open diff' });
  });
});

describe('the address of the left side of a diff', () => {
  const lastCommit = fileDiffOf(copyOf(WORKTREE, '101', 'billing-api'), file('src/late-fee.ts', 'M '));
  const empty = fileDiffOf(copyOf(WORKTREE, '101', 'billing-api'), file('src/late-fee.test.ts', 'A '));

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
    const diff = fileDiffOf(copyOf(worktree, '101', 'billing-api'), file('src/a b.ts', ' M'));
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

describe('the address of the right side of a diff', () => {
  it('is the file of the worktree, as a file path, when the file is on the disk', () => {
    const diff = fileDiffOf(copyOf(WORKTREE, '101', 'billing-api'), file('src/late-fee.ts', ' M'));
    expect(diff && rightAddress(diff)).toEqual({ kind: 'disk', path: `${WORKTREE}/src/late-fee.ts` });
  });

  it('is an address of the empty side, with the path of the file, when the file is not on the disk', () => {
    const diff = fileDiffOf(copyOf(WORKTREE, '101', 'billing-api'), file('src/late-fee.ts', ' D'));
    const address = diff && rightAddress(diff);
    expect(address).toEqual({ kind: 'empty', address: { scheme: 'ticketree-commit', path: '/src/late-fee.ts', query: '' } });
    expect(address?.kind === 'empty' && leftOf(address.address)).toEqual({ kind: 'empty' });
  });
});

describe('the notice for a diff that could not be opened', () => {
  it('says which file, in which repo and Sub-task, with the Show output button', () => {
    const diff = fileDiffOf(copyOf(WORKTREE, '101', 'billing-api'), file('src/late-fee.ts', ' M'));
    expect(diff && unreadableDiff(diff, 'fatal: bad object HEAD').text).toBe('Could not open the diff of src/late-fee.ts in billing-api (101).');
    expect(diff && unreadableDiff(diff, 'fatal: bad object HEAD').button).toBe('Show output');
  });

  it('gives the output channel the folder of the worktree and the first line of the error', () => {
    const diff = fileDiffOf(copyOf(WORKTREE, '101', 'billing-api'), file('src/late-fee.ts', ' M'));
    expect(diff && unreadableDiff(diff, 'fatal: bad object HEAD').outputLine).toBe(`${WORKTREE}: fatal: bad object HEAD`);
  });

  it('names a renamed file by its new path, the one the row has', () => {
    const diff = fileDiffOf(copyOf(WORKTREE, '101', 'billing-api'), file('src/late-fees.ts', 'R ', 'src/late-fee.ts'));
    expect(diff && unreadableDiff(diff, 'fatal: x').text).toBe('Could not open the diff of src/late-fees.ts in billing-api (101).');
  });
});
