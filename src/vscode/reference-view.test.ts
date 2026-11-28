import * as vscode from 'vscode';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { mkdtemp, rm } from 'node:fs/promises';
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
import { host } from '../../sim/vscode/host.ts';
import type { DiskPort, GitPort, ReferenceReading } from '../core/ports.ts';
import { createNodeDisk } from '../node/disk.ts';
import { createNodeGit } from '../node/git.ts';
import { start } from './start.ts';

const VIEW = 'ticketree.reference';
const SIX = EXAMPLE_REFERENCES.map(({ name }) => name);

function open(list: unknown, git: GitPort = createExampleGit('/workspace'), disk: DiskPort = createExampleDisk('/workspace'), folders = ['/workspace']): vscode.ExtensionContext {
  host.setWorkspaceFolders(folders);
  host.setConfiguration({ 'ticketree.referenceRepos': list });
  const context = host.createContext();
  start(context, { disk, git });
  return context;
}

function clone(branch: string, defaultBranch: string, shallow = false): ReferenceReading {
  return { kind: 'repo', branch: { kind: 'branch', name: branch }, defaultBranch, shallow };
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

  it('registers the Reference view of the manifest next to the Stories view', () => {
    open(SIX);
    expect(host.views.map((view) => view.viewId)).toEqual(['ticketree.stories', VIEW]);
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
    expect(withManifest.welcome).toEqual([{ text: 'No Reference repos configured.' }, { text: 'Open settings', command: 'workbench.action.openSettings' }]);
  });

  it('delivers no rows when the setting has the default of the manifest, which is the empty list', async () => {
    host.setWorkspaceFolders(['/workspace']);
    start(host.createContext(), { disk: createExampleDisk('/workspace'), git: createExampleGit('/workspace') });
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
    start(host.createContext(), { disk: createMemoryDisk({}), git: createExampleGit('/workspace') });
    expect((await referenceView()).rows).toEqual([]);
  });

  it('delivers no row with a command, so a click only selects it', async () => {
    open(SIX);
    const rows = (await readView(VIEW, manifest)).rows;
    const all = [...rows, ...rows.flatMap((row) => row.children)];
    expect(all).toHaveLength(7);
    expect(all.map((row) => row.command)).toEqual(Array(7).fill(''));
    expect(all.flatMap((row) => row.actions)).toEqual([]);
  });

  it('gives the label of a row in alert its color through a decoration at the address of the row, and no other row', async () => {
    open(SIX);
    const view = await readView(VIEW, manifest);
    expect(view.rows.map((row) => row.labelColor)).toEqual(['list.errorForeground', '']);
    expect(view.rows[1]?.children.map((row) => row.labelColor)).toEqual(Array(5).fill(''));
  });

  it('decorates no address of another scheme, and no address of a row that is not there', async () => {
    open(SIX);
    const token = { isCancellationRequested: false, onCancellationRequested: () => ({ dispose: () => undefined }) } as unknown as vscode.CancellationToken;
    await readView(VIEW, manifest);
    for (const uri of [vscode.Uri.file('/workspace/admin-tools/README.md'), vscode.Uri.from({ scheme: 'ticketree', path: '/referenceAlert:missing' })]) {
      for (const provider of host.decorationProviders) expect(await provider.provideFileDecoration(uri, token)).toBeUndefined();
    }
  });

  it('writes to the output channel, and delivers no rows, when git fails on a clone', async () => {
    const git: GitPort = { ...createExampleGit('/workspace'), readReference: () => Promise.reject(new Error('fatal: broken')) };
    open(SIX, git);
    expect((await readView(VIEW, manifest)).rows).toEqual([]);
    expect(host.outputLines('Ticketree').some((line) => line.includes('fatal: broken'))).toBe(true);
  });
});

describe('the Reference view, with the real adapters and the sandbox', () => {
  let folder: string;
  let sandbox: Sandbox;

  beforeAll(async () => {
    folder = await mkdtemp(join(tmpdir(), 'ticketree-reference-'));
    sandbox = await buildSandbox(join(folder, 'sandbox'));
  });

  afterAll(async () => {
    await rm(folder, { recursive: true, force: true });
  });

  beforeEach(() => {
    host.reset();
    host.loadConfigurationDefaults(manifest);
  });

  it('delivers admin-tools in alert and the group with the other five, with the default branch that each repo says', async () => {
    // The machine's git configuration never counts (CODING_STANDARDS.md 15).
    const git = createNodeGit({ env: { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' } });
    open(REFERENCE_REPOS, git, createNodeDisk(), [sandbox.workspace]);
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
      open(['admin-tools'], git, createNodeDisk(), [sandbox.workspace]);
      expect(findRow((await readView(VIEW, manifest)).rows, 'admin-tools')?.description).toBe('not on master');
    } finally {
      await sandbox.git(admin, 'switch', '--quiet', 'ACME-104-audit-log');
    }
  });
});
