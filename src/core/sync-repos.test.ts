import { describe, expect, it } from 'vitest';
import { createExampleDisk } from '../../sim/ports/example-disk.ts';
import { createExampleGit } from '../../sim/ports/example-git.ts';
import { EXAMPLE_REFERENCES } from '../../sim/ports/example-references.ts';
import { parseIssueKey } from './issue-key.ts';
import { DEFAULT_STORIES_SETTINGS } from './settings.ts';
import { readStoriesFolder, type StoriesModel, type Story, type Subtask } from './stories.ts';
import { reposToSync, worktreesOfRepo } from './sync-repos.ts';

const ROOT = '/workspace';
const CLONES = EXAMPLE_REFERENCES.map(({ name }) => ({ name, path: `${ROOT}/${name}` }));

/** The Stories of the example workspace, as the sandbox has them. */
function exampleModel(): Promise<StoriesModel> {
  return readStoriesFolder(createExampleDisk(ROOT), createExampleGit(ROOT), ROOT, DEFAULT_STORIES_SETTINGS);
}

function subtask(key: string, repo: string, worktree?: string): Subtask {
  const parsed = parseIssueKey(key);
  if (!parsed) throw new Error(`not an issue key: ${key}`);
  return { key: parsed, issue: undefined, repo, worktree: worktree === undefined ? undefined : { name: repo, path: worktree, branch: { kind: 'branch', name: `${key}-work` } } };
}

function story(key: string, ...subtasks: Subtask[]): Story {
  const parsed = parseIssueKey(key);
  if (!parsed) throw new Error(`not an issue key: ${key}`);
  return { key: parsed, issue: undefined, subtasks };
}

const modelOf = (...stories: Story[]): StoriesModel => ({ stories, otherFolders: [], diagnostics: [] });

describe('which repos a Sync of a Sub-task fetches', () => {
  it('fetches only web-app, in its Reference, for the Sub-task ACME-201', async () => {
    expect(reposToSync({ kind: 'subtask', subtask: 'ACME-201' }, await exampleModel(), CLONES)).toEqual([{ name: 'web-app', folder: '/workspace/web-app', advance: true }]);
  });

  it('fetches the repo of a Sub-task without a worktree through the Reference too, when the repo is known', async () => {
    expect(reposToSync({ kind: 'subtask', subtask: 'ACME-102' }, await exampleModel(), CLONES)).toEqual([{ name: 'web-app', folder: '/workspace/web-app', advance: true }]);
  });

  it('fetches a repo that is not on the Reference list through its first worktree, with no Reference to advance', () => {
    const model = modelOf(story('ACME-100', subtask('ACME-101', 'extra-lib', '/workspace/z-tickets/ACME-100/ACME-101/extra-lib')));
    expect(reposToSync({ kind: 'subtask', subtask: 'ACME-101' }, model, CLONES)).toEqual([
      { name: 'extra-lib', folder: '/workspace/z-tickets/ACME-100/ACME-101/extra-lib', advance: false },
    ]);
  });

  it('takes the first worktree of the repo in the order of the Stories and Sub-tasks, not the one of the Sub-task that was asked', () => {
    const first = '/workspace/z-tickets/ACME-100/ACME-101/extra-lib';
    const second = '/workspace/z-tickets/ACME-200/ACME-201/extra-lib';
    const model = modelOf(story('ACME-100', subtask('ACME-101', 'extra-lib', first)), story('ACME-200', subtask('ACME-201', 'extra-lib', second)));
    expect(reposToSync({ kind: 'subtask', subtask: 'ACME-201' }, model, CLONES)).toEqual([{ name: 'extra-lib', folder: first, advance: false }]);
  });

  it('fetches a name of the list that is no clone, but has a worktree, through the worktree', async () => {
    const withoutWebApp = CLONES.filter(({ name }) => name !== 'web-app');
    expect(reposToSync({ kind: 'subtask', subtask: 'ACME-201' }, await exampleModel(), withoutWebApp)).toEqual([
      { name: 'web-app', folder: '/workspace/z-tickets/ACME-200/ACME-201/web-app', advance: false },
    ]);
  });

  it('fetches nothing for a name of the list that is no clone and has no worktree', () => {
    const model = modelOf(story('ACME-100', subtask('ACME-101', 'ghost')));
    expect(reposToSync({ kind: 'subtask', subtask: 'ACME-101' }, model, CLONES)).toEqual([]);
  });

  it('puts nothing in the queue for a Sub-task of an unknown repo', () => {
    const model = modelOf(story('ACME-100', subtask('ACME-101', '')));
    expect(reposToSync({ kind: 'subtask', subtask: 'ACME-101' }, model, CLONES)).toEqual([]);
  });

  it('puts nothing in the queue for a Sub-task that no Story has', async () => {
    expect(reposToSync({ kind: 'subtask', subtask: 'ACME-999' }, await exampleModel(), CLONES)).toEqual([]);
  });
});

describe('the worktrees of a repo', () => {
  it('lists the worktrees of every Story that have the name of the repo, in the order of the Stories and Sub-tasks', () => {
    const model = modelOf(
      story('ACME-100', subtask('ACME-101', 'web-app', '/w/101/web-app'), subtask('ACME-102', 'web-app'), subtask('ACME-103', 'billing-api', '/w/103/billing-api')),
      story('ACME-200', subtask('ACME-201', 'web-app', '/w/201/web-app')),
    );
    expect(worktreesOfRepo(model, 'web-app')).toEqual(['/w/101/web-app', '/w/201/web-app']);
  });

  it('lists none for a repo that has no worktree', async () => {
    expect(worktreesOfRepo(await exampleModel(), 'docs-site')).toEqual([]);
  });
});
