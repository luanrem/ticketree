import { describe, expect, it } from 'vitest';
import { createExampleDisk } from '../../sim/ports/example-disk.ts';
import { createExampleGit } from '../../sim/ports/example-git.ts';
import { EXAMPLE_WORKTREES, EXTRA_WORKTREE_101 } from '../../sim/ports/example-worktrees.ts';
import { createMemoryDisk } from '../../sim/ports/memory-disk.ts';
import { createMemoryGit } from '../../sim/ports/memory-git.ts';
import { changedFiles } from '../../sim/ports/changed-files.ts';
import { decorateFile, decorationKey, fileItemOf, ownerOfFile, type FileOwner, type HeldReading, type StoriesIdentity } from './file-identity.ts';
import type { NoAccess } from './no-access.ts';
import type { ReferenceClone } from './reference-view.ts';
import type { ConflictPreview, DiskPort, GitPort, PullRequest, WorktreeStatus } from './ports.ts';
import type { PrReadings } from './pr-watch.ts';
import { DEFAULT_STORIES_SETTINGS } from './settings.ts';
import { readStoriesFolder } from './stories.ts';
import { giveStoryColors, type StoryColor } from './story-colors.ts';
import type { WorktreeState } from './worktree-state.ts';

const ROOT = '/workspace';

/** The statuses read of some worktrees, with no preview of a conflict for any. */
function withoutPreviews(statuses: ReadonlyMap<string, WorktreeStatus>): Map<string, WorktreeState> {
  return new Map([...statuses].map(([path, status]) => [path, { status, preview: undefined }]));
}
const STORIES = `${ROOT}/z-tickets`;
const ACME_101 = `${STORIES}/ACME-100/ACME-101/billing-api`;
const ACME_201 = `${STORIES}/ACME-200/ACME-201/web-app`;
const ACME_202 = `${STORIES}/ACME-200/ACME-202/shared-types`;

async function identityOf(disk: DiskPort, git: GitPort, known: ReadonlyMap<string, StoryColor> = new Map(), titles: ReadonlyMap<string, string> = new Map()): Promise<StoriesIdentity> {
  const model = await readStoriesFolder(disk, git, ROOT, DEFAULT_STORIES_SETTINGS, new Map(), new Map(), titles);
  return { model, colors: giveStoryColors(model.stories.map((story) => story.key.key), known) };
}

const exampleDisk = createExampleDisk(ROOT);
const exampleIdentity = (): Promise<StoriesIdentity> => identityOf(exampleDisk, createExampleGit(ROOT));
const file = (path: string): { scheme: string; path: string } => ({ scheme: 'file', path });

const clone = (name: string, branch: string | undefined, reasons: string[] = []): ReferenceClone => ({ name, path: `${ROOT}/${name}`, branch, defaultBranch: 'main', shallow: false, reasons });
const REFERENCES: ReferenceClone[] = [clone('billing-api', 'main'), clone('admin-tools', 'ACME-104-audit-log', ['on a Sub-task branch'])];

function subtaskOwner(owner: FileOwner): string[] {
  return owner.kind === 'subtask' ? [owner.subtask.key.key, owner.story.key.key, owner.worktree.name] : [owner.kind];
}

describe('ownerOfFile', () => {
  it('gives a file inside the worktree of ACME-101 to the Sub-task ACME-101, of the Story ACME-100, in the repo billing-api', async () => {
    const { model } = await exampleIdentity();
    expect(subtaskOwner(ownerOfFile(model, file(`${ACME_101}/src/late-fee.ts`)))).toEqual(['ACME-101', 'ACME-100', 'billing-api']);
  });

  it('gives a file inside the worktree of ACME-201 to the Sub-task ACME-201, of the Story ACME-200', async () => {
    const { model } = await exampleIdentity();
    expect(subtaskOwner(ownerOfFile(model, file(`${ACME_201}/src/invoices/filters.tsx`)))).toEqual(['ACME-201', 'ACME-200', 'web-app']);
  });

  it.each([
    ['spec.md of a Story', `${STORIES}/ACME-100/spec.md`],
    ['the notes of a Story', `${STORIES}/ACME-100/notes-kickoff.md`],
    ['a plan ticket', `${STORIES}/ACME-100/ACME-101/tickets/01-calculate-late-fee.md`],
    ['the issue file of a Sub-task', `${STORIES}/ACME-100/ACME-101/ticket.md`],
    ['a file of the state folder', `${STORIES}/.ticketree/story-colors.json`],
    ['a file of the Reference, the clone at the workspace root', `${ROOT}/billing-api/src/late-fee.ts`],
    ['a file outside the Stories folder', `${ROOT}/other/src/late-fee.ts`],
    ['a path that only starts with the name of the worktree', `${STORIES}/ACME-100/ACME-101/billing-api-old/src/late-fee.ts`],
    ['a file of the worktree of a Sub-task with no worktree', `${STORIES}/ACME-100/ACME-102/web-app/src/index.ts`],
  ])('gives %s to nobody', async (_what, path) => {
    const { model } = await exampleIdentity();
    expect(ownerOfFile(model, file(path))).toEqual({ kind: 'none' });
  });

  it('gives an address with a scheme other than file to nobody, even with the path of a file of a worktree', async () => {
    const { model } = await exampleIdentity();
    expect(ownerOfFile(model, { scheme: 'git', path: `${ACME_101}/src/late-fee.ts` })).toEqual({ kind: 'none' });
    expect(ownerOfFile(model, { scheme: 'untitled', path: `${ACME_101}/src/late-fee.ts` })).toEqual({ kind: 'none' });
  });
});

describe('ownerOfFile, in a Sub-task with an extra worktree', () => {
  const EXTRA = `${ROOT}/${EXTRA_WORKTREE_101.path}`;
  const withExtra = (): Promise<StoriesIdentity> =>
    identityOf(createExampleDisk(ROOT, { [`${EXTRA}/${EXTRA_WORKTREE_101.file}`]: '' }), createExampleGit(ROOT, [...EXAMPLE_WORKTREES, EXTRA_WORKTREE_101]));

  it('gives a file inside the extra worktree of ACME-101 to the Sub-task ACME-101, through the worktree of web-app', async () => {
    const owner = ownerOfFile((await withExtra()).model, file(`${EXTRA}/src/invoice.tsx`));
    expect(subtaskOwner(owner)).toEqual(['ACME-101', 'ACME-100', 'web-app']);
    expect(owner.kind === 'subtask' && owner.worktree.path).toBe(EXTRA);
  });

  it('keeps a file of the primary worktree of ACME-101 in the worktree of billing-api', async () => {
    expect(subtaskOwner(ownerOfFile((await withExtra()).model, file(`${ACME_101}/src/late-fee.ts`)))).toEqual(['ACME-101', 'ACME-100', 'billing-api']);
  });
});

describe('ownerOfFile, for the Reference', () => {
  it('gives a file inside the clone of a Reference of the list to that Reference', async () => {
    const { model } = await exampleIdentity();
    const owner = ownerOfFile(model, file(`${ROOT}/billing-api/src/late-fee.ts`), REFERENCES);
    expect(owner).toEqual({ kind: 'reference', reference: REFERENCES[0] });
  });

  it('gives a file of billing-api-old, beside billing-api, to nobody', async () => {
    const { model } = await exampleIdentity();
    expect(ownerOfFile(model, file(`${ROOT}/billing-api-old/src/late-fee.ts`), REFERENCES)).toEqual({ kind: 'none' });
  });

  it('gives a file of a folder that is not in the list to nobody', async () => {
    const { model } = await exampleIdentity();
    expect(ownerOfFile(model, file(`${ROOT}/web-app/src/index.ts`), REFERENCES)).toEqual({ kind: 'none' });
  });

  it('gives a file of the Reference to nobody when the list has no clone, as for a name that is no repo or a reading that failed', async () => {
    const { model } = await exampleIdentity();
    expect(ownerOfFile(model, file(`${ROOT}/billing-api/src/late-fee.ts`), [])).toEqual({ kind: 'none' });
    expect(ownerOfFile(model, file(`${ROOT}/billing-api/src/late-fee.ts`))).toEqual({ kind: 'none' });
  });

  it('gives an address with a scheme other than file to nobody, even with the path of a file of the Reference', async () => {
    const { model } = await exampleIdentity();
    expect(ownerOfFile(model, { scheme: 'git', path: `${ROOT}/billing-api/src/late-fee.ts` }, REFERENCES)).toEqual({ kind: 'none' });
  });

  it('keeps a file of a worktree with the Sub-task', async () => {
    const { model } = await exampleIdentity();
    expect(subtaskOwner(ownerOfFile(model, file(`${ACME_101}/src/late-fee.ts`), REFERENCES))).toEqual(['ACME-101', 'ACME-100', 'billing-api']);
  });
});

describe('decorateFile', () => {
  it('gives a file of ACME-101 the badge 01, the blue of its Story and the tooltip with the whole key and the Summary', async () => {
    expect(await decorateFile(exampleDisk, await exampleIdentity(), file(`${ACME_101}/src/late-fee.ts`))).toEqual({
      badge: '01',
      colorId: 'ticketree.storyBlue',
      tooltip: 'ACME-101 [billing-api] Calculate late fees',
    });
  });

  it('gives a file of ACME-201 the badge 01 and the purple of its Story', async () => {
    expect(await decorateFile(exampleDisk, await exampleIdentity(), file(`${ACME_201}/src/invoices/filters.tsx`))).toMatchObject({
      badge: '01',
      colorId: 'ticketree.storyPurple',
    });
  });

  it('gives the Sub-tasks of a Story the same color', async () => {
    const identity = await exampleIdentity();
    const first = await decorateFile(exampleDisk, identity, file(`${ACME_201}/src/invoices/filters.tsx`));
    const second = await decorateFile(exampleDisk, identity, file(`${STORIES}/ACME-200/ACME-202/shared-types/src/filters.ts`));
    expect(second?.colorId).toBe(first?.colorId);
    expect(second?.badge).toBe('02');
  });

  it.each([
    ['7', '07'],
    ['101', '01'],
    ['100', '00'],
    ['9', '09'],
    ['12345', '45'],
  ])('gives a Sub-task with the short key %s the badge %s', async (shortKey, badge) => {
    const worktree = `${STORIES}/ACME-1/ACME-${shortKey}/web-app`;
    const disk = createMemoryDisk({ [`${worktree}/src/index.ts`]: '' });
    const identity = await identityOf(disk, createMemoryGit({ [worktree]: { kind: 'branch', name: 'work' } }));
    expect((await decorateFile(disk, identity, file(`${worktree}/src/index.ts`)))?.badge).toBe(badge);
  });

  it('gives a Sub-task with no issue file only its whole key as the tooltip', async () => {
    const worktree = `${STORIES}/ACME-1/ACME-7/web-app`;
    const disk = createMemoryDisk({ [`${worktree}/src/index.ts`]: '' });
    const identity = await identityOf(disk, createMemoryGit({ [worktree]: { kind: 'branch', name: 'work' } }));
    expect((await decorateFile(disk, identity, file(`${worktree}/src/index.ts`)))?.tooltip).toBe('ACME-7');
  });

  it('gives a Sub-task with no issue file and a typed title the whole key and the typed title as the tooltip', async () => {
    const worktree = `${STORIES}/ACME-300/ACME-302/web-app`;
    const disk = createMemoryDisk({ [`${worktree}/src/index.ts`]: '' });
    const identity = await identityOf(disk, createMemoryGit({ [worktree]: { kind: 'branch', name: 'work' } }), new Map(), new Map([['ACME-302', 'Export totals']]));
    expect((await decorateFile(disk, identity, file(`${worktree}/src/index.ts`)))?.tooltip).toBe('ACME-302 Export totals');
  });

  it('gives a Sub-task with a Summary and a typed title the typed title as the tooltip', async () => {
    const disk = createExampleDisk(ROOT);
    const identity = await identityOf(disk, createExampleGit(ROOT), new Map(), new Map([['ACME-101', 'Late fees']]));
    expect((await decorateFile(disk, identity, file(`${ACME_101}/src/late-fee.ts`)))?.tooltip).toBe('ACME-101 Late fees');
  });

  it('gives a Sub-task whose issue file has no Summary only its whole key as the tooltip', async () => {
    const worktree = `${STORIES}/ACME-1/ACME-7/web-app`;
    const disk = createMemoryDisk({ [`${STORIES}/ACME-1/ACME-7/ticket.md`]: '**Type:** Sub-task\n', [`${worktree}/src/index.ts`]: '' });
    const identity = await identityOf(disk, createMemoryGit({ [worktree]: { kind: 'branch', name: 'work' } }));
    expect((await decorateFile(disk, identity, file(`${worktree}/src/index.ts`)))?.tooltip).toBe('ACME-7');
  });

  it('gives no decoration to the folder of the worktree nor to a folder inside it', async () => {
    const identity = await exampleIdentity();
    expect(await decorateFile(exampleDisk, identity, file(ACME_101))).toBeUndefined();
    expect(await decorateFile(exampleDisk, identity, file(`${ACME_101}/src`))).toBeUndefined();
    expect(await decorateFile(exampleDisk, identity, file(`${ACME_201}/src/invoices`))).toBeUndefined();
  });

  it('gives a file that is not on the disk, as the tab of a file just deleted, the decoration of the worktree', async () => {
    expect(await decorateFile(exampleDisk, await exampleIdentity(), file(`${ACME_101}/src/deleted.ts`))).toMatchObject({ badge: '01' });
  });

  it('gives no decoration to a file that is not of a worktree', async () => {
    const identity = await exampleIdentity();
    expect(await decorateFile(exampleDisk, identity, file(`${STORIES}/ACME-100/spec.md`))).toBeUndefined();
    expect(await decorateFile(exampleDisk, identity, file(`${ROOT}/billing-api/src/late-fee.ts`))).toBeUndefined();
    expect(await decorateFile(exampleDisk, identity, { scheme: 'git', path: `${ACME_101}/src/late-fee.ts` })).toBeUndefined();
  });

  it('does not ask the disk about a file that is not of a worktree', async () => {
    const asked: string[] = [];
    const disk: DiskPort = { ...exampleDisk, isDirectory: (path) => (asked.push(path), Promise.resolve(false)) };
    await decorateFile(disk, await exampleIdentity(), file(`${STORIES}/ACME-100/spec.md`));
    expect(asked).toEqual([]);
  });

  it('gives no color when the Story has none, and keeps the badge and the tooltip', async () => {
    const identity = { ...(await exampleIdentity()), colors: new Map<string, StoryColor>() };
    expect(await decorateFile(exampleDisk, identity, file(`${ACME_101}/src/late-fee.ts`))).toEqual({
      badge: '01',
      colorId: undefined,
      tooltip: 'ACME-101 [billing-api] Calculate late fees',
    });
  });
});

describe('fileItemOf', () => {
  it('gives a file of ACME-101 the text with the short key and the repo, the blue of its Story and the tooltip with the whole key and the Summary', async () => {
    expect(fileItemOf(await exampleIdentity(), file(`${ACME_101}/src/late-fee.ts`))).toEqual({
      text: '$(circle-filled) 101 · billing-api',
      colorId: 'ticketree.storyBlue',
      tooltip: 'ACME-101 [billing-api] Calculate late fees',
    });
  });

  it('gives a file of ACME-201 the text with its short key and repo, and the purple of its Story', async () => {
    expect(fileItemOf(await exampleIdentity(), file(`${ACME_201}/src/invoices/filters.tsx`))).toMatchObject({
      text: '$(circle-filled) 201 · web-app',
      colorId: 'ticketree.storyPurple',
    });
  });

  it('gives a file of a Sub-task with a short key of one digit the whole short key, not the badge', async () => {
    const worktree = `${STORIES}/ACME-1/ACME-7/web-app`;
    const identity = await identityOf(createMemoryDisk({ [`${worktree}/src/index.ts`]: '' }), createMemoryGit({ [worktree]: { kind: 'branch', name: 'work' } }));
    expect(fileItemOf(identity, file(`${worktree}/src/index.ts`))?.text).toBe('$(circle-filled) 7 · web-app');
  });

  it('gives a Sub-task with no issue file only its whole key as the tooltip', async () => {
    const worktree = `${STORIES}/ACME-1/ACME-7/web-app`;
    const identity = await identityOf(createMemoryDisk({ [`${worktree}/src/index.ts`]: '' }), createMemoryGit({ [worktree]: { kind: 'branch', name: 'work' } }));
    expect(fileItemOf(identity, file(`${worktree}/src/index.ts`))?.tooltip).toBe('ACME-7');
  });

  it('gives a Sub-task with no issue file and a typed title the whole key and the typed title as the tooltip of the item', async () => {
    const worktree = `${STORIES}/ACME-300/ACME-302/web-app`;
    const identity = await identityOf(createMemoryDisk({ [`${worktree}/src/index.ts`]: '' }), createMemoryGit({ [worktree]: { kind: 'branch', name: 'work' } }), new Map(), new Map([['ACME-302', 'Export totals']]));
    expect(fileItemOf(identity, file(`${worktree}/src/index.ts`))?.tooltip).toBe('ACME-302 Export totals');
  });

  it('gives no color when the Story has none, and keeps the text and the tooltip', async () => {
    const identity = { ...(await exampleIdentity()), colors: new Map<string, StoryColor>() };
    expect(fileItemOf(identity, file(`${ACME_101}/src/late-fee.ts`))).toEqual({
      text: '$(circle-filled) 101 · billing-api',
      colorId: undefined,
      tooltip: 'ACME-101 [billing-api] Calculate late fees',
    });
  });

  it('gives no item to a file that is not of a worktree, to an address with a scheme other than file, and to no address', async () => {
    const identity = await exampleIdentity();
    expect(fileItemOf(identity, file(`${STORIES}/ACME-100/spec.md`))).toBeUndefined();
    expect(fileItemOf(identity, file(`${ROOT}/billing-api/src/late-fee.ts`))).toBeUndefined();
    expect(fileItemOf(identity, { scheme: 'git', path: `${ACME_101}/src/late-fee.ts` })).toBeUndefined();
    expect(fileItemOf(identity, undefined)).toBeUndefined();
  });
});

describe('fileItemOf, with the status of the worktree', () => {
  const read = (changes: Partial<Extract<WorktreeStatus, { kind: 'read' }>> = {}): WorktreeStatus => ({
    kind: 'read',
    branch: { kind: 'branch', name: 'ACME-101-late-fee' },
    defaultBranch: 'main',
    commit: '5e1a9c3b7d2f4a6c8e0b1d3f5a7c9e2b4d6f8a01',
    defaultCommit: '6f2b0d4c8e3a5b7d9f1c2e4a6b8d0f3c5e7a9b12',
    behindDefault: 0,
    behindRemote: 0,
    unpushed: 0,
    localOnly: false,
    localChanges: [],
    shallow: false,
    merging: false,
    huskyCommitted: false,
    huskyGenerated: false,
    hooksPath: undefined,
    lockfiles: [],
    dependenciesCommitted: false,
    ...changes,
  });
  const of101 = async (statuses: ReadonlyMap<string, WorktreeStatus>) => fileItemOf(await exampleIdentity(), file(`${ACME_101}/src/late-fee.ts`), [], withoutPreviews(statuses));

  it('puts the indicators of the row after the repo, with the blue of the Story and the tooltip without them', async () => {
    expect(await of101(new Map([[ACME_101, read({ behindDefault: 3, localChanges: changedFiles(2) })]]))).toEqual({
      text: '$(circle-filled) 101 · billing-api · ↓3 ●2',
      colorId: 'ticketree.storyBlue',
      tooltip: 'ACME-101 [billing-api] Calculate late fees',
    });
  });

  it('ends the text at the repo for a worktree that is level with everything', async () => {
    expect((await of101(new Map([[ACME_101, read()]])))?.text).toBe('$(circle-filled) 101 · billing-api');
  });

  it('ends the text at the repo when the reading of the worktree failed', async () => {
    expect((await of101(new Map([[ACME_101, { kind: 'failed', detail: 'fatal: not a git repository' }]])))?.text).toBe('$(circle-filled) 101 · billing-api');
  });

  it('ends the text at the repo before the first reading of the worktree', async () => {
    expect((await of101(new Map()))?.text).toBe('$(circle-filled) 101 · billing-api');
  });

  it('takes the status of the worktree of the file, not the one of another', async () => {
    expect((await of101(new Map([[ACME_201, read({ behindDefault: 5, unpushed: 2 })]])))?.text).toBe('$(circle-filled) 101 · billing-api');
  });

  it('keeps the text of the Reference with no indicators, whatever the statuses say', async () => {
    const item = fileItemOf(await exampleIdentity(), file(`${ROOT}/billing-api/src/late-fee.ts`), REFERENCES, withoutPreviews(new Map([[ACME_101, read({ behindDefault: 3 })]])));
    expect(item?.text).toBe('$(lock) REF · billing-api · main · read-only');
  });
});

describe('fileItemOf, with the preview of a conflict', () => {
  const behind = (behindDefault: number, unpushed: number): WorktreeStatus => ({
    kind: 'read',
    branch: { kind: 'branch', name: 'ACME-101-late-fee' },
    defaultBranch: 'main',
    commit: '5e1a9c3b7d2f4a6c8e0b1d3f5a7c9e2b4d6f8a01',
    defaultCommit: '6f2b0d4c8e3a5b7d9f1c2e4a6b8d0f3c5e7a9b12',
    behindDefault,
    behindRemote: 0,
    unpushed,
    localOnly: false,
    localChanges: [],
    shallow: false,
    merging: false,
    huskyCommitted: false,
    huskyGenerated: false,
    hooksPath: undefined,
    lockfiles: [],
    dependenciesCommitted: false,
  });
  const of101 = async (preview: ConflictPreview | undefined) =>
    fileItemOf(await exampleIdentity(), file(`${ACME_101}/src/late-fee.ts`), [], new Map([[ACME_101, { status: behind(3, 1), preview }]]));

  it('puts the preview in the ↓ piece of the text, the same sequence as the row: ↓3 · no conflicts ↑1', async () => {
    expect((await of101({ kind: 'clean' }))?.text).toBe('$(circle-filled) 101 · billing-api · ↓3 · no conflicts ↑1');
  });

  it('puts the conflict in the ↓ piece of the text, with the color of the Story as it was', async () => {
    expect(await of101({ kind: 'conflict', files: ['src/late-fee.ts'] })).toEqual({
      text: '$(circle-filled) 101 · billing-api · ↓3 · conflict in 1 file ↑1',
      colorId: 'ticketree.storyBlue',
      tooltip: 'ACME-101 [billing-api] Calculate late fees',
    });
  });

  it('leaves the text at ↓3 ↑1 with no preview', async () => {
    expect((await of101(undefined))?.text).toBe('$(circle-filled) 101 · billing-api · ↓3 ↑1');
  });
});

describe('fileItemOf, for a worktree with a merge in progress', () => {
  it('shows the same pieces as the row of ACME-201 stopped in conflict in two files: merging · conflict in 2 files ↑2', async () => {
    const conflicted = (path: string) => ({ path, oldPath: undefined, code: 'UU' });
    const merging: WorktreeStatus = {
      kind: 'read',
      branch: { kind: 'branch', name: 'ACME-201-invoice-filters' },
      defaultBranch: 'main',
      commit: '2b1f6c8d4e0a5b9f7c3d1e8a6b4f0c2d9e5a7b31',
      defaultCommit: '8d2e4f6a1b3c5d7e9f0a2b4c6d8e1f3a5b7c9d91',
      behindDefault: 5,
      behindRemote: 0,
      unpushed: 2,
      localOnly: false,
      localChanges: [{ path: 'docs/CHANGELOG.md', oldPath: undefined, code: 'A ' }, conflicted('src/invoices/filters.tsx'), conflicted('src/invoices/list.tsx')],
      shallow: false,
      merging: true,
      huskyCommitted: false,
      huskyGenerated: false,
      hooksPath: undefined,
      lockfiles: [],
      dependenciesCommitted: false,
    };
    const item = fileItemOf(await exampleIdentity(), file(`${ACME_201}/src/invoices/filters.tsx`), [], new Map([[ACME_201, { status: merging, preview: undefined }]]));
    expect(item?.text).toBe('$(circle-filled) 201 · web-app · merging · conflict in 2 files ↑2');
  });
});

describe('fileItemOf, for a repo with no access', () => {
  const read = (changes: Partial<Extract<WorktreeStatus, { kind: 'read' }>> = {}): WorktreeStatus => ({
    kind: 'read',
    branch: { kind: 'branch', name: 'ACME-101-late-fee' },
    defaultBranch: 'main',
    commit: '5e1a9c3b7d2f4a6c8e0b1d3f5a7c9e2b4d6f8a01',
    defaultCommit: '6f2b0d4c8e3a5b7d9f1c2e4a6b8d0f3c5e7a9b12',
    behindDefault: 0,
    behindRemote: 0,
    unpushed: 0,
    localOnly: false,
    localChanges: [],
    shallow: false,
    merging: false,
    huskyCommitted: false,
    huskyGenerated: false,
    hooksPath: undefined,
    lockfiles: [],
    dependenciesCommitted: false,
    ...changes,
  });
  const lost = { folder: `${ROOT}/billing-api`, detail: 'fatal: nope', output: 'fatal: nope' };
  const of101 = async (statuses: ReadonlyMap<string, WorktreeStatus>, noAccess: ReadonlyMap<string, typeof lost>) =>
    fileItemOf(await exampleIdentity(), file(`${ACME_101}/src/late-fee.ts`), [], withoutPreviews(statuses), noAccess);

  it('puts no access last in the indicators of the text, with the blue of the Story and the tooltip as it was', async () => {
    expect(await of101(new Map([[ACME_101, read({ behindDefault: 3, localChanges: changedFiles(2) })]]), new Map([['billing-api', lost]]))).toEqual({
      text: '$(circle-filled) 101 · billing-api · ↓3 ●2 no access',
      colorId: 'ticketree.storyBlue',
      tooltip: 'ACME-101 [billing-api] Calculate late fees',
    });
  });

  it('puts it after shallow, in a shallow clone', async () => {
    expect((await of101(new Map([[ACME_101, read({ shallow: true, localChanges: changedFiles(1) })]]), new Map([['billing-api', lost]])))?.text).toBe('$(circle-filled) 101 · billing-api · ●1 shallow no access');
  });

  it('ends the text at the repo when the reading of the worktree failed', async () => {
    expect((await of101(new Map([[ACME_101, { kind: 'failed', detail: 'fatal: x' }]]), new Map([['billing-api', lost]])))?.text).toBe('$(circle-filled) 101 · billing-api');
  });

  it('leaves the text as it was for a repo that has access', async () => {
    expect((await of101(new Map([[ACME_101, read()]]), new Map([['web-app', lost]])))?.text).toBe('$(circle-filled) 101 · billing-api');
  });
});

describe('fileItemOf, for the Reference', () => {
  it('gives a file of billing-api, which is on main and up to date, the text of the Reference with its branch, no color and no tooltip', async () => {
    expect(fileItemOf(await exampleIdentity(), file(`${ROOT}/billing-api/src/late-fee.ts`), REFERENCES)).toEqual({
      text: '$(lock) REF · billing-api · main · read-only',
      colorId: undefined,
      tooltip: undefined,
    });
  });

  it('gives a file of admin-tools the branch it is on, not its default, and the reason of the alert as the tooltip', async () => {
    expect(fileItemOf(await exampleIdentity(), file(`${ROOT}/admin-tools/src/audit.ts`), REFERENCES)).toEqual({
      text: '$(lock) REF · admin-tools · ACME-104-audit-log · read-only',
      colorId: undefined,
      tooltip: 'on a Sub-task branch',
    });
  });

  it('gives a Reference with no branch detached HEAD in the place of the branch', async () => {
    const references = [clone('billing-api', undefined, ['not on main'])];
    expect(fileItemOf(await exampleIdentity(), file(`${ROOT}/billing-api/src/late-fee.ts`), references)).toMatchObject({
      text: '$(lock) REF · billing-api · detached HEAD · read-only',
      tooltip: 'not on main',
    });
  });

  it('puts every reason of the alert in the tooltip, one to a line', async () => {
    const references = [clone('billing-api', 'feature', ['not on main', 'local changes'])];
    expect(fileItemOf(await exampleIdentity(), file(`${ROOT}/billing-api/src/late-fee.ts`), references)?.tooltip).toBe('not on main\nlocal changes');
  });

  it('gives no item to a file of billing-api-old, to a name of the list that is no repo, and to a Reference whose reading failed', async () => {
    const identity = await exampleIdentity();
    expect(fileItemOf(identity, file(`${ROOT}/billing-api-old/src/late-fee.ts`), REFERENCES)).toBeUndefined();
    expect(fileItemOf(identity, file(`${ROOT}/not-a-repo/src/index.ts`), REFERENCES)).toBeUndefined();
    expect(fileItemOf(identity, file(`${ROOT}/billing-api/src/late-fee.ts`), [])).toBeUndefined();
  });

  it('keeps the item of a Sub-task for a file of a worktree', async () => {
    expect(fileItemOf(await exampleIdentity(), file(`${ACME_101}/src/late-fee.ts`), REFERENCES)?.text).toBe('$(circle-filled) 101 · billing-api');
  });
});

describe('decorationKey', () => {
  const git = (...worktrees: string[]): GitPort => createMemoryGit(Object.fromEntries(worktrees.map((path) => [path, { kind: 'branch', name: 'work' } as const])));
  const A = `${STORIES}/ACME-1/ACME-2/web-app`;
  const B = `${STORIES}/ACME-1/ACME-3/web-app`;

  it('is the same for two readings that decorate every file the same way', async () => {
    const disk = createMemoryDisk({ [`${A}/a.ts`]: '' });
    expect(decorationKey(await identityOf(disk, git(A)))).toBe(decorationKey(await identityOf(disk, git(A))));
  });

  it('changes when a typed title is set, so the tab is drawn again with the new tooltip', async () => {
    const disk = createMemoryDisk({ [`${A}/a.ts`]: '' });
    const untitled = await identityOf(disk, git(A));
    const titled = await identityOf(disk, git(A), new Map(), new Map([['ACME-2', 'Export totals']]));
    expect(decorationKey(untitled)).not.toBe(decorationKey(titled));
  });

  it('is the same when the branch changes, which no decoration shows', async () => {
    const disk = createMemoryDisk({ [`${A}/a.ts`]: '' });
    const other = createMemoryGit({ [A]: { kind: 'branch', name: 'another' } });
    expect(decorationKey(await identityOf(disk, git(A)))).toBe(decorationKey(await identityOf(disk, other)));
  });

  it('is the same when a Sub-task with no worktree shows up', async () => {
    const before = createMemoryDisk({ [`${A}/a.ts`]: '' });
    const after = createMemoryDisk({ [`${A}/a.ts`]: '', [`${STORIES}/ACME-1/ACME-9/`]: '' });
    expect(decorationKey(await identityOf(before, git(A)))).toBe(decorationKey(await identityOf(after, git(A))));
  });

  it('changes when a worktree shows up', async () => {
    const disk = createMemoryDisk({ [`${A}/a.ts`]: '', [`${B}/b.ts`]: '' });
    expect(decorationKey(await identityOf(disk, git(A)))).not.toBe(decorationKey(await identityOf(disk, git(A, B))));
  });

  it('changes when an extra worktree shows up in a Sub-task', async () => {
    // After web-app in alphabetical order, so that web-app stays the primary.
    const extra = `${STORIES}/ACME-1/ACME-2/worker`;
    const disk = createMemoryDisk({ [`${A}/a.ts`]: '', [`${extra}/b.ts`]: '' });
    expect(decorationKey(await identityOf(disk, git(A)))).not.toBe(decorationKey(await identityOf(disk, git(A, extra))));
  });

  it('changes when a worktree goes away', async () => {
    const disk = createMemoryDisk({ [`${A}/a.ts`]: '', [`${B}/b.ts`]: '' });
    expect(decorationKey(await identityOf(disk, git(A, B)))).not.toBe(decorationKey(await identityOf(disk, git(B))));
  });

  it('changes when the Summary of the Sub-task changes', async () => {
    const issue = (summary: string): string => `**Type:** Sub-task\n**Summary:** ${summary}\n`;
    const first = createMemoryDisk({ [`${STORIES}/ACME-1/ACME-2/ticket.md`]: issue('one'), [`${A}/a.ts`]: '' });
    const second = createMemoryDisk({ [`${STORIES}/ACME-1/ACME-2/ticket.md`]: issue('two'), [`${A}/a.ts`]: '' });
    expect(decorationKey(await identityOf(first, git(A)))).not.toBe(decorationKey(await identityOf(second, git(A))));
  });

  it('changes when the color of the Story changes', async () => {
    const disk = createMemoryDisk({ [`${A}/a.ts`]: '' });
    const blue = await identityOf(disk, git(A), new Map<string, StoryColor>([['ACME-1', 'blue']]));
    const pink = await identityOf(disk, git(A), new Map<string, StoryColor>([['ACME-1', 'pink']]));
    expect(decorationKey(blue)).not.toBe(decorationKey(pink));
  });
});

describe('fileItemOf, for a worktree whose Pull is running', () => {
  const read = (key: string, behindRemote: number): WorktreeStatus => ({
    kind: 'read',
    branch: { kind: 'branch', name: `${key}-late-fee` },
    defaultBranch: 'main',
    commit: '5e1a9c3b7d2f4a6c8e0b1d3f5a7c9e2b4d6f8a01',
    defaultCommit: '6f2b0d4c8e3a5b7d9f1c2e4a6b8d0f3c5e7a9b12',
    behindDefault: 0,
    behindRemote,
    unpushed: 0,
    localOnly: false,
    localChanges: [],
    shallow: false,
    merging: false,
    huskyCommitted: false,
    huskyGenerated: false,
    hooksPath: undefined,
    lockfiles: [],
    dependenciesCommitted: false,
  });
  const error: NoAccess = { folder: '/workspace/shared-types', detail: 'fatal: nope', output: 'fatal: nope' };
  const clicked = { state: { status: read('ACME-202', 4), preview: undefined }, noAccess: undefined };
  const level = withoutPreviews(new Map([[ACME_202, read('ACME-202', 0)]]));
  const of202 = async (statuses: ReadonlyMap<string, WorktreeState>, noAccess: ReadonlyMap<string, NoAccess>, held: ReadonlyMap<string, HeldReading>) =>
    fileItemOf(await exampleIdentity(), file(`${ACME_202}/src/types.ts`), [], statuses, noAccess, held);

  it('shows the indicators the worktree had when the Pull started, whatever the last reading says', async () => {
    expect((await of202(level, new Map(), new Map([[ACME_202, clicked]])))?.text).toBe('$(circle-filled) 202 · shared-types · ⇣4 from remote');
  });

  it('shows no no access when there was none at the click, even if the repo has it now', async () => {
    const shown = await of202(level, new Map([['shared-types', error]]), new Map([[ACME_202, clicked]]));
    expect(shown?.text).toBe('$(circle-filled) 202 · shared-types · ⇣4 from remote');
  });

  it('keeps the no access the repo had at the click, even if it has none now', async () => {
    const shown = await of202(level, new Map(), new Map([[ACME_202, { ...clicked, noAccess: error }]]));
    expect(shown?.text).toBe('$(circle-filled) 202 · shared-types · ⇣4 from remote no access');
  });

  it('shows the last reading and the no access of now for a worktree that is not in the held ones', async () => {
    const now = new Map([['shared-types', error]]);
    expect((await of202(level, now, new Map([[`${STORIES}/ACME-900/ACME-999/shared-types`, clicked]])))?.text).toBe('$(circle-filled) 202 · shared-types · no access');
    expect((await of202(level, now, new Map()))?.text).toBe('$(circle-filled) 202 · shared-types · no access');
  });

  it('shows the no access of now for a file of a Sub-task that is not pulling, while another one is held', async () => {
    const statuses = withoutPreviews(new Map([[ACME_201, read('ACME-201', 0)]]));
    const shown = fileItemOf(await exampleIdentity(), file(`${ACME_201}/src/invoices/filters.tsx`), [], statuses, new Map([['web-app', error]]), new Map([[ACME_202, clicked]]));
    expect(shown?.text).toBe('$(circle-filled) 201 · web-app · no access');
  });

  describe('in a Sub-task with an extra worktree', () => {
    const EXTRA = `${ROOT}/${EXTRA_WORKTREE_101.path}`;
    const late = read('ACME-101', 0);
    const of101 = async (held: ReadonlyMap<string, HeldReading>) => {
      const identity = await identityOf(createExampleDisk(ROOT, { [`${EXTRA}/${EXTRA_WORKTREE_101.file}`]: '' }), createExampleGit(ROOT, [...EXAMPLE_WORKTREES, EXTRA_WORKTREE_101]));
      return fileItemOf(identity, file(`${ACME_101}/src/late-fee.ts`), [], withoutPreviews(new Map([[ACME_101, late]])), new Map([['billing-api', error]]), held);
    };

    it('follows the readings of the worktree of billing-api for a file of it, holding nothing, while 101 web-app is pulled', async () => {
      const shown = await of101(new Map([[EXTRA, { state: { status: read('ACME-101', 2), preview: undefined }, noAccess: undefined }]]));
      expect(shown?.text).toBe('$(circle-filled) 101 · billing-api · no access');
    });

    it('keeps what the worktree of web-app had at the click for a file of it while 101 web-app is pulled', async () => {
      const identity = await identityOf(createExampleDisk(ROOT, { [`${EXTRA}/${EXTRA_WORKTREE_101.file}`]: '' }), createExampleGit(ROOT, [...EXAMPLE_WORKTREES, EXTRA_WORKTREE_101]));
      const statuses = withoutPreviews(new Map([[EXTRA, read('ACME-101', 0)]]));
      const held = new Map([[EXTRA, { state: { status: read('ACME-101', 2), preview: undefined }, noAccess: undefined }]]);
      expect(fileItemOf(identity, file(`${EXTRA}/src/invoice.tsx`), [], statuses, new Map([['web-app', error]]), held)?.text).toBe('$(circle-filled) 101 · web-app · ⇣2 from remote');
    });

    it('keeps what the worktree of billing-api had at the click for a file of it while 101 billing-api is pulled', async () => {
      const shown = await of101(new Map([[ACME_101, { state: { status: read('ACME-101', 4), preview: undefined }, noAccess: undefined }]]));
      expect(shown?.text).toBe('$(circle-filled) 101 · billing-api · ⇣4 from remote');
    });
  });
});

describe('fileItemOf, with the pull request of the branch', () => {
  /** A pull request of the branch of ACME-101, as gh lists it, open with no checks unless the fields say otherwise. */
  const pr = (fields: Partial<PullRequest> = {}): PullRequest => ({
    number: 220,
    title: 'ACME-101: add late fee calculation',
    state: 'OPEN',
    isDraft: false,
    url: 'https://github.example/acme/billing-api/pull/220',
    isCrossRepository: false,
    checks: [],
    ...fields,
  });
  const listed = (...prs: PullRequest[]): PrReadings => new Map([[ACME_101, { branch: 'ACME-101-late-fee', reading: { kind: 'list', prs } }]]);
  const level: WorktreeStatus = {
    kind: 'read',
    branch: { kind: 'branch', name: 'ACME-101-late-fee' },
    defaultBranch: 'main',
    commit: '5e1a9c3b7d2f4a6c8e0b1d3f5a7c9e2b4d6f8a01',
    defaultCommit: '6f2b0d4c8e3a5b7d9f1c2e4a6b8d0f3c5e7a9b12',
    behindDefault: 0,
    behindRemote: 0,
    unpushed: 0,
    localOnly: false,
    localChanges: [],
    shallow: false,
    merging: false,
    huskyCommitted: false,
    huskyGenerated: false,
    hooksPath: undefined,
    lockfiles: [],
    dependenciesCommitted: false,
  };
  const of101 = async (prs: PrReadings, statuses: ReadonlyMap<string, WorktreeStatus> = new Map(), held: ReadonlyMap<string, HeldReading> = new Map()) =>
    fileItemOf(await exampleIdentity(), file(`${ACME_101}/src/late-fee.ts`), [], withoutPreviews(statuses), new Map(), held, prs);

  it('ends the text with PR #220 open for a file of ACME-101, with the blue of the Story and the tooltip as it was', async () => {
    expect(await of101(listed(pr({ checks: ['passing', 'passing'] })))).toEqual({
      text: '$(circle-filled) 101 · billing-api · PR #220 open',
      colorId: 'ticketree.storyBlue',
      tooltip: 'ACME-101 [billing-api] Calculate late fees',
    });
  });

  it('puts the pull request after the indicators: ↑1 · PR #220 open', async () => {
    expect((await of101(listed(pr()), new Map([[ACME_101, { ...level, unpushed: 1 }]])))?.text).toBe('$(circle-filled) 101 · billing-api · ↑1 · PR #220 open');
  });

  it.each([
    ['a draft', pr({ isDraft: true }), 'PR #220 draft'],
    ['a merged one', pr({ state: 'MERGED' }), 'PR #220 merged'],
    ['a closed one', pr({ state: 'CLOSED' }), 'PR #220 closed'],
  ])('says the state of %s, with no CI', async (_, given, piece) => {
    expect((await of101(listed(given)))?.text).toBe(`$(circle-filled) 101 · billing-api · ${piece}`);
  });

  it('says the pull request that counts for the branch: the open one, not a closed one created after it', async () => {
    expect((await of101(listed(pr({ number: 230, state: 'CLOSED' }), pr())))?.text).toBe('$(circle-filled) 101 · billing-api · PR #220 open');
  });

  it.each([
    ['no PR, an empty list', listed()],
    ['no PR, only the pull request of a fork', listed(pr({ isCrossRepository: true }))],
    ['no access', new Map([[ACME_101, { branch: 'ACME-101-late-fee', reading: { kind: 'failed', detail: 'HTTP 404: Not Found' } }]]) as PrReadings],
    ['no reading yet', new Map() as PrReadings],
    ['a reading for a branch the worktree is not on any more', new Map([[ACME_101, { branch: 'ACME-101-old', reading: { kind: 'list', prs: [pr()] } }]]) as PrReadings],
  ])('adds no piece with %s', async (_, prs) => {
    expect((await of101(prs, new Map([[ACME_101, { ...level, unpushed: 1 }]])))?.text).toBe('$(circle-filled) 101 · billing-api · ↑1');
  });

  it('takes the pull request of the worktree of the file, not the one of another', async () => {
    const prs: PrReadings = new Map([[ACME_201, { branch: 'ACME-201-invoice-filters', reading: { kind: 'list', prs: [pr({ number: 58 })] } }]]);
    expect((await of101(prs))?.text).toBe('$(circle-filled) 101 · billing-api');
  });

  it('keeps the indicators of the click during a Pull, and the pull request follows the row', async () => {
    const held = new Map([[ACME_101, { state: { status: { ...level, behindRemote: 4 }, preview: undefined }, noAccess: undefined }]]);
    expect((await of101(listed(pr()), new Map([[ACME_101, level]]), held))?.text).toBe('$(circle-filled) 101 · billing-api · ⇣4 from remote · PR #220 open');
    expect((await of101(listed(pr({ state: 'MERGED' })), new Map([[ACME_101, level]]), held))?.text).toBe('$(circle-filled) 101 · billing-api · ⇣4 from remote · PR #220 merged');
    expect((await of101(listed(), new Map([[ACME_101, level]]), held))?.text).toBe('$(circle-filled) 101 · billing-api · ⇣4 from remote');
  });

  it('keeps the text of the Reference with no pull request, whatever the readings say', async () => {
    const item = fileItemOf(await exampleIdentity(), file(`${ROOT}/billing-api/src/late-fee.ts`), REFERENCES, new Map(), new Map(), new Map(), listed(pr()));
    expect(item?.text).toBe('$(lock) REF · billing-api · main · read-only');
  });
});
