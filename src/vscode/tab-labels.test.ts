import * as vscode from 'vscode';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import manifest from '../../package.json';
import { buildSandbox, type Sandbox } from '../../scripts/sandbox.ts';
import { readView } from '../../sim/host/snapshot.ts';
import { createExampleDisk } from '../../sim/ports/example-disk.ts';
import { createExampleGit } from '../../sim/ports/example-git.ts';
import { createMemoryDisk } from '../../sim/ports/memory-disk.ts';
import { createMemoryGit } from '../../sim/ports/memory-git.ts';
import { fetchedAt } from '../../sim/ports/fetched-at.ts';
import { createExampleGh } from '../../sim/ports/example-gh.ts';
import { createManualClock } from '../../sim/ports/manual-clock.ts';
import { createTurnedOn } from '../../sim/turned-on.ts';
import { host } from '../../sim/vscode/host.ts';
import { createNodeDisk } from '../node/disk.ts';
import { createNodeGit } from '../node/git.ts';
import type { DiskPort, GitPort } from '../core/ports.ts';
import { start } from './start.ts';
import { createMemoryInstall } from '../../sim/ports/memory-install.ts';
import { createMemoryClaudeCli } from '../../sim/ports/memory-claude-cli.ts';

const PATTERNS = 'workbench.editor.customLabels.patterns';
const LABELS = 'workbench.editor.customLabels';
const REGISTRY = '/workspace/z-tickets/.ticketree/vscode-settings.json';

/** The three patterns the extension writes for the example workspace, relative to the name of the folder of the workspace. */
const P101 = 'workspace/z-tickets/ACME-100/ACME-101/billing-api/**';
const P201 = 'workspace/z-tickets/ACME-200/ACME-201/web-app/**';
const P202 = 'workspace/z-tickets/ACME-200/ACME-202/shared-types/**';
const V101 = '${filename}.${extname} · 101';
const V201 = '${filename}.${extname} · 201';
const V202 = '${filename}.${extname} · 202';
const THREE = { [P101]: V101, [P201]: V201, [P202]: V202 };

/** What the workspace level holds for the label patterns: the only level the extension reads and writes. */
const workspaceLabels = (): unknown => vscode.workspace.getConfiguration(LABELS).inspect('patterns')?.workspaceValue;

/** The folders of the sandbox are the example workspace, with the machine's git configuration left out. */
const sandboxGit = (): GitPort => createNodeGit({ env: { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' } });

/** Starts the extension and waits for its first reading of the Stories folder and of the Reference, which is when the entries are written. */
async function open(disk: DiskPort = createExampleDisk('/workspace'), git: GitPort = createExampleGit('/workspace'), folders = ['/workspace'], turnOn = start): Promise<void> {
  host.setWorkspaceFolders(folders);
  const api = turnOn(host.createContext(), { disk, git: fetchedAt(git), gh: createExampleGh(), install: createMemoryInstall(), claudeCli: createMemoryClaudeCli(), clock: createManualClock() });
  await api.storyKeys();
  await readView('ticketree.reference', manifest);
}

/** Acts as the return of the focus of the window, which reads the Stories folder again, and waits for that reading. Needs fake timers. */
async function readAgain(): Promise<void> {
  host.setWindowFocused(false);
  host.setWindowFocused(true);
  await vi.advanceTimersByTimeAsync(10_000);
}

/** A git that stops confirming the folders in `gone`, as when the worktree was removed. */
function gitWithout(gone: Set<string>): GitPort {
  const example = createExampleGit('/workspace');
  return {
    isWorktreeRoot: (path) => (gone.has(path) ? Promise.resolve({ root: false }) : example.isWorktreeRoot(path)),
    currentBranch: (path) => example.currentBranch(path),
    readReference: (path) => example.readReference(path),
    readWorktreeStatus: (path) => example.readWorktreeStatus(path),
    worktreeGitFolders: (path) => example.worktreeGitFolders(path),
    readCommittedFile: (worktree, path) => example.readCommittedFile(worktree, path),
    fetch: (folder) => example.fetch(folder),
    advanceReference: (folder, defaultBranch) => example.advanceReference(folder, defaultBranch),
    pull: (folder) => example.pull(folder),
    push: (folder, branch) => example.push(folder, branch),
    abortMerge: (folder) => example.abortMerge(folder),
    finishMerge: (folder) => example.finishMerge(folder),
    commit: (folder, message) => example.commit(folder, message),
    readBranchMessages: (folder, defaultBranch) => example.readBranchMessages(folder, defaultBranch),
    undoMerge: (folder, point) => example.undoMerge(folder, point),
    mergeDefault: (folder, defaultBranch) => example.mergeDefault(folder, defaultBranch),
    unshallow: (folder) => example.unshallow(folder),
    previewConflicts: (folder, pair) => example.previewConflicts(folder, pair),
    readLastFetch: (folder) => example.readLastFetch(folder),
    listLocalBranches: (clone) => example.listLocalBranches(clone),
    addWorktreeOnNewBranch: (clone, folder, branch, defaultBranch) => example.addWorktreeOnNewBranch(clone, folder, branch, defaultBranch),
    removeWorktree: (clone, folder) => example.removeWorktree(clone, folder),
    deleteBranch: (clone, branch) => example.deleteBranch(clone, branch),
    removeFetchLine: (clone, branch) => example.removeFetchLine(clone, branch),
    listRemoteBranches: (clone) => example.listRemoteBranches(clone),
    prepareExistingBranch: (clone, branch) => example.prepareExistingBranch(clone, branch),
    addWorktreeOnExistingBranch: (clone, folder, branch) => example.addWorktreeOnExistingBranch(clone, folder, branch),
  };
}

/** How many times the setting of the labels was written since the call. */
function countConfigurationChanges(): { readonly count: number } {
  const counter = { count: 0 };
  vscode.workspace.onDidChangeConfiguration((event) => {
    if (event.affectsConfiguration(PATTERNS)) counter.count++;
  });
  return counter;
}

function countWrites(disk: DiskPort): { disk: DiskPort; paths: string[] } {
  const paths: string[] = [];
  return {
    disk: {
      ...disk,
      writeText(path, text) {
        paths.push(path);
        return disk.writeText(path, text);
      },
    },
    paths,
  };
}

describe('the tab labels, with the example workspace', () => {
  beforeEach(() => {
    host.reset();
    host.loadConfigurationDefaults(manifest);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('writes one entry per worktree to the setting of the workspace once the extension has read the Stories folder', async () => {
    await open();
    expect(workspaceLabels()).toEqual(THREE);
  });

  it('gives a file of the worktree of ACME-101 the tab label late-fee.ts · 101, and leaves the notes of the Story and a file outside the worktrees as they are', async () => {
    await open();
    const tab = (path: string): string => host.openTab(new vscode.TabInputText(vscode.Uri.file(path))).label;
    expect(tab('/workspace/z-tickets/ACME-100/ACME-101/billing-api/src/late-fee.ts')).toBe('late-fee.ts · 101');
    expect(tab('/workspace/z-tickets/ACME-200/ACME-201/web-app/src/invoices/filters.tsx')).toBe('filters.tsx · 201');
    expect(tab('/workspace/z-tickets/ACME-100/spec.md')).toBe('spec.md');
    expect(tab('/workspace/billing-api/src/late-fee.ts')).toBe('late-fee.ts');
  });

  it('writes the patterns from the name of the first folder of the workspace, not from the path on the disk', async () => {
    host.setConfiguration({ 'ticketree.storiesFolder': 'work' });
    const disk = createMemoryDisk({ '/disk/my-work/work/ACME-100/ACME-101/billing-api/f.ts': '' });
    await open(disk, createMemoryGit({ '/disk/my-work/work/ACME-100/ACME-101/billing-api': { kind: 'branch', name: 'b' } }), ['/disk/my-work', '/elsewhere/other']);
    expect(workspaceLabels()).toEqual({ 'my-work/work/ACME-100/ACME-101/billing-api/**': V101 });
  });

  it('keeps an entry the user already had, with the same value, next to the ones of the extension', async () => {
    host.setConfiguration({ [PATTERNS]: { 'workspace/notes/**': 'notes · ${filename}' } });
    await open();
    expect(workspaceLabels()).toEqual({ 'workspace/notes/**': 'notes · ${filename}', ...THREE });
  });

  it('lets the entry of the user for exactly the folder of a worktree stand, and neither writes nor registers its own', async () => {
    host.setConfiguration({ [PATTERNS]: { [P101]: 'mine · ${filename}' } });
    const disk = createExampleDisk('/workspace');
    await open(disk);
    expect(workspaceLabels()).toEqual({ [P101]: 'mine · ${filename}', [P201]: V201, [P202]: V202 });
    expect(JSON.parse((await disk.readText(REGISTRY)) ?? '')).toEqual({ version: 1, customLabels: { [P201]: V201, [P202]: V202 }, readonlyInclude: {} });
  });

  it('writes only at the level of the workspace: an entry of the user settings is not copied to the workspace', async () => {
    host.setConfiguration({ [PATTERNS]: { 'workspace/mine/**': 'user · ${filename}' } }, 'user');
    await open();
    expect(workspaceLabels()).toEqual(THREE);
    expect(vscode.workspace.getConfiguration(LABELS).inspect('patterns')).toMatchObject({ globalValue: { 'workspace/mine/**': 'user · ${filename}' } });
  });

  it('writes the entries and leaves workbench.editor.customLabels.enabled as it is when the custom labels are turned off', async () => {
    host.setConfiguration({ [`${LABELS}.enabled`]: false });
    await open();
    expect(workspaceLabels()).toEqual(THREE);
    expect(vscode.workspace.getConfiguration(LABELS).inspect('enabled')).toMatchObject({ workspaceValue: false });
  });

  it('does not set workbench.editor.customLabels.enabled when the workspace did not', async () => {
    await open();
    expect(vscode.workspace.getConfiguration(LABELS).inspect('enabled')?.workspaceValue).toBeUndefined();
  });

  it('saves what it wrote in vscode-settings.json of the state folder', async () => {
    const disk = createExampleDisk('/workspace');
    await open(disk);
    expect(JSON.parse((await disk.readText(REGISTRY)) ?? '')).toEqual({ version: 1, customLabels: THREE, readonlyInclude: {} });
  });

  it('keeps an entry of the extension whose value was changed by hand, even after its worktree is gone', async () => {
    vi.useFakeTimers();
    const gone = new Set<string>();
    await open(createExampleDisk('/workspace'), gitWithout(gone));
    await vscode.workspace.getConfiguration(LABELS).update('patterns', { ...THREE, [P201]: 'mine · ${filename}' }, vscode.ConfigurationTarget.Workspace);

    await readAgain();
    gone.add('/workspace/z-tickets/ACME-200/ACME-201/web-app');
    await readAgain();
    expect(workspaceLabels()).toEqual({ [P101]: V101, [P201]: 'mine · ${filename}', [P202]: V202 });
  });

  it('brings back an entry of the extension that was deleted by hand while its worktree is there, with the value of the extension', async () => {
    vi.useFakeTimers();
    await open();
    const { [P101]: _deleted, ...rest } = THREE;
    await vscode.workspace.getConfiguration(LABELS).update('patterns', rest, vscode.ConfigurationTarget.Workspace);

    await readAgain();
    expect(workspaceLabels()).toEqual(THREE);
  });

  it('does not write the setting nor the registry again when a reading changes nothing', async () => {
    vi.useFakeTimers();
    const counted = countWrites(createExampleDisk('/workspace'));
    await open(counted.disk);
    const changes = countConfigurationChanges();
    counted.paths.length = 0;

    await readAgain();
    await readAgain();
    expect([changes.count, counted.paths]).toEqual([0, []]);
  });

  it('creates nothing and writes no setting in a workspace with no Story', async () => {
    const counted = countWrites(createMemoryDisk({ '/workspace/readme.md': '' }));
    const changes = countConfigurationChanges();
    await open(counted.disk, createMemoryGit({}));
    expect([changes.count, counted.paths, workspaceLabels()]).toEqual([0, [], undefined]);
  });

  it('keeps the entries when the Stories folder cannot be read, instead of taking them for entries of worktrees that are gone', async () => {
    vi.useFakeTimers();
    const example = createExampleDisk('/workspace');
    let broken = false;
    const disk: DiskPort = {
      ...example,
      list: (path) => (broken ? Promise.reject(new Error('EIO: input/output error')) : example.list(path)),
    };
    await open(disk);
    broken = true;
    await readAgain();
    expect(workspaceLabels()).toEqual(THREE);
  });

  describe('when the file of the extension cannot be read', () => {
    it('says it could not read the tab labels, with the Show output button, and leaves the setting and the file as they were', async () => {
      host.setConfiguration({ [PATTERNS]: { 'workspace/notes/**': 'notes' } });
      const disk = createExampleDisk('/workspace', { [REGISTRY]: '{"version":7}' });
      await open(disk);

      expect(workspaceLabels()).toEqual({ 'workspace/notes/**': 'notes' });
      expect(await disk.readText(REGISTRY)).toBe('{"version":7}');
      // The registry is one file for the tab labels and the Reference locks, so one that cannot be read gives both notices, at each reading.
      expect(new Set(host.openMessages.map((message) => [message.severity, message.text, message.buttons.join(), message.modal].join('|')))).toEqual(
        new Set(['error|Could not read the tab labels.|Show output|false', 'error|Could not read the Reference locks.|Show output|false']),
      );
      expect(new Set(host.outputLines('Ticketree'))).toEqual(new Set([`${REGISTRY}: unknown version 7`]));
    });

    it('opens the output channel when the user picks Show output', async () => {
      await open(createExampleDisk('/workspace', { [REGISTRY]: 'not json' }));
      expect(host.outputShown('Ticketree')).toBe(false);
      host.answer(host.openMessages[0]!, 'Show output');
      await Promise.resolve();
      expect(host.outputShown('Ticketree')).toBe(true);
    });

    it('says it again at each reading while the file stays unreadable, one notice of each kind a time', async () => {
      vi.useFakeTimers();
      await open(createExampleDisk('/workspace', { [REGISTRY]: 'not json' }));
      const before = host.messages.length;
      await readAgain();
      // The window getting its focus back reads the Stories folder and the Reference, and each reading says both.
      expect(new Set(host.messages.slice(before).map((message) => message.text))).toEqual(new Set(['Could not read the tab labels.', 'Could not read the Reference locks.']));
    });
  });

  describe('when something cannot be saved', () => {
    it('says it could not save the tab labels, with the Show output button, when the file cannot be written, and leaves the setting alone', async () => {
      const inner = createExampleDisk('/workspace');
      const disk: DiskPort = { ...inner, writeText: (path, text) => (path === REGISTRY ? Promise.reject(new Error('EACCES: permission denied\nmore')) : inner.writeText(path, text)) };
      await open(disk);
      expect(workspaceLabels()).toBeUndefined();
      expect(new Set(host.openMessages.map((message) => [message.severity, message.text, message.buttons.join()].join('|')))).toEqual(new Set(['error|Could not save the tab labels.|Show output']));
      expect(new Set(host.outputLines('Ticketree'))).toEqual(new Set([`${REGISTRY}: EACCES: permission denied`]));
    });

    it('says it could not save the tab labels when the setting cannot be written, and writes the entries again at the next reading', async () => {
      vi.useFakeTimers();
      host.failConfigurationUpdates('settings.json is read-only');
      await open();
      expect(workspaceLabels()).toBeUndefined();
      expect(new Set(host.openMessages.map((message) => message.text))).toEqual(new Set(['Could not save the tab labels.']));
      expect(new Set(host.outputLines('Ticketree'))).toEqual(new Set([`${PATTERNS}: settings.json is read-only`]));

      host.failConfigurationUpdates(undefined);
      await readAgain();
      expect(workspaceLabels()).toEqual(THREE);
    });
  });
});

describe('the tab labels, with the real adapters and the sandbox', () => {
  const turnedOn = createTurnedOn();
  let folder: string;
  let sandbox: Sandbox;

  beforeAll(async () => {
    folder = await mkdtemp(join(tmpdir(), 'ticketree-labels-'));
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

  it('has exactly three entries of the extension after the activation, one for each worktree, and the one of ACME-101 gives src/late-fee.ts the label late-fee.ts · 101', async () => {
    await open(createNodeDisk(), sandboxGit(), [sandbox.workspace], turnedOn.start);
    expect(workspaceLabels()).toEqual(THREE);
    const tab = host.openTab(new vscode.TabInputText(vscode.Uri.file(`${sandbox.worktree('ACME-100', 'ACME-101', 'billing-api')}/src/late-fee.ts`)));
    expect(tab.label).toBe('late-fee.ts · 101');
  });

  it('keeps an entry the user already had, with the same value', async () => {
    host.setConfiguration({ [PATTERNS]: { 'workspace/notes/**': 'notes · ${filename}' } });
    await open(createNodeDisk(), sandboxGit(), [sandbox.workspace], turnedOn.start);
    expect(workspaceLabels()).toEqual({ 'workspace/notes/**': 'notes · ${filename}', ...THREE });
  });

  it('takes the entry of a worktree that was removed out of the setting when the Stories folder is read again, and leaves the others and the ones of the user', async () => {
    // Its own sandbox: the worktree is really removed, and the others of the describe must stay.
    const own = await buildSandbox(join(folder, 'removal'));
    host.setConfiguration({ [PATTERNS]: { 'workspace/notes/**': 'notes' } });
    await open(createNodeDisk(), sandboxGit(), [own.workspace], turnedOn.start);
    expect(Object.keys(workspaceLabels() as object)).toHaveLength(4);

    await own.git(own.reference('web-app'), 'worktree', 'remove', own.worktree('ACME-200', 'ACME-201', 'web-app'));
    host.setWindowFocused(false);
    host.setWindowFocused(true);
    await vi.waitFor(() => expect(workspaceLabels()).toEqual({ 'workspace/notes/**': 'notes', [P101]: V101, [P202]: V202 }), { timeout: 10_000 });
  });
});
