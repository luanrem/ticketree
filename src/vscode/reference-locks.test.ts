import * as vscode from 'vscode';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import manifest from '../../package.json';
import { REFERENCE_REPOS, buildSandbox, type Sandbox } from '../../scripts/sandbox.ts';
import { readView } from '../../sim/host/snapshot.ts';
import { createExampleDisk } from '../../sim/ports/example-disk.ts';
import { createExampleGit } from '../../sim/ports/example-git.ts';
import { EXAMPLE_REFERENCES } from '../../sim/ports/example-references.ts';
import { createMemoryDisk } from '../../sim/ports/memory-disk.ts';
import { fetchedAt } from '../../sim/ports/fetched-at.ts';
import { createExampleGh } from '../../sim/ports/example-gh.ts';
import { createManualClock } from '../../sim/ports/manual-clock.ts';
import { createTurnedOn } from '../../sim/turned-on.ts';
import { host } from '../../sim/vscode/host.ts';
import type { DiskPort, GitPort, ReferenceReading } from '../core/ports.ts';
import { createNodeDisk } from '../node/disk.ts';
import { createNodeGit } from '../node/git.ts';
import { start } from './start.ts';
import { createMemoryInstall } from '../../sim/ports/memory-install.ts';
import { createMemoryClaudeCli } from '../../sim/ports/memory-claude-cli.ts';

const REFERENCE_VIEW = 'ticketree.reference';
const STORIES_VIEW = 'ticketree.stories';
const REGISTRY = '/workspace/z-tickets/.ticketree/vscode-settings.json';
const LABELS = 'workbench.editor.customLabels';
const PATTERNS = `${LABELS}.patterns`;
const READONLY = 'files.readonlyInclude';

const SIX = EXAMPLE_REFERENCES.map(({ name }) => name);
const SIX_LOCKS = Object.fromEntries(SIX.map((name) => [`${name}/**`, true]));
const SIX_LABELS = Object.fromEntries(SIX.map((name) => [`workspace/${name}/**`, `\${filename}.\${extname} · REF/${name}`]));

/** The three patterns the extension writes for the worktrees of the example workspace. */
const WORKTREE_LABELS = {
  'workspace/z-tickets/ACME-100/ACME-101/billing-api/**': '${filename}.${extname} · 101',
  'workspace/z-tickets/ACME-200/ACME-201/web-app/**': '${filename}.${extname} · 201',
  'workspace/z-tickets/ACME-200/ACME-202/shared-types/**': '${filename}.${extname} · 202',
};

/** What the workspace level holds: the only level the extension reads and writes. */
const workspaceLocks = (): unknown => vscode.workspace.getConfiguration('files').inspect('readonlyInclude')?.workspaceValue;
const workspaceLabels = (): unknown => vscode.workspace.getConfiguration(LABELS).inspect('patterns')?.workspaceValue;

/** The folders of the sandbox are the example workspace, with the machine's git configuration left out. */
const sandboxGit = (): GitPort => createNodeGit({ env: { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' } });

/** Starts the extension with the list and waits for its first reading of the Stories folder and of the Reference, which is when the entries are written. */
async function open(list: unknown, disk: DiskPort = createExampleDisk('/workspace'), git: GitPort = createExampleGit('/workspace'), folders = ['/workspace'], turnOn = start): Promise<void> {
  host.setWorkspaceFolders(folders);
  host.setConfiguration({ 'ticketree.referenceRepos': list });
  const api = turnOn(host.createContext(), { disk, git: fetchedAt(git), gh: createExampleGh(), install: createMemoryInstall(), claudeCli: createMemoryClaudeCli(), clock: createManualClock() });
  await api.storyKeys();
  await readView(REFERENCE_VIEW, manifest);
}

/** Acts as the return of the focus of the window, which reads both again, and waits for the readings. Needs fake timers. */
async function readAgain(): Promise<void> {
  host.setWindowFocused(true);
  await vi.advanceTimersByTimeAsync(10_000);
}

const registry = async (disk: DiskPort): Promise<unknown> => JSON.parse((await disk.readText(REGISTRY)) ?? 'null');

function clone(branch: string, defaultBranch: string): ReferenceReading {
  return { kind: 'repo', branch: { kind: 'branch', name: branch }, defaultBranch, localChanges: false, localCommits: 0, shallow: false };
}

/** A git that says what `reading` says for the Reference it holds, and what the example says for the rest. */
function gitWith(reading: (path: string) => ReferenceReading | undefined): GitPort {
  const example = createExampleGit('/workspace');
  return { ...example, readReference: (path) => Promise.resolve(reading(path) ?? { kind: 'notARepo' }) };
}

/** How many times each of the two settings and the registry was written since the call. */
function countWrites(disk: DiskPort): { disk: DiskPort; paths: string[]; settings: string[] } {
  const paths: string[] = [];
  const settings: string[] = [];
  vscode.workspace.onDidChangeConfiguration((event) => {
    if (event.affectsConfiguration(PATTERNS)) settings.push(PATTERNS);
    if (event.affectsConfiguration(READONLY)) settings.push(READONLY);
  });
  return {
    disk: {
      ...disk,
      writeText(path, text) {
        paths.push(path);
        return disk.writeText(path, text);
      },
    },
    paths,
    settings,
  };
}

describe('the Reference locks and the REF/ tab labels, with the example workspace', () => {
  beforeEach(() => {
    host.reset();
    host.loadConfigurationDefaults(manifest);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('locks every folder of ticketree.referenceRepos in files.readonlyInclude of the workspace once the extension has started, and only those', async () => {
    await open(['billing-api', 'web-app']);
    expect(workspaceLocks()).toEqual({ 'billing-api/**': true, 'web-app/**': true });
  });

  it('locks the six Reference of the sandbox, each by the pattern of its folder', async () => {
    await open(SIX);
    expect(workspaceLocks()).toEqual(SIX_LOCKS);
  });

  it('keeps an entry of the user in files.readonlyInclude, with the same value, next to the ones of the extension', async () => {
    host.setConfiguration({ [READONLY]: { 'notes/**': true, 'vendor/**': false } });
    await open(['billing-api']);
    expect(workspaceLocks()).toEqual({ 'notes/**': true, 'vendor/**': false, 'billing-api/**': true });
  });

  it('writes only at the level of the workspace: an entry of the user settings is not copied to the workspace', async () => {
    host.setConfiguration({ [READONLY]: { 'mine/**': true } }, 'user');
    await open(['billing-api']);
    expect(workspaceLocks()).toEqual({ 'billing-api/**': true });
    expect(vscode.workspace.getConfiguration('files').inspect('readonlyInclude')).toMatchObject({ globalValue: { 'mine/**': true } });
  });

  it('takes the entry of a repo out of files.readonlyInclude, and the label with it, when the repo leaves ticketree.referenceRepos, and leaves the entries of the user', async () => {
    vi.useFakeTimers();
    host.setConfiguration({ [READONLY]: { 'notes/**': true } });
    await open(SIX);
    await vscode.workspace.getConfiguration('ticketree').update('referenceRepos', SIX.filter((name) => name !== 'billing-api'));
    await vi.advanceTimersByTimeAsync(10_000);

    const { 'billing-api/**': _gone, ...rest } = SIX_LOCKS;
    expect(workspaceLocks()).toEqual({ 'notes/**': true, ...rest });
    expect(Object.keys(workspaceLabels() as object)).not.toContain('workspace/billing-api/**');
    expect(Object.keys(workspaceLabels() as object)).toContain('workspace/web-app/**');
  });

  it('takes every entry of the Reference out when the list becomes empty, and leaves the labels of the worktrees', async () => {
    vi.useFakeTimers();
    await open(SIX);
    await vscode.workspace.getConfiguration('ticketree').update('referenceRepos', []);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(workspaceLocks()).toBeUndefined();
    expect(workspaceLabels()).toEqual(WORKTREE_LABELS);
  });

  it('gives each Reference a label entry next to the three of the worktrees, and src/late-fee.ts of billing-api a tab called late-fee.ts · REF/billing-api', async () => {
    await open(SIX);
    expect(workspaceLabels()).toEqual({ ...WORKTREE_LABELS, ...SIX_LABELS });
    const tab = (path: string): string => host.openTab(new vscode.TabInputText(vscode.Uri.file(path))).label;
    expect(tab('/workspace/billing-api/src/late-fee.ts')).toBe('late-fee.ts · REF/billing-api');
    expect(tab('/workspace/z-tickets/ACME-100/ACME-101/billing-api/src/late-fee.ts')).toBe('late-fee.ts · 101');
  });

  it.each(['notes', 'z-tickets', 'missing'])('gives the name %s of the list, which is not a repo, neither a lock nor a label', async (name) => {
    const git = gitWith((path) => (path === '/workspace/billing-api' ? clone('main', 'main') : undefined));
    await open(['billing-api', name], createExampleDisk('/workspace'), git);
    expect(workspaceLocks()).toEqual({ 'billing-api/**': true });
    expect(Object.keys(workspaceLabels() as object)).not.toContain(`workspace/${name}/**`);
  });

  it('keeps an entry of the extension changed by hand to false as the entry of the user: it stays false, and stays after the repo leaves the list', async () => {
    vi.useFakeTimers();
    await open(SIX);
    await vscode.workspace.getConfiguration('files').update('readonlyInclude', { ...SIX_LOCKS, 'billing-api/**': false }, vscode.ConfigurationTarget.Workspace);
    await readAgain();
    expect((workspaceLocks() as Record<string, boolean>)['billing-api/**']).toBe(false);

    await vscode.workspace.getConfiguration('ticketree').update('referenceRepos', SIX.filter((name) => name !== 'billing-api'));
    await vi.advanceTimersByTimeAsync(10_000);
    expect((workspaceLocks() as Record<string, boolean>)['billing-api/**']).toBe(false);
    expect(Object.keys(workspaceLocks() as object)).toHaveLength(6);
  });

  it('brings back an entry of the extension deleted by hand while the repo is in the list, at the next reading', async () => {
    vi.useFakeTimers();
    await open(SIX);
    const { 'billing-api/**': _deleted, ...rest } = SIX_LOCKS;
    await vscode.workspace.getConfiguration('files').update('readonlyInclude', rest, vscode.ConfigurationTarget.Workspace);
    await readAgain();
    expect(workspaceLocks()).toEqual(SIX_LOCKS);
  });

  it('brings back a label entry of a Reference deleted by hand while the repo is in the list, at the next reading', async () => {
    vi.useFakeTimers();
    await open(SIX);
    const { 'workspace/billing-api/**': _deleted, ...rest } = workspaceLabels() as Record<string, string>;
    await vscode.workspace.getConfiguration(LABELS).update('patterns', rest, vscode.ConfigurationTarget.Workspace);
    await readAgain();
    expect(workspaceLabels()).toEqual({ ...WORKTREE_LABELS, ...SIX_LABELS });
  });

  it('lets an entry of the user for exactly billing-api/** stand, and neither writes nor registers its own', async () => {
    host.setConfiguration({ [READONLY]: { 'billing-api/**': false } });
    const disk = createExampleDisk('/workspace');
    await open(['billing-api', 'web-app'], disk);
    expect(workspaceLocks()).toEqual({ 'billing-api/**': false, 'web-app/**': true });
    expect(((await registry(disk)) as { readonlyInclude: unknown }).readonlyInclude).toEqual({ 'web-app/**': true });
  });

  it('saves what it wrote in the registry, next to the labels of the worktrees', async () => {
    const disk = createExampleDisk('/workspace');
    await open(['billing-api'], disk);
    expect(await registry(disk)).toEqual({
      version: 1,
      customLabels: { ...WORKTREE_LABELS, 'workspace/billing-api/**': '${filename}.${extname} · REF/billing-api' },
      readonlyInclude: { 'billing-api/**': true },
    });
  });

  it('leaves the entries of a Reference whose reading failed as they were, and creates none for it', async () => {
    vi.useFakeTimers();
    let broken = new Set<string>();
    const git = gitWith((path) => (broken.has(path) ? { kind: 'failed', detail: 'fatal: broken' } : EXAMPLE_REFERENCES.find(({ name }) => `/workspace/${name}` === path)?.reading));
    await open(SIX, createExampleDisk('/workspace'), git);
    expect(workspaceLocks()).toEqual(SIX_LOCKS);

    broken = new Set(['/workspace/billing-api', '/workspace/docs-site']);
    await vscode.workspace.getConfiguration('ticketree').update('referenceRepos', ['billing-api', 'docs-site', 'web-app']);
    await vi.advanceTimersByTimeAsync(10_000);
    // The ones that left the list are gone; the two that failed stay as they were; web-app is intact.
    expect(workspaceLocks()).toEqual({ 'billing-api/**': true, 'docs-site/**': true, 'web-app/**': true });
    expect(Object.keys(workspaceLabels() as object).filter((pattern) => pattern.includes('REF') || /^workspace\/[^/]+\/\*\*$/.test(pattern)).sort()).toEqual(
      ['workspace/billing-api/**', 'workspace/docs-site/**', 'workspace/web-app/**'],
    );
  });

  it('creates no entry for a Reference whose reading failed when it had none', async () => {
    const git = gitWith((path) => (path === '/workspace/billing-api' ? { kind: 'failed', detail: 'fatal: broken' } : path === '/workspace/web-app' ? clone('main', 'main') : undefined));
    await open(['billing-api', 'web-app'], createExampleDisk('/workspace'), git);
    expect(workspaceLocks()).toEqual({ 'web-app/**': true });
    expect(Object.keys(workspaceLabels() as object)).not.toContain('workspace/billing-api/**');
  });

  it('creates z-tickets/.ticketree/vscode-settings.json with the entries of the Reference in a workspace with no Stories folder, and the Stories view still says No Stories found in z-tickets.', async () => {
    const disk = createMemoryDisk({ '/workspace/billing-api/README.md': '' });
    await open(['billing-api'], disk);
    expect(await registry(disk)).toEqual({
      version: 1,
      customLabels: { 'workspace/billing-api/**': '${filename}.${extname} · REF/billing-api' },
      readonlyInclude: { 'billing-api/**': true },
    });
    expect(workspaceLocks()).toEqual({ 'billing-api/**': true });
    const stories = await readView(STORIES_VIEW, manifest);
    expect(stories.rows).toEqual([]);
    expect(stories.message).toBe('No Stories found in z-tickets.');
  });

  it('does not write either setting nor the registry when a reading changes nothing', async () => {
    vi.useFakeTimers();
    const counted = countWrites(createExampleDisk('/workspace'));
    await open(SIX, counted.disk);
    counted.paths.length = 0;
    counted.settings.length = 0;

    await readAgain();
    await readAgain();
    expect([counted.paths, counted.settings]).toEqual([[], []]);
  });

  it('does not touch the settings, nor create the state folder, with an empty list in a workspace with no Story', async () => {
    const counted = countWrites(createMemoryDisk({ '/workspace/readme.md': '' }));
    await open([], counted.disk, gitWith(() => undefined));
    expect([counted.paths, counted.settings, workspaceLocks(), workspaceLabels()]).toEqual([[], [], undefined, undefined]);
  });

  it('writes the registry, then the labels, then the locks, and never two of them at the same time', async () => {
    const events: string[] = [];
    const inner = createExampleDisk('/workspace');
    const slow = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 2));
    const disk: DiskPort = {
      ...inner,
      tryReadText: async (path) => {
        if (path === REGISTRY) events.push('read');
        await slow();
        return inner.tryReadText(path);
      },
      writeText: async (path, text) => {
        if (path === REGISTRY) events.push('write');
        await slow();
        return inner.writeText(path, text);
      },
    };
    vscode.workspace.onDidChangeConfiguration((event) => {
      if (event.affectsConfiguration(PATTERNS)) events.push('labels');
      if (event.affectsConfiguration(READONLY)) events.push('locks');
    });
    await open(SIX, disk);
    // Each pass is read, write, labels, locks, in that order, and a pass is over before the next one starts.
    expect(events.join(' ')).toMatch(/^read( write)?( labels)?( locks)?( read( write)?( labels)?( locks)?)*$/);
    expect(events.filter((event) => event === 'locks')).toHaveLength(1);
  });

  describe('when the file of the extension cannot be used', () => {
    it('says it could not read the tab labels and the Reference locks, with the Show output button, and leaves both settings and the file as they were', async () => {
      host.setConfiguration({ [PATTERNS]: { 'workspace/notes/**': 'notes' }, [READONLY]: { 'notes/**': true } });
      const disk = createExampleDisk('/workspace', { [REGISTRY]: '{"version":7}' });
      await open(SIX, disk);

      expect(workspaceLabels()).toEqual({ 'workspace/notes/**': 'notes' });
      expect(workspaceLocks()).toEqual({ 'notes/**': true });
      expect(await disk.readText(REGISTRY)).toBe('{"version":7}');
      // The first readings of the two sides each say both: one notice of each kind for each reading.
      expect(new Set(host.openMessages.map((message) => [message.severity, message.text, message.buttons.join(), message.modal].join('|')))).toEqual(
        new Set(['error|Could not read the tab labels.|Show output|false', 'error|Could not read the Reference locks.|Show output|false']),
      );
      expect(new Set(host.outputLines('Ticketree'))).toEqual(new Set([`${REGISTRY}: unknown version 7`]));
    });

    it('says both when readonlyInclude of the file is not an object, and changes neither setting', async () => {
      const disk = createExampleDisk('/workspace', { [REGISTRY]: '{"version":1,"customLabels":{},"readonlyInclude":[]}' });
      await open(SIX, disk);
      expect([workspaceLabels(), workspaceLocks()]).toEqual([undefined, undefined]);
      expect(new Set(host.openMessages.map((message) => message.text))).toEqual(new Set(['Could not read the tab labels.', 'Could not read the Reference locks.']));
      expect(new Set(host.outputLines('Ticketree'))).toEqual(new Set([`${REGISTRY}: "readonlyInclude" is not an object`]));
    });

    it('says both again at each reading while the file stays unreadable', async () => {
      vi.useFakeTimers();
      await open(SIX, createExampleDisk('/workspace', { [REGISTRY]: 'not json' }));
      const before = host.messages.length;
      await readAgain();
      // The focus of the window reads the Stories folder and the Reference, and each reading says it.
      expect(new Set(host.messages.slice(before).map((message) => message.text))).toEqual(new Set(['Could not read the tab labels.', 'Could not read the Reference locks.']));
    });

    it('reads the file the tab labels wrote, which has no readonlyInclude, as no lock registered, with no notice', async () => {
      const disk = createExampleDisk('/workspace', { [REGISTRY]: JSON.stringify({ version: 1, customLabels: WORKTREE_LABELS }) });
      await open(['billing-api'], disk);
      expect(host.messages).toEqual([]);
      expect(workspaceLocks()).toEqual({ 'billing-api/**': true });
    });

    it('opens the output channel when the user picks Show output', async () => {
      await open(SIX, createExampleDisk('/workspace', { [REGISTRY]: 'not json' }));
      expect(host.outputShown('Ticketree')).toBe(false);
      host.answer(host.openMessages.find((message) => message.text === 'Could not read the Reference locks.')!, 'Show output');
      await Promise.resolve();
      expect(host.outputShown('Ticketree')).toBe(true);
    });
  });

  describe('when something cannot be saved', () => {
    it('says it could not save the Reference locks, with the Show output button and the first line of the error, when files.readonlyInclude cannot be written, and writes it again at the next reading', async () => {
      vi.useFakeTimers();
      host.failConfigurationUpdates('settings.json is read-only\nmore', READONLY);
      await open(SIX);
      expect(workspaceLocks()).toBeUndefined();
      expect(workspaceLabels()).toEqual({ ...WORKTREE_LABELS, ...SIX_LABELS });
      expect(new Set(host.openMessages.map((message) => [message.severity, message.text, message.buttons.join()].join('|')))).toEqual(new Set(['error|Could not save the Reference locks.|Show output']));
      expect(new Set(host.outputLines('Ticketree'))).toEqual(new Set([`${READONLY}: settings.json is read-only`]));

      host.failConfigurationUpdates(undefined);
      await readAgain();
      expect(workspaceLocks()).toEqual(SIX_LOCKS);
    });

    it('says it could not save the tab labels, and still locks the Reference, when only the label setting cannot be written', async () => {
      host.failConfigurationUpdates('settings.json is read-only', PATTERNS);
      await open(SIX);
      expect(workspaceLocks()).toEqual(SIX_LOCKS);
      expect(new Set(host.openMessages.map((message) => message.text))).toEqual(new Set(['Could not save the tab labels.']));
    });

    it('says it could not save the Reference locks when the registry cannot be written, and leaves both settings alone', async () => {
      const inner = createExampleDisk('/workspace');
      const disk: DiskPort = { ...inner, writeText: (path, text) => (path === REGISTRY ? Promise.reject(new Error('EACCES: permission denied\nmore')) : inner.writeText(path, text)) };
      await open(SIX, disk);
      expect([workspaceLabels(), workspaceLocks()]).toEqual([undefined, undefined]);
      expect(new Set(host.openMessages.map((message) => message.text))).toEqual(new Set(['Could not save the tab labels.', 'Could not save the Reference locks.']));
      expect(new Set(host.outputLines('Ticketree'))).toEqual(new Set([`${REGISTRY}: EACCES: permission denied`]));
    });
  });

  describe('when a part could not be read', () => {
    it('keeps the entries of the worktrees when the Stories folder cannot be read, and gives the Reference theirs', async () => {
      vi.useFakeTimers();
      const example = createExampleDisk('/workspace');
      let broken = false;
      const disk: DiskPort = { ...example, list: (path) => (broken ? Promise.reject(new Error('EIO: input/output error')) : example.list(path)) };
      await open([], disk);
      expect(workspaceLabels()).toEqual(WORKTREE_LABELS);

      broken = true;
      await vscode.workspace.getConfiguration('ticketree').update('referenceRepos', ['billing-api']);
      await vi.advanceTimersByTimeAsync(10_000);
      expect(workspaceLabels()).toEqual({ ...WORKTREE_LABELS, 'workspace/billing-api/**': '${filename}.${extname} · REF/billing-api' });
      expect(workspaceLocks()).toEqual({ 'billing-api/**': true });
    });

    it('keeps the entries of the Reference when the Stories folder is read again and changed, and the other way round', async () => {
      vi.useFakeTimers();
      await open(SIX);
      await readAgain();
      expect(workspaceLocks()).toEqual(SIX_LOCKS);
      expect(workspaceLabels()).toEqual({ ...WORKTREE_LABELS, ...SIX_LABELS });
    });
  });
});

describe('the Reference locks, with the real adapters and the sandbox', () => {
  const turnedOn = createTurnedOn();
  let folder: string;
  let sandbox: Sandbox;

  beforeAll(async () => {
    folder = await mkdtemp(join(tmpdir(), 'ticketree-locks-'));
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

  it('locks exactly the six Reference of the sandbox after the activation, and gives src/late-fee.ts of billing-api the label late-fee.ts · REF/billing-api', async () => {
    await open(REFERENCE_REPOS, createNodeDisk(), sandboxGit(), [sandbox.workspace], turnedOn.start);
    expect(workspaceLocks()).toEqual(SIX_LOCKS);
    expect(workspaceLabels()).toEqual({ ...WORKTREE_LABELS, ...SIX_LABELS });
    const tab = host.openTab(new vscode.TabInputText(vscode.Uri.file(`${sandbox.reference('billing-api')}/src/late-fee.ts`)));
    expect(tab.label).toBe('late-fee.ts · REF/billing-api');
  });

  it('gives a name that is no repo, a plain folder and a folder that does not exist neither a lock nor a label', async () => {
    await open([...REFERENCE_REPOS, 'z-tickets', 'missing'], createNodeDisk(), sandboxGit(), [sandbox.workspace], turnedOn.start);
    expect(workspaceLocks()).toEqual(SIX_LOCKS);
    expect(Object.keys(workspaceLabels() as object)).not.toContain('workspace/z-tickets/**');
  });
});
