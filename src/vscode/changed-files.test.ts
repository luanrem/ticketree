import { mkdtemp, readFile, rename, rm, unlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import * as vscode from 'vscode';
import manifest from '../../package.json';
import { findRow, readView, treeRow, type RowSnapshot } from '../../sim/host/snapshot.ts';
import { createTurnedOn } from '../../sim/turned-on.ts';
import { host } from '../../sim/vscode/host.ts';
import { buildSandbox, type Sandbox } from '../../scripts/sandbox.ts';
import { OPEN_DIFF } from '../core/file-diff.ts';
import type { GitPort } from '../core/ports.ts';
import { createNodeDisk } from '../node/disk.ts';
import { createNodeGit } from '../node/git.ts';
import { fetchedAt } from '../../sim/ports/fetched-at.ts';
import { createExampleGh } from '../../sim/ports/example-gh.ts';
import { createManualClock } from '../../sim/ports/manual-clock.ts';
import { createMemoryInstall } from '../../sim/ports/memory-install.ts';
import { createMemoryClaudeCli } from '../../sim/ports/memory-claude-cli.ts';

const VIEW = 'ticketree.stories';

let folder: string;
let sandbox: Sandbox;
// The machine's git configuration never counts (CODING_STANDARDS.md 15).
const git = createNodeGit({ env: { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1', GIT_TERMINAL_PROMPT: '0' } });
const turnedOn = createTurnedOn();

// One sandbox for both groups: building it is the slow part. A test that changes a worktree puts it back before it ends.
beforeAll(async () => {
  folder = await mkdtemp(join(tmpdir(), 'ticketree-changed-files-'));
  sandbox = await buildSandbox(join(folder, 'sandbox'));
});

afterAll(async () => {
  await turnedOn.turnOff();
  await rm(folder, { recursive: true, force: true });
});

// The window of each test is off, with its work ended, before the next test cleans the imitation and opens its own.
afterEach(async () => {
  await turnedOn.turnOff();
});

beforeEach(() => {
  host.reset();
  host.loadConfigurationDefaults(manifest);
});

describe('the changed files under a Sub-task, read from the sandbox', () => {
  async function subtask(label: string): Promise<RowSnapshot | undefined> {
    host.setWorkspaceFolders([sandbox.workspace]);
    const api = turnedOn.start(host.createContext(), { disk: createNodeDisk(), git: fetchedAt(git), gh: createExampleGh(), install: createMemoryInstall(), claudeCli: createMemoryClaudeCli(), clock: createManualClock() });
    await api.statusesRead();
    return findRow((await readView(VIEW, manifest)).rows, label);
  }

  it('gives ACME-101 two changed file rows after the branch, the pull request and the plan, src/late-fee.test.ts and src/late-fee.ts, in that order', async () => {
    const row = await subtask('101 billing-api');
    expect(row?.children.map((child) => [child.contextValue, child.label])).toEqual([
      ['branch', 'ACME-101-late-fee'],
      ['pr', 'PR #220'],
      ['plan', 'Plan'],
      ['changedFile', 'src/late-fee.test.ts'],
      ['changedFile', 'src/late-fee.ts'],
    ]);
  });

  it('gives each changed file row of ACME-101 an empty description, no tooltip, no arrow, the icon of a file and the address of the file in the worktree', async () => {
    const worktree = sandbox.worktree('ACME-100', 'ACME-101', 'billing-api');
    const files = (await subtask('101 billing-api'))?.children.filter((child) => child.contextValue === 'changedFile') ?? [];
    expect(files.map((child) => ({ description: child.description, tooltip: child.tooltip, collapsible: child.collapsible, icon: child.icon, resource: child.resource }))).toEqual(
      ['src/late-fee.test.ts', 'src/late-fee.ts'].map((path) => ({ description: '', tooltip: '', collapsible: 'none', icon: 'file', resource: `file://${worktree}/${path}` })),
    );
  });

  it('gives ACME-101 the same number of changed file rows as the number after ●', async () => {
    const row = await subtask('101 billing-api');
    expect([row?.description, row?.children.filter((child) => child.contextValue === 'changedFile').length]).toEqual(['↓3 ●2', 2]);
  });

  it('gives ACME-202, which has no local change, no changed file row', async () => {
    const row = await subtask('202 shared-types');
    expect(row?.children.map((child) => child.contextValue)).toEqual(['branch', 'pr.none', 'plan']);
  });

  it('gives a third file of ACME-101 that was changed and not staged a third row, like the other two', async () => {
    const readme = join(sandbox.worktree('ACME-100', 'ACME-101', 'billing-api'), 'README.md');
    await writeFile(readme, '# edited\n');
    try {
      const row = await subtask('101 billing-api');
      expect(row?.children.filter((child) => child.contextValue === 'changedFile').map((child) => child.label)).toEqual(['README.md', 'src/late-fee.test.ts', 'src/late-fee.ts']);
    } finally {
      await sandbox.git(sandbox.worktree('ACME-100', 'ACME-101', 'billing-api'), 'checkout', '--quiet', '--', 'README.md');
    }
  });
});

describe('the files in conflict under a Sub-task with a merge in progress, with the sandbox', () => {
  const acme201 = (): string => sandbox.worktree('ACME-200', 'ACME-201', 'web-app');

  async function subtask201(): Promise<RowSnapshot> {
    host.setWorkspaceFolders([sandbox.workspace]);
    await turnedOn.start(host.createContext(), { disk: createNodeDisk(), git: fetchedAt(git), gh: createExampleGh(), install: createMemoryInstall(), claudeCli: createMemoryClaudeCli(), clock: createManualClock() }).statusesRead();
    const row = findRow((await readView(VIEW, manifest)).rows, '201 web-app');
    if (!row) throw new Error('no row 201 web-app');
    return row;
  }

  /** Merges origin/main into ACME-201 as someone does it in the terminal, which stops in conflict in two files, runs the test, and aborts the merge, leaving the sandbox as it was. */
  async function duringMerge(test: () => Promise<void>): Promise<void> {
    // git exits 1 when the merge stops in conflict, which the git of the sandbox takes as a failure.
    await sandbox.git(acme201(), 'merge', '--no-edit', 'origin/main').catch(() => undefined);
    try {
      await test();
    } finally {
      await sandbox.git(acme201(), 'merge', '--abort');
    }
  }

  it('gives 201 web-app only its two files in conflict, and not the file main brought, after its branch and its pull request', async () => {
    await duringMerge(async () => {
      const row = await subtask201();
      expect(row.description).toBe('merging · conflict in 2 files ↑2');
      expect(row.children.map((child) => [child.contextValue, child.label])).toEqual([
        ['branch', 'ACME-201-invoice-filters'],
        ['pr', expect.stringMatching(/^PR #/) as string],
        ['plan', 'Plan'],
        ['changedFile.conflicted', 'src/invoices/filters.tsx'],
        ['changedFile.conflicted', 'src/invoices/list.tsx'],
      ]);
    });
  });

  it('gives a file in conflict no button, the icon and the address of the file, and a click that opens it in the active column as a preview', async () => {
    await duringMerge(async () => {
      const files = (await subtask201()).children.filter((child) => child.contextValue === 'changedFile.conflicted');
      expect(files.map((child) => [child.actions, child.icon, child.resource])).toEqual(
        ['src/invoices/filters.tsx', 'src/invoices/list.tsx'].map((path) => [[], 'file', `file://${acme201()}/${path}`]),
      );
      const [first] = files;
      await vscode.commands.executeCommand(first?.command ?? '', ...(first?.commandArguments ?? []));
      expect(host.executedCommands.filter((asked) => asked.command === 'vscode.open').map(({ args }) => [(args[0] as vscode.Uri).toString(), args[1]])).toEqual([
        [vscode.Uri.file(`${acme201()}/src/invoices/filters.tsx`).toString(), { viewColumn: vscode.ViewColumn.Active, preview: true }],
      ]);
      expect(host.executedCommands.filter((asked) => asked.command === 'vscode.diff')).toEqual([]);
    });
  });

  it('gives 201 web-app no button Pull during the merge, and gives it Abort update and keeps Sync this repo', async () => {
    await duringMerge(async () => {
      expect((await subtask201()).actions.map((action) => action.title)).toEqual(['Abort update', 'Sync this repo']);
    });
  });
});

describe('Open diff, the button and the click of a changed file row, with the sandbox', () => {
  const acme101 = (): string => sandbox.worktree('ACME-100', 'ACME-101', 'billing-api');

  async function started(withGit: GitPort = git): Promise<void> {
    host.setWorkspaceFolders([sandbox.workspace]);
    await turnedOn.start(host.createContext(), { disk: createNodeDisk(), git: fetchedAt(withGit), gh: createExampleGh(), install: createMemoryInstall(), claudeCli: createMemoryClaudeCli(), clock: createManualClock() }).statusesRead();
  }

  async function snapshot(label: string): Promise<RowSnapshot> {
    const row = findRow((await readView(VIEW, manifest)).rows, label);
    if (!row) throw new Error(`no row ${label}`);
    return row;
  }

  /** Acts as the user clicking the row: the command it has, with the arguments it has. */
  async function click(label: string): Promise<void> {
    const row = await snapshot(label);
    if (!row.command) throw new Error(`the row ${label} has no command`);
    await vscode.commands.executeCommand(row.command, ...row.commandArguments);
  }

  /** Acts as the user pressing the button of the row: the command of the button, with the row as the only argument. */
  async function press(label: string): Promise<void> {
    await vscode.commands.executeCommand(OPEN_DIFF.command, await treeRow(VIEW, label));
  }

  function diffsAsked(): { left: vscode.Uri; right: vscode.Uri; title: unknown; options: unknown }[] {
    return host.executedCommands.filter((asked) => asked.command === 'vscode.diff').map(({ args }) => ({ left: args[0] as vscode.Uri, right: args[1] as vscode.Uri, title: args[2], options: args[3] }));
  }

  function countingGit(): { git: GitPort; asked: string[] } {
    const asked: string[] = [];
    return { asked, git: { ...git, readCommittedFile: (worktree, path) => (asked.push(path), git.readCommittedFile(worktree, path)) } };
  }

  const readLeft = async (uri: vscode.Uri): Promise<Uint8Array> => vscode.workspace.fs.readFile(uri);

  it('gives each changed file row of ACME-101 one button, with the icon diff and the tooltip Open diff', async () => {
    await started();
    const rows = (await snapshot('101 billing-api')).children.filter((child) => child.contextValue === 'changedFile');
    expect(rows.map((row) => [row.label, row.actions])).toEqual(
      ['src/late-fee.test.ts', 'src/late-fee.ts'].map((label) => [label, [{ command: 'ticketree.openDiff', title: 'Open diff', icon: 'diff' }]]),
    );
  });

  it('gives no other row of the Stories view that button', async () => {
    await started();
    const others = (await snapshot('101 billing-api')).children.filter((child) => child.contextValue !== 'changedFile');
    expect(others.flatMap((row) => row.actions.filter((action) => action.command === 'ticketree.openDiff'))).toEqual([]);
    expect((await snapshot('101 billing-api')).actions.filter((action) => action.command === 'ticketree.openDiff')).toEqual([]);
  });

  it('makes the click on a changed file row run the same command as its button, with the row', async () => {
    await started();
    for (const label of ['src/late-fee.test.ts', 'src/late-fee.ts']) {
      const row = await snapshot(label);
      expect([row.command, row.commandArguments, row.actions.map((action) => action.command)]).toEqual([OPEN_DIFF.command, [await treeRow(VIEW, label)], [OPEN_DIFF.command]]);
    }
  });

  it('registers the command of the diff next to the commands of the buttons of the copies, of the title of the Stories view and of the First run, and no other', async () => {
    await started();
    expect((await vscode.commands.getCommands()).filter((command) => command.startsWith('ticketree.')).sort()).toEqual([
      'ticketree.abortUpdate',
      'ticketree.addExistingSubtask',
      'ticketree.addExtraRepo',
      'ticketree.addStory',
      'ticketree.chooseReferenceRepos',
      'ticketree.commit',
      'ticketree.compareCopy',
      'ticketree.compareWithReference',
      'ticketree.copyCommitCommand',
      'ticketree.createPr',
      'ticketree.diagnose',
      'ticketree.finishUpdate',
      'ticketree.install',
      'ticketree.openCopy',
      'ticketree.openDiff',
      'ticketree.openInJira',
      'ticketree.openInReference',
      'ticketree.openLink',
      'ticketree.pull',
      'ticketree.push',
      'ticketree.runSetupAgain',
      'ticketree.setDocLink',
      'ticketree.setTitle',
      'ticketree.startSubtask',
      'ticketree.storyMore',
      'ticketree.syncAll',
      'ticketree.syncStory',
      'ticketree.syncSubtask',
      'ticketree.undoUpdate',
      'ticketree.unshallow',
      'ticketree.update',
      'ticketree.updateStory',
    ]);
  });

  it('asks VS Code for a diff editor of src/late-fee.ts with the last commit on the left and the file of the worktree on the right', async () => {
    await started();
    await click('src/late-fee.ts');
    const [asked, ...more] = diffsAsked();
    expect(more).toEqual([]);
    expect([asked?.left.scheme, asked?.left.path, asked?.right.toString()]).toEqual(['ticketree-commit', '/src/late-fee.ts', `file://${acme101()}/src/late-fee.ts`]);
    expect(Buffer.from(await readLeft(asked?.left as vscode.Uri)).toString('utf8')).toBe('export function lateFee(): number {\n  return 0;\n}\n');
  });

  it('gives the diff of src/late-fee.ts the title late-fee.ts · 101 (last commit ↔ disk) and asks for a preview', async () => {
    await started();
    await click('src/late-fee.ts');
    expect(diffsAsked().map(({ title, options }) => [title, options])).toEqual([['late-fee.ts · 101 (last commit ↔ disk)', { preview: true }]]);
  });

  it('does the same when the button is pressed as when the row is clicked', async () => {
    await started();
    await click('src/late-fee.ts');
    await press('src/late-fee.ts');
    const [byClick, byButton] = diffsAsked();
    expect(byButton).toEqual(byClick);
  });

  it('asks for a diff of src/late-fee.test.ts, which is new and staged, with an empty left side, and does not ask git for the last commit', async () => {
    const counting = countingGit();
    await started(counting.git);
    await click('src/late-fee.test.ts');
    const [asked] = diffsAsked();
    expect([asked?.left.scheme, asked?.left.path, asked?.right.toString(), asked?.title]).toEqual([
      'ticketree-commit',
      '/src/late-fee.test.ts',
      `file://${acme101()}/src/late-fee.test.ts`,
      'late-fee.test.ts · 101 (last commit ↔ disk)',
    ]);
    expect(await readLeft(asked?.left as vscode.Uri)).toEqual(new Uint8Array());
    expect(counting.asked).toEqual([]);
  });

  it('asks for a diff with an empty left side for a new file that git does not follow, without asking git for the last commit', async () => {
    const created = join(acme101(), 'src/untracked.ts');
    await writeFile(created, 'export const untracked = true;\n');
    try {
      const counting = countingGit();
      await started(counting.git);
      await click('src/untracked.ts');
      const [asked] = diffsAsked();
      expect(await readLeft(asked?.left as vscode.Uri)).toEqual(new Uint8Array());
      expect(counting.asked).toEqual([]);
    } finally {
      await unlink(created);
    }
  });

  it('gives the left side the bytes of the last commit of a binary file, the same as the commit has them, and not those of the disk', async () => {
    const tree = sandbox.worktree('ACME-200', 'ACME-202', 'shared-types');
    const committed = Uint8Array.from({ length: 600 }, (_, index) => (index * 7) % 256);
    await writeFile(join(tree, 'logo.bin'), committed);
    await sandbox.git(tree, 'add', 'logo.bin');
    await sandbox.git(tree, 'commit', '--quiet', '-m', 'Add the logo');
    try {
      await writeFile(join(tree, 'logo.bin'), Uint8Array.of(9, 9, 9));
      await started();
      await click('logo.bin');
      const [asked] = diffsAsked();
      expect(Buffer.from(await readLeft(asked?.left as vscode.Uri)).equals(Buffer.from(committed))).toBe(true);
      expect([...(await readFile(join(tree, 'logo.bin')))]).toEqual([9, 9, 9]);
    } finally {
      await sandbox.git(tree, 'reset', '--quiet', '--hard', 'HEAD~1');
    }
  });

  it('registers the file system of the left side as read-only', async () => {
    await started();
    expect(host.fileSystemProvider('ticketree-commit')?.options).toEqual({ isReadonly: true });
  });

  it('says the size of the left side to VS Code, as the bytes it will give', async () => {
    await started();
    await click('src/late-fee.ts');
    const left = diffsAsked()[0]?.left as vscode.Uri;
    const provider = host.fileSystemProvider('ticketree-commit')?.provider;
    expect(await provider?.stat(left)).toEqual({ type: vscode.FileType.File, ctime: 0, mtime: 0, size: (await readLeft(left)).length });
  });

  it('refuses every write to the left side, which is read-only', async () => {
    await started();
    const provider = host.fileSystemProvider('ticketree-commit')?.provider;
    const left = vscode.Uri.from({ scheme: 'ticketree-commit', path: '/src/late-fee.ts', query: acme101() });
    expect(() => provider?.writeFile(left, new Uint8Array(), { create: true, overwrite: true })).toThrowError(expect.objectContaining({ code: 'NoPermissions' }));
    expect(() => provider?.delete(left, { recursive: false })).toThrowError(expect.objectContaining({ code: 'NoPermissions' }));
    expect(() => provider?.rename(left, left, { overwrite: true })).toThrowError(expect.objectContaining({ code: 'NoPermissions' }));
    expect(() => provider?.createDirectory(left)).toThrowError(expect.objectContaining({ code: 'NoPermissions' }));
  });

  it('reads the left side by its address alone, as the last commit has the file at the time of the read', async () => {
    await started();
    const left = vscode.Uri.from({ scheme: 'ticketree-commit', path: '/src/late-fee.ts', query: acme101() });
    expect(Buffer.from(await readLeft(left)).toString('utf8')).toBe('export function lateFee(): number {\n  return 0;\n}\n');
  });

  it('fails the read of an address that is not one the extension makes, and one of a file that the last commit does not have', async () => {
    await started();
    await expect(readLeft(vscode.Uri.from({ scheme: 'ticketree-commit', path: '/' }))).rejects.toMatchObject({ code: 'Unavailable' });
    await expect(readLeft(vscode.Uri.from({ scheme: 'ticketree-commit', path: '/src/late-fee.test.ts', query: acme101() }))).rejects.toMatchObject({
      code: 'Unavailable',
      message: "fatal: path 'src/late-fee.test.ts' exists on disk, but not in 'HEAD'",
    });
  });

  it('asks for no diff when git fails to read the last commit, and says so with the error notice and its Show output button', async () => {
    const failing: GitPort = { ...git, readCommittedFile: () => Promise.resolve({ kind: 'failed', detail: 'fatal: bad object HEAD' }) };
    await started(failing);
    await click('src/late-fee.ts');
    expect(diffsAsked()).toEqual([]);
    expect(host.openMessages.map((message) => [message.severity, message.text, message.buttons])).toEqual([
      ['error', 'Could not open the diff of src/late-fee.ts in billing-api (101).', ['Show output']],
    ]);
  });

  it('writes the folder of the worktree and the first line of the error to the output channel when git fails to read the last commit', async () => {
    const failing: GitPort = { ...git, readCommittedFile: () => Promise.resolve({ kind: 'failed', detail: 'fatal: bad object HEAD' }) };
    await started(failing);
    await click('src/late-fee.ts');
    expect(host.outputLines('Ticketree')).toContain(`${acme101()}: fatal: bad object HEAD`);
  });

  it('opens the output channel when the user picks Show output on the notice of a diff that could not be opened', async () => {
    const failing: GitPort = { ...git, readCommittedFile: () => Promise.resolve({ kind: 'failed', detail: 'fatal: bad object HEAD' }) };
    await started(failing);
    await click('src/late-fee.ts');
    const [message] = host.openMessages;
    if (!message) throw new Error('no notice');
    expect(host.outputShown('Ticketree')).toBe(false);
    host.answer(message, 'Show output');
    await Promise.resolve();
    expect(host.outputShown('Ticketree')).toBe(true);
  });

  describe('a file that was deleted', () => {
    async function deleted(stage: boolean, then: () => Promise<void>): Promise<void> {
      const worktree = acme101();
      if (stage) await sandbox.git(worktree, 'rm', '--quiet', '--', 'package.json');
      else await unlink(join(worktree, 'package.json'));
      try {
        await then();
      } finally {
        await sandbox.git(worktree, 'reset', '--quiet', '--', 'package.json');
        await sandbox.git(worktree, 'checkout', '--quiet', '--', 'package.json');
      }
    }
    const committedPackage = (): Promise<string> => sandbox.git(acme101(), 'show', 'HEAD:package.json');

    it.each([
      ['not staged', false],
      ['staged', true],
    ])('keeps its row, with the path it had and a click that opens the diff, when it was deleted and %s', async (_how, stage) => {
      await deleted(stage, async () => {
        await started();
        const row = await snapshot('package.json');
        expect([row.contextValue, row.command, row.resource]).toEqual(['changedFile', OPEN_DIFF.command, `file://${acme101()}/package.json`]);
      });
    });

    it.each([
      ['not staged', false],
      ['staged', true],
    ])('asks for a diff with the last commit on the left and an empty right side, titled with the name, when it was deleted and %s', async (_how, stage) => {
      await deleted(stage, async () => {
        const counting = countingGit();
        await started(counting.git);
        await click('package.json');
        const [asked, ...more] = diffsAsked();
        expect(more).toEqual([]);
        expect([asked?.left.scheme, asked?.left.path, asked?.right.scheme, asked?.right.path, asked?.title, asked?.options]).toEqual([
          'ticketree-commit',
          '/package.json',
          'ticketree-commit',
          '/package.json',
          'package.json · 101 (last commit ↔ disk)',
          { preview: true },
        ]);
        expect(Buffer.from(await readLeft(asked?.left as vscode.Uri)).toString('utf8').trim()).toBe(await committedPackage());
        expect(await readLeft(asked?.right as vscode.Uri)).toEqual(new Uint8Array());
        expect(counting.asked).toEqual(['package.json', 'package.json']);
      });
    });

    it('does the same when the button is pressed as when the row is clicked', async () => {
      await deleted(false, async () => {
        await started();
        await click('package.json');
        await press('package.json');
        const [byClick, byButton] = diffsAsked();
        expect(byButton).toEqual(byClick);
      });
    });

    it('gives the empty side the same address for two deleted files only by their paths, so that each tab knows its language', async () => {
      const worktree = acme101();
      await unlink(join(worktree, 'package.json'));
      await unlink(join(worktree, 'README.md'));
      try {
        await started();
        await click('package.json');
        await click('README.md');
        expect(diffsAsked().map((asked) => asked.right.path)).toEqual(['/package.json', '/README.md']);
      } finally {
        await sandbox.git(worktree, 'checkout', '--quiet', '--', 'package.json', 'README.md');
      }
    });
  });

  describe('a file that was renamed', () => {
    it('keeps one row, with the new name, when git mv renamed it and staged it', async () => {
      const worktree = acme101();
      await sandbox.git(worktree, 'mv', 'package.json', 'package.renamed.json');
      try {
        await started();
        const labels = (await snapshot('101 billing-api')).children.filter((child) => child.contextValue === 'changedFile').map((child) => child.label);
        expect(labels).toEqual(['package.renamed.json', 'src/late-fee.test.ts', 'src/late-fee.ts']);
      } finally {
        await sandbox.git(worktree, 'mv', 'package.renamed.json', 'package.json');
      }
    });

    it('asks for a diff with the last commit by the old path on the left and the new file on the right, with the new name in the title', async () => {
      const worktree = acme101();
      await sandbox.git(worktree, 'mv', 'package.json', 'package.renamed.json');
      try {
        await started();
        await click('package.renamed.json');
        const [asked, ...more] = diffsAsked();
        expect(more).toEqual([]);
        expect([asked?.left.scheme, asked?.left.path, asked?.right.toString(), asked?.title, asked?.options]).toEqual([
          'ticketree-commit',
          '/package.json',
          `file://${worktree}/package.renamed.json`,
          'package.renamed.json · 101 (last commit ↔ disk)',
          { preview: true },
        ]);
        expect(Buffer.from(await readLeft(asked?.left as vscode.Uri)).toString('utf8').trim()).toBe(await sandbox.git(worktree, 'show', 'HEAD:package.json'));
      } finally {
        await sandbox.git(worktree, 'mv', 'package.renamed.json', 'package.json');
      }
    });

    it('asks for two diffs, one for the deleted file and one for the new, when the file was renamed without staging', async () => {
      const worktree = acme101();
      await rename(join(worktree, 'package.json'), join(worktree, 'package.renamed.json'));
      try {
        await started();
        await click('package.json');
        await click('package.renamed.json');
        expect(diffsAsked().map((asked) => [asked.left.path, asked.right.scheme === 'file' ? asked.right.path : 'empty', asked.title])).toEqual([
          ['/package.json', 'empty', 'package.json · 101 (last commit ↔ disk)'],
        ].concat([['/package.renamed.json', `${worktree}/package.renamed.json`, 'package.renamed.json · 101 (last commit ↔ disk)']]));
      } finally {
        await rename(join(worktree, 'package.renamed.json'), join(worktree, 'package.json'));
      }
    });
  });
});
