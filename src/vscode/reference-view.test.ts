import * as vscode from 'vscode';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import manifest from '../../package.json';
import { REFERENCE_REPOS, buildSandbox, type Sandbox } from '../../scripts/sandbox.ts';
import { collectWorkbench, findRow, readView, type ViewSnapshot } from '../../sim/host/snapshot.ts';
import { createExampleDisk } from '../../sim/ports/example-disk.ts';
import { createExampleGit } from '../../sim/ports/example-git.ts';
import { EXAMPLE_REFERENCES } from '../../sim/ports/example-references.ts';
import { createMemoryDisk } from '../../sim/ports/memory-disk.ts';
import { createMemoryGit } from '../../sim/ports/memory-git.ts';
import { fetchedAt } from '../../sim/ports/fetched-at.ts';
import { createExampleGh } from '../../sim/ports/example-gh.ts';
import { createManualClock } from '../../sim/ports/manual-clock.ts';
import { createTurnedOn } from '../../sim/turned-on.ts';
import { askDecorations } from '../../sim/vscode/decorations.ts';
import { host } from '../../sim/vscode/host.ts';
import type { DiskPort, GitPort, ReferenceReading } from '../core/ports.ts';
import { createNodeDisk } from '../node/disk.ts';
import { createNodeGit } from '../node/git.ts';
import { start } from './start.ts';
import { createMemoryInstall } from '../../sim/ports/memory-install.ts';
import { createMemoryClaudeCli } from '../../sim/ports/memory-claude-cli.ts';

const VIEW = 'ticketree.reference';
const SIX = EXAMPLE_REFERENCES.map(({ name }) => name);

function open(list: unknown, git: GitPort = createExampleGit('/workspace'), disk: DiskPort = createExampleDisk('/workspace'), folders = ['/workspace'], turnOn = start): vscode.ExtensionContext {
  host.setWorkspaceFolders(folders);
  host.setConfiguration({ 'ticketree.referenceRepos': list });
  const context = host.createContext();
  turnOn(context, { disk, git: fetchedAt(git), gh: createExampleGh(), install: createMemoryInstall(), claudeCli: createMemoryClaudeCli(), clock: createManualClock() });
  return context;
}

function clone(branch: string, defaultBranch: string, shallow = false, localChanges = false): ReferenceReading {
  return { kind: 'repo', branch: { kind: 'branch', name: branch }, defaultBranch, localChanges, localCommits: 0, shallow };
}

/** A git that says every Reference of the example is on its default branch, so that none needs action. */
function gitWithAllUpToDate(): GitPort {
  return createMemoryGit({}, Object.fromEntries(EXAMPLE_REFERENCES.map(({ name }) => [`/workspace/${name}`, clone('main', 'main', name === 'docs-site')])));
}

async function referenceView(): Promise<ViewSnapshot> {
  const view = (await collectWorkbench(manifest)).containers[0]?.views.find((candidate) => candidate.id === VIEW);
  if (!view) throw new Error('the Reference view is not in the workbench');
  return view;
}

describe('the Reference view', () => {
  beforeEach(() => {
    host.reset();
    host.loadConfigurationDefaults(manifest);
  });

  it('writes one line with no user and no password when the Reference cannot be read at all, with an error of two lines, and shows no Reference and no empty text', async () => {
    const git = createExampleGit('/workspace');
    open(SIX, { ...git, readReference: () => Promise.reject(new Error("fatal: unable to access 'https://user:token@example.test/web-app.git/'\nhint: check the address")) });
    const view = await referenceView();
    expect(view).toMatchObject({ rows: [], message: '' });
    expect(host.outputLines('Ticketree')).toEqual(["Could not read the Reference repos: fatal: unable to access 'https://example.test/web-app.git/'"]);
    expect(host.outputLines('Ticketree').join('\n')).not.toContain('token');
  });

  it('registers the Reference view of the manifest next to the Stories view and the Where am I view', () => {
    open(SIX);
    expect(host.views.map((view) => view.viewId)).toEqual(['ticketree.stories', VIEW, 'ticketree.whereAmI']);
  });

  it('delivers two rows at the first level with the six Reference of the sandbox: admin-tools and the group up to date', async () => {
    open(SIX);
    const view = await readView(VIEW, manifest);
    expect(view.rows.map((row) => [row.label, row.contextValue])).toEqual([
      ['admin-tools', 'referenceAlert'],
      ['up to date', 'referenceGroup'],
    ]);
    expect(view.message).toBe('');
  });

  it('delivers admin-tools with the warning icon and its label in the error color, and the description on a Sub-task branch', async () => {
    open(SIX);
    const view = await readView(VIEW, manifest);
    expect(findRow(view.rows, 'admin-tools')).toMatchObject({
      contextValue: 'referenceAlert',
      icon: 'warning',
      iconColor: 'list.errorForeground',
      labelColor: 'list.errorForeground',
      description: 'on a Sub-task branch',
      tooltip: 'on a Sub-task branch',
      collapsible: 'none',
    });
  });

  it('delivers the group closed, with the lock icon, the count and the five Reference that are up to date in alphabetical order', async () => {
    open(SIX);
    const closed = (await referenceView()).rows[1];
    expect(closed).toMatchObject({ label: 'up to date', contextValue: 'referenceGroup', icon: 'lock', description: '(5)', collapsible: 'collapsed', tooltip: '', labelColor: '' });
    expect(closed?.children).toEqual([]);
    const opened = (await readView(VIEW, manifest)).rows[1];
    expect(opened?.children.map((row) => row.label)).toEqual(['billing-api', 'docs-site', 'legacy-reports', 'shared-types', 'web-app']);
  });

  it('delivers billing-api with the lock icon and its default branch, and docs-site as shallow', async () => {
    open(SIX);
    const view = await readView(VIEW, manifest);
    expect(findRow(view.rows, 'billing-api')).toMatchObject({ contextValue: 'referenceRepo', icon: 'lock', iconColor: '', description: 'main', tooltip: '', labelColor: '' });
    expect(findRow(view.rows, 'docs-site')?.description).toBe('main · shallow');
  });

  it('delivers the summary in the header of the view: 5 up to date, 1 needs action, and only 6 up to date when all are', async () => {
    open(SIX);
    expect((await referenceView()).description).toBe('5 up to date, 1 needs action');
    host.reset();
    host.loadConfigurationDefaults(manifest);
    open(SIX, gitWithAllUpToDate());
    expect((await referenceView()).description).toBe('6 up to date');
  });

  it('delivers only the count of the Reference that need action when none is up to date', async () => {
    const git = createMemoryGit({}, { '/workspace/admin-tools': clone('develop', 'master'), '/workspace/web-app': clone('ACME-9-x', 'main') });
    open(['admin-tools', 'web-app'], git);
    const view = await referenceView();
    expect(view.description).toBe('2 need action');
    expect(view.rows.map((row) => [row.label, row.description])).toEqual([
      ['admin-tools', 'not on master'],
      ['web-app', 'on a Sub-task branch'],
    ]);
  });

  it('delivers the counter 1 with the tooltip 1 needs action, on the view and on the icon of the container, with the sandbox', async () => {
    open(SIX);
    const view = await referenceView();
    expect(view).toMatchObject({ badge: 1, badgeTooltip: '1 needs action' });
    expect((await collectWorkbench(manifest)).containers[0]?.badge).toBe(1);
  });

  it('delivers no counter when no Reference needs action', async () => {
    open(SIX, gitWithAllUpToDate());
    expect(await referenceView()).toMatchObject({ badge: 0, badgeTooltip: '' });
    expect((await collectWorkbench(manifest)).containers[0]?.badge).toBe(0);
  });

  it('delivers no rows, no summary and no counter with an empty list, and leaves the view to the text the manifest declares', async () => {
    open([]);
    const view = await referenceView();
    expect(view).toMatchObject({ rows: [], description: '', message: '', badge: 0 });
    const withManifest = await readView(VIEW, manifest);
    expect(withManifest.welcome).toEqual([{ text: 'No Reference repos configured.' }, { text: 'Choose repos…', command: 'ticketree.chooseReferenceRepos' }]);
  });

  it('delivers no rows when the setting has the default of the manifest, which is the empty list', async () => {
    host.setWorkspaceFolders(['/workspace']);
    start(host.createContext(), { disk: createExampleDisk('/workspace'), git: createExampleGit('/workspace'), gh: createExampleGh(), install: createMemoryInstall(), claudeCli: createMemoryClaudeCli(), clock: createManualClock() });
    expect((await referenceView()).rows).toEqual([]);
  });

  it('delivers no rows when the setting is not a list', async () => {
    open('billing-api');
    expect((await referenceView()).rows).toEqual([]);
  });

  it('delivers a Reference once when its name repeats or has spaces at its ends', async () => {
    open([' billing-api', 'billing-api', 'billing-api ', '', 3]);
    const view = await readView(VIEW, manifest);
    expect(view.rows.map((row) => row.label)).toEqual(['up to date']);
    expect(view.rows[0]?.children.map((row) => row.label)).toEqual(['billing-api']);
    expect(view.description).toBe('1 up to date');
  });

  it('delivers a name of the list that is no repo as a Reference that needs action', async () => {
    open(['billing-api', 'z-tickets']);
    const view = await readView(VIEW, manifest);
    expect(findRow(view.rows, 'z-tickets')).toMatchObject({ contextValue: 'referenceAlert', description: 'not a git repo' });
  });

  it('reads the Reference of the first folder of the workspace', async () => {
    open(['billing-api'], createMemoryGit({}, { '/other/billing-api': clone('develop', 'main'), '/workspace/billing-api': clone('main', 'main') }), createExampleDisk('/workspace'), ['/workspace', '/other']);
    expect((await readView(VIEW, manifest)).rows.map((row) => row.contextValue)).toEqual(['referenceGroup']);
  });

  it('delivers no rows when no folder is open', async () => {
    host.setWorkspaceFolders([]);
    host.setConfiguration({ 'ticketree.referenceRepos': SIX });
    start(host.createContext(), { disk: createMemoryDisk({}), git: createExampleGit('/workspace'), gh: createExampleGh(), install: createMemoryInstall(), claudeCli: createMemoryClaudeCli(), clock: createManualClock() });
    expect((await referenceView()).rows).toEqual([]);
  });

  it('delivers no row with a command, so a click only selects it, and no button but the Unshallow of docs-site, the shallow clone', async () => {
    open(SIX);
    const rows = (await readView(VIEW, manifest)).rows;
    const all = [...rows, ...rows.flatMap((row) => row.children)];
    expect(all).toHaveLength(7);
    expect(all.map((row) => row.command)).toEqual(Array(7).fill(''));
    expect(all.flatMap((row) => row.actions.map(({ title }) => [row.label, title]))).toEqual([['docs-site', 'Unshallow']]);
  });

  it('gives the label of a row in alert its color through a decoration at the address of the row, and no other row', async () => {
    open(SIX);
    const view = await readView(VIEW, manifest);
    expect(view.rows.map((row) => row.labelColor)).toEqual(['list.errorForeground', '']);
    expect(view.rows[1]?.children.map((row) => row.labelColor)).toEqual(Array(5).fill(''));
  });

  it('decorates no address of another scheme, and no address of a row that is not there', async () => {
    open(SIX);
    await readView(VIEW, manifest);
    for (const uri of [vscode.Uri.file('/workspace/admin-tools/README.md'), vscode.Uri.from({ scheme: 'ticketree', path: '/referenceAlert:missing' })]) {
      for (const decoration of await askDecorations(uri)) expect(decoration).toBeUndefined();
    }
  });

  it('delivers a Reference with a file changed at the top, with the description local changes', async () => {
    const readings = Object.fromEntries(EXAMPLE_REFERENCES.map(({ name, reading }) => [`/workspace/${name}`, name === 'billing-api' ? { ...reading, localChanges: true } : reading]));
    open(SIX, createMemoryGit({}, readings));
    const view = await readView(VIEW, manifest);
    expect(view.rows.map((row) => [row.label, row.description])).toEqual([
      ['admin-tools', 'on a Sub-task branch'],
      ['billing-api', 'local changes'],
      ['up to date', '(4)'],
    ]);
    expect(view.description).toBe('4 up to date, 2 need action');
    expect(view.badge).toBe(2);
  });

  it('delivers a Reference with a commit that the remote does not have at the top, with the description local commits and no button', async () => {
    const readings = Object.fromEntries(EXAMPLE_REFERENCES.map(({ name, reading }) => [`/workspace/${name}`, name === 'billing-api' ? { ...reading, localCommits: 1 } : reading]));
    open(SIX, createMemoryGit({}, readings));
    const view = await readView(VIEW, manifest);
    expect(view.rows.map((row) => [row.label, row.description])).toEqual([
      ['admin-tools', 'on a Sub-task branch'],
      ['billing-api', 'local commits'],
      ['up to date', '(4)'],
    ]);
    expect(findRow(view.rows, 'billing-api')).toMatchObject({ icon: 'warning', labelColor: 'list.errorForeground', tooltip: 'local commits', actions: [] });
    expect(view.description).toBe('4 up to date, 2 need action');
  });

  it('delivers a Reference off the default with local changes once, with the description of the branch and the two reasons in the tooltip', async () => {
    open(['admin-tools'], createMemoryGit({}, { '/workspace/admin-tools': { ...clone('ACME-104-audit-log', 'master'), localChanges: true } as ReferenceReading }));
    const view = await readView(VIEW, manifest);
    expect(view.rows).toHaveLength(1);
    expect(findRow(view.rows, 'admin-tools')).toMatchObject({ description: 'on a Sub-task branch', tooltip: 'on a Sub-task branch\nlocal changes' });
  });

  it('delivers a clone with no default as default branch unknown, and as on a Sub-task branch too when the branch has an issue key', async () => {
    const unknown = (branch: string): ReferenceReading => ({ kind: 'repo', branch: { kind: 'branch', name: branch }, defaultBranch: undefined, localChanges: false, localCommits: 0, shallow: false });
    open(['admin-tools', 'web-app'], createMemoryGit({}, { '/workspace/admin-tools': unknown('ACME-104-audit-log'), '/workspace/web-app': unknown('main') }));
    const view = await readView(VIEW, manifest);
    expect(view.rows.map((row) => [row.label, row.description, row.tooltip])).toEqual([
      ['admin-tools', 'default branch unknown', 'default branch unknown\non a Sub-task branch'],
      ['web-app', 'default branch unknown', 'default branch unknown'],
    ]);
  });

  it.each([['libs/billing'], ['../outro'], ['libs\\billing'], ['.'], ['..']])('delivers the name %j at the top as not a git repo, without asking git and without a notice', async (name) => {
    const asked: string[] = [];
    const example = createExampleGit('/workspace');
    const git: GitPort = { ...example, readReference: (path) => (asked.push(path), example.readReference(path)) };
    open(['billing-api', name], git);
    const view = await readView(VIEW, manifest);
    expect(view.rows.map((row) => [row.contextValue, row.label, row.description])).toEqual([
      ['referenceAlert', name, 'not a git repo'],
      ['referenceGroup', 'up to date', '(1)'],
    ]);
    expect(asked).toEqual(['/workspace/billing-api']);
    expect(host.openMessages).toEqual([]);
  });

  describe('when git fails to read the Reference', () => {
    const failing = (detail: string): GitPort => ({
      ...createExampleGit('/workspace'),
      readReference: () => Promise.resolve({ kind: 'failed', detail }),
    });

    it('delivers each Reference at the top as not a git repo, with the first line of the error under it in the tooltip', async () => {
      open(['billing-api', 'web-app'], failing('spawn git ENOENT'));
      const view = await readView(VIEW, manifest);
      expect(view.rows.map((row) => [row.contextValue, row.label, row.description, row.tooltip])).toEqual([
        ['referenceAlert', 'billing-api', 'not a git repo', 'not a git repo\nspawn git ENOENT'],
        ['referenceAlert', 'web-app', 'not a git repo', 'not a git repo\nspawn git ENOENT'],
      ]);
      expect(view.description).toBe('2 need action');
    });

    it('warns Could not read the Reference with a Show output button, one for each Reference that failed', async () => {
      open(['billing-api', 'web-app'], failing('spawn git ENOENT'));
      await readView(VIEW, manifest);
      expect(host.openMessages.map((message) => [message.severity, message.text, message.buttons, message.modal])).toEqual([
        ['error', 'Could not read the Reference billing-api.', ['Show output'], false],
        ['error', 'Could not read the Reference web-app.', ['Show output'], false],
      ]);
    });

    it('gives the output channel the path of the folder and the first line of the error', async () => {
      open(['billing-api'], failing('fatal: .git/index: index file smaller than expected'));
      await readView(VIEW, manifest);
      expect(host.outputLines('Ticketree')).toEqual(['/workspace/billing-api: fatal: .git/index: index file smaller than expected']);
    });

    it('opens the output channel when the user picks Show output, and not when the notice is closed', async () => {
      open(['billing-api', 'web-app'], failing('spawn git ENOENT'));
      await readView(VIEW, manifest);
      const [first, second] = host.openMessages;
      if (!first || !second) throw new Error('the notices were not shown');
      host.answer(second, undefined);
      await Promise.resolve();
      expect(host.outputShown('Ticketree')).toBe(false);
      host.answer(first, 'Show output');
      await Promise.resolve();
      expect(host.outputShown('Ticketree')).toBe(true);
    });

    it('keeps the other rows when the failure is in one Reference only', async () => {
      const git: GitPort = {
        ...createExampleGit('/workspace'),
        readReference: (path) => (path === '/workspace/billing-api' ? Promise.resolve({ kind: 'failed', detail: 'fatal: broken' }) : createExampleGit('/workspace').readReference(path)),
      };
      open(SIX, git);
      const view = await readView(VIEW, manifest);
      expect(view.rows.map((row) => [row.label, row.description])).toEqual([
        ['admin-tools', 'on a Sub-task branch'],
        ['billing-api', 'not a git repo'],
        ['up to date', '(4)'],
      ]);
      expect(view.rows[2]?.children.map((row) => row.label)).toEqual(['docs-site', 'legacy-reports', 'shared-types', 'web-app']);
      expect(host.openMessages.map((message) => message.text)).toEqual(['Could not read the Reference billing-api.']);
    });

    it('warns again when the Reference is read again, which the extension does at each start while the failure lasts', async () => {
      open(['billing-api'], failing('fatal: broken'));
      await readView(VIEW, manifest);
      const first = host.openMessages.length;
      host.reset();
      host.loadConfigurationDefaults(manifest);
      open(['billing-api'], failing('fatal: broken'));
      await readView(VIEW, manifest);
      expect([first, host.openMessages.length]).toEqual([1, 1]);
    });

    it('does not warn for a Reference that is not a git repo, which is not a failure', async () => {
      open(['billing-api', 'z-tickets']);
      await readView(VIEW, manifest);
      expect(host.openMessages).toEqual([]);
    });

    it('does not warn for a clone that does not say its default branch, which is no failure of git', async () => {
      const git = createMemoryGit({}, { '/workspace/web-app': { kind: 'repo', branch: { kind: 'branch', name: 'main' }, defaultBranch: undefined, localChanges: false, localCommits: 0, shallow: false } });
      open(['web-app'], git);
      await readView(VIEW, manifest);
      expect(host.openMessages).toEqual([]);
    });
  });
});

/** A git whose Reference the test can move, as a terminal does, and that counts the readings: the repos it read, in order. */
function movingGit(): { git: GitPort; readings: Map<string, ReferenceReading>; reads: string[]; open: () => number } {
  const readings = new Map(EXAMPLE_REFERENCES.map(({ name, reading }) => [`/workspace/${name}`, reading]));
  const reads: string[] = [];
  let running = 0;
  let mostRunning = 0;
  const git: GitPort = {
    ...createExampleGit('/workspace'),
    readReference: async (path) => {
      running++;
      mostRunning = Math.max(mostRunning, running);
      reads.push(path.split('/').pop() ?? path);
      await Promise.resolve();
      running--;
      return readings.get(path) ?? { kind: 'notARepo' };
    },
  };
  return { git, readings, reads, open: () => mostRunning };
}

describe('the Reference view, keeping up with the Reference', () => {
  beforeEach(() => {
    host.reset();
    host.loadConfigurationDefaults(manifest);
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  /** The addresses a decoration provider said changed, however it said them: one address or a list. */
  const askedAbout = (changes: unknown[]): string[] => changes.flatMap((change): unknown[] => (Array.isArray(change) ? (change as unknown[]) : [change])).map(String);

  const settle = async (): Promise<void> => {
    await vi.advanceTimersByTimeAsync(10_000);
  };

  /** How many times the view was read since `reads` was last emptied: the readings of one repo, which every reading reads once. */
  const readings = (reads: string[], repo = 'billing-api'): number => reads.filter((name) => name === repo).length;

  it('announces the change and delivers a Reference that switched branch at the top, after the watcher reports it, with no command', async () => {
    const { git, readings: now } = movingGit();
    open(SIX, git);
    expect((await referenceView()).rows.map((row) => row.label)).toEqual(['admin-tools', 'up to date']);
    const announced = vi.fn();
    host.views[1]?.provider.onDidChangeTreeData?.(announced);

    now.set('/workspace/billing-api', clone('ACME-103-late-fee', 'main'));
    expect(host.fireWatchers('changed', '/workspace/billing-api/.git/HEAD')).toBe(1);
    await settle();

    expect(announced).toHaveBeenCalledTimes(1);
    const view = await referenceView();
    expect(view.rows.map((row) => [row.label, row.description])).toEqual([
      ['admin-tools', 'on a Sub-task branch'],
      ['billing-api', 'on a Sub-task branch'],
      ['up to date', '(4)'],
    ]);
  });

  it('delivers a Reference that gained a changed file at the top, and puts it back in the group when the change is undone', async () => {
    const { git, readings: now } = movingGit();
    open(SIX, git);
    await referenceView();

    now.set('/workspace/web-app', clone('main', 'main', false, true));
    host.fireWatchers('changed', '/workspace/web-app/src/index.ts');
    await settle();
    expect((await referenceView()).rows.map((row) => [row.label, row.description])).toEqual([
      ['admin-tools', 'on a Sub-task branch'],
      ['web-app', 'local changes'],
      ['up to date', '(4)'],
    ]);

    now.set('/workspace/web-app', clone('main', 'main'));
    host.fireWatchers('changed', '/workspace/web-app/src/index.ts');
    await settle();
    expect((await referenceView()).rows.map((row) => row.label)).toEqual(['admin-tools', 'up to date']);
  });

  it('delivers the new state to the next reading of the rows, without the view being asked to open again', async () => {
    const { git, readings: now } = movingGit();
    open(SIX, git);
    await referenceView();
    now.set('/workspace/billing-api', clone('develop', 'main'));
    host.fireWatchers('created', '/workspace/billing-api/.git/HEAD.lock');
    await settle();
    const rows = await host.views[1]?.provider.getChildren(undefined);
    expect((rows as { label: string }[]).map((row) => row.label)).toEqual(['admin-tools', 'billing-api', 'up to date']);
  });

  it('reads the Reference once for a burst of notices from the watcher', async () => {
    const { git, reads } = movingGit();
    open(SIX, git);
    await referenceView();
    reads.length = 0;

    for (let notice = 0; notice < 20; notice++) {
      host.fireWatchers('changed', `/workspace/billing-api/.git/objects/${notice}`);
      await vi.advanceTimersByTimeAsync(100);
    }
    await settle();

    expect(readings(reads)).toBe(1);
  });

  it('waits for 300 ms of quiet before it reads', async () => {
    const { git, reads } = movingGit();
    open(SIX, git);
    await referenceView();
    reads.length = 0;

    host.fireWatchers('changed', '/workspace/billing-api/.git/HEAD');
    await vi.advanceTimersByTimeAsync(299);
    expect(readings(reads)).toBe(0);
    await vi.advanceTimersByTimeAsync(1);
    expect(readings(reads)).toBe(1);
  });

  it('reads the Reference one at a time', async () => {
    const moving = movingGit();
    open(SIX, moving.git);
    await referenceView();
    host.fireWatchers('changed', '/workspace/billing-api/.git/HEAD');
    await settle();
    expect(moving.open()).toBe(1);
  });

  it('reads the Reference again when the window gets the focus back', async () => {
    const { git, readings: now, reads } = movingGit();
    open(SIX, git);
    await referenceView();
    host.setWindowFocused(false);
    now.set('/workspace/docs-site', clone('develop', 'main', true));
    reads.length = 0;

    host.setWindowFocused(true);
    await settle();

    expect(readings(reads, 'docs-site')).toBe(1);
    expect((await referenceView()).rows.map((row) => row.label)).toEqual(['admin-tools', 'docs-site', 'up to date']);
  });

  it('does not read when only the activity of the window changes, with the window focused, not even after the quiet time', async () => {
    const { git, reads } = movingGit();
    open(SIX, git);
    await referenceView();
    reads.length = 0;
    host.setWindowActive(false);
    await settle();
    host.setWindowActive(true);
    await settle();
    expect(reads).toEqual([]);
  });

  it('reads the Reference again when the window gets the focus back, after the activity changed', async () => {
    const { git, reads } = movingGit();
    open(SIX, git);
    await referenceView();
    host.setWindowActive(false);
    host.setWindowFocused(false);
    reads.length = 0;
    host.setWindowFocused(true);
    await settle();
    expect(readings(reads, 'docs-site')).toBe(1);
  });

  it('reads the Reference again the first time the window gets the focus, when the extension was turned on with the window without it', async () => {
    host.setWindowFocused(false);
    const { git, readings: now, reads } = movingGit();
    open(SIX, git);
    await referenceView();
    now.set('/workspace/docs-site', clone('develop', 'main', true));
    reads.length = 0;

    host.setWindowFocused(true);
    await settle();

    expect(readings(reads, 'docs-site')).toBe(1);
  });

  it('does not read when the window loses the focus', async () => {
    const { git, reads } = movingGit();
    open(SIX, git);
    await referenceView();
    reads.length = 0;
    host.setWindowFocused(false);
    await settle();
    expect(reads).toEqual([]);
  });

  it('announces the change after each reading, once for a burst', async () => {
    const { git } = movingGit();
    open(SIX, git);
    await referenceView();
    const announced = vi.fn();
    host.views[1]?.provider.onDidChangeTreeData?.(announced);
    host.fireWatchers('changed', '/workspace/billing-api/src/a.ts');
    host.fireWatchers('changed', '/workspace/billing-api/src/b.ts');
    await settle();
    expect(announced).toHaveBeenCalledTimes(1);
  });

  it('colors the label of a Reference that went into alert, and asks VS Code to decorate its address again', async () => {
    const { git, readings: now } = movingGit();
    open(SIX, git);
    await referenceView();
    const changed: unknown[] = [];
    for (const provider of host.decorationProviders) provider.onDidChangeFileDecorations?.((change) => changed.push(change));

    now.set('/workspace/billing-api', clone('develop', 'main'));
    host.fireWatchers('changed', '/workspace/billing-api/.git/HEAD');
    await settle();

    expect(findRow((await referenceView()).rows, 'billing-api')?.labelColor).toBe('list.errorForeground');
    const asked = askedAbout(changed);
    expect(asked).toContain(vscode.Uri.from({ scheme: 'ticketree', path: '/referenceAlert:billing-api' }).toString());
  });

  it('delivers a Reference that has a commit that the remote does not have as local commits, and up to date again once the commit is gone, after the watcher reports each', async () => {
    const { git, readings: now } = movingGit();
    open(SIX, git);
    expect((await referenceView()).description).toBe('5 up to date, 1 needs action');
    const example = EXAMPLE_REFERENCES.find(({ name }) => name === 'billing-api')?.reading as ReferenceReading;

    now.set('/workspace/billing-api', { ...example, localCommits: 1 } as ReferenceReading);
    host.fireWatchers('changed', '/workspace/billing-api/.git/refs/heads/main');
    await settle();
    const view = await referenceView();
    expect(view.rows.map((row) => [row.label, row.description])).toEqual([
      ['admin-tools', 'on a Sub-task branch'],
      ['billing-api', 'local commits'],
      ['up to date', '(4)'],
    ]);
    expect(view.description).toBe('4 up to date, 2 need action');

    now.set('/workspace/billing-api', example);
    host.fireWatchers('changed', '/workspace/billing-api/.git/refs/heads/main');
    await settle();
    expect((await referenceView()).description).toBe('5 up to date, 1 needs action');
  });

  it('asks VS Code to decorate again the address of a Reference that left the alert', async () => {
    const { git, readings: now } = movingGit();
    open(SIX, git);
    await referenceView();
    const changed: unknown[] = [];
    for (const provider of host.decorationProviders) provider.onDidChangeFileDecorations?.((change) => changed.push(change));

    now.set('/workspace/admin-tools', clone('master', 'master'));
    host.fireWatchers('changed', '/workspace/admin-tools/.git/HEAD');
    await settle();

    const asked = askedAbout(changed);
    expect(asked).toContain(vscode.Uri.from({ scheme: 'ticketree', path: '/referenceAlert:admin-tools' }).toString());
  });

  it('does not ask VS Code to decorate again when no row in alert changed', async () => {
    const { git, readings: now } = movingGit();
    open(SIX, git);
    await referenceView();
    const changed: unknown[] = [];
    for (const provider of host.decorationProviders) provider.onDidChangeFileDecorations?.((change) => changed.push(change));

    now.set('/workspace/docs-site', clone('main', 'main', false));
    host.fireWatchers('changed', '/workspace/docs-site/.git/shallow');
    await settle();

    expect(changed.filter((change) => String(change).includes('referenceAlert'))).toEqual([]);
  });

  describe('with the list of Reference changing', () => {
    it('takes a repo out of the view when it leaves ticketree.referenceRepos, with no command', async () => {
      const { git } = movingGit();
      open(SIX, git);
      await referenceView();

      await vscode.workspace.getConfiguration('ticketree').update('referenceRepos', SIX.filter((name) => name !== 'billing-api'));
      await settle();

      const view = await referenceView();
      expect(findRow((await readView(VIEW, manifest)).rows, 'billing-api')).toBeUndefined();
      expect(view.description).toBe('4 up to date, 1 needs action');
    });

    it('brings the row back when the repo returns to the list', async () => {
      const { git } = movingGit();
      open(SIX, git);
      await referenceView();
      const config = vscode.workspace.getConfiguration('ticketree');
      await config.update('referenceRepos', SIX.filter((name) => name !== 'billing-api'));
      await settle();
      await config.update('referenceRepos', SIX);
      await settle();
      expect(findRow((await readView(VIEW, manifest)).rows, 'billing-api')).toBeDefined();
    });

    it('stops hearing a notice inside a repo that left the list, and hears it again when it returns', async () => {
      const { git, reads } = movingGit();
      open(SIX, git);
      await referenceView();
      const config = vscode.workspace.getConfiguration('ticketree');
      await config.update('referenceRepos', SIX.filter((name) => name !== 'billing-api'));
      await settle();
      reads.length = 0;

      expect(host.fireWatchers('changed', '/workspace/billing-api/.git/HEAD')).toBe(0);
      await settle();
      expect(reads).toEqual([]);

      await config.update('referenceRepos', SIX);
      await settle();
      reads.length = 0;
      expect(host.fireWatchers('changed', '/workspace/billing-api/.git/HEAD')).toBe(1);
      await settle();
      expect(readings(reads)).toBe(1);
    });

    it('keeps one watcher: the one of the new list', async () => {
      const { git } = movingGit();
      open(SIX, git);
      await referenceView();
      const config = vscode.workspace.getConfiguration('ticketree');
      await config.update('referenceRepos', ['web-app']);
      await settle();
      expect(host.fireWatchers('changed', '/workspace/web-app/src/index.ts', '/**')).toBe(1);
      expect(host.fireWatchers('changed', '/workspace/docs-site/src/index.ts', '/**')).toBe(0);
    });

    it('does not read again for the change of another setting', async () => {
      const { git, reads } = movingGit();
      open(SIX, git);
      await referenceView();
      reads.length = 0;
      await vscode.workspace.getConfiguration('ticketree').update('storiesFolder', 'work-items');
      await settle();
      expect(reads).toEqual([]);
    });

    it('watches nothing when the list is empty, and watches again when it gets a name', async () => {
      const { git, reads } = movingGit();
      open([], git);
      expect(host.fireWatchers('changed', '/workspace/billing-api/.git/HEAD', '/**')).toBe(0);
      await vscode.workspace.getConfiguration('ticketree').update('referenceRepos', ['billing-api']);
      await settle();
      reads.length = 0;
      expect(host.fireWatchers('changed', '/workspace/billing-api/.git/HEAD', '/**')).toBe(1);
      await settle();
      expect(readings(reads)).toBe(1);
    });
  });

  it('delivers the counter and the header of the new reading: admin-tools back on master takes the counter away and says 6 up to date', async () => {
    const { git, readings: now } = movingGit();
    open(SIX, git);
    expect(await referenceView()).toMatchObject({ description: '5 up to date, 1 needs action', badge: 1, badgeTooltip: '1 needs action' });

    now.set('/workspace/admin-tools', clone('master', 'master'));
    host.fireWatchers('changed', '/workspace/admin-tools/.git/HEAD');
    await settle();

    expect(await referenceView()).toMatchObject({ description: '6 up to date', badge: 0, badgeTooltip: '' });
    expect((await collectWorkbench(manifest)).containers[0]?.badge).toBe(0);
  });

  it('delivers the counter again when a Reference goes out of the default', async () => {
    const { git, readings: now } = movingGit();
    now.set('/workspace/admin-tools', clone('master', 'master'));
    open(SIX, git);
    expect(await referenceView()).toMatchObject({ description: '6 up to date', badge: 0 });

    now.set('/workspace/shared-types', clone('ACME-9-x', 'main'));
    host.fireWatchers('changed', '/workspace/shared-types/.git/HEAD');
    await settle();

    expect(await referenceView()).toMatchObject({ description: '5 up to date, 1 needs action', badge: 1, badgeTooltip: '1 needs action' });
  });

  it('delivers no rows and writes to the output channel when a reading breaks, as the first reading does', async () => {
    const { git: working } = movingGit();
    let breaks = false;
    const git: GitPort = { ...working, readReference: (path) => (breaks ? Promise.reject(new Error('fatal: broken')) : working.readReference(path)) };
    open(SIX, git);
    await referenceView();

    breaks = true;
    host.fireWatchers('changed', '/workspace/billing-api/.git/HEAD');
    await settle();

    expect((await referenceView()).rows).toEqual([]);
    expect(host.outputLines('Ticketree').some((line) => line.includes('fatal: broken'))).toBe(true);
  });

  it('stops reading when the extension is disposed', async () => {
    const { git, reads } = movingGit();
    const context = open(SIX, git);
    await referenceView();
    for (const subscription of context.subscriptions) subscription.dispose();
    reads.length = 0;
    host.fireWatchers('changed', '/workspace/billing-api/.git/HEAD');
    host.setWindowFocused(false);
    host.setWindowFocused(true);
    await settle();
    expect(reads).toEqual([]);
  });

  /** Turns the extension on with a reading that waits for git, and one more asked after it, with a Reference that moved since; turns it off and lets git answer. What reached git after the turning off, and what the window and the tree were told. */
  async function readingsWaitingWhenTurnedOff(queueSecond: boolean): Promise<{ asked: number; changes: number; treeChanges: number; decorations: number }> {
    const { git, readings: now } = movingGit();
    let asked = 0;
    let release: () => void = () => undefined;
    const held = new Promise<void>((resolve) => (release = resolve));
    let holding = false;
    const context = open(SIX, {
      ...git,
      readReference: async (path) => {
        asked++;
        if (holding) await held;
        return git.readReference(path);
      },
    });
    await settle();
    asked = 0;

    holding = true;
    host.fireWatchers('changed', '/workspace/docs-site/.git/HEAD');
    await vi.advanceTimersByTimeAsync(1000);
    expect(asked).toBe(1);
    if (queueSecond) {
      host.setWindowFocused(false);
      host.setWindowFocused(true);
      await vi.advanceTimersByTimeAsync(1000);
    }
    // A Reference that moved while the readings wait: a reading that came to be read would announce it.
    now.set('/workspace/billing-api', clone('develop', 'main'));
    const changes = { count: 0 };
    host.onDidChange(() => changes.count++);
    const treeChanges = { count: 0 };
    host.view(VIEW)?.provider.onDidChangeTreeData?.(() => treeChanges.count++);
    const decorations = { count: 0 };
    for (const provider of host.decorationProviders) provider.onDidChangeFileDecorations?.(() => decorations.count++);
    // Without the first one, which stops the ports: it is the reader itself that must not read, not the ports that do not answer.
    for (const subscription of context.subscriptions.slice(1)) subscription.dispose();
    release();
    await settle();
    return { asked, changes: changes.count, treeChanges: treeChanges.count, decorations: decorations.count };
  }

  it('does not ask git, nor tell the tree or the decorations, for a reading that comes to its turn after the extension was turned off', async () => {
    const alone = await readingsWaitingWhenTurnedOff(false);
    host.reset();
    host.loadConfigurationDefaults(manifest);
    const withQueued = await readingsWaitingWhenTurnedOff(true);

    expect(withQueued.asked).toBe(alone.asked);
    expect(withQueued.treeChanges).toBe(0);
    expect(withQueued.decorations).toBe(0);
    expect(withQueued.changes).toBe(alone.changes);
  });
});

describe('the Reference view, when the reading itself breaks', () => {
  beforeEach(() => {
    host.reset();
    host.loadConfigurationDefaults(manifest);
  });

  it('writes to the output channel, and delivers no rows, when the port throws', async () => {
    const git: GitPort = { ...createExampleGit('/workspace'), readReference: () => Promise.reject(new Error('fatal: broken')) };
    open(SIX, git);
    expect((await readView(VIEW, manifest)).rows).toEqual([]);
    expect(host.outputLines('Ticketree').some((line) => line.includes('fatal: broken'))).toBe(true);
  });
});

describe('the Reference view, with the real adapters and the sandbox', () => {
  const turnedOn = createTurnedOn();
  let folder: string;
  let sandbox: Sandbox;

  beforeAll(async () => {
    folder = await mkdtemp(join(tmpdir(), 'ticketree-reference-'));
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

  it('delivers admin-tools in alert and the group with the other five, with the default branch that each repo says', async () => {
    // The machine's git configuration never counts (CODING_STANDARDS.md 15).
    const git = createNodeGit({ env: { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' } });
    open(REFERENCE_REPOS, git, createNodeDisk(), [sandbox.workspace], turnedOn.start);
    const view = await readView(VIEW, manifest);
    expect(view.rows.map((row) => [row.contextValue, row.label, row.description])).toEqual([
      ['referenceAlert', 'admin-tools', 'on a Sub-task branch'],
      ['referenceGroup', 'up to date', '(5)'],
    ]);
    expect(view.rows[1]?.children.map((row) => [row.label, row.description])).toEqual([
      ['billing-api', 'main'],
      ['docs-site', 'main · shallow'],
      ['legacy-reports', 'main'],
      ['shared-types', 'main'],
      ['web-app', 'main'],
    ]);
    expect(view.description).toBe('5 up to date, 1 needs action');
    expect(view.badge).toBe(1);
  });

  it('says admin-tools is not on master when it is on no branch: the default is the one the repo says, and for admin-tools it is not main', async () => {
    const git = createNodeGit({ env: { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' } });
    const admin = sandbox.reference('admin-tools');
    await sandbox.git(admin, 'switch', '--quiet', '--detach');
    try {
      open(['admin-tools'], git, createNodeDisk(), [sandbox.workspace], turnedOn.start);
      expect(findRow((await readView(VIEW, manifest)).rows, 'admin-tools')?.description).toBe('not on master');
    } finally {
      await sandbox.git(admin, 'switch', '--quiet', 'ACME-104-audit-log');
    }
  });

  const hermetic = { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' };

  it('delivers billing-api at the top with local changes when a file of it is changed, and the others as they were', async () => {
    const billing = sandbox.reference('billing-api');
    await writeFile(join(billing, 'README.md'), '# billing-api, edited\n');
    try {
      open(REFERENCE_REPOS, createNodeGit({ env: hermetic }), createNodeDisk(), [sandbox.workspace], turnedOn.start);
      const view = await readView(VIEW, manifest);
      expect(view.rows.map((row) => [row.label, row.description])).toEqual([
        ['admin-tools', 'on a Sub-task branch'],
        ['billing-api', 'local changes'],
        ['up to date', '(4)'],
      ]);
      expect(view.description).toBe('4 up to date, 2 need action');
    } finally {
      await sandbox.git(billing, 'checkout', '--quiet', '--', 'README.md');
    }
  });

  it('delivers a name that does not exist, a plain folder and a name with a separator as not a git repo, and the view stands', async () => {
    await mkdir(join(sandbox.workspace, 'plain-folder'), { recursive: true });
    open(['billing-api', 'no-such-repo', 'plain-folder', 'libs/billing', ' ../outro'], createNodeGit({ env: hermetic }), createNodeDisk(), [sandbox.workspace], turnedOn.start);
    const view = await readView(VIEW, manifest);
    expect(view.rows.map((row) => [row.label, row.description])).toEqual([
      ['../outro', 'not a git repo'],
      ['libs/billing', 'not a git repo'],
      ['no-such-repo', 'not a git repo'],
      ['plain-folder', 'not a git repo'],
      ['up to date', '(1)'],
    ]);
    expect(host.openMessages).toEqual([]);
  });

  it('delivers each Reference as not a git repo and warns for each, when git does not run', async () => {
    const git = createNodeGit({ env: { ...hermetic, PATH: join(folder, 'no-git-here') } });
    open(['billing-api', 'web-app'], git, createNodeDisk(), [sandbox.workspace], turnedOn.start);
    const view = await readView(VIEW, manifest);
    expect(view.rows.map((row) => [row.label, row.description])).toEqual([
      ['billing-api', 'not a git repo'],
      ['web-app', 'not a git repo'],
    ]);
    expect(host.openMessages.map((message) => [message.text, message.buttons])).toEqual([
      ['Could not read the Reference billing-api.', ['Show output']],
      ['Could not read the Reference web-app.', ['Show output']],
    ]);
    expect(host.outputLines('Ticketree')[0]).toMatch(new RegExp(`^${sandbox.workspace}/billing-api: \\S`));
  });
});
