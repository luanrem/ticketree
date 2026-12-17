import { describe, expect, it } from 'vitest';
import { createExampleDisk } from '../../sim/ports/example-disk.ts';
import {
  commitApplies,
  commitCommandText,
  commitHooksNotice,
  commitUnavailableLines,
  copyCommitCommand,
  DEFAULT_COMMIT_MESSAGE_TEMPLATE,
  filesOutOfStage,
  stagedFiles,
  suggestedCommitMessage,
  type CommitTarget,
  type CopyCommitPorts,
  type DoneLine,
} from './commit.ts';
import { readPlanTicket } from './plan-ticket.ts';
import type { ChangedFile, WorktreeStatus } from './ports.ts';

type Read = Extract<WorktreeStatus, { kind: 'read' }>;

/** A worktree on a branch, level with everything, with the two files of `ACME-101` staged. */
function status(changes: Partial<Read> = {}): WorktreeStatus {
  return {
    kind: 'read',
    branch: { kind: 'branch', name: 'ACME-101-calculate-late-fee' },
    defaultBranch: 'main',
    commit: '3c2a7d9e5f1b6c0a8d4e2f9b7c5a1d3e0f6b8c42',
    defaultCommit: '7e3f5a1b2c4d6e8f0a9b1c3d5e7f2a4b6c8d0e02',
    behindDefault: 0,
    behindRemote: 0,
    unpushed: 0,
    localOnly: false,
    localChanges: [file('src/late-fee.ts', 'A '), file('src/late-fee.test.ts', 'A ')],
    shallow: false,
    merging: false,
    huskyCommitted: false,
    huskyGenerated: false,
    hooksPath: undefined,
    lockfiles: [],
    dependenciesCommitted: false,
    ...changes,
  };
}

function file(path: string, code: string, oldPath?: string): ChangedFile {
  return { path, oldPath, code };
}

const HOOKS_MISSING = { huskyCommitted: true, huskyGenerated: false, hooksPath: undefined };

const TARGET: CommitTarget = { worktree: '/stories/z-tickets/ACME-100/ACME-101/billing-api', repo: 'billing-api', shortKey: '101', subtaskKey: 'ACME-101', doneLines: [] };

describe('which files are staged, and which have changes out of the stage', () => {
  it.each([
    ['M ', 'changed and staged', true],
    ['A ', 'new and staged', true],
    ['D ', 'deleted and staged', true],
    ['R ', 'renamed and staged', true],
    ['C ', 'copied and staged', true],
    ['T ', 'with its type changed and staged', true],
    ['MM', 'staged and changed again', true],
    ['AM', 'new, staged and changed again', true],
    [' M', 'changed and not staged', false],
    [' D', 'deleted and not staged', false],
    ['??', 'new and not followed by git', false],
    ['UU', 'in conflict on both sides', false],
    ['AA', 'added on both sides', false],
    ['DD', 'deleted on both sides', false],
  ])('tells %j, a file %s, to be staged: %s', (code, _name, staged) => {
    expect(stagedFiles([file('src/a.ts', code)]).length === 1).toBe(staged);
  });

  it.each([
    ['M ', 'staged and clean', false],
    [' M', 'changed and not staged', true],
    ['??', 'new and not followed by git', true],
    ['MM', 'staged and changed again', true],
    ['AM', 'new, staged and changed again', true],
    [' D', 'deleted and not staged', true],
  ])('tells %j, a file %s, to have changes out of the stage: %s', (code, _name, outOfStage) => {
    expect(filesOutOfStage([file('src/a.ts', code)]).length === 1).toBe(outOfStage);
  });

  it('keeps the files in the order git lists them', () => {
    const files = [file('src/late-fee.test.ts', 'A '), file('README.md', ' M'), file('src/late-fee.ts', 'A ')];
    expect(stagedFiles(files).map(({ path }) => path)).toEqual(['src/late-fee.test.ts', 'src/late-fee.ts']);
    expect(filesOutOfStage(files).map(({ path }) => path)).toEqual(['README.md']);
  });
});

const APPLIES: [string, WorktreeStatus | undefined, boolean][] = [
  ['2 files staged', status(), true],
  ['a modified file staged', status({ localChanges: [file('src/a.ts', 'M ')] }), true],
  ['a deleted file staged', status({ localChanges: [file('src/a.ts', 'D ')] }), true],
  ['a renamed file staged', status({ localChanges: [file('src/b.ts', 'R ', 'src/a.ts')] }), true],
  ['a file staged and changed again', status({ localChanges: [file('src/a.ts', 'MM')] }), true],
  ['a file staged and one changed out of the stage', status({ localChanges: [file('src/a.ts', 'M '), file('src/b.ts', ' M')] }), true],
  ['only changes out of the stage', status({ localChanges: [file('src/a.ts', ' M')] }), false],
  ['only a new file git does not follow', status({ localChanges: [file('src/a.ts', '??')] }), false],
  ['only a file in conflict', status({ localChanges: [file('src/a.ts', 'UU')] }), false],
  ['no change at all', status({ localChanges: [] }), false],
  ['a file staged on a detached HEAD', status({ branch: { kind: 'detachedHead' } }), false],
  ['a file staged with a merge in progress', status({ merging: true }), false],
  ['the hooks of the repo missing', status(HOOKS_MISSING), true],
  ['a shallow clone', status({ shallow: true }), true],
  ['the commits of the branch not pushed and the branch behind its remote', status({ unpushed: 3, behindRemote: 2, behindDefault: 5 }), true],
  ['a reading that failed', { kind: 'failed', detail: 'fatal: not a git repository' }, false],
  ['a reading that did not arrive yet, or a Sub-task with no worktree', undefined, false],
];

describe('when the Commit applies to a worktree', () => {
  it.each(APPLIES)('is decided for %s', (_name, reading, applies) => {
    expect(commitApplies(reading)).toBe(applies);
  });
});

describe('the line of the tooltip of a Commit that does not apply', () => {
  it('says detached HEAD for a worktree with a file staged and no merge', () => {
    expect(commitUnavailableLines(status({ branch: { kind: 'detachedHead' } }))).toEqual(['Commit unavailable: detached HEAD']);
  });

  it.each([
    ['nothing staged', status({ branch: { kind: 'detachedHead' }, localChanges: [file('src/a.ts', ' M')] })],
    ['a merge in progress', status({ branch: { kind: 'detachedHead' }, merging: true })],
    ['a branch', status()],
    ['a reading that failed', { kind: 'failed', detail: 'fatal: not a git repository' } as const],
    ['no reading', undefined],
  ])('has no line with %s', (_name, reading) => {
    expect(commitUnavailableLines(reading)).toEqual([]);
  });

  it('has no line for a merge in progress, with a file staged, on a branch', () => {
    expect(commitUnavailableLines(status({ merging: true }))).toEqual([]);
  });
});

describe('the suggested commit message', () => {
  const planOf = async (path: string): Promise<string> => (await createExampleDisk('/workspace').readText(`/workspace/z-tickets/${path}`)) ?? '';
  const done = (number: string, doneText: string, repo = ''): DoneLine => ({ number, repo, text: doneText });
  const suggest = (doneLines: DoneLine[], over: { repo?: string; subtaskKey?: string; template?: unknown } = {}): string =>
    suggestedCommitMessage({ doneLines, repo: over.repo ?? 'billing-api', subtaskKey: over.subtaskKey ?? 'ACME-101', template: over.template });

  it('is the text of the done line of the plan ticket, as it is, with no format over it', async () => {
    const text = await planOf('ACME-200/ACME-201/tickets/01-status-filter.md');
    const doneText = readPlanTicket(text, { done: '**Done:**', blockedBy: '**Blocked by:**' }).doneText ?? '';
    expect(doneText).toBe('2026-11-21, ACME-201: add status filter to the invoice list');
    expect(suggest([done('01', doneText)], { subtaskKey: 'ACME-201', template: '[{subtaskKey}] {message}' })).toBe('ACME-201: add status filter to the invoice list');
  });

  it('is the key and the format of the setting when the plan has no done line', () => {
    expect(suggest([])).toBe('ACME-101: ');
    expect(suggest([], { template: '[{subtaskKey}] {message}' })).toBe('[ACME-101] ');
  });

  it.each([
    ['empty', ''],
    ['only spaces', '   '],
    ['not a text', 42],
    ['not set', undefined],
  ])('takes the format of the factory when the setting is %s', (_name, template) => {
    expect(suggest([], { template })).toBe('ACME-101: ');
    expect(DEFAULT_COMMIT_MESSAGE_TEMPLATE).toBe('{subtaskKey}: {message}');
  });

  it('replaces every key and every message of the format', () => {
    expect(suggest([], { template: '{subtaskKey}/{subtaskKey} {message}!{message}' })).toBe('ACME-101/ACME-101 !');
  });

  it('chooses the done line with the most recent date', () => {
    expect(suggest([done('01', '2026-11-21, ACME-101: first'), done('02', '2026-11-23, ACME-101: third'), done('03', '2026-11-22, ACME-101: second')])).toBe('ACME-101: third');
  });

  it('chooses the plan ticket with the greater number when two done lines have the same date', () => {
    expect(suggest([done('01', '2026-11-21, ACME-101: first'), done('03', '2026-11-21, ACME-101: third'), done('02', '2026-11-21, ACME-101: second')])).toBe('ACME-101: third');
  });

  it('counts a done line with no date as the oldest', () => {
    expect(suggest([done('02', 'ACME-101: no date'), done('01', '2026-11-21, ACME-101: dated')])).toBe('ACME-101: dated');
    expect(suggest([done('01', 'ACME-101: no date, first'), done('02', 'ACME-101: no date, second')])).toBe('ACME-101: no date, second');
  });

  it.each([
    ['the date only', '2026-11-24'],
    ['the date and a comma', '2026-11-24,'],
  ])('gives the suggestion of the key when the chosen done line has %s, though an older one has text', (_name, doneText) => {
    expect(suggest([done('01', '2026-11-21, ACME-201: older, with text'), done('02', doneText)], { subtaskKey: 'ACME-201' })).toBe('ACME-201: ');
  });

  it('gives the suggestion of the key when the chosen done line has nothing after the marker, though another with no date has text', () => {
    expect(suggest([done('01', 'ACME-201: with text and no date'), done('02', '')], { subtaskKey: 'ACME-201' })).toBe('ACME-201: ');
  });

  it('takes only the plan tickets of the repo of the row and those that name no repo', () => {
    const lines = [done('01', '2026-11-21, ACME-101: web part', 'web-app'), done('02', '2026-11-23, ACME-101: api part', 'billing-api'), done('03', '2026-11-22, ACME-101: any repo')];
    expect(suggest(lines, { repo: 'billing-api' })).toBe('ACME-101: api part');
    expect(suggest(lines, { repo: 'web-app' })).toBe('ACME-101: any repo');
  });

  it('suggests the key for the row of a repo with no done line, whatever the other repo has done', () => {
    expect(suggest([done('01', '2026-11-23, ACME-101: api part', 'billing-api')], { repo: 'web-app' })).toBe('ACME-101: ');
  });
});

describe('the text of the command that Copy command copies', () => {
  it('has the folder and the message between single quotes', () => {
    expect(commitCommandText(TARGET.worktree, 'ACME-101: ')).toBe("git -C '/stories/z-tickets/ACME-100/ACME-101/billing-api' commit -m 'ACME-101: '");
  });

  it.each([
    ['a single quote', "ACME-101: don't round", "'ACME-101: don'\\''t round'"],
    ['double quotes', 'ACME-101: add "late" fee', `'ACME-101: add "late" fee'`],
    ['a dollar sign', 'ACME-101: charge $HOME and $(id)', "'ACME-101: charge $HOME and $(id)'"],
    ['a backtick', 'ACME-101: run `date`', "'ACME-101: run `date`'"],
    ['an exclamation mark', 'ACME-101: fix it!!', "'ACME-101: fix it!!'"],
    ['a backslash', 'ACME-101: a\\nb', "'ACME-101: a\\nb'"],
    ['two single quotes in a row', "ACME-101: ''", "'ACME-101: '\\'''\\'''"],
  ])('keeps %s of the message as it is, for bash and zsh', (_name, message, quoted) => {
    expect(commitCommandText('/w', message)).toBe(`git -C '/w' commit -m ${quoted}`);
  });

  it('quotes the folder the same way', () => {
    expect(commitCommandText("/w/it's here", 'ACME-101: ')).toBe("git -C '/w/it'\\''s here' commit -m 'ACME-101: '");
  });
});

describe('the notice of the missing hooks of the Commit', () => {
  const INSTALL_COMMANDS = { 'billing-api': 'pnpm install --frozen-lockfile' };

  it('says the hooks are missing, with the Install of the command of the repo', () => {
    expect(commitHooksNotice(TARGET, status(HOOKS_MISSING), INSTALL_COMMANDS)).toEqual({
      text: 'Commit hooks are missing in billing-api (101). Install them first.',
      install: { worktree: TARGET.worktree, repo: 'billing-api', shortKey: '101', command: 'pnpm install --frozen-lockfile' },
    });
  });

  it('says the same, with no Install, when the repo has no install command', () => {
    expect(commitHooksNotice(TARGET, status(HOOKS_MISSING), {})).toEqual({ text: 'Commit hooks are missing in billing-api (101). Install them first.', install: undefined });
  });

  it('is nothing when the hooks are in order, or there is no reading', () => {
    expect(commitHooksNotice(TARGET, status(), INSTALL_COMMANDS)).toBeUndefined();
    expect(commitHooksNotice(TARGET, undefined, INSTALL_COMMANDS)).toBeUndefined();
  });
});

describe('Copy command', () => {
  function ports(reading: WorktreeStatus | undefined, over: Partial<CopyCommitPorts> = {}): { ports: CopyCommitPorts; copied: string[] } {
    const copied: string[] = [];
    return {
      copied,
      ports: {
        read: () => Promise.resolve(reading),
        installCommands: () => ({ 'billing-api': 'pnpm install --frozen-lockfile' }),
        template: () => undefined,
        copy: (text) => {
          copied.push(text);
          return Promise.resolve();
        },
        ...over,
      },
    };
  }

  it('copies the command with the suggested message and tells it, when the Commit applies and the hooks are in order', async () => {
    const run = ports(status());
    expect(await copyCommitCommand(run.ports, TARGET)).toEqual({ kind: 'copied', notice: { text: 'Commit command copied.' } });
    expect(run.copied).toEqual([`git -C '${TARGET.worktree}' commit -m 'ACME-101: '`]);
  });

  it('copies the message of the done line of the plan', async () => {
    const run = ports(status());
    await copyCommitCommand(run.ports, { ...TARGET, doneLines: [{ number: '01', repo: '', text: '2026-11-21, ACME-101: calculate the late fee' }] });
    expect(run.copied).toEqual([`git -C '${TARGET.worktree}' commit -m 'ACME-101: calculate the late fee'`]);
  });

  it('takes the format of the setting as it is now', async () => {
    const run = ports(status(), { template: () => '[{subtaskKey}] {message}' });
    await copyCommitCommand(run.ports, TARGET);
    expect(run.copied).toEqual([`git -C '${TARGET.worktree}' commit -m '[ACME-101] '`]);
  });

  it.each([
    ['nothing staged any more', status({ localChanges: [file('src/a.ts', ' M')] })],
    ['a merge in progress', status({ merging: true })],
    ['a detached HEAD', status({ branch: { kind: 'detachedHead' } })],
    ['a reading that failed', { kind: 'failed', detail: 'fatal: not a git repository' } as const],
    ['no reading', undefined],
  ])('copies nothing and says nothing when the reading has %s', async (_name, reading) => {
    const run = ports(reading);
    expect(await copyCommitCommand(run.ports, TARGET)).toEqual({ kind: 'skipped' });
    expect(run.copied).toEqual([]);
  });

  it('copies nothing and gives the notice of the hooks when they are missing', async () => {
    const run = ports(status(HOOKS_MISSING));
    const outcome = await copyCommitCommand(run.ports, TARGET);
    expect(outcome).toMatchObject({ kind: 'hooksMissing', notice: { text: 'Commit hooks are missing in billing-api (101). Install them first.', install: { command: 'pnpm install --frozen-lockfile' } } });
    expect(run.copied).toEqual([]);
  });

  it('says no copy and gives the first line of the error for the channel when the clipboard fails', async () => {
    const run = ports(status(), {
      copy: () => Promise.reject(new Error('The clipboard is locked.\nTry again.')),
    });
    expect(await copyCommitCommand(run.ports, TARGET)).toEqual({ kind: 'copyFailed', outputLine: 'Could not copy the commit command: The clipboard is locked.' });
  });
});
