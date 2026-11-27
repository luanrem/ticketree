import { beforeEach, describe, expect, it } from 'vitest';
import manifest from '../../package.json';
import { findRow, readView, collectWorkbench, type RowSnapshot } from '../../sim/host/snapshot.ts';
import { createExampleDisk } from '../../sim/ports/example-disk.ts';
import { createMemoryDisk } from '../../sim/ports/memory-disk.ts';
import { host } from '../../sim/vscode/host.ts';
import type { DiskPort } from '../core/ports.ts';
import { start } from './start.ts';

const VIEW = 'ticketree.stories';

function open(disk: DiskPort = createExampleDisk('/workspace'), folders = ['/workspace']): void {
  host.setWorkspaceFolders(folders);
  start(host.createContext(), { disk });
}

describe('the Stories view', () => {
  beforeEach(() => {
    host.reset();
    host.loadConfigurationDefaults(manifest);
  });

  it('registers the view of the manifest', () => {
    open();
    expect(host.views.map((view) => view.viewId)).toEqual([VIEW]);
  });

  it('delivers the Story ACME-100 with its label, highlight, icon and kind', async () => {
    open();
    const view = await readView(VIEW, manifest);
    expect(findRow(view.rows, '100 Late fees on invoices')).toMatchObject({
      label: '100 Late fees on invoices',
      highlights: [[0, 3]],
      icon: 'circle-filled',
      iconColor: 'charts.blue',
      contextValue: 'story',
    });
  });

  it('delivers the tooltip of the Story ACME-100 in two lines', async () => {
    open();
    const view = await readView(VIEW, manifest);
    expect(findRow(view.rows, '100 Late fees on invoices')?.tooltip.split('\n')).toEqual(['ACME-100 Late fees on invoices', 'In Progress, as of 2026-11-20']);
  });

  it('delivers four rows at the first level, the last of them Other folders', async () => {
    open();
    const view = await readView(VIEW, manifest);
    expect(view.rows.map((row) => row.contextValue)).toEqual(['story', 'story', 'story', 'otherFolders']);
    expect(view.message).toBe('');
  });

  it('delivers Other folders last, closed, with the count and the folder names in alphabetical order', async () => {
    open();
    const workbench = await collectWorkbench(manifest);
    const rows = workbench.containers[0]?.views[0]?.rows ?? [];
    const other = rows[rows.length - 1] as RowSnapshot;
    expect(other).toMatchObject({ label: 'Other folders', description: '(3)', icon: 'folder', collapsible: 'collapsed', contextValue: 'otherFolders' });

    const opened = await readView(VIEW, manifest);
    const children = findRow(opened.rows, 'Other folders')?.children;
    expect(children?.map((row) => row.label)).toEqual(['_retro', 'OPS-7', 'scratch']);
    expect(children?.map((row) => [row.icon, row.contextValue, row.collapsible])).toEqual(Array(3).fill(['folder', 'otherFolder', 'none']));
  });

  it('delivers a Story with no arrow while it has no children', async () => {
    open();
    const workbench = await collectWorkbench(manifest);
    expect(workbench.containers[0]?.views[0]?.rows[0]).toMatchObject({ collapsible: 'none', children: [] });
  });

  it('shows the message and no rows when the Stories folder is empty', async () => {
    open(createMemoryDisk({ '/workspace/z-tickets/': '' }));
    expect(await readView(VIEW, manifest)).toMatchObject({ rows: [], message: 'No Stories found in z-tickets.' });
  });

  it('shows the message and no rows when the Stories folder does not exist', async () => {
    open(createMemoryDisk({ '/workspace/web-app/package.json': '{}' }));
    expect(await readView(VIEW, manifest)).toMatchObject({ rows: [], message: 'No Stories found in z-tickets.' });
  });

  it('shows the message and no rows when no folder is open in the window', async () => {
    open(createExampleDisk('/workspace'), []);
    expect(await readView(VIEW, manifest)).toMatchObject({ rows: [], message: 'No Stories found in z-tickets.' });
  });

  it('does not turn a failure to read the Stories folder into the empty message, and writes the detail to the Ticketree output channel', async () => {
    const failing: DiskPort = {
      list: () => Promise.reject(new Error("EACCES: permission denied, scandir '/workspace/z-tickets'")),
      readText: () => Promise.resolve(undefined),
    };
    open(failing);
    const view = await readView(VIEW, manifest);
    expect(view.rows).toEqual([]);
    expect(view.message).toBe('');
    expect(host.outputLines('Ticketree')).toEqual(["Could not read z-tickets: EACCES: permission denied, scandir '/workspace/z-tickets'"]);
  });

  it('shows the rows again, with no leftover message, once the Stories folder can be read', async () => {
    let broken = true;
    const base = createExampleDisk('/workspace');
    const disk: DiskPort = {
      list: (path) => (broken ? Promise.reject(new Error('EIO')) : base.list(path)),
      readText: (path) => base.readText(path),
    };
    open(disk);
    expect((await readView(VIEW, manifest)).rows).toEqual([]);
    broken = false;
    expect(await readView(VIEW, manifest)).toMatchObject({ message: '' });
    expect((await readView(VIEW, manifest)).rows).toHaveLength(4);
  });

  it('reads the first folder of the workspace', async () => {
    open(createExampleDisk('/workspace'), ['/workspace', '/other']);
    expect((await readView(VIEW, manifest)).rows).toHaveLength(4);
  });

  it('names the Stories folder of the settings in the message', async () => {
    host.setConfiguration({ 'ticketree.storiesFolder': 'work' });
    open();
    expect(await readView(VIEW, manifest)).toMatchObject({ rows: [], message: 'No Stories found in work.' });
  });

  it('takes the issue types of the settings for the Stories', async () => {
    host.setConfiguration({ 'ticketree.storyIssueTypes': ['Story', 'Task'] });
    open();
    const view = await readView(VIEW, manifest);
    expect(view.rows.map((row) => row.label)).toContain('7 Rotate the report logs');
    expect(findRow(view.rows, 'Other folders')?.description).toBe('(2)');
  });

  it('takes the plan folder of the settings to tell a ticket without a parent from a new Story', async () => {
    host.setConfiguration({ 'ticketree.plan.folder': 'plan' });
    open(createMemoryDisk({ '/workspace/z-tickets/ACME-9/plan/01-first.md': '# 01', '/workspace/z-tickets/ACME-8/tickets/01-first.md': '# 01' }));
    const view = await readView(VIEW, manifest);
    expect(view.rows.map((row) => row.label)).toEqual(['8', 'Other folders']);
  });

  it('reads the folder again each time the tree asks for its rows, so that a new folder shows up', async () => {
    const files: Record<string, string> = { '/workspace/z-tickets/ACME-1/': '' };
    const disk: DiskPort = { list: (path) => createMemoryDisk(files).list(path), readText: (path) => createMemoryDisk(files).readText(path) };
    open(disk);
    expect((await readView(VIEW, manifest)).rows.map((row) => row.label)).toEqual(['1']);
    files['/workspace/z-tickets/ACME-2/'] = '';
    expect((await readView(VIEW, manifest)).rows.map((row) => row.label)).toEqual(['1', '2']);
  });
});

describe('the Stories view, asking for the rows again and again', () => {
  beforeEach(() => {
    host.reset();
    host.loadConfigurationDefaults(manifest);
  });

  it('does not announce a change by itself when the message stays the same', async () => {
    open(createMemoryDisk({ '/workspace/z-tickets/': '' }));
    await readView(VIEW, manifest);
    let changes = 0;
    host.onDidChange(() => changes++);
    await readView(VIEW, manifest);
    expect(changes).toBe(0);
  });
});
