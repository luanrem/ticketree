import { describe, expect, it } from 'vitest';
import { createExampleDisk } from '../../sim/ports/example-disk.ts';
import { createExampleGit } from '../../sim/ports/example-git.ts';
import { EXAMPLE_REFERENCES } from '../../sim/ports/example-references.ts';
import { EXAMPLE_WORKTREES, EXTRA_WORKTREE_101 } from '../../sim/ports/example-worktrees.ts';
import { parseIssueKey } from './issue-key.ts';
import { DEFAULT_STORIES_SETTINGS } from './settings.ts';
import { loadStoriesView } from './stories-view.ts';
import { readStoriesFolder, type StoriesModel, type Story, type Subtask } from './stories.ts';
import { createSyncQueue } from './sync-queue.ts';
import { reposToSync, worktreesOfRepo, type SyncRepo } from './sync-repos.ts';

const ROOT = '/workspace';
const CLONES = EXAMPLE_REFERENCES.map(({ name }) => ({ name, path: `${ROOT}/${name}` }));

/** The Stories of the example workspace, as the sandbox has them. */
function exampleModel(): Promise<StoriesModel> {
  return readStoriesFolder(createExampleDisk(ROOT), createExampleGit(ROOT), ROOT, DEFAULT_STORIES_SETTINGS);
}

function subtask(key: string, repo: string, worktree?: string): Subtask {
  const parsed = parseIssueKey(key);
  if (!parsed) throw new Error(`not an issue key: ${key}`);
  return { key: parsed, folder: `${ROOT}/z-tickets/${key}`, issue: undefined, title: undefined, repo, prBranch: undefined, worktree: worktree === undefined ? undefined : { name: repo, path: worktree, branch: { kind: 'branch', name: `${key}-work` } }, extras: [], plan: [], blockerFiles: new Map() };
}

function story(key: string, ...subtasks: Subtask[]): Story {
  const parsed = parseIssueKey(key);
  if (!parsed) throw new Error(`not an issue key: ${key}`);
  return { key: parsed, issue: undefined, title: undefined, subtasks, folder: `${ROOT}/z-tickets/${key}`, notes: [] };
}

const modelOf = (...stories: Story[]): StoriesModel => ({ stories, otherFolders: [], diagnostics: [] });

describe('which repos a Sync of a Sub-task fetches', () => {
  it('fetches only web-app, in its Reference, for the Sub-task ACME-201', async () => {
    expect(reposToSync({ kind: 'subtask', subtask: 'ACME-201', repo: 'web-app' }, await exampleModel(), CLONES)).toEqual([{ name: 'web-app', folder: '/workspace/web-app', advance: true }]);
  });

  it('fetches only the repo of each row of ACME-101 with what the row hands to Sync this repo, through its Reference, and gives the row 102, with no worktree, no Sync', async () => {
    const disk = createExampleDisk(ROOT, { [`${ROOT}/${EXTRA_WORKTREE_101.path}/${EXTRA_WORKTREE_101.file}`]: '' });
    const { view, identity } = await loadStoriesView(disk, createExampleGit(ROOT, [...EXAMPLE_WORKTREES, EXTRA_WORKTREE_101]), ROOT, DEFAULT_STORIES_SETTINGS, new Map());
    const rows = new Map((view.rows[0]?.children ?? []).filter((row) => row.kind.startsWith('subtask')).map((row) => [row.label, row]));
    const fetchedBy = (label: string): SyncRepo[] => {
      const sync = rows.get(label)?.sync;
      if (!sync) throw new Error(`no Sync on the row ${label}`);
      return reposToSync(sync, identity.model, CLONES);
    };
    expect([...rows.keys()]).toEqual(['101 billing-api', '101 web-app', '102 web-app']);
    expect(fetchedBy('101 billing-api')).toEqual([{ name: 'billing-api', folder: '/workspace/billing-api', advance: true }]);
    expect(fetchedBy('101 web-app')).toEqual([{ name: 'web-app', folder: '/workspace/web-app', advance: true }]);
    expect(rows.get('102 web-app')?.sync).toBeUndefined();
  });

  it('fetches a repo that is not on the Reference list through its first worktree, with no Reference to advance', () => {
    const model = modelOf(story('ACME-100', subtask('ACME-101', 'extra-lib', '/workspace/z-tickets/ACME-100/ACME-101/extra-lib')));
    expect(reposToSync({ kind: 'subtask', subtask: 'ACME-101', repo: 'extra-lib' }, model, CLONES)).toEqual([
      { name: 'extra-lib', folder: '/workspace/z-tickets/ACME-100/ACME-101/extra-lib', advance: false },
    ]);
  });

  it('takes the first worktree of the repo in the order of the Stories and Sub-tasks, not the one of the Sub-task that was asked', () => {
    const first = '/workspace/z-tickets/ACME-100/ACME-101/extra-lib';
    const second = '/workspace/z-tickets/ACME-200/ACME-201/extra-lib';
    const model = modelOf(story('ACME-100', subtask('ACME-101', 'extra-lib', first)), story('ACME-200', subtask('ACME-201', 'extra-lib', second)));
    expect(reposToSync({ kind: 'subtask', subtask: 'ACME-201', repo: 'extra-lib' }, model, CLONES)).toEqual([{ name: 'extra-lib', folder: first, advance: false }]);
  });

  it('fetches a name of the list that is no clone, but has a worktree, through the worktree', async () => {
    const withoutWebApp = CLONES.filter(({ name }) => name !== 'web-app');
    expect(reposToSync({ kind: 'subtask', subtask: 'ACME-201', repo: 'web-app' }, await exampleModel(), withoutWebApp)).toEqual([
      { name: 'web-app', folder: '/workspace/z-tickets/ACME-200/ACME-201/web-app', advance: false },
    ]);
  });

  it('fetches nothing for a name of the list that is no clone and has no worktree', () => {
    const model = modelOf(story('ACME-100', subtask('ACME-101', 'ghost')));
    expect(reposToSync({ kind: 'subtask', subtask: 'ACME-101', repo: 'ghost' }, model, CLONES)).toEqual([]);
  });

  it('puts nothing in the queue for a Sub-task that no Story has', async () => {
    expect(reposToSync({ kind: 'subtask', subtask: 'ACME-999', repo: 'web-app' }, await exampleModel(), CLONES)).toEqual([]);
  });
});

const SIX = ['admin-tools', 'billing-api', 'docs-site', 'legacy-reports', 'shared-types', 'web-app'];
const names = (repos: SyncRepo[]): string[] => repos.map(({ name }) => name).sort();

describe('which repos a Sync fetches, with an extra worktree', () => {
  const STORY = `${ROOT}/z-tickets/ACME-100`;
  const billing = `${STORY}/ACME-101/billing-api`;
  const webApp = `${STORY}/ACME-101/web-app`;
  const extraLib = `${STORY}/ACME-101/extra-lib`;

  /** ACME-101 with a primary worktree of billing-api and an extra of each repo given, and ACME-102 with no worktree, of web-app. */
  function withExtras(...extras: [string, string][]): StoriesModel {
    const acme101 = subtask('ACME-101', 'billing-api', billing);
    const withThem: Subtask = { ...acme101, extras: extras.map(([name, path]) => ({ name, path, branch: { kind: 'branch', name: `ACME-101-${name}` } })) };
    return modelOf(story('ACME-100', withThem, subtask('ACME-102', 'web-app')), story('ACME-200', subtask('ACME-201', 'shared-types', `${ROOT}/z-tickets/ACME-200/ACME-201/shared-types`)));
  }

  it('fetches only the repo of the row for Sync this repo: web-app on the row of the extra, billing-api on the row of the primary', () => {
    const model = withExtras(['web-app', webApp]);
    expect(reposToSync({ kind: 'subtask', subtask: 'ACME-101', repo: 'web-app' }, model, CLONES)).toEqual([{ name: 'web-app', folder: '/workspace/web-app', advance: true }]);
    expect(reposToSync({ kind: 'subtask', subtask: 'ACME-101', repo: 'billing-api' }, model, CLONES)).toEqual([{ name: 'billing-api', folder: '/workspace/billing-api', advance: true }]);
  });

  it('fetches the repo of the primary and of the extra for Sync this Story, each once, with the repo of a Sub-task with no worktree', () => {
    const repos = reposToSync({ kind: 'story', story: 'ACME-100' }, withExtras(['extra-lib', extraLib], ['web-app', webApp]), CLONES);
    expect(repos).toEqual([
      { name: 'billing-api', folder: '/workspace/billing-api', advance: true },
      { name: 'extra-lib', folder: extraLib, advance: false },
      { name: 'web-app', folder: '/workspace/web-app', advance: true },
    ]);
  });

  it('fetches the repo of every extra for Sync all repos, one that is not on the Reference list in the folder of the extra', () => {
    const repos = reposToSync({ kind: 'all' }, withExtras(['extra-lib', extraLib]), CLONES);
    expect(names(repos)).toEqual([...SIX, 'extra-lib'].sort());
    expect(repos.find(({ name }) => name === 'extra-lib')).toEqual({ name: 'extra-lib', folder: extraLib, advance: false });
  });

  it('lists the extras among the worktrees of their repo, in the order of the Stories, of the Sub-tasks and, inside a Sub-task, the primary first', () => {
    const other = `${ROOT}/z-tickets/ACME-200/ACME-201/web-app`;
    const acme201 = subtask('ACME-201', 'web-app', other);
    const model = withExtras(['web-app', webApp]);
    const both: StoriesModel = { ...model, stories: [...model.stories.slice(0, 1), story('ACME-200', acme201)] };
    expect(worktreesOfRepo(both, 'web-app')).toEqual([webApp, other]);
    expect(worktreesOfRepo(both, 'billing-api')).toEqual([billing]);
  });
});

describe('which repos a Sync of all repos fetches', () => {
  it('fetches the six repos of the example workspace, each in its Reference, which then advances', async () => {
    const repos = reposToSync({ kind: 'all' }, await exampleModel(), CLONES);
    expect(names(repos)).toEqual(SIX);
    expect(repos.every(({ name, folder, advance }) => advance && folder === `/workspace/${name}`)).toBe(true);
  });

  it('fetches a repo of a Sub-task with a worktree that is not on the list through its first worktree, besides the clones', () => {
    const worktree = '/workspace/z-tickets/ACME-100/ACME-101/extra-lib';
    const model = modelOf(story('ACME-100', subtask('ACME-101', 'extra-lib', worktree), subtask('ACME-102', 'web-app', '/w/102/web-app')));
    const repos = reposToSync({ kind: 'all' }, model, CLONES);
    expect(names(repos)).toEqual([...SIX, 'extra-lib'].sort());
    expect(repos.find(({ name }) => name === 'extra-lib')).toEqual({ name: 'extra-lib', folder: worktree, advance: false });
    expect(repos.find(({ name }) => name === 'web-app')).toEqual({ name: 'web-app', folder: '/workspace/web-app', advance: true });
  });

  it('fetches a name of the list that is no clone, but has a worktree, through the worktree, once', async () => {
    const withoutWebApp = CLONES.filter(({ name }) => name !== 'web-app');
    const repos = reposToSync({ kind: 'all' }, await exampleModel(), withoutWebApp);
    expect(names(repos)).toEqual(SIX);
    expect(repos.find(({ name }) => name === 'web-app')).toEqual({ name: 'web-app', folder: '/workspace/z-tickets/ACME-200/ACME-201/web-app', advance: false });
  });

  it('leaves out a name of the list that is no clone and has no worktree, so that it does not count in the total', async () => {
    const withoutLegacyReports = CLONES.filter(({ name }) => name !== 'legacy-reports');
    const repos = reposToSync({ kind: 'all' }, await exampleModel(), withoutLegacyReports);
    expect(names(repos)).toEqual(SIX.filter((name) => name !== 'legacy-reports'));
    expect(repos).toHaveLength(SIX.length - 1);
  });

  it('fetches nothing when there is no clone and no worktree', () => {
    expect(reposToSync({ kind: 'all' }, modelOf(story('ACME-100', subtask('ACME-101', 'web-app'))), [])).toEqual([]);
  });

  it('leaves out a Sub-task of no known repo', () => {
    expect(reposToSync({ kind: 'all' }, modelOf(story('ACME-100', subtask('ACME-101', ''))), [])).toEqual([]);
  });
});

describe('which repos a Sync of a Story fetches', () => {
  it('fetches only web-app and shared-types for the Story ACME-200', async () => {
    expect(names(reposToSync({ kind: 'story', story: 'ACME-200' }, await exampleModel(), CLONES))).toEqual(['shared-types', 'web-app']);
  });

  it('fetches billing-api and web-app for the Story ACME-100, web-app through its Reference although ACME-102 has no worktree', async () => {
    const repos = reposToSync({ kind: 'story', story: 'ACME-100' }, await exampleModel(), CLONES);
    expect(repos).toEqual(expect.arrayContaining([{ name: 'web-app', folder: '/workspace/web-app', advance: true }, { name: 'billing-api', folder: '/workspace/billing-api', advance: true }]));
    expect(names(repos)).toEqual(['billing-api', 'web-app']);
  });

  it('lists a repo once when two Sub-tasks of the Story have it', () => {
    const model = modelOf(story('ACME-100', subtask('ACME-101', 'web-app', '/w/101/web-app'), subtask('ACME-102', 'web-app')));
    expect(names(reposToSync({ kind: 'story', story: 'ACME-100' }, model, CLONES))).toEqual(['web-app']);
  });

  it('fetches a repo of the Story that is no clone through the first worktree of that repo, even one of another Story', () => {
    const first = '/w/100/101/extra-lib';
    const model = modelOf(story('ACME-100', subtask('ACME-101', 'extra-lib', first)), story('ACME-200', subtask('ACME-201', 'extra-lib', '/w/200/201/extra-lib')));
    expect(reposToSync({ kind: 'story', story: 'ACME-200' }, model, CLONES)).toEqual([{ name: 'extra-lib', folder: first, advance: false }]);
  });

  it('puts nothing in the queue for a Story whose Sub-tasks have no repo that can be fetched', () => {
    const model = modelOf(story('ACME-100', subtask('ACME-101', ''), subtask('ACME-102', 'ghost')), story('ACME-300'));
    expect(reposToSync({ kind: 'story', story: 'ACME-100' }, model, CLONES)).toEqual([]);
    expect(reposToSync({ kind: 'story', story: 'ACME-300' }, model, CLONES)).toEqual([]);
  });

  it('puts nothing in the queue for a Story that the Stories do not have', async () => {
    expect(reposToSync({ kind: 'story', story: 'ACME-999' }, await exampleModel(), CLONES)).toEqual([]);
  });
});

describe('the Sync queue, with the repos of each scope', () => {
  /** A git that counts the fetches open, holds those of the repos in `hold`, and gives the Reference of every repo as up to date. */
  function queueOf(hold: Record<string, Promise<void>> = {}) {
    const fetched: string[] = [];
    const progress: ({ position: number; total: number } | undefined)[] = [];
    let open = 0;
    let most = 0;
    const queue = createSyncQueue({
      git: {
        async fetch(folder) {
          fetched.push(folder.replace('/workspace/', ''));
          open++;
          most = Math.max(most, open);
          await hold[folder.replace('/workspace/', '')];
          open--;
          return { kind: 'fetched' };
        },
        readReference: () => Promise.resolve({ kind: 'repo', branch: { kind: 'branch', name: 'main' }, defaultBranch: 'main', localChanges: false, localCommits: 0, shallow: false }),
        advanceReference: () => Promise.resolve({ kind: 'advanced' }),
        unshallow: () => Promise.resolve({ kind: 'unshallowed' }),
      },
      repoDone: () => Promise.resolve(),
      progress: (value) => progress.push(value),
      log: () => undefined,
      wait: () => Promise.resolve(),
    });
    return { queue, fetched, progress, mostOpen: () => most };
  }

  it('fetches each of the six repos exactly once for Sync all repos, never two at the same time', async () => {
    const { queue, fetched, mostOpen } = queueOf();
    await queue.request(reposToSync({ kind: 'all' }, await exampleModel(), CLONES));
    expect(fetched).toEqual(SIX);
    expect(mostOpen()).toBe(1);
  });

  it('fetches six repos, not twelve, for two requests of Sync all repos in a row', async () => {
    const { queue, fetched } = queueOf();
    const model = await exampleModel();
    await Promise.all([queue.request(reposToSync({ kind: 'all' }, model, CLONES)), queue.request(reposToSync({ kind: 'all' }, model, CLONES))]);
    expect(fetched).toEqual(SIX);
  });

  it('takes the count from 1 of 2 to 1 of 6, and on to 6 of 6, when Sync all repos comes in the middle of Sync this Story of ACME-200', async () => {
    let open = (): void => undefined;
    const hold = new Promise<void>((resolve) => {
      open = resolve;
    });
    const { queue, fetched, progress } = queueOf({ 'shared-types': hold });
    const model = await exampleModel();
    const story200 = queue.request(reposToSync({ kind: 'story', story: 'ACME-200' }, model, CLONES));
    await new Promise((resolve) => setImmediate(resolve));
    const all = queue.request(reposToSync({ kind: 'all' }, model, CLONES));
    open();
    await Promise.all([story200, all]);
    expect(progress.slice(0, 2)).toEqual([{ position: 1, total: 2 }, { position: 1, total: 6 }]);
    expect(progress.at(-2)).toEqual({ position: 6, total: 6 });
    expect([...fetched].sort()).toEqual(SIX);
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
