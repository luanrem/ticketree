import { describe, expect, it } from 'vitest';
import { createExampleDisk } from '../../sim/ports/example-disk.ts';
import { createExampleGit } from '../../sim/ports/example-git.ts';
import { createMemoryDisk } from '../../sim/ports/memory-disk.ts';
import type { DiskPort } from './ports.ts';
import type { ReferenceFindings } from './reference-repos.ts';
import { DEFAULT_STORIES_SETTINGS } from './settings.ts';
import { readStoriesFolder, type StoriesModel } from './stories.ts';
import { shouldWriteSettings, syncWorkspaceSettings, type SettingsSaver, type WorkspaceSettingsInput } from './workspace-settings.ts';

const ROOT = '/workspace';
const STORIES = `${ROOT}/z-tickets`;
const REGISTRY = `${STORIES}/.ticketree/vscode-settings.json`;
const SETTINGS_FILE = `${ROOT}/.vscode/settings.json`;
const UNSAVED_TEXT = 'Could not save the workspace settings. Save .vscode/settings.json and Ticketree tries again.';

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

/** A disk with the Stories folder on it, unless `storiesFolder` is false, and the calls that write recorded in order. */
function recordingDisk(extra: Record<string, string> = {}, failOn?: string, storiesFolder = true): { disk: DiskPort; calls: string[] } {
  const inner = createMemoryDisk({ ...(storiesFolder ? { [`${STORIES}/`]: '' } : {}), ...extra });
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

/** What the two settings were asked to hold, in order; `failing` makes one of them fail, and `unsavedFile` is the settings file the editor has open with unsaved changes. */
function recordingSaver(
  calls: string[] = [],
  failing: { labels?: string; locks?: string; unsavedFile?: string } = {},
): SettingsSaver & { saved: { labels: unknown[]; locks: unknown[] }; active: () => number } {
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
  return { saveLabels: save('labels', failing.labels), saveLocks: save('locks', failing.locks), unsavedSettingsFile: () => failing.unsavedFile, saved, active: () => overlapped };
}

async function inputOf(over: Partial<WorkspaceSettingsInput> = {}): Promise<WorkspaceSettingsInput> {
  return { stories: await exampleModel(), references: BOTH, workspaceName: 'workspace', storiesFolder: 'z-tickets', ownedEntriesFolder: 'z-tickets', labels: undefined, locks: undefined, ...over };
}

const syncResult = async (disk: DiskPort, saver: SettingsSaver, over: Partial<WorkspaceSettingsInput> = {}) => syncWorkspaceSettings(disk, ROOT, await inputOf(over), saver);
const sync = async (disk: DiskPort, saver: SettingsSaver, over: Partial<WorkspaceSettingsInput> = {}) => (await syncResult(disk, saver, over)).warnings;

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

  it('writes nothing and asks nothing of the settings in a workspace with no Stories folder, on a reading of the Stories folder and on one of the Reference', async () => {
    const { disk, calls } = recordingDisk({ [`${ROOT}/billing-api/README.md`]: '' }, undefined, false);
    const saver = recordingSaver();
    const afterStories = await syncResult(disk, saver, { stories: NO_STORIES });
    const afterReference = await syncResult(disk, saver, { stories: undefined });
    expect([afterStories, afterReference]).toEqual([{ warnings: [], waitsForSave: false, ownedEntriesFolder: 'z-tickets' }, { warnings: [], waitsForSave: false, ownedEntriesFolder: 'z-tickets' }]);
    expect([calls, saver.saved]).toEqual([[], { labels: [], locks: [] }]);
    expect(await disk.isDirectory(STORIES)).toBe(false);
  });

  it('counts a file with the name of the Stories folder as no Stories folder, and writes nothing', async () => {
    const { disk, calls } = recordingDisk({ [STORIES]: 'not a folder' }, undefined, false);
    const saver = recordingSaver();
    const warnings = await sync(disk, saver, { stories: NO_STORIES });
    expect([warnings, calls, saver.saved]).toEqual([[], [], { labels: [], locks: [] }]);
  });

  it('leaves the entries the settings already hold as they are with no Stories folder, because without the registry it cannot tell which are its own', async () => {
    const { disk, calls } = recordingDisk({}, undefined, false);
    const saver = recordingSaver();
    const warnings = await sync(disk, saver, { stories: NO_STORIES, labels: { [P101]: V101, 'old/**': 'mine' }, locks: { 'gone/**': true } });
    expect([warnings, calls, saver.saved]).toEqual([[], [], { labels: [], locks: [] }]);
  });

  it('writes as before once the Stories folder is there, with the registry in it', async () => {
    const { disk, calls } = recordingDisk({}, undefined, false);
    const saver = recordingSaver();
    await sync(disk, saver, { stories: NO_STORIES });
    await disk.createFolder(STORIES);
    const warnings = await sync(disk, saver, { stories: NO_STORIES });
    expect(warnings).toEqual([]);
    expect(calls).toEqual([`disk:${REGISTRY}`]);
    expect(await readRegistry(disk)).toEqual({ version: 1, customLabels: REF_LABELS, readonlyInclude: LOCKS });
    expect(saver.saved).toEqual({ labels: [REF_LABELS], locks: [LOCKS] });
  });

  it('does not ask the disk for the Stories folder when the registry is there', async () => {
    const { disk } = recordingDisk({ [REGISTRY]: registryText(LABELS, LOCKS) });
    const asked: string[] = [];
    const watched: DiskPort = { ...disk, isDirectory: (path) => (asked.push(path), disk.isDirectory(path)) };
    await sync(watched, recordingSaver(), { labels: { ...LABELS }, locks: { ...LOCKS } });
    expect(asked).toEqual([]);
  });

  it('gives the notices of what it did not expect when the disk cannot tell whether the Stories folder is there', async () => {
    const { disk, calls } = recordingDisk({}, undefined, false);
    const broken: DiskPort = { ...disk, isDirectory: () => Promise.reject(new Error('EACCES: permission denied\nmore')) };
    const saver = recordingSaver();
    const warnings = await sync(broken, saver, { stories: NO_STORIES });
    expect(warnings).toEqual([
      { text: 'Could not save the tab labels.', button: 'Show output', outputLine: `${REGISTRY}: EACCES: permission denied` },
      { text: 'Could not save the Reference locks.', button: 'Show output', outputLine: `${REGISTRY}: EACCES: permission denied` },
    ]);
    expect([calls, saver.saved]).toEqual([[], { labels: [], locks: [] }]);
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

  it('puts only the first line with text of the JSON error in the output line of both notices, when the file holds invalid JSON of two lines', async () => {
    const { disk } = recordingDisk({ [REGISTRY]: 'x \r\nmore' });
    const warnings = await sync(disk, recordingSaver());
    expect(warnings.map((warning) => warning.outputLine)).toEqual(Array(2).fill(`${REGISTRY}: not valid JSON: Unexpected token 'x', "x`));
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

  it('writes the first line with text of the error when the settings cannot be saved, for the labels and for the locks', async () => {
    const { disk } = recordingDisk();
    const blank: SettingsSaver = { ...recordingSaver(), saveLabels: () => Promise.reject(new Error('\n  settings.json is read-only  \r\nmore')), saveLocks: () => Promise.reject(new Error('\n  files are read-only  \r\nmore')) };
    const warnings = await sync(disk, blank);
    expect(warnings.map((warning) => warning.outputLine)).toEqual(['workbench.editor.customLabels.patterns: settings.json is read-only', 'files.readonlyInclude: files are read-only']);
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

describe('syncWorkspaceSettings with the settings file open and unsaved', () => {
  const unsavedWarning = { text: UNSAVED_TEXT, button: 'Show output', outputLine: `${SETTINGS_FILE}: unsaved changes` };

  it('gives one notice for both settings, with the path of the file in the output line, and waits, when the labels are refused with the file unsaved', async () => {
    const { disk } = recordingDisk();
    const saver = recordingSaver([], { labels: 'settings.json is read-only', unsavedFile: SETTINGS_FILE });
    const result = await syncResult(disk, saver);
    expect(result).toEqual({ warnings: [unsavedWarning], waitsForSave: true, ownedEntriesFolder: 'z-tickets' });
  });

  it('does not try the locks after the labels were refused with the file unsaved', async () => {
    const { disk } = recordingDisk();
    const saver = recordingSaver([], { labels: 'refused', unsavedFile: SETTINGS_FILE });
    await sync(disk, saver);
    expect(saver.saved.locks).toEqual([]);
  });

  it('gives only the new notice when the labels were saved and the locks were refused with the file unsaved', async () => {
    const { disk } = recordingDisk();
    const saver = recordingSaver([], { locks: 'refused', unsavedFile: SETTINGS_FILE });
    const result = await syncResult(disk, saver);
    expect(saver.saved.labels).toEqual([LABELS]);
    expect(result).toEqual({ warnings: [unsavedWarning], waitsForSave: true, ownedEntriesFolder: 'z-tickets' });
  });

  it('recognises the case by the open file and not by the text of the error, which VS Code gives in the language of the user', async () => {
    const { disk } = recordingDisk();
    const unsaved = await syncResult(disk, recordingSaver([], { locks: 'No se puede escribir en la configuración', unsavedFile: SETTINGS_FILE }));
    expect(unsaved.warnings).toEqual([unsavedWarning]);
    const text = 'Unable to write into workspace settings because the file has unsaved changes. Please save the workspace settings file first and then try again.';
    const saved = await sync(recordingDisk().disk, recordingSaver([], { locks: text }));
    expect(saved.map((warning) => warning.text)).toEqual(['Could not save the Reference locks.']);
  });

  it('gives the notices of today and does not wait when the settings are refused and the file is not open with unsaved changes', async () => {
    const { disk } = recordingDisk();
    const result = await syncResult(disk, recordingSaver([], { labels: 'a', locks: 'b' }));
    expect(result.warnings.map((warning) => warning.text)).toEqual(['Could not save the tab labels.', 'Could not save the Reference locks.']);
    expect(result.waitsForSave).toBe(false);
  });

  it('does not wait, and does not warn, when nothing is refused although the file is open with unsaved changes', async () => {
    const { disk } = recordingDisk();
    const saver = recordingSaver([], { unsavedFile: SETTINGS_FILE });
    expect(await syncResult(disk, saver)).toEqual({ warnings: [], waitsForSave: false, ownedEntriesFolder: 'z-tickets' });
    expect(saver.saved).toEqual({ labels: [LABELS], locks: [LOCKS] });
  });

  it('keeps the notice of the registry that could not be saved, which is another failure, next to the new one', async () => {
    const { disk } = recordingDisk({ [REGISTRY]: registryText({ [P101]: V101 }, LOCKS) }, 'vscode-settings.json');
    const saver = recordingSaver([], { locks: 'refused', unsavedFile: SETTINGS_FILE });
    const result = await syncResult(disk, saver, { labels: { [P101]: V101 } });
    expect(result.warnings.map((warning) => warning.text)).toEqual(['Could not save the tab labels.', UNSAVED_TEXT]);
    expect(result.waitsForSave).toBe(true);
  });

  it('does not wait after a run that has nothing to read', async () => {
    const { disk } = recordingDisk();
    expect(await syncResult(disk, recordingSaver(), { stories: undefined, references: undefined })).toEqual({ warnings: [], waitsForSave: false, ownedEntriesFolder: 'z-tickets' });
  });
});

describe('syncWorkspaceSettings when the Stories folder changes', () => {
  const NEW = `${ROOT}/work-items`;
  const NEW_REGISTRY = `${NEW}/.ticketree/vscode-settings.json`;
  const REF_ONLY: Record<string, string> = REF_LABELS;
  const readAt = async (disk: DiskPort, path: string): Promise<unknown> => JSON.parse((await disk.readText(path)) ?? 'null');
  /** The input of a reading after the change: nothing found in `work-items` yet, and the settings as the extension left them with `z-tickets`. */
  const moved = async (over: Partial<WorkspaceSettingsInput> = {}) => inputOf({ stories: NO_STORIES, storiesFolder: 'work-items', ownedEntriesFolder: 'z-tickets', labels: { ...LABELS }, locks: { ...LOCKS }, ...over });

  it('keeps the lock of billing-api as its own after the change, carries the registry to the new folder and gives back the new folder', async () => {
    const { disk } = recordingDisk({ [REGISTRY]: registryText(LABELS, LOCKS), [`${NEW}/`]: '' });
    const saver = recordingSaver();
    const result = await syncWorkspaceSettings(disk, ROOT, await moved(), saver);
    expect(result).toEqual({ warnings: [], waitsForSave: false, ownedEntriesFolder: 'work-items' });
    expect(saver.saved.locks).toEqual([]);
    expect(((await readAt(disk, NEW_REGISTRY)) as { readonlyInclude: unknown }).readonlyInclude).toEqual(LOCKS);

    const later = recordingSaver();
    await syncWorkspaceSettings(disk, ROOT, await moved({ references: { repos: ['web-app'], failed: [] }, ownedEntriesFolder: result.ownedEntriesFolder }), later);
    expect(later.saved.locks).toEqual([{ 'web-app/**': true }]);
  });

  it('takes out the labels of the worktrees of z-tickets on the reading of work-items', async () => {
    const { disk } = recordingDisk({ [REGISTRY]: registryText(LABELS, LOCKS), [`${NEW}/`]: '' });
    const saver = recordingSaver();
    await syncWorkspaceSettings(disk, ROOT, await moved(), saver);
    expect(saver.saved.labels).toEqual([REF_ONLY]);
    expect(await readAt(disk, NEW_REGISTRY)).toEqual({ version: 1, customLabels: REF_ONLY, readonlyInclude: LOCKS });
  });

  it('joins the registry of z-tickets with the one work-items already has, and the one of z-tickets wins where both have the same pattern', async () => {
    const WEB_LABEL = 'workspace/web-app/**';
    const { disk } = recordingDisk({
      [REGISTRY]: registryText({ [WEB_LABEL]: REF_LABELS[WEB_LABEL]! }, { 'billing-api/**': true }),
      [NEW_REGISTRY]: registryText({ [WEB_LABEL]: 'an older label' }, { 'web-app/**': true }),
    });
    const saver = recordingSaver();
    const settingsLabels = { [WEB_LABEL]: REF_LABELS[WEB_LABEL] };
    const result = await syncWorkspaceSettings(disk, ROOT, await moved({ references: { repos: ['billing-api'], failed: [] }, labels: settingsLabels }), saver);
    expect(result.ownedEntriesFolder).toBe('work-items');
    // The lock of web-app was registered in work-items, and the label of web-app in z-tickets with the value the settings hold: both are its own.
    expect(saver.saved.locks).toEqual([{ 'billing-api/**': true }]);
    expect(saver.saved.labels).toEqual([{ 'workspace/billing-api/**': REF_LABELS['workspace/billing-api/**'] }]);
  });

  it('leaves the registry of z-tickets as it was on the disk', async () => {
    const before = registryText(LABELS, LOCKS);
    const { disk, calls } = recordingDisk({ [REGISTRY]: before, [`${NEW}/`]: '' });
    await syncWorkspaceSettings(disk, ROOT, await moved({ references: { repos: ['web-app'], failed: [] } }), recordingSaver());
    expect(await disk.readText(REGISTRY)).toBe(before);
    expect(calls).toEqual([`disk:${NEW_REGISTRY}`]);
  });

  it('gives the two notices of today with the path of the registry of z-tickets when it cannot be read, writes nothing, and goes on from nothing once it is deleted', async () => {
    const { disk, calls } = recordingDisk({ [REGISTRY]: 'not json', [`${NEW}/`]: '' });
    const saver = recordingSaver();
    const result = await syncWorkspaceSettings(disk, ROOT, await moved(), saver);
    expect(result.warnings.map((warning) => warning.text)).toEqual(['Could not read the tab labels.', 'Could not read the Reference locks.']);
    expect(result.warnings.every((warning) => warning.outputLine.startsWith(`${REGISTRY}: not valid JSON`))).toBe(true);
    expect(result.ownedEntriesFolder).toBe('z-tickets');
    expect([calls, saver.saved]).toEqual([[], { labels: [], locks: [] }]);

    // The same workspace once the file is deleted by hand.
    const deleted = recordingDisk({ [`${NEW}/`]: '' }).disk;
    const after = await syncWorkspaceSettings(deleted, ROOT, await moved({ ownedEntriesFolder: result.ownedEntriesFolder }), recordingSaver());
    expect(after).toEqual({ warnings: [], waitsForSave: false, ownedEntriesFolder: 'work-items' });
  });

  it('goes on with the registry of work-items, as today, when z-tickets has none', async () => {
    const { disk } = recordingDisk({ [NEW_REGISTRY]: registryText(REF_ONLY, LOCKS) });
    const saver = recordingSaver();
    const result = await syncWorkspaceSettings(disk, ROOT, await moved({ labels: { ...REF_ONLY } }), saver);
    expect(result).toEqual({ warnings: [], waitsForSave: false, ownedEntriesFolder: 'work-items' });
    expect(saver.saved).toEqual({ labels: [], locks: [] });
  });

  it('writes nothing and keeps z-tickets while work-items is not there, and carries the registry once it is', async () => {
    const { disk, calls } = recordingDisk({ [REGISTRY]: registryText(LABELS, LOCKS) });
    const saver = recordingSaver();
    const before = await syncWorkspaceSettings(disk, ROOT, await moved(), saver);
    expect(before).toEqual({ warnings: [], waitsForSave: false, ownedEntriesFolder: 'z-tickets' });
    expect([calls, saver.saved]).toEqual([[], { labels: [], locks: [] }]);

    await disk.createFolder(NEW);
    const after = await syncWorkspaceSettings(disk, ROOT, await moved(), saver);
    expect(after.ownedEntriesFolder).toBe('work-items');
    expect(await readAt(disk, NEW_REGISTRY)).toEqual({ version: 1, customLabels: REF_ONLY, readonlyInclude: LOCKS });
  });

  it('reads no other folder when it never kept one, and gives back the folder now', async () => {
    const { disk } = recordingDisk({ [REGISTRY]: registryText(LABELS, LOCKS), [`${NEW}/`]: '' });
    const read: string[] = [];
    const watched: DiskPort = { ...disk, tryReadText: (path) => (read.push(path), disk.tryReadText(path)) };
    const saver = recordingSaver();
    const result = await syncWorkspaceSettings(watched, ROOT, await moved({ ownedEntriesFolder: undefined }), saver);
    expect(read).toEqual([NEW_REGISTRY]);
    expect(result).toEqual({ warnings: [], waitsForSave: false, ownedEntriesFolder: 'work-items' });
    // Without the registry of z-tickets, the locks it wrote count as the user's.
    expect(saver.saved.locks).toEqual([]);
  });

  it('gives the notices of today and keeps z-tickets when the registry cannot be written in work-items, and writes neither setting', async () => {
    const { disk } = recordingDisk({ [REGISTRY]: registryText(LABELS, LOCKS), [`${NEW}/`]: '' }, 'work-items/.ticketree/vscode-settings.json');
    const saver = recordingSaver();
    const result = await syncWorkspaceSettings(disk, ROOT, await moved(), saver);
    expect(result).toEqual({
      warnings: [
        { text: 'Could not save the tab labels.', button: 'Show output', outputLine: `${NEW_REGISTRY}: EACCES: permission denied` },
        { text: 'Could not save the Reference locks.', button: 'Show output', outputLine: `${NEW_REGISTRY}: EACCES: permission denied` },
      ],
      waitsForSave: false,
      ownedEntriesFolder: 'z-tickets',
    });
    expect(saver.saved).toEqual({ labels: [], locks: [] });
  });

  it('writes the carried registry in work-items even when the settings need no change', async () => {
    const { disk, calls } = recordingDisk({ [REGISTRY]: registryText(REF_ONLY, LOCKS), [`${NEW}/`]: '' });
    const saver = recordingSaver(calls);
    const result = await syncWorkspaceSettings(disk, ROOT, await moved({ labels: { ...REF_ONLY } }), saver);
    expect(calls).toEqual([`disk:${NEW_REGISTRY}`]);
    expect(result.ownedEntriesFolder).toBe('work-items');
    expect(await readAt(disk, NEW_REGISTRY)).toEqual({ version: 1, customLabels: REF_ONLY, readonlyInclude: LOCKS });
  });
});

describe('shouldWriteSettings', () => {
  it('writes on a reading when it is not waiting, whether the file is unsaved or not, because only a refusal says the settings cannot be written', () => {
    expect(shouldWriteSettings({ waiting: false, trigger: 'reading', fileUnsaved: false })).toBe(true);
    expect(shouldWriteSettings({ waiting: false, trigger: 'reading', fileUnsaved: true })).toBe(true);
  });

  it('does not write on a reading while it waits and the file is still unsaved', () => {
    expect(shouldWriteSettings({ waiting: true, trigger: 'reading', fileUnsaved: true })).toBe(false);
  });

  it('writes on a reading while it waits when the file stopped being unsaved without being saved', () => {
    expect(shouldWriteSettings({ waiting: true, trigger: 'reading', fileUnsaved: false })).toBe(true);
  });

  it('writes when the file is saved while it waits', () => {
    expect(shouldWriteSettings({ waiting: true, trigger: 'file saved', fileUnsaved: false })).toBe(true);
  });

  it('does not write when the file is saved and it was not waiting, because there is nothing to try again', () => {
    expect(shouldWriteSettings({ waiting: false, trigger: 'file saved', fileUnsaved: false })).toBe(false);
  });
});
