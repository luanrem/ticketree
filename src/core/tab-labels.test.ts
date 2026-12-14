import { describe, expect, it } from 'vitest';
import { createExampleDisk } from '../../sim/ports/example-disk.ts';
import { createExampleGit } from '../../sim/ports/example-git.ts';
import { EXAMPLE_WORKTREES, EXTRA_WORKTREE_101 } from '../../sim/ports/example-worktrees.ts';
import { customTabLabel } from '../../sim/vscode/tab-label.ts';
import type { ReferenceFindings } from './reference-repos.ts';
import { DEFAULT_STORIES_SETTINGS } from './settings.ts';
import { readStoriesFolder, type StoriesModel } from './stories.ts';
import { planTabLabels, type TabLabelsInput } from './tab-labels.ts';

const ROOT = '/workspace';
const STORIES = `${ROOT}/z-tickets`;

const P101 = 'workspace/z-tickets/ACME-100/ACME-101/billing-api/**';
const P201 = 'workspace/z-tickets/ACME-200/ACME-201/web-app/**';
const P202 = 'workspace/z-tickets/ACME-200/ACME-202/shared-types/**';
const V101 = '${filename}.${extname} · 101';
const V201 = '${filename}.${extname} · 201';
const V202 = '${filename}.${extname} · 202';
const ALL: Record<string, string> = { [P101]: V101, [P201]: V201, [P202]: V202 };

const R_BILLING = 'workspace/billing-api/**';
const R_WEB = 'workspace/web-app/**';
const L_BILLING = '${filename}.${extname} · REF/billing-api';
const L_WEB = '${filename}.${extname} · REF/web-app';
const REFS: Record<string, string> = { [R_BILLING]: L_BILLING, [R_WEB]: L_WEB };
/** What a reading of a list with billing-api and web-app, both confirmed as repos, found out. */
const BOTH: ReferenceFindings = { repos: ['billing-api', 'web-app'], failed: [] };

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
  return { model: await exampleModel(), references: { repos: [], failed: [] }, workspaceName: 'workspace', storiesFolder: 'z-tickets', current: undefined, registered: new Map(), ...over };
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

describe('planTabLabels, for the Reference', () => {
  it('gives each Reference that git confirmed as a repo an entry that makes src/late-fee.ts of billing-api a tab called late-fee.ts · REF/billing-api', async () => {
    const plan = planTabLabels(await inputOf({ references: BOTH }));
    expect(plan.patterns).toEqual({ ...ALL, ...REFS });
    expect(Object.fromEntries(plan.registry)).toEqual({ ...ALL, ...REFS });
    const folder = { name: 'workspace', path: ROOT };
    expect(customTabLabel(plan.patterns, { path: `${ROOT}/billing-api/src/late-fee.ts`, folder })).toBe('late-fee.ts · REF/billing-api');
    expect(customTabLabel(plan.patterns, { path: `${ROOT}/web-app/src/index.ts`, folder })).toBe('index.ts · REF/web-app');
    expect(customTabLabel(plan.patterns, { path: `${ROOT}/docs-site/README.md`, folder })).toBeUndefined();
  });

  it('keeps the entries of the worktrees next to the ones of the Reference, and the worktree of a Sub-task keeps its own label', async () => {
    const plan = planTabLabels(await inputOf({ references: BOTH }));
    const folder = { name: 'workspace', path: ROOT };
    expect(customTabLabel(plan.patterns, { path: `${STORIES}/ACME-100/ACME-101/billing-api/src/late-fee.ts`, folder })).toBe('late-fee.ts · 101');
  });

  it('takes the entry of a repo that left the list, or stopped being a repo, out of the settings and the registry, and leaves the other', async () => {
    const plan = planTabLabels(await inputOf({ references: { repos: ['billing-api'], failed: [] }, current: { ...ALL, ...REFS }, registered: registryOf({ ...ALL, ...REFS }) }));
    expect(plan.patterns).toEqual({ ...ALL, [R_BILLING]: L_BILLING });
    expect(plan.registry.has(R_WEB)).toBe(false);
    expect([plan.settingsChanged, plan.registryChanged]).toEqual([true, true]);
  });

  it('takes every entry of the Reference out when the list is empty, and keeps the ones of the worktrees', async () => {
    const plan = planTabLabels(await inputOf({ current: { ...ALL, ...REFS }, registered: registryOf({ ...ALL, ...REFS }) }));
    expect(plan.patterns).toEqual(ALL);
  });

  it('leaves the entries of a Reference whose reading failed as they were, and creates none for it', async () => {
    const plan = planTabLabels(await inputOf({ references: { repos: [], failed: ['billing-api', 'docs-site'] }, current: { ...ALL, [R_BILLING]: L_BILLING }, registered: registryOf({ ...ALL, [R_BILLING]: L_BILLING }) }));
    expect(plan.patterns).toEqual({ ...ALL, [R_BILLING]: L_BILLING });
    expect(Object.keys(plan.patterns ?? {})).not.toContain('workspace/docs-site/**');
    expect([plan.settingsChanged, plan.registryChanged]).toEqual([false, false]);
  });

  it('does not bring back the entry that a Reference whose reading failed had lost, nor forget it', async () => {
    const plan = planTabLabels(await inputOf({ references: { repos: [], failed: ['billing-api'] }, current: { ...ALL }, registered: registryOf({ ...ALL, [R_BILLING]: L_BILLING }) }));
    expect(plan.patterns).toEqual(ALL);
    expect(plan.registry.get(R_BILLING)).toBe(L_BILLING);
    expect([plan.settingsChanged, plan.registryChanged]).toEqual([false, false]);
  });

  it('leaves the entries of the Reference as they were while the list was not read, and still plans the worktrees', async () => {
    const plan = planTabLabels(await inputOf({ references: undefined, current: { ...REFS }, registered: registryOf(REFS) }));
    expect(plan.patterns).toEqual({ ...REFS, ...ALL });
    expect(plan.registry.get(R_WEB)).toBe(L_WEB);
  });

  it('leaves the entries of the worktrees as they were when the Stories folder could not be read, and still plans the Reference', async () => {
    const plan = planTabLabels(await inputOf({ model: undefined, references: BOTH, current: { ...ALL }, registered: registryOf(ALL) }));
    expect(plan.patterns).toEqual({ ...ALL, ...REFS });
    expect(Object.fromEntries(plan.registry)).toEqual({ ...ALL, ...REFS });
  });

  it('writes nothing when neither the Stories folder nor the Reference could be read', async () => {
    const plan = planTabLabels(await inputOf({ model: undefined, references: undefined, current: { ...ALL, ...REFS }, registered: registryOf({ ...ALL, ...REFS }) }));
    expect([plan.settingsChanged, plan.registryChanged]).toEqual([false, false]);
    expect(plan.patterns).toEqual({ ...ALL, ...REFS });
  });

  it('lets the entry of the user for exactly the folder of a Reference stand, and neither writes nor registers its own', async () => {
    const plan = planTabLabels(await inputOf({ references: BOTH, current: { [R_BILLING]: 'mine · ${filename}' } }));
    expect(plan.patterns?.[R_BILLING]).toBe('mine · ${filename}');
    expect(plan.registry.has(R_BILLING)).toBe(false);
    expect(plan.registry.has(R_WEB)).toBe(true);
  });

  it('makes an entry of a Reference that was edited by hand an entry of the user, which stays after the repo leaves the list', async () => {
    const edited = { ...ALL, ...REFS, [R_BILLING]: 'edited ${filename}' };
    const first = planTabLabels(await inputOf({ references: BOTH, current: edited, registered: registryOf({ ...ALL, ...REFS }) }));
    expect(first.registry.has(R_BILLING)).toBe(false);
    const gone = planTabLabels(await inputOf({ references: { repos: ['web-app'], failed: [] }, current: first.patterns, registered: first.registry }));
    expect(gone.patterns?.[R_BILLING]).toBe('edited ${filename}');
  });

  it('brings back an entry of a Reference that was deleted by hand while the repo is in the list', async () => {
    const plan = planTabLabels(await inputOf({ references: BOTH, current: { ...ALL, [R_WEB]: L_WEB }, registered: registryOf({ ...ALL, ...REFS }) }));
    expect(plan.patterns).toEqual({ ...ALL, ...REFS });
    expect([plan.settingsChanged, plan.registryChanged]).toEqual([true, false]);
  });

  it('writes neither the settings nor the registry when the entries of the Reference are intact', async () => {
    const plan = planTabLabels(await inputOf({ references: BOTH, current: { ...ALL, ...REFS }, registered: registryOf({ ...ALL, ...REFS }) }));
    expect([plan.settingsChanged, plan.registryChanged]).toEqual([false, false]);
  });

  it('writes the pattern from the name of the folder of the workspace', async () => {
    const plan = planTabLabels(await inputOf({ model: { stories: [], otherFolders: [], diagnostics: [] }, references: { repos: ['billing-api'], failed: [] }, workspaceName: 'my-work' }));
    expect(Object.keys(plan.patterns ?? {})).toEqual(['my-work/billing-api/**']);
  });

  it('gives a Reference to a workspace with no Story, and leaves the user entries alone', async () => {
    const plan = planTabLabels(await inputOf({ model: { stories: [], otherFolders: [], diagnostics: [] }, references: BOTH, current: { 'workspace/notes/**': 'notes' } }));
    expect(plan.patterns).toEqual({ 'workspace/notes/**': 'notes', ...REFS });
  });
});

describe('planTabLabels, for a Sub-task with an extra worktree', () => {
  const folder = { name: 'workspace', path: ROOT };
  const EXTRA = `${ROOT}/${EXTRA_WORKTREE_101.path}`;
  const INVOICE = `${EXTRA}/${EXTRA_WORKTREE_101.file}`;
  const LATE_FEE = `${STORIES}/ACME-100/ACME-101/billing-api/src/late-fee.ts`;
  /** The example workspace with the worktree of web-app in ACME-101, the primary saved as billing-api; `without` takes the worktree of billing-api away, as when its folder was deleted by hand. */
  const modelWithExtra = (without: boolean): Promise<StoriesModel> =>
    readStoriesFolder(
      createExampleDisk(ROOT, { [INVOICE]: '' }, without ? ['z-tickets/ACME-100/ACME-101/billing-api'] : []),
      createExampleGit(ROOT, [...EXAMPLE_WORKTREES.filter(({ path }) => !without || !path.endsWith('ACME-101/billing-api')), EXTRA_WORKTREE_101]),
      ROOT,
      DEFAULT_STORIES_SETTINGS,
      new Map(),
      new Map([['ACME-101', 'billing-api']]),
    );

  it('gives a file invoice.tsx of the extra worktree the tab invoice.tsx · 101/web-app', async () => {
    const plan = planTabLabels(await inputOf({ model: await modelWithExtra(false) }));
    expect(plan.patterns?.['workspace/z-tickets/ACME-100/ACME-101/web-app/**']).toBe('${filename}.${extname} · 101/web-app');
    expect(customTabLabel(plan.patterns, { path: INVOICE, folder })).toBe('invoice.tsx · 101/web-app');
  });

  it('keeps the tab late-fee.ts · 101 for a file of the primary worktree', async () => {
    const plan = planTabLabels(await inputOf({ model: await modelWithExtra(false) }));
    expect(customTabLabel(plan.patterns, { path: LATE_FEE, folder })).toBe('late-fee.ts · 101');
  });

  it('gives the copy left alone, when the folder of the saved primary was deleted by hand, the tab invoice.tsx · 101', async () => {
    const plan = planTabLabels(await inputOf({ model: await modelWithExtra(true) }));
    expect(customTabLabel(plan.patterns, { path: INVOICE, folder })).toBe('invoice.tsx · 101');
    expect(customTabLabel(plan.patterns, { path: LATE_FEE, folder })).toBeUndefined();
  });
});
