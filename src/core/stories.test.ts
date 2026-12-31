import { describe, expect, it } from 'vitest';
import { createExampleDisk } from '../../sim/ports/example-disk.ts';
import { createExampleGit } from '../../sim/ports/example-git.ts';
import { createMemoryDisk } from '../../sim/ports/memory-disk.ts';
import { createFailingGit } from '../../sim/ports/failing-git.ts';
import { createMemoryGit } from '../../sim/ports/memory-git.ts';
import type { BranchReading, DiskPort, GitPort } from './ports.ts';
import type { PrBranch } from './pr-branches.ts';
import { DEFAULT_STORIES_SETTINGS, type StoriesSettings } from './settings.ts';
import { branchWorktrees, readStoriesFolder, worktreePaths, worktreesOf, type StoriesModel } from './stories.ts';

const ROOT = '/workspace';

function issueFile(type: string, summary = 'Some work'): string {
  return `Fetched from Jira on 2026-11-20\n\n**Type:** ${type}\n**Status:** To Do\n**Summary:** ${summary}\n`;
}

const ON_A_BRANCH: BranchReading = { kind: 'branch', name: 'ACME-101-late-fee' };

async function read(files: Record<string, string>, settings: Partial<StoriesSettings> = {}, git: GitPort = createMemoryGit({})): Promise<StoriesModel> {
  return readStoriesFolder(createMemoryDisk(files), git, ROOT, { ...DEFAULT_STORIES_SETTINGS, ...settings });
}

const storyKeys = (model: StoriesModel): string[] => model.stories.map((story) => story.key.key);
const otherNames = (model: StoriesModel): string[] => model.otherFolders.map((folder) => folder.name);

describe('readStoriesFolder', () => {
  it('takes a folder named as an issue key with an issue file of type Story for a Story', async () => {
    const model = await read({ [`${ROOT}/z-tickets/ACME-100/ticket.md`]: issueFile('Story', 'Late fees') });
    expect(storyKeys(model)).toEqual(['ACME-100']);
    expect(model.stories[0]?.issue).toMatchObject({ type: 'Story', summary: 'Late fees' });
    expect(otherNames(model)).toEqual([]);
  });

  it('compares the issue type ignoring case', async () => {
    const model = await read({ [`${ROOT}/z-tickets/ACME-100/ticket.md`]: issueFile('story') });
    expect(storyKeys(model)).toEqual(['ACME-100']);
  });

  it('compares the configured issue types ignoring case too', async () => {
    const model = await read({ [`${ROOT}/z-tickets/ACME-100/ticket.md`]: issueFile('Story') }, { storyIssueTypes: ['STORY'] });
    expect(storyKeys(model)).toEqual(['ACME-100']);
  });

  it('sends a folder with an issue file of another type to Other folders', async () => {
    const model = await read({ [`${ROOT}/z-tickets/OPS-7/ticket.md`]: issueFile('Task') });
    expect(storyKeys(model)).toEqual([]);
    expect(otherNames(model)).toEqual(['OPS-7']);
  });

  it('sends a folder with an issue file of another type to Other folders even when it has its own plan', async () => {
    const model = await read({
      [`${ROOT}/z-tickets/OPS-7/ticket.md`]: issueFile('Task'),
      [`${ROOT}/z-tickets/OPS-7/tickets/01-rotate-logs.md`]: '# 01',
    });
    expect(otherNames(model)).toEqual(['OPS-7']);
  });

  it('makes OPS-7 a Story when the configured types contain Story and Task', async () => {
    const model = await read({ [`${ROOT}/z-tickets/OPS-7/ticket.md`]: issueFile('Task') }, { storyIssueTypes: ['Story', 'Task'] });
    expect(storyKeys(model)).toEqual(['OPS-7']);
    expect(otherNames(model)).toEqual([]);
  });

  it('takes a folder named as an issue key, with no issue file and no own plan, for a Story', async () => {
    const model = await read({ [`${ROOT}/z-tickets/ACME-400/notes.md`]: 'x' });
    expect(storyKeys(model)).toEqual(['ACME-400']);
    expect(model.stories[0]?.issue).toBeUndefined();
  });

  it('takes an empty folder named as an issue key for a Story', async () => {
    const model = await read({ [`${ROOT}/z-tickets/ACME-400/`]: '' });
    expect(storyKeys(model)).toEqual(['ACME-400']);
  });

  it('sends a folder with no issue file but with its own plan to Other folders', async () => {
    const model = await read({ [`${ROOT}/z-tickets/ACME-500/tickets/01-first.md`]: '# 01' });
    expect(storyKeys(model)).toEqual([]);
    expect(otherNames(model)).toEqual(['ACME-500']);
  });

  it('does not count a plan folder without any plan ticket as an own plan', async () => {
    const model = await read({ [`${ROOT}/z-tickets/ACME-500/tickets/README.txt`]: 'x', [`${ROOT}/z-tickets/ACME-501/tickets/`]: '' });
    expect(storyKeys(model)).toEqual(['ACME-500', 'ACME-501']);
  });

  it('finds the own plan in the folder the plan folder setting names', async () => {
    const files = { [`${ROOT}/z-tickets/ACME-500/plan/01-first.md`]: '# 01' };
    expect(otherNames(await read(files, { planFolder: 'plan' }))).toEqual(['ACME-500']);
    expect(storyKeys(await read(files))).toEqual(['ACME-500']);
  });

  it('does not count a plan folder that is only deeper inside as an own plan', async () => {
    const model = await read({ [`${ROOT}/z-tickets/ACME-100/ACME-101/tickets/01-first.md`]: '# 01' });
    expect(storyKeys(model)).toEqual(['ACME-100']);
  });

  it('sends a folder whose name is not an issue key to Other folders, whatever it has inside', async () => {
    const model = await read({
      [`${ROOT}/z-tickets/scratch/ticket.md`]: issueFile('Story'),
      [`${ROOT}/z-tickets/_retro/ACME-100/ticket.md`]: issueFile('Story'),
    });
    expect(storyKeys(model)).toEqual([]);
    expect(otherNames(model)).toEqual(['_retro', 'scratch']);
  });

  it('sends a folder with an empty issue file to Other folders, because it has no type', async () => {
    const model = await read({ [`${ROOT}/z-tickets/ACME-100/ticket.md`]: '' });
    expect(otherNames(model)).toEqual(['ACME-100']);
  });

  it('does not let an empty entry in the configured types make a typeless issue file a Story', async () => {
    const model = await read({ [`${ROOT}/z-tickets/ACME-100/ticket.md`]: '' }, { storyIssueTypes: [''] });
    expect(otherNames(model)).toEqual(['ACME-100']);
  });

  it('sends a folder with an issue file that is not an issue file to Other folders without failing', async () => {
    const model = await read({ [`${ROOT}/z-tickets/ACME-100/ticket.md`]: '\u0000 not an issue file �' });
    expect(otherNames(model)).toEqual(['ACME-100']);
  });

  it('lists the Stories in ascending order of number', async () => {
    const model = await read({
      [`${ROOT}/z-tickets/ACME-300/`]: '',
      [`${ROOT}/z-tickets/ACME-20/`]: '',
      [`${ROOT}/z-tickets/ACME-100/`]: '',
    });
    expect(storyKeys(model)).toEqual(['ACME-20', 'ACME-100', 'ACME-300']);
  });

  it('breaks a tie between Stories of the same number by the whole key', async () => {
    const model = await read({ [`${ROOT}/z-tickets/ZED-5/`]: '', [`${ROOT}/z-tickets/ACME-5/`]: '', [`${ROOT}/z-tickets/ACME-4/`]: '' });
    expect(storyKeys(model)).toEqual(['ACME-4', 'ACME-5', 'ZED-5']);
  });

  it('lists Other folders in the order of the Explorer', async () => {
    const model = await read({ [`${ROOT}/z-tickets/scratch/a.md`]: '', [`${ROOT}/z-tickets/OPS-7/ticket.md`]: issueFile('Task'), [`${ROOT}/z-tickets/_retro/a.md`]: '' });
    expect(otherNames(model)).toEqual(['_retro', 'OPS-7', 'scratch']);
  });

  it('never lists the state folder, in any list', async () => {
    const model = await read({ [`${ROOT}/z-tickets/.ticketree/colors.json`]: '{}', [`${ROOT}/z-tickets/ACME-100/`]: '' });
    expect(storyKeys(model)).toEqual(['ACME-100']);
    expect(otherNames(model)).toEqual([]);
  });

  it('sends the other hidden folders to Other folders', async () => {
    const model = await read({ [`${ROOT}/z-tickets/.git/HEAD`]: 'ref', [`${ROOT}/z-tickets/.ticketree/colors.json`]: '{}' });
    expect(otherNames(model)).toEqual(['.git']);
  });

  it('does not list loose files of the Stories folder', async () => {
    const model = await read({ [`${ROOT}/z-tickets/GLOSSARY.md`]: '# Glossary', [`${ROOT}/z-tickets/ACME-100`]: 'a file named as a key' });
    expect(model).toEqual({ stories: [], otherFolders: [], diagnostics: [] });
  });

  it('gives nothing for an empty Stories folder', async () => {
    expect(await read({ [`${ROOT}/z-tickets/`]: '' })).toEqual({ stories: [], otherFolders: [], diagnostics: [] });
  });

  it('gives nothing for a Stories folder that does not exist', async () => {
    expect(await read({ [`${ROOT}/web-app/package.json`]: '{}' })).toEqual({ stories: [], otherFolders: [], diagnostics: [] });
  });

  it('reads the Stories folder the setting names', async () => {
    const model = await read({ [`${ROOT}/z-tickets/ACME-1/`]: '', [`${ROOT}/work/ACME-2/`]: '' }, { storiesFolder: 'work' });
    expect(storyKeys(model)).toEqual(['ACME-2']);
  });

  it('finds, with the example data, the three Stories and three other folders', async () => {
    const model = await readStoriesFolder(createExampleDisk(ROOT), createExampleGit(ROOT), ROOT, DEFAULT_STORIES_SETTINGS);
    expect(storyKeys(model)).toEqual(['ACME-100', 'ACME-200', 'ACME-300']);
    expect(otherNames(model)).toEqual(['_retro', 'OPS-7', 'scratch']);
    expect(model.stories[0]?.issue).toMatchObject({ summary: 'Late fees on invoices', status: 'In Progress', fetchedOn: '2026-11-20' });
  });
});

const STORY = `${ROOT}/z-tickets/ACME-100`;
const subtaskKeys = (model: StoriesModel, story = 0): string[] => model.stories[story]?.subtasks.map((subtask) => subtask.key.key) ?? [];
const subtaskFile = (parent: string): string => `Fetched from Jira on 2026-11-20\n\n**Key:** ACME-101\n**Type:** Sub-task\n**Parent:** ${parent}\n**Summary:** Some work\n`;

describe('readStoriesFolder, Sub-tasks', () => {
  it('takes a folder inside a Story, named as an issue key, for a Sub-task', async () => {
    const model = await read({ [`${STORY}/ACME-101/ticket.md`]: subtaskFile('ACME-100') });
    expect(subtaskKeys(model)).toEqual(['ACME-101']);
    expect(model.stories[0]?.subtasks[0]?.issue).toMatchObject({ key: 'ACME-101', summary: 'Some work' });
  });

  it('lists the Sub-tasks of a Story in ascending order of number', async () => {
    const model = await read({ [`${STORY}/ACME-110/`]: '', [`${STORY}/ACME-102/`]: '', [`${STORY}/ACME-1001/`]: '' });
    expect(subtaskKeys(model)).toEqual(['ACME-102', 'ACME-110', 'ACME-1001']);
  });

  it('breaks a tie between Sub-tasks of the same number by the whole key', async () => {
    const model = await read({ [`${STORY}/ZED-101/`]: '', [`${STORY}/ACME-101/`]: '', [`${STORY}/ACME-100/`]: '' });
    expect(subtaskKeys(model)).toEqual(['ACME-100', 'ACME-101', 'ZED-101']);
  });

  it('does not show as a Sub-task a folder whose issue file has another Story as Parent, and shows it nowhere', async () => {
    const model = await read({ [`${STORY}/ACME-101/ticket.md`]: subtaskFile('ACME-200'), [`${STORY}/ACME-102/ticket.md`]: subtaskFile('ACME-100') });
    expect(subtaskKeys(model)).toEqual(['ACME-102']);
    expect(otherNames(model)).toEqual([]);
  });

  it('shows as a Sub-task a folder whose issue file has the Story as Parent, even with spaces around it', async () => {
    const model = await read({ [`${STORY}/ACME-101/ticket.md`]: subtaskFile('  ACME-100  ') });
    expect(subtaskKeys(model)).toEqual(['ACME-101']);
  });

  it('shows as a Sub-task a folder whose issue file has a blank Parent', async () => {
    const model = await read({ [`${STORY}/ACME-101/ticket.md`]: subtaskFile(''), [`${STORY}/ACME-102/ticket.md`]: '**Summary:** Work with no Parent line' });
    expect(subtaskKeys(model)).toEqual(['ACME-101', 'ACME-102']);
  });

  it('shows as a Sub-task a folder with no issue file', async () => {
    const model = await read({ [`${STORY}/ACME-101/notes.md`]: 'x' });
    expect(subtaskKeys(model)).toEqual(['ACME-101']);
    expect(model.stories[0]?.subtasks[0]?.issue).toBeUndefined();
  });

  it('compares the Parent with the whole key of the Story, not with the number', async () => {
    const model = await read({ [`${STORY}/ACME-101/ticket.md`]: subtaskFile('100') });
    expect(subtaskKeys(model)).toEqual([]);
  });

  it('does not show the folders inside a Story that are not named as an issue key, nor its files', async () => {
    const model = await read({ [`${STORY}/docs/adr/0001.md`]: 'x', [`${STORY}/spec.md`]: 'x', [`${STORY}/ACME-101`]: 'a file named as a key' });
    expect(subtaskKeys(model)).toEqual([]);
    expect(otherNames(model)).toEqual([]);
  });

  it('gives a Story that has no Sub-task an empty list', async () => {
    expect(subtaskKeys(await read({ [`${STORY}/`]: '' }))).toEqual([]);
  });

  it('never lists the state folder of the Stories folder, nor one inside a Sub-task', async () => {
    const model = await read({ [`${ROOT}/z-tickets/.ticketree/x.json`]: '{}', [`${STORY}/ACME-101/.ticketree/x.json`]: '{}' });
    expect(JSON.stringify(model)).not.toContain('.ticketree');
  });
});

describe('readStoriesFolder, the worktree of a Sub-task', () => {
  const tree = `${STORY}/ACME-101/billing-api`;

  it('takes a folder of the Sub-task that git confirms as the root of a worktree for its worktree, and its name for the repo', async () => {
    const model = await read({ [`${tree}/package.json`]: '{}' }, {}, createMemoryGit({ [tree]: ON_A_BRANCH }));
    expect(model.stories[0]?.subtasks[0]).toMatchObject({ repo: 'billing-api', worktree: { name: 'billing-api', path: tree, branch: ON_A_BRANCH } });
  });

  it('does not take for a worktree a folder with a .git entry that git does not confirm', async () => {
    const model = await read({ [`${tree}/.git`]: 'gitdir: /nowhere', [`${STORY}/ACME-101/web-app/.git/HEAD`]: 'ref: refs/heads/main' });
    expect(model.stories[0]?.subtasks[0]?.worktree).toBeUndefined();
    expect(model.stories[0]?.subtasks[0]?.repo).toBe('');
  });

  it('does not take for a worktree a folder that git confirms but that is not directly inside the Sub-task', async () => {
    const model = await read({ [`${STORY}/ACME-101/deeper/billing-api/package.json`]: '{}' }, {}, createMemoryGit({ [`${STORY}/ACME-101/deeper/billing-api`]: ON_A_BRANCH }));
    expect(model.stories[0]?.subtasks[0]?.worktree).toBeUndefined();
  });

  it('does not take the plan folder for a worktree, even if git confirms it', async () => {
    const plan = `${STORY}/ACME-101/tickets`;
    const model = await read({ [`${plan}/01-first.md`]: '# 01' }, {}, createMemoryGit({ [plan]: ON_A_BRANCH }));
    expect(model.stories[0]?.subtasks[0]?.worktree).toBeUndefined();
  });

  it('does not take the plan folder the settings name for a worktree either', async () => {
    const plan = `${STORY}/ACME-101/plan`;
    const model = await read({ [`${plan}/01-first.md`]: '# 01' }, { planFolder: 'plan' }, createMemoryGit({ [plan]: ON_A_BRANCH }));
    expect(model.stories[0]?.subtasks[0]?.worktree).toBeUndefined();
  });

  it('shows the first worktree in alphabetical order when a Sub-task has two', async () => {
    const files = { [`${STORY}/ACME-101/web-app/package.json`]: '{}', [`${STORY}/ACME-101/admin-tools/package.json`]: '{}', [`${STORY}/ACME-101/Billing-api/package.json`]: '{}' };
    const git = createMemoryGit({
      [`${STORY}/ACME-101/web-app`]: ON_A_BRANCH,
      [`${STORY}/ACME-101/admin-tools`]: ON_A_BRANCH,
      [`${STORY}/ACME-101/Billing-api`]: ON_A_BRANCH,
    });
    const subtask = (await read(files, {}, git)).stories[0]?.subtasks[0];
    expect(subtask?.repo).toBe('admin-tools');
  });

  it('skips a folder git does not confirm and takes the next one that it does', async () => {
    const files = { [`${STORY}/ACME-101/aaa-notes/x.md`]: 'x', [`${STORY}/ACME-101/web-app/package.json`]: '{}' };
    const subtask = (await read(files, {}, createMemoryGit({ [`${STORY}/ACME-101/web-app`]: ON_A_BRANCH }))).stories[0]?.subtasks[0];
    expect(subtask?.repo).toBe('web-app');
  });

  it('keeps what git says about the branch: a name, detached HEAD or a failure', async () => {
    const files = { [`${STORY}/ACME-101/a/x`]: '', [`${STORY}/ACME-102/b/x`]: '', [`${STORY}/ACME-103/c/x`]: '' };
    const git = createMemoryGit({
      [`${STORY}/ACME-101/a`]: ON_A_BRANCH,
      [`${STORY}/ACME-102/b`]: { kind: 'detachedHead' },
      [`${STORY}/ACME-103/c`]: { kind: 'failed', detail: 'fatal: bad HEAD' },
    });
    const subtasks = (await read(files, {}, git)).stories[0]?.subtasks ?? [];
    expect(subtasks.map((subtask) => subtask.worktree?.branch)).toEqual([ON_A_BRANCH, { kind: 'detachedHead' }, { kind: 'failed', detail: 'fatal: bad HEAD' }]);
  });

  it('counts a folder as no worktree, and says why in the diagnostics, when git cannot run', async () => {
    const git = createFailingGit('spawn git ENOENT');
    const model = await read({ [`${STORY}/ACME-101/billing-api/package.json`]: '{}' }, {}, git);
    expect(model.stories[0]?.subtasks[0]?.worktree).toBeUndefined();
    expect(model.diagnostics).toEqual([`${STORY}/ACME-101/billing-api: spawn git ENOENT`]);
  });
});

describe('readStoriesFolder, the extra worktrees of a Sub-task', () => {
  const subtaskFolder = `${STORY}/ACME-101`;
  const files = {
    [`${subtaskFolder}/billing-api/package.json`]: '{}',
    [`${subtaskFolder}/web-app/package.json`]: '{}',
    [`${subtaskFolder}/admin-tools/package.json`]: '{}',
    [`${subtaskFolder}/tickets/01-first.md`]: '**Repo:** `billing-api`\n',
  };
  const ON_WEB_APP: BranchReading = { kind: 'branch', name: 'ACME-101-invoice-view' };
  const ON_ADMIN_TOOLS: BranchReading = { kind: 'branch', name: 'ACME-101-admin' };
  const git = createMemoryGit({
    [`${subtaskFolder}/billing-api`]: ON_A_BRANCH,
    [`${subtaskFolder}/web-app`]: ON_WEB_APP,
    [`${subtaskFolder}/admin-tools`]: ON_ADMIN_TOOLS,
  });
  const readWith = (primary: ReadonlyMap<string, string>, git2: GitPort = git, files2: Record<string, string> = files): Promise<StoriesModel> =>
    readStoriesFolder(createMemoryDisk(files2), git2, ROOT, DEFAULT_STORIES_SETTINGS, new Map(), primary);

  it('keeps the saved primary repo as the worktree and the repo of the Sub-task, and the others as extras in alphabetical order, each with its branch', async () => {
    const subtask = (await readWith(new Map([['ACME-101', 'billing-api']]))).stories[0]?.subtasks[0];
    expect(subtask).toMatchObject({ repo: 'billing-api', worktree: { name: 'billing-api', path: `${subtaskFolder}/billing-api`, branch: ON_A_BRANCH } });
    expect(subtask?.extras).toEqual([
      { name: 'admin-tools', path: `${subtaskFolder}/admin-tools`, branch: ON_ADMIN_TOOLS },
      { name: 'web-app', path: `${subtaskFolder}/web-app`, branch: ON_WEB_APP },
    ]);
  });

  it('takes the first in alphabetical order for the primary with no saved entry', async () => {
    const subtask = (await readWith(new Map())).stories[0]?.subtasks[0];
    expect(subtask?.worktree?.name).toBe('admin-tools');
    expect(subtask?.extras.map((extra) => extra.name)).toEqual(['billing-api', 'web-app']);
  });

  it('takes the saved primary repo even when it is not the first in alphabetical order', async () => {
    const twoFiles = { [`${subtaskFolder}/billing-api/package.json`]: '{}', [`${subtaskFolder}/web-app/package.json`]: '{}' };
    const subtask = (await readWith(new Map([['ACME-101', 'web-app']]), git, twoFiles)).stories[0]?.subtasks[0];
    expect(subtask).toMatchObject({ repo: 'web-app', worktree: { name: 'web-app' } });
    expect(subtask?.extras.map((extra) => extra.name)).toEqual(['billing-api']);
  });

  it('gives a Sub-task with one worktree no extra', async () => {
    const one = { [`${subtaskFolder}/web-app/package.json`]: '{}' };
    const subtask = (await readWith(new Map([['ACME-101', 'billing-api']]), git, one)).stories[0]?.subtasks[0];
    expect(subtask).toMatchObject({ repo: 'web-app', worktree: { name: 'web-app' }, extras: [] });
  });

  it('gives a Sub-task with no worktree no extra', async () => {
    const subtask = (await readWith(new Map(), createMemoryGit({}))).stories[0]?.subtasks[0];
    expect(subtask).toMatchObject({ repo: 'billing-api', worktree: undefined, extras: [] });
  });

  it('gives every worktree of a Sub-task, the primary first, then the extras in alphabetical order', async () => {
    const subtask = (await readWith(new Map([['ACME-101', 'billing-api']]))).stories[0]?.subtasks[0];
    expect(subtask && worktreesOf(subtask).map((worktree) => worktree.name)).toEqual(['billing-api', 'admin-tools', 'web-app']);
  });

  it('gives the folder of every worktree of the Stories, the extras after the primary of their Sub-task', async () => {
    expect(worktreePaths(await readWith(new Map([['ACME-101', 'billing-api']])))).toEqual([
      `${subtaskFolder}/billing-api`,
      `${subtaskFolder}/admin-tools`,
      `${subtaskFolder}/web-app`,
    ]);
  });

  it('gives every worktree on a branch, the extras too, for gh to be asked about', async () => {
    expect(branchWorktrees(await readWith(new Map([['ACME-101', 'billing-api']])))).toEqual([
      { path: `${subtaskFolder}/billing-api`, branch: 'ACME-101-late-fee' },
      { path: `${subtaskFolder}/admin-tools`, branch: 'ACME-101-admin' },
      { path: `${subtaskFolder}/web-app`, branch: 'ACME-101-invoice-view' },
    ]);
  });
});

describe('readStoriesFolder, the repo of a Sub-task', () => {
  const plan = `${STORY}/ACME-101/tickets`;

  it('takes the repo of the first plan ticket in order of file name when there is no worktree', async () => {
    const model = await read({ [`${plan}/02-later.md`]: '**Repo:** `web-app`\n', [`${plan}/01-first.md`]: '**Repo:** `billing-api`\n' });
    expect(model.stories[0]?.subtasks[0]?.repo).toBe('billing-api');
  });

  it('takes the name of the worktree folder before the repo of the plan', async () => {
    const tree = `${STORY}/ACME-101/web-app`;
    const model = await read({ [`${plan}/01-first.md`]: '**Repo:** `billing-api`\n', [`${tree}/package.json`]: '{}' }, {}, createMemoryGit({ [tree]: ON_A_BRANCH }));
    expect(model.stories[0]?.subtasks[0]?.repo).toBe('web-app');
  });

  it('gives no repo to a Sub-task with no worktree and no plan', async () => {
    expect((await read({ [`${STORY}/ACME-101/ticket.md`]: subtaskFile('ACME-100') })).stories[0]?.subtasks[0]).toMatchObject({ repo: '', worktree: undefined });
  });

  it('gives no repo when the first plan ticket has no marker line, even if a later one has it', async () => {
    const model = await read({ [`${plan}/01-first.md`]: '# 01: no repo here\n', [`${plan}/02-later.md`]: '**Repo:** `web-app`\n' });
    expect(model.stories[0]?.subtasks[0]?.repo).toBe('');
  });

  it('reads the marker line the settings name', async () => {
    const files = { [`${plan}/01-first.md`]: '**Repo:** `billing-api`\nRepository: web-app\n' };
    expect((await read(files, { repoMarker: 'Repository:' })).stories[0]?.subtasks[0]?.repo).toBe('web-app');
  });

  it('reads the plan from the plan folder the settings name', async () => {
    const files = { [`${STORY}/ACME-101/plan/01-first.md`]: '**Repo:** `web-app`\n', [`${plan}/01-first.md`]: '**Repo:** `billing-api`\n' };
    expect((await read(files, { planFolder: 'plan' })).stories[0]?.subtasks[0]?.repo).toBe('web-app');
  });

  it('ignores a plan folder with no plan ticket', async () => {
    expect((await read({ [`${plan}/README.txt`]: '**Repo:** `billing-api`' })).stories[0]?.subtasks[0]?.repo).toBe('');
  });
});

describe('readStoriesFolder, the PR branch of a Sub-task', () => {
  const plan = `${STORY}/ACME-101/tickets`;
  const SAVED = new Map([['ACME-101', { repo: 'web-app', branch: 'ACME-101-late-fee' }]]);
  const readSaved = (files: Record<string, string>, git: GitPort = createMemoryGit({}), saved: ReadonlyMap<string, PrBranch> = SAVED): Promise<StoriesModel> =>
    readStoriesFolder(createMemoryDisk(files), git, ROOT, DEFAULT_STORIES_SETTINGS, saved);

  it('gives a Sub-task the repo and the branch saved for its whole key', async () => {
    const model = await readSaved({ [`${STORY}/ACME-101/ticket.md`]: subtaskFile('ACME-100') });
    expect(model.stories[0]?.subtasks[0]).toMatchObject({ repo: 'web-app', prBranch: { repo: 'web-app', branch: 'ACME-101-late-fee' }, worktree: undefined });
  });

  it('takes the saved repo before the repo of the first plan ticket', async () => {
    const model = await readSaved({ [`${plan}/01-first.md`]: '**Repo:** `shared-types`\n' });
    expect(model.stories[0]?.subtasks[0]?.repo).toBe('web-app');
  });

  it('takes the name of the worktree folder before the saved repo', async () => {
    const tree = `${STORY}/ACME-101/billing-api`;
    const model = await readSaved({ [`${tree}/package.json`]: '{}' }, createMemoryGit({ [tree]: ON_A_BRANCH }));
    expect(model.stories[0]?.subtasks[0]).toMatchObject({ repo: 'billing-api', prBranch: { repo: 'web-app', branch: 'ACME-101-late-fee' } });
  });

  it('takes the repo of the first plan ticket for a Sub-task with no saved entry', async () => {
    const model = await readSaved({ [`${plan}/01-first.md`]: '**Repo:** `shared-types`\n', [`${STORY}/ACME-102/ticket.md`]: '' }, createMemoryGit({}), new Map([['ACME-102', { repo: 'web-app', branch: 'ACME-102-x' }]]));
    expect(model.stories[0]?.subtasks.map((subtask) => [subtask.key.key, subtask.repo, subtask.prBranch])).toEqual([
      ['ACME-101', 'shared-types', undefined],
      ['ACME-102', 'web-app', { repo: 'web-app', branch: 'ACME-102-x' }],
    ]);
  });

  it('gives no repo to a Sub-task with no worktree, no saved entry and no plan', async () => {
    const model = await readSaved({ [`${STORY}/ACME-101/ticket.md`]: subtaskFile('ACME-100') }, createMemoryGit({}), new Map());
    expect(model.stories[0]?.subtasks[0]).toMatchObject({ repo: '', prBranch: undefined });
  });

  it('gives the saved entry again to a Sub-task whose folder comes back', async () => {
    const files = { [`${STORY}/ticket.md`]: issueFile('Story') };
    expect((await readSaved(files)).stories[0]?.subtasks).toEqual([]);
    const back = await readSaved({ ...files, [`${STORY}/ACME-101/ticket.md`]: '' });
    expect(back.stories[0]?.subtasks[0]).toMatchObject({ repo: 'web-app', prBranch: { repo: 'web-app', branch: 'ACME-101-late-fee' } });
  });
});

describe('readStoriesFolder, the plan of a Sub-task', () => {
  const plan = `${STORY}/ACME-101/tickets`;
  const planOf = async (files: Record<string, string>, settings: Partial<StoriesSettings> = {}): Promise<string[]> =>
    ((await read(files, settings)).stories[0]?.subtasks[0]?.plan ?? []).map((ticket) => ticket.name);

  it('takes for plan tickets only the files directly in the plan folder named with two digits, a hyphen and the rest, ending in .md in any case', async () => {
    const names = await planOf({
      [`${plan}/01-first.md`]: '# 01',
      [`${plan}/02-second.MD`]: '# 02',
      [`${plan}/README.md`]: '# Plan',
      [`${plan}/01-notes.txt`]: 'notes',
      [`${plan}/1-intro.md`]: '# 1',
      [`${plan}/05-old/01-older.md`]: '# 01',
      [`${plan}/06-empty/`]: '',
    });
    expect(names).toEqual(['01-first.md', '02-second.MD']);
  });

  it('gives no plan to a Sub-task with no plan folder, an empty one, or one with only a README.md', async () => {
    expect(await planOf({ [`${STORY}/ACME-101/ticket.md`]: subtaskFile('ACME-100') })).toEqual([]);
    expect(await planOf({ [`${plan}/`]: '' })).toEqual([]);
    expect(await planOf({ [`${plan}/README.md`]: '# Plan' })).toEqual([]);
  });

  it('orders the plan by number, and two plan tickets of the same number by name in the order of the Explorer, counting both', async () => {
    const names = await planOf({
      [`${plan}/10-last.md`]: '',
      [`${plan}/02-b.md`]: '',
      [`${plan}/02-a10.md`]: '',
      [`${plan}/02-a9.md`]: '',
      [`${plan}/01-z.md`]: '',
    });
    expect(names).toEqual(['01-z.md', '02-a9.md', '02-a10.md', '02-b.md', '10-last.md']);
  });

  it('reads each plan ticket: its path, its number as written, its title, whether it is done and what blocks it', async () => {
    const model = await read({ [`${plan}/01-first.md`]: '# 01\n\n**Blocked by:** None\n\n**Done:** 2026-11-21\n', [`${plan}/02-second.md`]: '# 02\n\n**Blocked by:** 01: First\n' });
    expect(model.stories[0]?.subtasks[0]?.plan).toEqual([
      { name: '01-first.md', path: `${plan}/01-first.md`, number: '01', repo: '', text: { title: '01', done: true, doneText: '2026-11-21', blockedByLine: '**Blocked by:** None', blockers: { kind: 'none' } } },
      { name: '02-second.md', path: `${plan}/02-second.md`, number: '02', repo: '', text: { title: '02', done: false, doneText: undefined, blockedByLine: '**Blocked by:** 01: First', blockers: { kind: 'some', numbers: ['01'], paths: [] } } },
    ]);
  });

  it('reads the repo each plan ticket names, in the order of the plan, empty for one with no marker line or that could not be read, also in a Sub-task with a worktree', async () => {
    const tree = `${STORY}/ACME-101/billing-api`;
    const files = {
      [`${plan}/01-first.md`]: '# 01\n\n**Repo:** `billing-api`\n',
      [`${plan}/02-second.md`]: '# 02\n',
      [`${plan}/03-third.md`]: '# 03\n\n**Repo:** `web-app` (branch ACME-101-invoice)\n',
      [`${tree}/package.json`]: '{}',
    };
    const model = await read(files, {}, createMemoryGit({ [tree]: ON_A_BRANCH }));
    expect(model.stories[0]?.subtasks[0]?.plan.map((ticket) => ticket.repo)).toEqual(['billing-api', '', 'web-app']);
  });

  it('reads the plan from the plan folder the settings name', async () => {
    expect(await planOf({ [`${STORY}/ACME-101/plan/01-first.md`]: '', [`${plan}/02-other.md`]: '' }, { planFolder: 'plan' })).toEqual(['01-first.md']);
  });

  it('reads the plan of a Sub-task that has a worktree too', async () => {
    const tree = `${STORY}/ACME-101/billing-api`;
    const model = await read({ [`${plan}/01-first.md`]: '', [`${tree}/package.json`]: '{}' }, {}, createMemoryGit({ [tree]: ON_A_BRANCH }));
    expect(model.stories[0]?.subtasks[0]?.plan.map((ticket) => ticket.name)).toEqual(['01-first.md']);
  });

  it('lists the plan folder once for the plan and the repo of a Sub-task with no worktree', async () => {
    const memory = createMemoryDisk({ [`${plan}/01-first.md`]: '**Repo:** `billing-api`\n' });
    const listed: string[] = [];
    const disk: DiskPort = { ...memory, list: (path) => (listed.push(path), memory.list(path)) };
    const subtask = (await readStoriesFolder(disk, createMemoryGit({}), ROOT, DEFAULT_STORIES_SETTINGS)).stories[0]?.subtasks[0];
    expect(subtask?.repo).toBe('billing-api');
    expect(subtask?.plan.map((ticket) => ticket.name)).toEqual(['01-first.md']);
    expect(listed.filter((path) => path === plan)).toHaveLength(1);
  });

  it('reads a plan ticket by the done marker and the blocked-by marker of the settings: with **Completed:**, a **Done:** line does not count and a **Completed:** line does', async () => {
    const model = await read(
      {
        [`${plan}/01-first.md`]: '# 01\n\n**Done:** 2026-11-21\n',
        [`${plan}/02-second.md`]: '# 02\n\n**Completed:** 2026-11-21\n',
        [`${plan}/03-third.md`]: '# 03\n\n**Blocked by:** 01\n\nWaits for: 02\n',
      },
      { doneMarker: '**Completed:**', blockedByMarker: 'Waits for:' },
    );
    expect(model.stories[0]?.subtasks[0]?.plan.map((ticket) => [ticket.name, ticket.text?.done, ticket.text?.blockedByLine])).toEqual([
      ['01-first.md', false, undefined],
      ['02-second.md', true, undefined],
      ['03-third.md', false, 'Waits for: 02'],
    ]);
  });

  it('keeps reading the tree when a plan ticket cannot be read', async () => {
    const memory = createMemoryDisk({ [`${plan}/01-first.md`]: '', [`${plan}/02-second.md`]: '' });
    const disk: DiskPort = {
      ...memory,
      tryReadText: (path) => (path === `${plan}/01-first.md` ? Promise.resolve({ kind: 'failed', detail: 'EACCES: permission denied' }) : memory.tryReadText(path)),
    };
    const subtask = (await readStoriesFolder(disk, createMemoryGit({}), ROOT, DEFAULT_STORIES_SETTINGS)).stories[0]?.subtasks[0];
    expect(subtask?.plan.map((ticket) => [ticket.name, ticket.text?.done])).toEqual([
      ['01-first.md', undefined],
      ['02-second.md', false],
    ]);
  });

  it('keeps a plan ticket that cannot be read in the plan, and says the file and the first line of the error in the diagnostics', async () => {
    const memory = createMemoryDisk({ [`${plan}/01-first.md`]: '', [`${plan}/02-second.md`]: '' });
    const disk: DiskPort = {
      ...memory,
      tryReadText: (path) => (path === `${plan}/01-first.md` ? Promise.resolve({ kind: 'failed', detail: 'EACCES: permission denied' }) : memory.tryReadText(path)),
    };
    const model = await readStoriesFolder(disk, createMemoryGit({}), ROOT, DEFAULT_STORIES_SETTINGS);
    expect(model.stories[0]?.subtasks[0]?.plan.map((ticket) => ticket.name)).toEqual(['01-first.md', '02-second.md']);
    expect(model.diagnostics).toEqual([`${plan}/01-first.md: EACCES: permission denied`]);
  });

  it('gives no plan and no repo to a Sub-task whose plan folder cannot be listed, says the folder and the first line of the error, and reads the rest', async () => {
    const memory = createExampleDisk(ROOT);
    const failing = `${ROOT}/z-tickets/ACME-100/ACME-102/tickets`;
    const disk: DiskPort = {
      ...memory,
      list: (path) => (path === failing ? Promise.reject(new Error(`EACCES: permission denied, scandir '${failing}'\n    at readdir`)) : memory.list(path)),
    };
    const model = await readStoriesFolder(disk, createExampleGit(ROOT), ROOT, DEFAULT_STORIES_SETTINGS);
    const summary = model.stories.map((story) => story.subtasks.map((subtask) => [subtask.key.key, subtask.repo, subtask.plan.length]));
    expect(summary).toEqual([
      [
        ['ACME-101', 'billing-api', 4],
        ['ACME-102', '', 0],
      ],
      [
        ['ACME-201', 'web-app', 3],
        ['ACME-202', 'shared-types', 1],
      ],
      [['ACME-301', '', 0]],
    ]);
    expect(model.diagnostics).toEqual([`${failing}: EACCES: permission denied, scandir '${failing}'`]);
  });

  it('sends a folder with no issue file whose plan folder cannot be listed to Other folders, says the folder once, and reads the rest', async () => {
    const memory = createExampleDisk(ROOT, { [`${ROOT}/z-tickets/ACME-400/tickets/01-first.md`]: '# 01' });
    const failing = `${ROOT}/z-tickets/ACME-400/tickets`;
    const disk: DiskPort = {
      ...memory,
      list: (path) => (path === failing ? Promise.reject(new Error(`EACCES: permission denied, scandir '${failing}'\n    at readdir`)) : memory.list(path)),
    };
    const model = await readStoriesFolder(disk, createExampleGit(ROOT), ROOT, DEFAULT_STORIES_SETTINGS);
    const all = await readStoriesFolder(memory, createExampleGit(ROOT), ROOT, DEFAULT_STORIES_SETTINGS);
    expect(storyKeys(model)).toEqual(storyKeys(all));
    expect(storyKeys(model)).not.toContain('ACME-400');
    expect(otherNames(model)).toContain('ACME-400');
    expect(otherNames(model)).toEqual(otherNames(all));
    expect(model.diagnostics).toEqual([`${failing}: EACCES: permission denied, scandir '${failing}'`]);
  });
});

describe('readStoriesFolder, the files the blockers by path point to', () => {
  const ACME_101 = `${STORY}/ACME-101/tickets`;
  const ACME_102 = `${STORY}/ACME-102/tickets`;
  const OF_ACME_101 = '../ACME-101/tickets/02-expose-late-fee-in-api.md';
  const waiting = (path: string): string => `# 02: Read the late fee from the invoice resource\n\n**Blocked by:** \`${path}\`\n`;

  /** Reads the Stories folder from the disk and gives what ACME-102 knows of the files its blockers by path point to. */
  async function blockerFilesOf(disk: DiskPort, settings: Partial<StoriesSettings> = {}): Promise<[string, string][]> {
    const model = await readStoriesFolder(disk, createMemoryGit({}), ROOT, { ...DEFAULT_STORIES_SETTINGS, ...settings });
    const subtask = model.stories[0]?.subtasks.find((one) => one.key.key === 'ACME-102');
    return [...(subtask?.blockerFiles ?? [])];
  }

  it('takes the 02 of ACME-101 of the example data, which the 02 of ACME-102 waits for, as not done', async () => {
    expect(await blockerFilesOf(createExampleDisk(ROOT))).toEqual([[OF_ACME_101, 'notDone']]);
  });

  it('takes the 02 of ACME-101 as done once it has the done line, even if its work is only staged', async () => {
    const disk = createExampleDisk(ROOT);
    const file = `${ACME_101}/02-expose-late-fee-in-api.md`;
    await disk.writeText(file, `${(await disk.readText(file)) ?? ''}\n**Done:** 2026-11-21, ACME-101: expose the late fee\n`);
    expect(await blockerFilesOf(disk)).toEqual([[OF_ACME_101, 'done']]);
  });

  it('judges the file by the done marker of the settings, like a plan ticket', async () => {
    const disk = createExampleDisk(ROOT);
    const file = `${ACME_101}/02-expose-late-fee-in-api.md`;
    await disk.writeText(file, `${(await disk.readText(file)) ?? ''}\n**Completed:** 2026-11-21\n`);
    expect(await blockerFilesOf(disk)).toEqual([[OF_ACME_101, 'notDone']]);
    expect(await blockerFilesOf(disk, { doneMarker: '**Completed:**' })).toEqual([[OF_ACME_101, 'done']]);
  });

  it('takes a path whose extension is not in lower case to the file of that name, done or not', async () => {
    const file = `${ACME_101}/02-x.MD`;
    const path = '../ACME-101/tickets/02-x.MD';
    const disk = createMemoryDisk({ [`${ACME_102}/02-b.md`]: waiting(path), [file]: '# 02: X\n' });
    expect(await blockerFilesOf(disk)).toEqual([[path, 'notDone']]);
    await disk.writeText(file, '# 02: X\n\n**Done:** 2026-11-21, ACME-101: x\n');
    expect(await blockerFilesOf(disk)).toEqual([[path, 'done']]);
  });

  it('takes a path to a file that does not exist as missing', async () => {
    const disk = createMemoryDisk({ [`${ACME_102}/02-b.md`]: waiting('../ACME-101/tickets/09-gone.md') });
    expect(await blockerFilesOf(disk)).toEqual([['../ACME-101/tickets/09-gone.md', 'missing']]);
  });

  it('takes an absolute path, and a path that goes out of the Stories folder, as outside, and does not read the file', async () => {
    const absolute = `${ROOT}/README.md`;
    const out = '../../../README.md';
    const memory = createMemoryDisk({
      [`${ACME_102}/01-a.md`]: waiting(absolute),
      [`${ACME_102}/02-b.md`]: waiting(out),
      [`${ROOT}/README.md`]: '**Done:** 2026-11-21\n',
    });
    const read: string[] = [];
    const disk: DiskPort = {
      ...memory,
      readText: (path) => (read.push(path), memory.readText(path)),
      tryReadText: (path) => (read.push(path), memory.tryReadText(path)),
      tryReadBytes: (path) => (read.push(path), memory.tryReadBytes(path)),
    };
    expect(await blockerFilesOf(disk)).toEqual([
      [absolute, 'outside'],
      [out, 'outside'],
    ]);
    expect(read).not.toContain(`${ROOT}/README.md`);
  });

  it('takes a file that exists and cannot be read as unreadable', async () => {
    const memory = createMemoryDisk({ [`${ACME_102}/02-b.md`]: waiting(OF_ACME_101), [`${ACME_101}/02-expose-late-fee-in-api.md`]: '' });
    const disk: DiskPort = {
      ...memory,
      tryReadText: (path) => (path.startsWith(ACME_101) ? Promise.resolve({ kind: 'failed', detail: 'EACCES: permission denied' }) : memory.tryReadText(path)),
    };
    expect(await blockerFilesOf(disk)).toEqual([[OF_ACME_101, 'unreadable']]);
  });

  it('says the file another Sub-task points to and the first line of the error in the diagnostics when it cannot be read', async () => {
    const file = `${STORY}/ACME-101/review.md`;
    const memory = createMemoryDisk({ [`${ACME_102}/02-b.md`]: waiting('../ACME-101/review.md'), [file]: '' });
    const disk: DiskPort = {
      ...memory,
      tryReadText: (path) => (path === file ? Promise.resolve({ kind: 'failed', detail: 'EACCES: permission denied' }) : memory.tryReadText(path)),
    };
    const model = await readStoriesFolder(disk, createMemoryGit({}), ROOT, DEFAULT_STORIES_SETTINGS);
    expect(model.diagnostics).toEqual([`${file}: EACCES: permission denied`]);
  });

  it('says a file that is a plan ticket of its Sub-task and the blocker of another once when it cannot be read', async () => {
    const file = `${ACME_101}/02-expose-late-fee-in-api.md`;
    const memory = createMemoryDisk({ [`${ACME_102}/02-b.md`]: waiting(OF_ACME_101), [file]: '' });
    const disk: DiskPort = {
      ...memory,
      tryReadText: (path) => (path === file ? Promise.resolve({ kind: 'failed', detail: 'EACCES: permission denied' }) : memory.tryReadText(path)),
    };
    const model = await readStoriesFolder(disk, createMemoryGit({}), ROOT, DEFAULT_STORIES_SETTINGS);
    // ACME-101 reads it as its own plan ticket too, and the same failure makes one line.
    expect(model.diagnostics).toEqual([`${file}: EACCES: permission denied`]);
  });

  it('knows no file for a Sub-task whose plan has no blocker by path', async () => {
    const model = await readStoriesFolder(createExampleDisk(ROOT), createExampleGit(ROOT), ROOT, DEFAULT_STORIES_SETTINGS);
    expect(model.stories[0]?.subtasks.find((one) => one.key.key === 'ACME-101')?.blockerFiles.size).toBe(0);
  });
});

describe('readStoriesFolder, the Sub-tasks of the example data', () => {
  it('finds ACME-101 with a worktree in billing-api, ACME-102 with the plan of web-app and ACME-301 with neither', async () => {
    const model = await readStoriesFolder(createExampleDisk(ROOT), createExampleGit(ROOT), ROOT, DEFAULT_STORIES_SETTINGS);
    const summary = model.stories.map((story) => story.subtasks.map((subtask) => [subtask.key.key, subtask.repo, subtask.worktree?.branch]));
    expect(summary).toEqual([
      [
        ['ACME-101', 'billing-api', { kind: 'branch', name: 'ACME-101-late-fee' }],
        ['ACME-102', 'web-app', undefined],
      ],
      [
        ['ACME-201', 'web-app', { kind: 'branch', name: 'ACME-201-invoice-filters' }],
        ['ACME-202', 'shared-types', { kind: 'branch', name: 'ACME-202-filter-types' }],
      ],
      [['ACME-301', '', undefined]],
    ]);
  });

  it('reads the plans of ACME-101, ACME-102, ACME-201 and ACME-202, and none for ACME-301', async () => {
    const model = await readStoriesFolder(createExampleDisk(ROOT), createExampleGit(ROOT), ROOT, DEFAULT_STORIES_SETTINGS);
    const plans = model.stories.map((story) => story.subtasks.map((subtask) => [subtask.key.key, subtask.plan.map((ticket) => `${ticket.number}${ticket.text?.done ? ' done' : ''}`)]));
    expect(plans).toEqual([
      [
        ['ACME-101', ['01', '02', '03', '04']],
        ['ACME-102', ['01', '02']],
      ],
      [
        ['ACME-201', ['01 done', '02', '03']],
        ['ACME-202', ['01']],
      ],
      [['ACME-301', []]],
    ]);
  });
});

describe('worktreePaths', () => {
  it('lists the folder of each worktree of the example Stories, in the order of the Stories and their Sub-tasks, and none for a Sub-task with no worktree', async () => {
    const model = await readStoriesFolder(createExampleDisk(ROOT), createExampleGit(ROOT), ROOT, DEFAULT_STORIES_SETTINGS);
    expect(worktreePaths(model)).toEqual([
      `${ROOT}/z-tickets/ACME-100/ACME-101/billing-api`,
      `${ROOT}/z-tickets/ACME-200/ACME-201/web-app`,
      `${ROOT}/z-tickets/ACME-200/ACME-202/shared-types`,
    ]);
  });

  it('lists none for no Story', () => {
    expect(worktreePaths({ stories: [], otherFolders: [], diagnostics: [] })).toEqual([]);
  });
});

describe('readStoriesFolder, the notes of a Story', () => {
  const STORY = `${ROOT}/z-tickets/ACME-100`;

  async function notesOfStory(files: Record<string, string>, disk?: DiskPort): Promise<{ notes: string[]; diagnostics: string[] }> {
    const model = await readStoriesFolder(disk ?? createMemoryDisk(files), createMemoryGit({}), ROOT, DEFAULT_STORIES_SETTINGS);
    return { notes: [...(model.stories[0]?.notes ?? [])].sort(), diagnostics: model.diagnostics };
  }

  async function notesInOrder(files: Record<string, string>, links: Record<string, string>): Promise<{ notes: readonly string[]; diagnostics: string[] }> {
    const model = await readStoriesFolder(createMemoryDisk(files, links), createMemoryGit({}), ROOT, DEFAULT_STORIES_SETTINGS);
    return { notes: model.stories[0]?.notes ?? [], diagnostics: model.diagnostics };
  }

  it('reads the notes of ACME-100 of the example data, each by its path relative to the folder of the Story', async () => {
    const model = await readStoriesFolder(createExampleDisk(ROOT), createExampleGit(ROOT), ROOT, DEFAULT_STORIES_SETTINGS);
    expect(model.stories.map((story) => [...story.notes].sort())).toEqual([
      ['docs/adr/0001-round-late-fees-per-invoice.md', 'notes-kickoff.md', 'spec.md'],
      ['spec.md'],
      [],
    ]);
    expect(model.stories[0]?.folder).toBe(STORY);
  });

  it('leaves out the ticket.md directly in the folder of the Story, and takes in a ticket.md of a subfolder with no issue name', async () => {
    const { notes } = await notesOfStory({ [`${STORY}/ticket.md`]: issueFile('Story'), [`${STORY}/meetings/ticket.md`]: '# x' });
    expect(notes).toEqual(['meetings/ticket.md']);
  });

  it('leaves out every folder of the first level named as an issue, a Sub-task of the Story (ACME-101) or not (ACME-150), and all inside it', async () => {
    const { notes } = await notesOfStory({
      [`${STORY}/ticket.md`]: issueFile('Story'),
      [`${STORY}/ACME-101/ticket.md`]: issueFile('Sub-task'),
      [`${STORY}/ACME-101/notes.md`]: '',
      [`${STORY}/ACME-101/billing-api/README.md`]: '',
      [`${STORY}/ACME-150/draft.md`]: '',
      [`${STORY}/spec.md`]: '',
    });
    expect(notes).toEqual(['spec.md']);
  });

  it('takes in a folder named as an issue deeper than the first level, docs/ACME-150', async () => {
    const { notes } = await notesOfStory({ [`${STORY}/ticket.md`]: issueFile('Story'), [`${STORY}/docs/ACME-150/draft.md`]: '' });
    expect(notes).toEqual(['docs/ACME-150/draft.md']);
  });

  it('leaves out the hidden files and folders, .DS_Store and .obsidian/, and all inside them, at any depth', async () => {
    const { notes } = await notesOfStory({
      [`${STORY}/ticket.md`]: issueFile('Story'),
      [`${STORY}/.DS_Store`]: '',
      [`${STORY}/.obsidian/workspace.json`]: '{}',
      [`${STORY}/docs/.DS_Store`]: '',
      [`${STORY}/docs/.drafts/idea.md`]: '',
      [`${STORY}/docs/adr/0001-late-fee-cap.md`]: '',
    });
    expect(notes).toEqual(['docs/adr/0001-late-fee-cap.md']);
  });

  it('takes in the files of a tickets/ folder directly in the folder of the Story, tickets/01-draft.md', async () => {
    const { notes } = await notesOfStory({ [`${STORY}/ticket.md`]: issueFile('Story'), [`${STORY}/tickets/01-draft.md`]: '# 01' });
    expect(notes).toEqual(['tickets/01-draft.md']);
  });

  it('gives a Story with only its ticket.md no notes, and an empty folder none either', async () => {
    const { notes } = await notesOfStory({ [`${STORY}/ticket.md`]: issueFile('Story'), [`${STORY}/docs/`]: '' });
    expect(notes).toEqual([]);
  });

  it('leaves out a link to a folder, the Story itself (docs/self) or a whole repo (billing-code), and all inside it, at any depth, with no line in the diagnostics', async () => {
    const { notes, diagnostics } = await notesInOrder(
      {
        [`${STORY}/ticket.md`]: issueFile('Story'),
        [`${STORY}/spec.md`]: '',
        [`${STORY}/docs/adr/0001-round-late-fees-per-invoice.md`]: '',
        [`${ROOT}/code/billing-api/package.json`]: '{}',
        [`${ROOT}/code/billing-api/node_modules/left-pad/index.js`]: '',
      },
      { [`${STORY}/billing-code`]: `${ROOT}/code/billing-api`, [`${STORY}/docs/self`]: STORY },
    );
    expect(notes).toEqual(['spec.md', 'docs/adr/0001-round-late-fees-per-invoice.md']);
    expect(diagnostics).toEqual([]);
  });

  it('leaves out a folder of the notes that cannot be listed, keeps the other notes, and says the folder and the first line of the error in the diagnostics', async () => {
    const files = { [`${STORY}/ticket.md`]: issueFile('Story'), [`${STORY}/spec.md`]: '', [`${STORY}/private/secret.md`]: '', [`${STORY}/docs/adr.md`]: '' };
    const memory = createMemoryDisk(files);
    const disk: DiskPort = {
      ...memory,
      list: (path) => (path === `${STORY}/private` ? Promise.reject(new Error(`EACCES: permission denied, scandir '${STORY}/private'\n    at readdir`)) : memory.list(path)),
    };
    const { notes, diagnostics } = await notesOfStory(files, disk);
    expect(notes).toEqual(['docs/adr.md', 'spec.md']);
    expect(diagnostics).toEqual([`${STORY}/private: EACCES: permission denied, scandir '${STORY}/private'`]);
  });
});

describe('readStoriesFolder, the title that counts', () => {
  const STORY = `${ROOT}/z-tickets/ACME-300`;
  const SUBTASK = `${STORY}/ACME-302`;
  const noSummary = 'Fetched from Jira on 2026-11-20\n\n**Type:** Story\n**Status:** To Do\n';

  async function readWithTitles(files: Record<string, string>, titles: Record<string, string>): Promise<StoriesModel> {
    return readStoriesFolder(createMemoryDisk(files), createMemoryGit({}), ROOT, DEFAULT_STORIES_SETTINGS, new Map(), new Map(), new Map(Object.entries(titles)));
  }

  it.each([
    ['no issue file and no typed title', undefined, {}, undefined],
    ['no issue file and a typed title', undefined, { 'ACME-300': 'Late fee rules' }, 'Late fee rules'],
    ['no issue file and a typed title of nothing', undefined, { 'ACME-300': '' }, undefined],
    ['an issue file with a Summary and no typed title', 'Late fees on invoices', {}, 'Late fees on invoices'],
    ['an issue file with a Summary and a typed title', 'Late fees on invoices', { 'ACME-300': 'Fees' }, 'Fees'],
    ['an issue file with a Summary and a typed title of nothing', 'Late fees on invoices', { 'ACME-300': '' }, 'Late fees on invoices'],
    ['an issue file with no Summary and no typed title', '', {}, undefined],
    ['an issue file with no Summary and a typed title', '', { 'ACME-300': 'Fees' }, 'Fees'],
    ['a typed title under a key that is not the exact key of the folder', 'Late fees on invoices', { 'acme-300': 'Fees' }, 'Late fees on invoices'],
    ['a typed title of another Story', 'Late fees on invoices', { 'ACME-100': 'Fees' }, 'Late fees on invoices'],
  ])('gives a Story with %s the title that counts', async (_what, summary, titles, expected) => {
    const files: Record<string, string> = summary === undefined ? { [`${STORY}/.keep`]: '' } : { [`${STORY}/ticket.md`]: summary === '' ? noSummary : issueFile('Story', summary) };
    const story = (await readWithTitles(files, titles)).stories[0];
    expect(story?.title).toBe(expected);
  });

  it.each([
    ['no issue file and no typed title', undefined, {}, undefined],
    ['no issue file and a typed title', undefined, { 'ACME-302': 'Export totals' }, 'Export totals'],
    ['no issue file and a typed title of nothing', undefined, { 'ACME-302': '' }, undefined],
    ['an issue file with a Summary and no typed title', '[billing-api] Export totals', {}, '[billing-api] Export totals'],
    ['an issue file with a Summary and a typed title', '[billing-api] Export totals', { 'ACME-302': 'Totals' }, 'Totals'],
    ['an issue file with a Summary and a typed title of nothing', '[billing-api] Export totals', { 'ACME-302': '' }, '[billing-api] Export totals'],
    ['an issue file with no Summary and a typed title', '', { 'ACME-302': 'Totals' }, 'Totals'],
    ['an issue file with no Summary and no typed title', '', {}, undefined],
    ['a typed title of the Story, which does not reach its Sub-task', undefined, { 'ACME-300': 'Fees' }, undefined],
  ])('gives a Sub-task with %s the title that counts', async (_what, summary, titles, expected) => {
    const subtaskIssue: Record<string, string> = summary === undefined ? {} : { [`${SUBTASK}/ticket.md`]: `${summary === '' ? noSummary : issueFile('Task', summary)}**Parent:** ACME-300\n` };
    const files: Record<string, string> = { [`${STORY}/ticket.md`]: issueFile('Story', 'Late fees'), [`${SUBTASK}/.keep`]: '', ...subtaskIssue };
    const subtask = (await readWithTitles(files, titles)).stories[0]?.subtasks[0];
    expect(subtask?.title).toBe(expected);
  });

  it('keeps the issue of a Story with a typed title, because its status and date come only from there', async () => {
    const story = (await readWithTitles({ [`${STORY}/ticket.md`]: issueFile('Story', 'Late fees') }, { 'ACME-300': 'Fees' })).stories[0];
    expect(story?.issue).toMatchObject({ summary: 'Late fees', status: 'To Do', fetchedOn: '2026-11-20' });
  });

  it('does not read a typed title for a folder of Other folders', async () => {
    const model = await readWithTitles({ [`${ROOT}/z-tickets/OPS-7/ticket.md`]: issueFile('Task') }, { 'OPS-7': 'Rotate logs' });
    expect(model.otherFolders).toEqual([{ name: 'OPS-7' }]);
  });
});
