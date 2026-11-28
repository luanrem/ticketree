import { describe, expect, it } from 'vitest';
import { createExampleDisk } from '../../sim/ports/example-disk.ts';
import { createExampleGit } from '../../sim/ports/example-git.ts';
import { createMemoryDisk } from '../../sim/ports/memory-disk.ts';
import type { DiskPort } from './ports.ts';
import type { ReferenceFindings } from './reference-repos.ts';
import { DEFAULT_STORIES_SETTINGS } from './settings.ts';
import { readStoriesFolder, type StoriesModel } from './stories.ts';
import { syncWorkspaceSettings, type SettingsSaver, type WorkspaceSettingsInput } from './workspace-settings.ts';

const ROOT = '/workspace';
const STORIES = `${ROOT}/z-tickets`;
const REGISTRY = `${STORIES}/.ticketree/vscode-settings.json`;

const P101 = 'workspace/z-tickets/ACME-100/ACME-101/billing-api/**';
const P201 = 'workspace/z-tickets/ACME-200/ACME-201/web-app/**';
const P202 = 'workspace/z-tickets/ACME-200/ACME-202/shared-types/**';
const V101 = '${filename}.${extname} · 101';
const V201 = '${filename}.${extname} · 201';
const V202 = '${filename}.${extname} · 202';
const WORKTREES: Record<string, string> = { [P101]: V101, [P201]: V201, [P202]: V202 };
const REF_LABELS: Record<string, string> = {
  'workspace/billing-api/**': '${filename}.${extname} · REF/billing-api',
  'workspace/web-app/**': '${filename}.${extname} · REF/web-app',
};
const LABELS: Record<string, string> = { ...WORKTREES, ...REF_LABELS };
const LOCKS: Record<string, boolean> = { 'billing-api/**': true, 'web-app/**': true };
const BOTH: ReferenceFindings = { repos: ['billing-api', 'web-app'], failed: [] };

let cachedModel: Promise<StoriesModel> | undefined;
/** The model of the example workspace: the worktrees of ACME-101, ACME-201 and ACME-202. */
const exampleModel = (): Promise<StoriesModel> => (cachedModel ??= readStoriesFolder(createExampleDisk(ROOT), createExampleGit(ROOT), ROOT, DEFAULT_STORIES_SETTINGS));
const NO_STORIES: StoriesModel = { stories: [], otherFolders: [], diagnostics: [] };

const registryText = (labels: Record<string, string>, locks: Record<string, boolean>): string => JSON.stringify({ version: 1, customLabels: labels, readonlyInclude: locks });
const readRegistry = async (disk: DiskPort): Promise<unknown> => JSON.parse((await disk.readText(REGISTRY)) ?? 'null');

/** A disk with the example workspace on it, and the calls that write recorded in order. */
function recordingDisk(extra: Record<string, string> = {}, failOn?: string): { disk: DiskPort; calls: string[] } {
  const inner = createMemoryDisk({ ...extra });
  const calls: string[] = [];
  const disk: DiskPort = {
    ...inner,
    writeText(path, text) {
      calls.push(`disk:${path}`);
      if (failOn !== undefined && path.endsWith(failOn)) return Promise.reject(new Error('EACCES: permission denied\nmore'));
      return inner.writeText(path, text);
    },
  };
  return { disk, calls };
}

/** What the two settings were asked to hold, in order; `failing` makes one of them fail. */
function recordingSaver(calls: string[] = [], failing: { labels?: string; locks?: string } = {}): SettingsSaver & { saved: { labels: unknown[]; locks: unknown[] }; active: () => number } {
  const saved = { labels: [] as unknown[], locks: [] as unknown[] };
  let active = 0;
  let overlapped = 0;
  const save = (name: 'labels' | 'locks', fail: string | undefined) => async (value: unknown): Promise<void> => {
    active += 1;
    if (active > 1) overlapped += 1;
    calls.push(name);
    saved[name].push(value);
    // A save that is not awaited would let the next one start before this one is over.
    await Promise.resolve();
    await Promise.resolve();
    active -= 1;
    if (fail !== undefined) throw new Error(`${fail}\nmore`);
  };
  return { saveLabels: save('labels', failing.labels), saveLocks: save('locks', failing.locks), saved, active: () => overlapped };
}

async function inputOf(over: Partial<WorkspaceSettingsInput> = {}): Promise<WorkspaceSettingsInput> {
  return { stories: await exampleModel(), references: BOTH, workspaceName: 'workspace', storiesFolder: 'z-tickets', labels: undefined, locks: undefined, ...over };
}

const sync = async (disk: DiskPort, saver: SettingsSaver, over: Partial<WorkspaceSettingsInput> = {}) => syncWorkspaceSettings(disk, STORIES, await inputOf(over), saver);

describe('syncWorkspaceSettings', () => {
  it('saves the registry first, then the labels, then the locks, one at a time, and creates the state folder when it did not exist', async () => {
    const { disk, calls } = recordingDisk();
    const saver = recordingSaver(calls);
    const warnings = await sync(disk, saver);
    expect(warnings).toEqual([]);
    expect(calls).toEqual([`disk:${REGISTRY}`, 'labels', 'locks']);
    expect(saver.saved).toEqual({ labels: [LABELS], locks: [LOCKS] });
    expect(saver.active()).toBe(0);
    expect(await readRegistry(disk)).toEqual({ version: 1, customLabels: LABELS, readonlyInclude: LOCKS });
  });

  it('writes the registry once for the two settings', async () => {
    const { disk, calls } = recordingDisk();
    await sync(disk, recordingSaver());
    expect(calls).toEqual([`disk:${REGISTRY}`]);
  });

  it('writes nothing when the settings and the registry already say what they should', async () => {
    const { disk, calls } = recordingDisk({ [REGISTRY]: registryText(LABELS, LOCKS) });
    const saver = recordingSaver();
    const warnings = await sync(disk, saver, { labels: { ...LABELS }, locks: { ...LOCKS } });
    expect([warnings, calls, saver.saved]).toEqual([[], [], { labels: [], locks: [] }]);
  });

  it('creates the state folder and the file in a workspace with no Stories folder, and gives the Reference their entries', async () => {
    const { disk, calls } = recordingDisk({ [`${ROOT}/billing-api/README.md`]: '' });
    expect(await disk.list(STORIES)).toEqual([]);
    const saver = recordingSaver();
    const warnings = await sync(disk, saver, { stories: NO_STORIES });
    expect(warnings).toEqual([]);
    expect(calls).toEqual([`disk:${REGISTRY}`]);
    expect(await readRegistry(disk)).toEqual({ version: 1, customLabels: REF_LABELS, readonlyInclude: LOCKS });
    expect(saver.saved).toEqual({ labels: [REF_LABELS], locks: [LOCKS] });
  });

  it('creates neither the state folder nor the file when there is no worktree and no Reference, and does not touch the settings', async () => {
    const { disk, calls } = recordingDisk();
    const saver = recordingSaver();
    await sync(disk, saver, { stories: NO_STORIES, references: { repos: [], failed: [] } });
    expect([calls, saver.saved]).toEqual([[], { labels: [], locks: [] }]);
  });

  it('does not even read the registry when neither the Stories folder nor the Reference has been read', async () => {
    const { disk } = recordingDisk({ [REGISTRY]: 'not json' });
    const warnings = await sync(disk, recordingSaver(), { stories: undefined, references: undefined });
    expect(warnings).toEqual([]);
  });

  it('keeps the entries of the part that was not read, and writes the part that was', async () => {
    const { disk } = recordingDisk({ [REGISTRY]: registryText(LABELS, LOCKS) });
    const saver = recordingSaver();
    await sync(disk, saver, { stories: undefined, references: { repos: ['web-app'], failed: [] }, labels: { ...LABELS }, locks: { ...LOCKS } });
    expect(saver.saved.labels).toEqual([{ ...WORKTREES, 'workspace/web-app/**': REF_LABELS['workspace/web-app/**'] }]);
    expect(saver.saved.locks).toEqual([{ 'web-app/**': true }]);
    expect(await readRegistry(disk)).toEqual({ version: 1, customLabels: { ...WORKTREES, 'workspace/web-app/**': REF_LABELS['workspace/web-app/**'] }, readonlyInclude: { 'web-app/**': true } });
  });

  it('forgets in the file the entry that was edited by hand, and leaves the settings as they are', async () => {
    const { disk } = recordingDisk({ [REGISTRY]: registryText(LABELS, LOCKS) });
    const saver = recordingSaver();
    await sync(disk, saver, { labels: { ...LABELS }, locks: { ...LOCKS, 'billing-api/**': false } });
    expect(await readRegistry(disk)).toEqual({ version: 1, customLabels: LABELS, readonlyInclude: { 'web-app/**': true } });
    expect(saver.saved).toEqual({ labels: [], locks: [] });
  });

  it('reads the file of the tab labels, which has no readonlyInclude, as no lock registered, and adds the locks to it', async () => {
    const { disk } = recordingDisk({ [REGISTRY]: JSON.stringify({ version: 1, customLabels: WORKTREES }) });
    const saver = recordingSaver();
    const warnings = await sync(disk, saver, { labels: { ...WORKTREES } });
    expect(warnings).toEqual([]);
    expect(saver.saved.locks).toEqual([LOCKS]);
    expect(await readRegistry(disk)).toEqual({ version: 1, customLabels: LABELS, readonlyInclude: LOCKS });
  });

  it('keeps the entry of the user for exactly billing-api/** and writes neither it nor a registry entry for it', async () => {
    const { disk } = recordingDisk();
    const saver = recordingSaver();
    await sync(disk, saver, { locks: { 'billing-api/**': false, 'notes/**': true } });
    expect(saver.saved.locks).toEqual([{ 'billing-api/**': false, 'notes/**': true, 'web-app/**': true }]);
    expect(((await readRegistry(disk)) as { readonlyInclude: unknown }).readonlyInclude).toEqual({ 'web-app/**': true });
  });

  it.each([
    ['text that is not JSON', 'not json'],
    ['a version it does not know', '{"version":9,"customLabels":{}}'],
    ['an entry of the labels that is not text', '{"version":1,"customLabels":{"a/**":1}}'],
    ['readonlyInclude that is not an object', '{"version":1,"customLabels":{},"readonlyInclude":[]}'],
    ['a lock that is neither true nor false', '{"version":1,"customLabels":{},"readonlyInclude":{"a/**":"yes"}}'],
  ])('warns that it could not read the tab labels and the Reference locks, and touches neither setting nor the file, when the file holds %s', async (_what, text) => {
    const { disk, calls } = recordingDisk({ [REGISTRY]: text });
    const saver = recordingSaver();
    const warnings = await sync(disk, saver, { labels: { 'mine/**': 'x' }, locks: { 'mine/**': true } });
    expect(warnings.map((warning) => [warning.text, warning.button])).toEqual([
      ['Could not read the tab labels.', 'Show output'],
      ['Could not read the Reference locks.', 'Show output'],
    ]);
    expect(warnings.every((warning) => warning.outputLine.startsWith(`${REGISTRY}: `) && !warning.outputLine.includes('\n'))).toBe(true);
    expect([calls, saver.saved]).toEqual([[], { labels: [], locks: [] }]);
    expect(await disk.readText(REGISTRY)).toBe(text);
  });

  it('warns that it could not read the tab labels and the Reference locks when the disk cannot read the file, and touches nothing', async () => {
    // A folder where the file should be cannot be read as text.
    const { disk, calls } = recordingDisk({ [`${REGISTRY}/x`]: '' });
    const saver = recordingSaver();
    const warnings = await sync(disk, saver);
    expect(warnings.map((warning) => warning.text)).toEqual(['Could not read the tab labels.', 'Could not read the Reference locks.']);
    expect(warnings[1]?.outputLine).toContain('EISDIR');
    expect([calls, saver.saved]).toEqual([[], { labels: [], locks: [] }]);
  });

  it('does not reject when the disk fails in a way it did not promise to, and gives the notices instead', async () => {
    const { disk } = recordingDisk();
    const broken: DiskPort = { ...disk, tryReadText: () => Promise.reject(new Error('boom\nmore')) };
    const warnings = await sync(broken, recordingSaver());
    expect(warnings).toEqual([
      { text: 'Could not save the tab labels.', button: 'Show output', outputLine: `${REGISTRY}: boom` },
      { text: 'Could not save the Reference locks.', button: 'Show output', outputLine: `${REGISTRY}: boom` },
    ]);
  });

  it('warns that it could not save the tab labels and the Reference locks, with the first line of the error, when the registry cannot be written, and writes neither setting', async () => {
    const { disk } = recordingDisk({}, 'vscode-settings.json');
    const saver = recordingSaver();
    const warnings = await sync(disk, saver);
    expect(warnings).toEqual([
      { text: 'Could not save the tab labels.', button: 'Show output', outputLine: `${REGISTRY}: EACCES: permission denied` },
      { text: 'Could not save the Reference locks.', button: 'Show output', outputLine: `${REGISTRY}: EACCES: permission denied` },
    ]);
    expect(saver.saved).toEqual({ labels: [], locks: [] });
  });

  it('warns only about the tab labels when the registry cannot be written and only the labels had something to register', async () => {
    const { disk } = recordingDisk({ [REGISTRY]: registryText({ [P101]: V101 }, LOCKS) }, 'vscode-settings.json');
    const saver = recordingSaver();
    const warnings = await sync(disk, saver, { labels: { [P101]: V101 }, locks: { ...LOCKS }, references: BOTH, stories: await exampleModel() });
    expect(warnings.map((warning) => warning.text)).toEqual(['Could not save the tab labels.']);
    expect(saver.saved.locks).toEqual([]);
  });

  it('warns that it could not save the tab labels when their setting cannot be written, still saves the locks, and writes the labels again on the next reading', async () => {
    const { disk } = recordingDisk();
    const failing = recordingSaver([], { labels: 'settings.json is read-only' });
    const first = await sync(disk, failing);
    expect(first).toEqual([{ text: 'Could not save the tab labels.', button: 'Show output', outputLine: 'workbench.editor.customLabels.patterns: settings.json is read-only' }]);
    expect(failing.saved.locks).toEqual([LOCKS]);

    // The registry has the entries and the settings do not: the entries come back, and the locks are already there.
    const working = recordingSaver();
    const second = await sync(disk, working, { locks: { ...LOCKS } });
    expect(second).toEqual([]);
    expect(working.saved).toEqual({ labels: [LABELS], locks: [] });
  });

  it('warns that it could not save the Reference locks when their setting cannot be written, with the first line of the error, and writes them again on the next reading', async () => {
    const { disk } = recordingDisk();
    const failing = recordingSaver([], { locks: 'settings.json is read-only' });
    const first = await sync(disk, failing);
    expect(first).toEqual([{ text: 'Could not save the Reference locks.', button: 'Show output', outputLine: 'files.readonlyInclude: settings.json is read-only' }]);

    const working = recordingSaver();
    const second = await sync(disk, working, { labels: { ...LABELS } });
    expect(second).toEqual([]);
    expect(working.saved).toEqual({ labels: [], locks: [LOCKS] });
  });
});
