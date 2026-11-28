import { describe, expect, it } from 'vitest';
import { createExampleDisk } from '../../sim/ports/example-disk.ts';
import { createExampleGit } from '../../sim/ports/example-git.ts';
import { createMemoryDisk } from '../../sim/ports/memory-disk.ts';
import { customTabLabel } from '../../sim/vscode/tab-label.ts';
import type { DiskPort } from './ports.ts';
import { DEFAULT_STORIES_SETTINGS } from './settings.ts';
import { readStoriesFolder, type StoriesModel } from './stories.ts';
import { planTabLabels, syncTabLabels, type TabLabelsInput } from './tab-labels.ts';

const ROOT = '/workspace';
const STORIES = `${ROOT}/z-tickets`;
const REGISTRY = `${STORIES}/.ticketree/vscode-settings.json`;

const P101 = 'workspace/z-tickets/ACME-100/ACME-101/billing-api/**';
const P201 = 'workspace/z-tickets/ACME-200/ACME-201/web-app/**';
const P202 = 'workspace/z-tickets/ACME-200/ACME-202/shared-types/**';
const V101 = '${filename}.${extname} · 101';
const V201 = '${filename}.${extname} · 201';
const V202 = '${filename}.${extname} · 202';
const ALL: Record<string, string> = { [P101]: V101, [P201]: V201, [P202]: V202 };

let cachedModel: Promise<StoriesModel> | undefined;
/** The model of the example workspace: the worktrees of ACME-101, ACME-201 and ACME-202. ACME-102 has none. */
const exampleModel = (): Promise<StoriesModel> => (cachedModel ??= readStoriesFolder(createExampleDisk(ROOT), createExampleGit(ROOT), ROOT, DEFAULT_STORIES_SETTINGS));

/** The model without the worktree of the Sub-task, as when its folder is gone. */
async function withoutWorktree(subtask: string): Promise<StoriesModel> {
  const model = await exampleModel();
  return {
    ...model,
    stories: model.stories.map((story) => ({
      ...story,
      subtasks: story.subtasks.map((candidate) => (candidate.key.key === subtask ? { ...candidate, worktree: undefined } : candidate)),
    })),
  };
}

async function inputOf(over: Partial<TabLabelsInput> = {}): Promise<TabLabelsInput> {
  return { model: await exampleModel(), workspaceName: 'workspace', storiesFolder: 'z-tickets', current: undefined, registered: new Map(), ...over };
}

const registryOf = (entries: Record<string, string>): Map<string, string> => new Map(Object.entries(entries));

describe('planTabLabels', () => {
  it('gives each worktree its entry and registers it, when the settings and the registry are empty', async () => {
    const plan = planTabLabels(await inputOf());
    expect(plan.patterns).toEqual(ALL);
    expect(Object.fromEntries(plan.registry)).toEqual(ALL);
    expect([plan.settingsChanged, plan.registryChanged]).toEqual([true, true]);
  });

  it('gives an entry that makes src/late-fee.ts of the worktree of ACME-101 a tab called late-fee.ts · 101, and gives none to a Sub-task with no worktree', async () => {
    const plan = planTabLabels(await inputOf());
    const folder = { name: 'workspace', path: ROOT };
    expect(customTabLabel(plan.patterns, { path: `${STORIES}/ACME-100/ACME-101/billing-api/src/late-fee.ts`, folder })).toBe('late-fee.ts · 101');
    expect(customTabLabel(plan.patterns, { path: `${STORIES}/ACME-200/ACME-201/web-app/src/invoices/filters.tsx`, folder })).toBe('filters.tsx · 201');
    expect(customTabLabel(plan.patterns, { path: `${STORIES}/ACME-100/ACME-102/web-app/src/index.ts`, folder })).toBeUndefined();
    expect(customTabLabel(plan.patterns, { path: `${STORIES}/ACME-100/spec.md`, folder })).toBeUndefined();
  });

  it('writes the pattern from the name of the folder of the workspace and the Stories folder of the settings', async () => {
    const plan = planTabLabels(await inputOf({ workspaceName: 'my-work', storiesFolder: 'tickets-z' }));
    expect(Object.keys(plan.patterns ?? {})).toEqual([
      'my-work/tickets-z/ACME-100/ACME-101/billing-api/**',
      'my-work/tickets-z/ACME-200/ACME-201/web-app/**',
      'my-work/tickets-z/ACME-200/ACME-202/shared-types/**',
    ]);
  });

  it('keeps an entry of the extension that is intact, and changes nothing: it writes neither the settings nor the registry', async () => {
    const plan = planTabLabels(await inputOf({ current: { ...ALL }, registered: registryOf(ALL) }));
    expect(plan.patterns).toEqual(ALL);
    expect([plan.settingsChanged, plan.registryChanged]).toEqual([false, false]);
  });

  it('adds the entry of a new worktree and leaves the others as they were', async () => {
    const without = { [P101]: V101, [P202]: V202 };
    const plan = planTabLabels(await inputOf({ current: without, registered: registryOf(without) }));
    expect(plan.patterns).toEqual(ALL);
    expect(Object.fromEntries(plan.registry)).toEqual(ALL);
  });

  it('takes the entry of a worktree that is gone out of the settings and the registry, and leaves the others', async () => {
    const plan = planTabLabels(await inputOf({ model: await withoutWorktree('ACME-201'), current: { ...ALL }, registered: registryOf(ALL) }));
    expect(plan.patterns).toEqual({ [P101]: V101, [P202]: V202 });
    expect(Object.fromEntries(plan.registry)).toEqual({ [P101]: V101, [P202]: V202 });
    expect([plan.settingsChanged, plan.registryChanged]).toEqual([true, true]);
  });

  it('leaves the settings with no value at all when the last entry is the one that goes', async () => {
    const only = { [P101]: V101 };
    const model = await withoutWorktree('ACME-201');
    const plan = planTabLabels(await inputOf({ model: { ...model, stories: model.stories.map((story) => ({ ...story, subtasks: story.subtasks.map((subtask) => ({ ...subtask, worktree: undefined })) })) }, current: only, registered: registryOf(only) }));
    expect(plan.patterns).toBeUndefined();
    expect(plan.settingsChanged).toBe(true);
  });

  it('leaves alone the entries of the user, whatever they hold, when it adds and when it takes out', async () => {
    const mine = { 'workspace/notes/**': 'notes: ${filename}', 'other/**': 5, [P201]: 'mine ${filename}' };
    const plan = planTabLabels(await inputOf({ model: await withoutWorktree('ACME-202'), current: { ...mine, [P202]: V202 }, registered: registryOf({ [P202]: V202 }) }));
    expect(plan.patterns).toEqual({ ...mine, [P101]: V101 });
  });

  it('lets the entry of the user for exactly the folder of a worktree stand, and neither writes nor registers its own', async () => {
    const mine = { [P101]: 'mine ${filename}' };
    const plan = planTabLabels(await inputOf({ current: mine }));
    expect(plan.patterns?.[P101]).toBe('mine ${filename}');
    expect(plan.registry.has(P101)).toBe(false);
    expect(plan.registry.has(P201)).toBe(true);
  });

  it('lets the entry of the user stand even when its value is the very one the extension would write, and does not register it', async () => {
    const plan = planTabLabels(await inputOf({ current: { [P101]: V101 } }));
    expect(plan.registry.has(P101)).toBe(false);
    expect(plan.patterns?.[P101]).toBe(V101);
  });

  it('makes an entry of the extension whose value was changed by hand an entry of the user: it leaves the registry and the settings keep it', async () => {
    const edited = { ...ALL, [P101]: 'edited ${filename}' };
    const plan = planTabLabels(await inputOf({ current: edited, registered: registryOf(ALL) }));
    expect(plan.patterns?.[P101]).toBe('edited ${filename}');
    expect(plan.registry.has(P101)).toBe(false);
    expect([plan.settingsChanged, plan.registryChanged]).toEqual([false, true]);
  });

  it('keeps an entry that was changed by hand after its worktree is gone', async () => {
    const edited = { ...ALL, [P101]: 'edited ${filename}' };
    const first = planTabLabels(await inputOf({ current: edited, registered: registryOf(ALL) }));
    const gone = planTabLabels(await inputOf({ model: await withoutWorktree('ACME-101'), current: first.patterns, registered: first.registry }));
    expect(gone.patterns?.[P101]).toBe('edited ${filename}');
  });

  it('brings back an entry of the extension that was deleted by hand while its worktree is still there, with the value of the extension', async () => {
    const { [P101]: _deleted, ...rest } = ALL;
    const plan = planTabLabels(await inputOf({ current: rest, registered: registryOf(ALL) }));
    expect(plan.patterns).toEqual(ALL);
    expect([plan.settingsChanged, plan.registryChanged]).toEqual([true, false]);
  });

  it('takes out the entry of the extension whose pattern matches no worktree any more, as when the folder of the workspace was renamed', async () => {
    const old = 'old-name/z-tickets/ACME-100/ACME-101/billing-api/**';
    const plan = planTabLabels(await inputOf({ current: { ...ALL, [old]: V101 }, registered: registryOf({ ...ALL, [old]: V101 }) }));
    expect(plan.patterns).toEqual(ALL);
    expect(plan.registry.has(old)).toBe(false);
  });

  it('keeps a pattern that matches no worktree when the user edited it, and forgets it in the registry', async () => {
    const old = 'old-name/z-tickets/ACME-100/ACME-101/billing-api/**';
    const plan = planTabLabels(await inputOf({ current: { ...ALL, [old]: 'edited' }, registered: registryOf({ ...ALL, [old]: V101 }) }));
    expect(plan.patterns?.[old]).toBe('edited');
    expect(plan.registry.has(old)).toBe(false);
  });

  it('forgets a registered entry that is no longer in the settings and whose worktree is gone, without touching the settings', async () => {
    const plan = planTabLabels(await inputOf({ model: await withoutWorktree('ACME-101'), current: { [P201]: V201, [P202]: V202 }, registered: registryOf(ALL) }));
    expect([plan.settingsChanged, plan.registryChanged]).toEqual([false, true]);
    expect(plan.registry.has(P101)).toBe(false);
  });

  it('does not touch the settings when their value is not an object, which it does not understand', async () => {
    const plan = planTabLabels(await inputOf({ current: 'not an object' }));
    expect([plan.settingsChanged, plan.registryChanged]).toEqual([false, false]);
  });

  it('gives nothing when there is no Story at all', async () => {
    const plan = planTabLabels(await inputOf({ model: { stories: [], otherFolders: [], diagnostics: [] } }));
    expect(plan.patterns).toBeUndefined();
    expect([plan.settingsChanged, plan.registryChanged]).toEqual([false, false]);
  });
});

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

describe('syncTabLabels', () => {
  const sync = async (disk: DiskPort, current: unknown, save: (patterns: unknown) => Promise<void>, over: Partial<TabLabelsInput> = {}) => {
    const input = await inputOf(over);
    return syncTabLabels(disk, STORIES, { model: input.model, workspaceName: input.workspaceName, storiesFolder: input.storiesFolder, current }, save);
  };

  it('saves the registry first and the settings after, and creates the state folder when it did not exist', async () => {
    const { disk, calls } = recordingDisk();
    const saved: unknown[] = [];
    const warnings = await sync(disk, undefined, (patterns) => {
      calls.push('settings');
      saved.push(patterns);
      return Promise.resolve();
    });
    expect(warnings).toEqual([]);
    expect(calls).toEqual([`disk:${REGISTRY}`, 'settings']);
    expect(saved).toEqual([ALL]);
    expect(JSON.parse((await disk.readText(REGISTRY)) ?? '')).toEqual({ version: 1, customLabels: ALL });
  });

  it('writes nothing when the settings and the registry already say what they should', async () => {
    const { disk, calls } = recordingDisk({ [REGISTRY]: JSON.stringify({ version: 1, customLabels: ALL }) });
    let saves = 0;
    const warnings = await sync(disk, { ...ALL }, () => ((saves += 1), Promise.resolve()));
    expect([warnings, calls, saves]).toEqual([[], [], 0]);
  });

  it('creates neither the state folder nor the file in a workspace with no worktree, and does not touch the settings', async () => {
    const { disk, calls } = recordingDisk();
    let saves = 0;
    await sync(disk, undefined, () => ((saves += 1), Promise.resolve()), { model: { stories: [], otherFolders: [], diagnostics: [] } });
    expect([calls, saves]).toEqual([[], 0]);
  });

  it('forgets in the file the entry that was edited by hand, and leaves the settings as they are', async () => {
    const { disk } = recordingDisk({ [REGISTRY]: JSON.stringify({ version: 1, customLabels: ALL }) });
    let saves = 0;
    await sync(disk, { ...ALL, [P101]: 'edited' }, () => ((saves += 1), Promise.resolve()));
    expect(JSON.parse((await disk.readText(REGISTRY)) ?? '')).toEqual({ version: 1, customLabels: { [P201]: V201, [P202]: V202 } });
    expect(saves).toBe(0);
  });

  it.each([
    ['text that is not JSON', 'not json'],
    ['a version it does not know', '{"version":9,"customLabels":{}}'],
    ['an entry that is not text', '{"version":1,"customLabels":{"a/**":1}}'],
  ])('warns that it could not read the tab labels, touches neither the settings nor the file, when the file holds %s', async (_what, text) => {
    const { disk, calls } = recordingDisk({ [REGISTRY]: text });
    let saves = 0;
    const warnings = await sync(disk, { 'mine/**': 'x' }, () => ((saves += 1), Promise.resolve()));
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toMatchObject({ text: 'Could not read the tab labels.', button: 'Show output' });
    expect(warnings[0]?.outputLine.startsWith(`${REGISTRY}: `)).toBe(true);
    expect([calls, saves]).toEqual([[], 0]);
    expect(await disk.readText(REGISTRY)).toBe(text);
  });

  it('warns that it could not read the tab labels when the disk cannot read the file, and touches nothing', async () => {
    // A folder where the file should be cannot be read as text.
    const { disk, calls } = recordingDisk({ [`${REGISTRY}/x`]: '' });
    let saves = 0;
    const warnings = await sync(disk, undefined, () => ((saves += 1), Promise.resolve()));
    expect(warnings.map((warning) => warning.text)).toEqual(['Could not read the tab labels.']);
    expect(warnings[0]?.outputLine).toContain('EISDIR');
    expect([calls, saves]).toEqual([[], 0]);
  });

  it('does not reject when the disk fails in a way it did not promise to, and gives the notice instead', async () => {
    const { disk } = recordingDisk();
    const broken: DiskPort = { ...disk, tryReadText: () => Promise.reject(new Error('boom\nmore')) };
    const warnings = await sync(broken, undefined, () => Promise.resolve());
    expect(warnings).toEqual([{ text: 'Could not save the tab labels.', button: 'Show output', outputLine: `${REGISTRY}: boom` }]);
  });

  it('warns that it could not save the tab labels, with the first line of the error, when the registry cannot be written, and then does not write the settings', async () => {
    const { disk } = recordingDisk({}, 'vscode-settings.json');
    let saves = 0;
    const warnings = await sync(disk, undefined, () => ((saves += 1), Promise.resolve()));
    expect(warnings).toEqual([{ text: 'Could not save the tab labels.', button: 'Show output', outputLine: `${REGISTRY}: EACCES: permission denied` }]);
    expect(saves).toBe(0);
  });

  it('warns that it could not save the tab labels when the settings cannot be written, and writes the entries again on the next reading', async () => {
    const { disk } = recordingDisk();
    let failing = true;
    const attempts: unknown[] = [];
    const save = (patterns: unknown): Promise<void> => {
      attempts.push(patterns);
      return failing ? Promise.reject(new Error('settings.json is read-only\nmore')) : Promise.resolve();
    };
    const first = await sync(disk, undefined, save);
    expect(first).toEqual([{ text: 'Could not save the tab labels.', button: 'Show output', outputLine: 'workbench.editor.customLabels.patterns: settings.json is read-only' }]);

    failing = false;
    // The registry has the entries and the settings do not: the entries come back.
    const second = await sync(disk, undefined, save);
    expect(second).toEqual([]);
    expect(attempts).toEqual([ALL, ALL]);
  });
});
