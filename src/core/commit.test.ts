import { describe, expect, it } from 'vitest';
import { createExampleDisk } from '../../sim/ports/example-disk.ts';
import {
  commit,
  commitApplies,
  commitCommandText,
  commitConfirmation,
  commitHooksNotice,
  commitInputBox,
  commitMessageProblem,
  commitRefused,
  commitUnavailableLines,
  stagedChangedNotice,
  copyCommitCommand,
  DEFAULT_COMMIT_MESSAGE_TEMPLATE,
  filesOutOfStage,
  stagedFiles,
  suggestedCommitMessage,
  type CommitPorts,
  type CommitTarget,
  type CopyCommitPorts,
  type DoneLine,
} from './commit.ts';
import { readPlanTicket } from './plan-ticket.ts';
import type { BranchMessagesReading, ChangedFile, CommitResult, WorktreeStatus } from './ports.ts';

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
  const suggest = (doneLines: DoneLine[], over: { repo?: string; subtaskKey?: string; template?: unknown; branchMessages?: string[] } = {}): string =>
    suggestedCommitMessage({ doneLines, repo: over.repo ?? 'billing-api', subtaskKey: over.subtaskKey ?? 'ACME-101', template: over.template, branchMessages: over.branchMessages ?? [] });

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
    ['a space at the end', '[{subtaskKey}] ', '[ACME-101] '],
    ['a space at the start and at the end', ' {subtaskKey}: ', ' ACME-101: '],
    ['spaces after the last placeholder', '{subtaskKey}: {message}  ', 'ACME-101:   '],
    ['a tab at the end', '{subtaskKey}:\t', 'ACME-101:\t'],
  ])('uses a format of its own as it was written, with %s', (_name, template, expected) => {
    expect(suggest([], { template })).toBe(expected);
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

  describe('when a commit of the branch already has the message', () => {
    const LINES = [done('01', '2026-11-21, ACME-101: calculate the late fee')];

    it('gives the suggestion of the key when the first line of a commit of the branch is the message of the done line', () => {
      expect(suggest(LINES, { branchMessages: ['ACME-101: add the invoice\n', 'ACME-101: calculate the late fee\n'] })).toBe('ACME-101: ');
    });

    it('gives the format of the setting, with the key, when the message was used', () => {
      expect(suggest(LINES, { template: '[{subtaskKey}] {message}', branchMessages: ['ACME-101: calculate the late fee'] })).toBe('[ACME-101] ');
    });

    it('compares the first line of the commit with no space at its ends, and the body of the commit does not count', () => {
      expect(suggest(LINES, { branchMessages: ['  ACME-101: calculate the late fee  \n\nWith a body.\n'] })).toBe('ACME-101: ');
      expect(suggest(LINES, { branchMessages: ['ACME-101: calculate the late fee\r\n\nWith a body.'] })).toBe('ACME-101: ');
      expect(suggest(LINES, { branchMessages: ['ACME-101: another one\n\nACME-101: calculate the late fee\n'] })).toBe('ACME-101: calculate the late fee');
    });

    it('keeps the message of the done line when no commit of the branch has it as its first line, even one that only starts with it', () => {
      expect(suggest(LINES, { branchMessages: ['ACME-101: calculate the late fee in the invoice', 'ACME-101: calculate the late', 'Revert "ACME-101: calculate the late fee"'] })).toBe('ACME-101: calculate the late fee');
      expect(suggest(LINES, { branchMessages: [] })).toBe('ACME-101: calculate the late fee');
    });

    it('does not fall back to an older done line when the chosen one was used', () => {
      const lines = [done('01', '2026-11-21, ACME-101: older'), done('02', '2026-11-23, ACME-101: newest')];
      expect(suggest(lines, { branchMessages: ['ACME-101: newest'] })).toBe('ACME-101: ');
    });

    it('does not count a message used by a done line of the other repo, which the row does not take', () => {
      const lines = [done('01', '2026-11-21, ACME-101: web part', 'web-app'), done('02', '2026-11-20, ACME-101: api part', 'billing-api')];
      expect(suggest(lines, { branchMessages: ['ACME-101: web part'] })).toBe('ACME-101: api part');
    });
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
  const NO_MESSAGES: BranchMessagesReading = { kind: 'messages', messages: [] };

  /** Copy command with the clipboard and git imitated: the clipboard keeps the text, the git says what it was asked and answers `messages`, and the channel keeps the lines. */
  function ports(reading: WorktreeStatus | undefined, over: Partial<CopyCommitPorts> = {}, messages: BranchMessagesReading = NO_MESSAGES): { ports: CopyCommitPorts; copied: string[]; asked: [string, string | undefined][]; lines: string[] } {
    const copied: string[] = [];
    const asked: [string, string | undefined][] = [];
    const lines: string[] = [];
    return {
      copied,
      asked,
      lines,
      ports: {
        git: { readBranchMessages: (folder, defaultBranch) => (asked.push([folder, defaultBranch]), Promise.resolve(messages)) },
        read: () => Promise.resolve(reading),
        installCommands: () => ({ 'billing-api': 'pnpm install --frozen-lockfile' }),
        template: () => undefined,
        copy: (text) => {
          copied.push(text);
          return Promise.resolve();
        },
        log: (line) => void lines.push(line),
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


  it('reads the messages of the commits of the branch in the worktree, with the default branch of the reading', async () => {
    const run = ports(status());
    await copyCommitCommand(run.ports, TARGET);
    expect(run.asked).toEqual([[TARGET.worktree, 'main']]);
    const unknown = ports(status({ defaultBranch: undefined }));
    await copyCommitCommand(unknown.ports, TARGET);
    expect(unknown.asked).toEqual([[TARGET.worktree, undefined]]);
  });

  it('copies the command with the key only when a commit of the branch already has the message of the done line', async () => {
    const run = ports(status(), {}, { kind: 'messages', messages: ['ACME-101: calculate the late fee\n'] });
    await copyCommitCommand(run.ports, { ...TARGET, doneLines: [{ number: '01', repo: '', text: '2026-11-21, ACME-101: calculate the late fee' }] });
    expect(run.copied).toEqual([`git -C '${TARGET.worktree}' commit -m 'ACME-101: '`]);
  });

  it('copies the message of the done line and writes the first line of the error in the channel when the messages cannot be read', async () => {
    const run = ports(status(), {}, { kind: 'failed', detail: "fatal: ambiguous argument 'origin/main..HEAD': unknown revision" });
    expect(await copyCommitCommand(run.ports, { ...TARGET, doneLines: [{ number: '01', repo: '', text: '2026-11-21, ACME-101: calculate the late fee' }] })).toEqual({ kind: 'copied', notice: { text: 'Commit command copied.' } });
    expect(run.copied).toEqual([`git -C '${TARGET.worktree}' commit -m 'ACME-101: calculate the late fee'`]);
    expect(run.lines).toEqual([`${TARGET.worktree}: fatal: ambiguous argument 'origin/main..HEAD': unknown revision`]);
  });

  it('writes nothing in the channel when the messages are read', async () => {
    const run = ports(status());
    await copyCommitCommand(run.ports, TARGET);
    expect(run.lines).toEqual([]);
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
    expect(run.asked).toEqual([]);
  });

  it('copies nothing and gives the notice of the hooks when they are missing', async () => {
    const run = ports(status(HOOKS_MISSING));
    const outcome = await copyCommitCommand(run.ports, TARGET);
    expect(outcome).toMatchObject({ kind: 'hooksMissing', notice: { text: 'Commit hooks are missing in billing-api (101). Install them first.', install: { command: 'pnpm install --frozen-lockfile' } } });
    expect(run.copied).toEqual([]);
    expect(run.asked).toEqual([]);
  });

  it('gives the error notice with Show output and the first line of the error for the channel when the clipboard fails', async () => {
    const run = ports(status(), {
      copy: () => Promise.reject(new Error('The clipboard is locked.\nTry again.')),
    });
    expect(await copyCommitCommand(run.ports, TARGET)).toEqual({
      kind: 'copyFailed',
      warning: { text: 'Could not copy the commit command.', button: 'Show output', outputLine: 'Could not copy the commit command: The clipboard is locked.' },
    });
  });
});

describe('the box of the message of the Commit', () => {
  it('has the title Commit {shortKey} in {repo}, the help text Commit message, the suggestion as the value and the cursor at its end with nothing selected', () => {
    expect(commitInputBox(TARGET, 'ACME-101: ')).toEqual({ title: 'Commit 101 in billing-api', prompt: 'Commit message', value: 'ACME-101: ', valueSelection: [10, 10], ignoreFocusOut: true });
  });

  it('puts the cursor at the end of a longer suggestion, and names the repo of an extra worktree', () => {
    const box = commitInputBox({ ...TARGET, repo: 'web-app' }, 'ACME-201: add status filter to the invoice list');
    expect(box).toMatchObject({ title: 'Commit 101 in web-app', value: 'ACME-201: add status filter to the invoice list', valueSelection: [47, 47] });
  });

  it.each(['', ' ', '   ', '\t', ' \n '])('refuses %j, which has no text, with Type a commit message.', (text) => {
    expect(commitMessageProblem(text)).toBe('Type a commit message.');
  });

  it.each(['ACME-101:', 'ACME-101: ', 'x', ' fix it '])('accepts %j', (text) => {
    expect(commitMessageProblem(text)).toBeUndefined();
  });
});

describe('the confirmation of the Commit', () => {
  const staged = (...paths: string[]): ChangedFile[] => paths.map((path) => file(path, 'A '));
  const many = (count: number): ChangedFile[] => staged(...Array.from({ length: count }, (_unused, index) => `src/file-${String(index + 1).padStart(3, '0')}.ts`));

  it('asks Commit 2 files in billing-api?, with the message and then each staged file in the order of git, and the button Commit', () => {
    expect(commitConfirmation(TARGET, status(), 'ACME-101: calculate the late fee')).toEqual({
      title: 'Commit 2 files in billing-api?',
      detail: 'ACME-101: calculate the late fee\nsrc/late-fee.ts\nsrc/late-fee.test.ts',
      button: 'Commit',
    });
  });

  it('says Commit 1 file with one file staged', () => {
    const confirmation = commitConfirmation(TARGET, status({ localChanges: staged('src/late-fee.ts') }), 'ACME-101: ');
    expect(confirmation.title).toBe('Commit 1 file in billing-api?');
    expect(confirmation.detail).toBe('ACME-101: \nsrc/late-fee.ts');
  });

  it('names the file that was renamed by its new name', () => {
    const confirmation = commitConfirmation(TARGET, status({ localChanges: [file('src/late-fee.ts', 'R ', 'src/fee.ts')] }), 'ACME-101: rename it');
    expect(confirmation.detail).toBe('ACME-101: rename it\nsrc/late-fee.ts');
  });

  it('names the repo of the worktree', () => {
    expect(commitConfirmation({ ...TARGET, repo: 'web-app' }, status(), 'm').title).toBe('Commit 2 files in web-app?');
  });

  it('lists the files that are staged only, and not the ones that are not', () => {
    const confirmation = commitConfirmation(TARGET, status({ localChanges: [file('README.md', ' M'), file('src/a.ts', 'M '), file('notes.txt', '??')] }), 'm');
    expect(confirmation.title).toBe('Commit 1 file in billing-api?');
    expect(confirmation.detail.split('\n').slice(0, 2)).toEqual(['m', 'src/a.ts']);
  });

  it.each([
    [1, '1 file with unstaged changes is not included.'],
    [2, '2 files with unstaged changes are not included.'],
  ])('ends the detail with %i file(s) out of the stage: %s', (count, line) => {
    const outside = Array.from({ length: count }, (_unused, index) => file(`notes-${index}.txt`, '??'));
    const confirmation = commitConfirmation(TARGET, status({ localChanges: [...staged('src/a.ts'), ...outside] }), 'm');
    expect(confirmation.detail).toBe(`m\nsrc/a.ts\n${line}`);
  });

  it('counts every kind of file with something out of the stage: a new file git does not follow, a file changed without stage, and a staged one changed again', () => {
    const changes = [file('src/a.ts', 'M '), file('new.txt', '??'), file('README.md', ' M'), file('src/b.ts', 'MM'), file('src/c.ts', 'AM')];
    const confirmation = commitConfirmation(TARGET, status({ localChanges: changes }), 'm');
    expect(confirmation.title).toBe('Commit 3 files in billing-api?');
    expect(confirmation.detail.split('\n').at(-1)).toBe('4 files with unstaged changes are not included.');
  });

  it('puts no line of files out of the stage when none is', () => {
    expect(commitConfirmation(TARGET, status(), 'm').detail).not.toContain('unstaged');
  });

  it('lists the first 20 files and then and 130 more files., with the total in the title', () => {
    const confirmation = commitConfirmation(TARGET, status({ localChanges: many(150) }), 'm');
    const lines = confirmation.detail.split('\n');
    expect(confirmation.title).toBe('Commit 150 files in billing-api?');
    expect(lines).toHaveLength(1 + 20 + 1);
    expect(lines[1]).toBe('src/file-001.ts');
    expect(lines[20]).toBe('src/file-020.ts');
    expect(lines[21]).toBe('and 130 more files.');
  });

  it('says and 1 more file. for 21 files, and lists all of 20', () => {
    expect(commitConfirmation(TARGET, status({ localChanges: many(21) }), 'm').detail.split('\n').at(-1)).toBe('and 1 more file.');
    const twenty = commitConfirmation(TARGET, status({ localChanges: many(20) }), 'm').detail.split('\n');
    expect(twenty).toHaveLength(21);
    expect(twenty.at(-1)).toBe('src/file-020.ts');
  });

  it('puts the line of the rest before the line of the files out of the stage', () => {
    const confirmation = commitConfirmation(TARGET, status({ localChanges: [...many(22), file('notes.txt', '??')] }), 'm');
    expect(confirmation.detail.split('\n').slice(-2)).toEqual(['and 2 more files.', '1 file with unstaged changes is not included.']);
  });
});

describe('the notice of the staged files that changed', () => {
  it('says The staged files in {repo} ({shortKey}) changed. Nothing was committed.', () => {
    expect(stagedChangedNotice(TARGET)).toBe('The staged files in billing-api (101) changed. Nothing was committed.');
    expect(stagedChangedNotice({ repo: 'web-app', shortKey: '101' })).toBe('The staged files in web-app (101) changed. Nothing was committed.');
  });
});

describe('the error notice of a Commit that git refused', () => {
  it('says Commit failed in {repo} ({shortKey}) with the first line of the error, and the button Show output', () => {
    const output = 'hint: this is advice\nhusky - pre-commit script failed (code 1)\nlint: 2 errors';
    expect(commitRefused(TARGET, { output })).toEqual({
      text: 'Commit failed in billing-api (101). husky - pre-commit script failed (code 1)',
      button: 'Show output',
      outputLine: `${TARGET.worktree}: husky - pre-commit script failed (code 1)`,
      moreOutputLines: ['husky - pre-commit script failed (code 1)', 'lint: 2 errors'],
    });
  });

  it('says git failed for an error with no line a person can read', () => {
    expect(commitRefused(TARGET, { output: '' })).toMatchObject({ text: 'Commit failed in billing-api (101). git failed', moreOutputLines: [] });
  });
});

describe('the Commit, in order', () => {
  const MESSAGE = 'ACME-101: calculate the late fee';

  /** The Commit with the reading, the git, the boxes and the guards imitated: each thing it does goes to `done`, in order. */
  function imitated(
    options: { readings?: (WorktreeStatus | undefined)[]; typed?: (string | undefined)[]; confirm?: boolean; busy?: boolean[]; claimed?: boolean; start?: boolean; commit?: CommitResult; installCommands?: unknown; messages?: BranchMessagesReading } = {},
  ) {
    const done: string[] = [];
    // The reading of the click, the one after the confirmation and the one after the commit.
    const readings = [...(options.readings ?? [status(), status(), status({ localChanges: [], unpushed: 1 })])];
    const typed = [...(options.typed ?? [MESSAGE])];
    const busy = [...(options.busy ?? [])];
    const ports: CommitPorts = {
      git: {
        commit: (folder, message) => (done.push(`commit ${folder} ${message}`), Promise.resolve(options.commit ?? { kind: 'committed' })),
        readBranchMessages: (_folder, defaultBranch) => (done.push(`messages ${defaultBranch ?? 'unknown'}`), Promise.resolve(options.messages ?? { kind: 'messages', messages: [] })),
      },
      read: () => {
        done.push('read');
        const reading = readings.shift();
        return Promise.resolve(reading && { status: reading, preview: undefined });
      },
      claim: () => (done.push('claim'), !(options.claimed ?? false)),
      release: () => void done.push('release'),
      busy: () => (done.push('busy'), busy.shift() ?? false),
      installCommands: () => options.installCommands ?? { 'billing-api': 'pnpm install --frozen-lockfile' },
      template: () => undefined,
      ask: (box) => (done.push(`ask ${box.title} [${box.value}] ${box.valueSelection.join(',')}`), Promise.resolve(typed.shift())),
      confirm: (confirmation) => (done.push(`confirm ${confirmation.title}`), Promise.resolve(options.confirm ?? true)),
      start: (state) => (done.push(`start ${state?.status.kind === 'read' ? state.status.localChanges.length : 'none'}`), options.start ?? true),
      finish: () => void done.push('finish'),
      log: (line) => void done.push(`log ${line}`),
    };
    return { ports, done };
  }

  it('claims the worktree, reads it, reads the messages of the branch, asks the message with the suggestion, asks the confirmation, puts the worktree in running, reads it again, commits what was typed, reads it again, and takes it out of running, with no notice', async () => {
    const { ports, done } = imitated();
    expect(await commit(ports, TARGET)).toEqual({ kind: 'done' });
    expect(done).toEqual([
      'claim',
      'busy',
      'read',
      'messages main',
      'ask Commit 101 in billing-api [ACME-101: ] 10,10',
      'confirm Commit 2 files in billing-api?',
      'busy',
      'start 2',
      'read',
      `commit ${TARGET.worktree} ${MESSAGE}`,
      'read',
      'finish',
      'release',
    ]);
  });

  it('commits the message as it was typed, spaces and all, and nothing but git commit -m', async () => {
    const { ports, done } = imitated({ typed: ['  ACME-101: fix  it  '] });
    await commit(ports, TARGET);
    expect(done).toContain(`commit ${TARGET.worktree}   ACME-101: fix  it  `);
  });

  it('asks the suggestion of the done line of the plan, and the format of the setting', async () => {
    const lines = imitated();
    await commit(lines.ports, { ...TARGET, doneLines: [{ number: '01', repo: '', text: '2026-11-21, ACME-101: calculate the late fee' }] });
    expect(lines.done).toContain('ask Commit 101 in billing-api [ACME-101: calculate the late fee] 32,32');
    const format = imitated();
    await commit({ ...format.ports, template: () => '[{subtaskKey}] {message}' }, TARGET);
    expect(format.done).toContain('ask Commit 101 in billing-api [[ACME-101] ] 11,11');
  });

  it('puts the worktree in running with the reading of the click, not with the one that comes after', async () => {
    const staged = status({ localChanges: [file('src/a.ts', 'M '), file('src/b.ts', 'M '), file('src/c.ts', 'M ')] });
    const { ports, done } = imitated({ readings: [staged, staged, status({ localChanges: [] })] });
    await commit(ports, TARGET);
    expect(done).toContain('start 3');
  });

  it('asks the confirmation with the files the reading of the click gave', async () => {
    const unstaged = status({ localChanges: [file('src/a.ts', 'M '), file('notes.txt', '??')] });
    const { ports, done } = imitated({ readings: [unstaged, unstaged, status()] });
    let asked: string | undefined;
    await commit({ ...ports, confirm: (confirmation) => ((asked = confirmation.detail), ports.confirm(confirmation)) }, TARGET);
    expect(asked).toBe('ACME-101: calculate the late fee\nsrc/a.ts\n1 file with unstaged changes is not included.');
    expect(done).toContain(`commit ${TARGET.worktree} ${MESSAGE}`);
  });

  it('does nothing, not even a reading, for a click while another click of the Commit on the worktree is not over', async () => {
    const { ports, done } = imitated({ claimed: true });
    expect(await commit(ports, TARGET)).toEqual({ kind: 'skipped' });
    expect(done).toEqual(['claim']);
  });

  it('does nothing, not even a reading, for a click on a worktree that is busy', async () => {
    const { ports, done } = imitated({ busy: [true] });
    expect(await commit(ports, TARGET)).toEqual({ kind: 'skipped' });
    expect(done).toEqual(['claim', 'busy', 'release']);
  });

  it.each([
    ['nothing staged any more', status({ localChanges: [file('src/a.ts', ' M')] })],
    ['a merge in progress', status({ merging: true })],
    ['a detached HEAD', status({ branch: { kind: 'detachedHead' } })],
    ['a reading that failed', { kind: 'failed', detail: 'fatal: not a git repository' } as const],
    ['no reading', undefined],
  ])('stops after the reading, with no box and no commit, when the reading has %s', async (_name, reading) => {
    const { ports, done } = imitated({ readings: [reading] });
    expect(await commit(ports, TARGET)).toEqual({ kind: 'skipped' });
    expect(done).toEqual(['claim', 'busy', 'read', 'release']);
  });

  it('stops after the reading with the notice of the hooks, with the install of the repo, and opens no box, when the hooks are missing', async () => {
    const { ports, done } = imitated({ readings: [status(HOOKS_MISSING)] });
    expect(await commit(ports, TARGET)).toMatchObject({
      kind: 'hooksMissing',
      notice: { text: 'Commit hooks are missing in billing-api (101). Install them first.', install: { command: 'pnpm install --frozen-lockfile', worktree: TARGET.worktree } },
    });
    expect(done).toEqual(['claim', 'busy', 'read', 'release']);
  });

  it('gives the notice of the hooks with no install for a repo that has no command', async () => {
    const { ports } = imitated({ readings: [status(HOOKS_MISSING)], installCommands: {} });
    expect(await commit(ports, TARGET)).toMatchObject({ kind: 'hooksMissing', notice: { install: undefined } });
  });

  it('asks the suggestion with the default branch of the reading of the click for the messages of the branch, and with none when the default is unknown', async () => {
    const known = imitated();
    await commit(known.ports, TARGET);
    expect(known.done).toContain('messages main');
    const unknown = imitated({ readings: [status({ defaultBranch: undefined }), status(), status()] });
    await commit(unknown.ports, TARGET);
    expect(unknown.done).toContain('messages unknown');
  });

  it('suggests only the key when a commit of the branch already has the message of the done line', async () => {
    const { ports, done } = imitated({ messages: { kind: 'messages', messages: ['ACME-101: calculate the late fee\n'] } });
    await commit(ports, { ...TARGET, doneLines: [{ number: '01', repo: '', text: `2026-11-21, ${MESSAGE}` }] });
    expect(done).toContain('ask Commit 101 in billing-api [ACME-101: ] 10,10');
  });

  it('keeps the suggestion of the done line and writes the first line of the error in the channel when the messages cannot be read', async () => {
    const { ports, done } = imitated({ messages: { kind: 'failed', detail: "fatal: ambiguous argument 'origin/main..HEAD': unknown revision" } });
    expect(await commit(ports, { ...TARGET, doneLines: [{ number: '01', repo: '', text: `2026-11-21, ${MESSAGE}` }] })).toEqual({ kind: 'done' });
    expect(done).toContain(`log ${TARGET.worktree}: fatal: ambiguous argument 'origin/main..HEAD': unknown revision`);
    expect(done).toContain(`ask Commit 101 in billing-api [${MESSAGE}] 32,32`);
    expect(done).toContain(`commit ${TARGET.worktree} ${MESSAGE}`);
  });

  it('reads no messages of the branch when it stops at the hooks missing, nor when the Commit does not apply', async () => {
    const hooks = imitated({ readings: [status(HOOKS_MISSING)] });
    await commit(hooks.ports, TARGET);
    const merging = imitated({ readings: [status({ merging: true })] });
    await commit(merging.ports, TARGET);
    expect([...hooks.done, ...merging.done].filter((line) => line.startsWith('messages'))).toEqual([]);
  });

  describe('the reading after the confirmation', () => {
    const AFTER = ['claim', 'busy', 'read', 'messages main', 'ask Commit 101 in billing-api [ACME-101: ] 10,10', 'confirm Commit 2 files in billing-api?', 'busy', 'start 2', 'read'];

    it('stops, in running, with the notice of the hooks and no commit, when the hooks went missing while the confirmation was open', async () => {
      const { ports, done } = imitated({ readings: [status(), status(HOOKS_MISSING), status(HOOKS_MISSING)] });
      expect(await commit(ports, TARGET)).toMatchObject({
        kind: 'hooksMissing',
        notice: { text: 'Commit hooks are missing in billing-api (101). Install them first.', install: { command: 'pnpm install --frozen-lockfile', worktree: TARGET.worktree } },
      });
      expect(done).toEqual([...AFTER, 'finish', 'release']);
    });

    it('gives the notice of the hooks with no install for a repo that has no command', async () => {
      const { ports } = imitated({ readings: [status(), status(HOOKS_MISSING)], installCommands: {} });
      expect(await commit(ports, TARGET)).toMatchObject({ kind: 'hooksMissing', notice: { install: undefined } });
    });

    const STAGED = [file('src/late-fee.ts', 'A '), file('src/late-fee.test.ts', 'A ')];
    it.each([
      ['a file more', STAGED, [...STAGED, file('src/invoice.ts', 'M ')]],
      ['a file less', STAGED, [file('src/late-fee.ts', 'A ')]],
      ['another file', STAGED, [file('src/late-fee.ts', 'A '), file('src/invoice.ts', 'A ')]],
      ['the letter of the stage of a file changed', STAGED, [file('src/late-fee.ts', 'M '), file('src/late-fee.test.ts', 'A ')]],
      ['the old name of a renamed file changed', [file('src/late-fee.ts', 'R ', 'src/fee.ts')], [file('src/late-fee.ts', 'R ', 'src/old-fee.ts')]],
    ])('stops, in running, with the notice of the stage that changed and no commit, when the list has %s', async (_name, before, after) => {
      const { ports, done } = imitated({ readings: [status({ localChanges: before }), status({ localChanges: after }), status({ localChanges: after })] });
      expect(await commit(ports, TARGET)).toEqual({ kind: 'stagedChanged', text: 'The staged files in billing-api (101) changed. Nothing was committed.' });
      expect(done.slice(0, -2).at(-1)).toBe('read');
      expect(done.filter((line) => line.startsWith('commit '))).toEqual([]);
      expect(done.slice(-2)).toEqual(['finish', 'release']);
    });

    it.each([
      ['the files in another order', [file('src/late-fee.test.ts', 'A '), file('src/late-fee.ts', 'A ')]],
      ['a file changed again after it was staged, with the same letter', [file('src/late-fee.ts', 'AM'), file('src/late-fee.test.ts', 'A ')]],
      ['a new file out of the stage', [file('src/late-fee.ts', 'A '), file('src/late-fee.test.ts', 'A '), file('notes.txt', '??')]],
      ['a file out of the stage changed', [file('src/late-fee.ts', 'A '), file('src/late-fee.test.ts', 'A '), file('src/invoice.ts', ' M')]],
    ])('commits when the list of the staged files is the same, with %s', async (_name, localChanges) => {
      const { ports, done } = imitated({ readings: [status(), status({ localChanges }), status({ localChanges: [] })] });
      expect(await commit(ports, TARGET)).toEqual({ kind: 'done' });
      expect(done).toContain(`commit ${TARGET.worktree} ${MESSAGE}`);
    });

    it.each([
      ['nothing staged any more', status({ localChanges: [file('src/a.ts', ' M')] })],
      ['a merge in progress', status({ merging: true })],
      ['a detached HEAD', status({ branch: { kind: 'detachedHead' } })],
      ['a reading that failed', { kind: 'failed', detail: 'fatal: not a git repository' } as const],
      ['no reading', undefined],
    ])('stops, in running, with no notice and no commit, when the reading has %s', async (_name, reading) => {
      const { ports, done } = imitated({ readings: [status(), reading, reading] });
      expect(await commit(ports, TARGET)).toEqual({ kind: 'skipped' });
      expect(done).toEqual([...AFTER, 'finish', 'release']);
    });

    it('gives the notice of the hooks before the one of the stage that changed when both are so', async () => {
      const { ports } = imitated({ readings: [status(), status({ ...HOOKS_MISSING, localChanges: [file('src/other.ts', 'A ')] })] });
      expect(await commit(ports, TARGET)).toMatchObject({ kind: 'hooksMissing' });
    });
  });

  it('stops after the box, with no confirmation and no commit, for Esc', async () => {
    const { ports, done } = imitated({ typed: [undefined] });
    expect(await commit(ports, TARGET)).toEqual({ kind: 'skipped' });
    expect(done.filter((line) => line.startsWith('confirm') || line.startsWith('commit') || line.startsWith('start'))).toEqual([]);
    expect(done.at(-1)).toBe('release');
  });

  it('stops after the confirmation, with no commit and nothing in running, when it is cancelled', async () => {
    const { ports, done } = imitated({ confirm: false });
    expect(await commit(ports, TARGET)).toEqual({ kind: 'skipped' });
    expect(done).toEqual(['claim', 'busy', 'read', 'messages main', 'ask Commit 101 in billing-api [ACME-101: ] 10,10', 'confirm Commit 2 files in billing-api?', 'release']);
  });

  it.each([
    ['became busy while the confirmation was open', { busy: [false, true] }],
    ['could not be put in running', { start: false }],
  ])('commits nothing when the worktree %s', async (_name, options) => {
    const { ports, done } = imitated(options);
    expect(await commit(ports, TARGET)).toEqual({ kind: 'skipped' });
    expect(done.some((line) => line.startsWith('commit '))).toBe(false);
    expect(done).not.toContain('finish');
    expect(done.at(-1)).toBe('release');
  });

  it('gives the error notice of a refusal after reading the worktree again, and takes it out of running', async () => {
    const { ports, done } = imitated({ commit: { kind: 'failed', output: 'husky - pre-commit script failed (code 1)' } });
    expect(await commit(ports, TARGET)).toMatchObject({ kind: 'refused', warning: { text: 'Commit failed in billing-api (101). husky - pre-commit script failed (code 1)', button: 'Show output' } });
    expect(done.slice(-4)).toEqual([`commit ${TARGET.worktree} ${MESSAGE}`, 'read', 'finish', 'release']);
  });

  it('takes the worktree out of running and lets go of the click when git throws', async () => {
    const { ports, done } = imitated();
    const thrown = { ...ports, git: { ...ports.git, commit: () => Promise.reject(new Error('spawn failed')) } };
    await expect(commit(thrown, TARGET)).rejects.toThrow('spawn failed');
    expect(done.slice(-2)).toEqual(['finish', 'release']);
  });
});
