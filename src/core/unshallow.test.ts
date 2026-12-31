import { describe, expect, it } from 'vitest';
import type { WorktreeStatus } from './ports.ts';
import type { ReferenceStatus } from './reference-status.ts';
import type { ReferenceClone } from './reference-view.ts';
import type { StoriesModel, Subtask } from './stories.ts';
import { parseIssueKey } from './issue-key.ts';
import { reposToSync } from './sync-repos.ts';
import { unshallowAppliesToReference, unshallowAppliesToSubtask, unshallowFailed, unshallowRepo } from './unshallow.ts';

type Read = Extract<WorktreeStatus, { kind: 'read' }>;

/** A worktree of docs-site on a branch that the remote has, level with everything, in a clone that is not shallow. */
function worktree(changes: Partial<Read> = {}): WorktreeStatus {
  return {
    kind: 'read',
    branch: { kind: 'branch', name: 'ACME-301-search-page' },
    defaultBranch: 'main',
    commit: '3c2a7d9e5f1b6c0a8d4e2f9b7c5a1d3e0f6b8c42',
    defaultCommit: '7e3f5a1b2c4d6e8f0a9b1c3d5e7f2a4b6c8d0e02',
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
  };
}

describe('when the Unshallow applies to a Reference', () => {
  it.each<[string, ReferenceStatus, boolean]>([
    ['up to date and shallow', { kind: 'upToDate', defaultBranch: 'main', shallow: true }, true],
    ['up to date and complete', { kind: 'upToDate', defaultBranch: 'main', shallow: false }, false],
    ['in alert for local changes, shallow or not, as docs-site with local changes', { kind: 'alert', reasons: ['localChanges'], defaultBranch: 'main' }, false],
    ['in alert for no access', { kind: 'alert', reasons: ['noAccess'], defaultBranch: 'main', detail: 'fatal: no access' }, false],
    ['in alert for being no git repo', { kind: 'alert', reasons: ['notAGitRepo'], defaultBranch: undefined }, false],
  ])('is decided for a Reference %s', (_name, status, applies) => {
    expect(unshallowAppliesToReference(status)).toBe(applies);
  });
});

describe('when the Unshallow applies to a Sub-task', () => {
  it.each<[string, WorktreeStatus | undefined, boolean, boolean]>([
    ['a worktree that was read in a shallow clone', worktree({ shallow: true }), false, true],
    ['a worktree that was read in a shallow clone, on no branch', worktree({ shallow: true, branch: { kind: 'detachedHead' } }), false, true],
    ['a worktree that was read in a complete clone', worktree(), false, false],
    ['a Sub-task with no worktree, or whose reading did not arrive yet', undefined, false, false],
    ['a worktree whose reading failed', { kind: 'failed', detail: 'fatal: not a git repository' }, false, false],
    ['a worktree in a shallow clone that is running an action', worktree({ shallow: true }), true, false],
  ])('is decided for %s', (_name, status, running, applies) => {
    expect(unshallowAppliesToSubtask(status, running)).toBe(applies);
  });
});

const ROOT = '/workspace';
const FIRST = `${ROOT}/z-tickets/ACME-300/ACME-301/docs-site`;
const SECOND = `${ROOT}/z-tickets/ACME-400/ACME-401/docs-site`;

/** The Stories ACME-300 and ACME-400, each with a Sub-task of docs-site that has a worktree, in this order. */
function twoWorktrees(): StoriesModel {
  const subtask = (key: string, path: string): Subtask => {
    const parsed = parseIssueKey(key);
    if (!parsed) throw new Error(`not an issue key: ${key}`);
    return { key: parsed, folder: path.replace(/\/docs-site$/, ''), issue: undefined, title: undefined, repo: 'docs-site', prBranch: undefined, worktree: { name: 'docs-site', path, branch: { kind: 'branch', name: `${key}-work` } }, extras: [], plan: [], blockerFiles: new Map() };
  };
  const story = (key: string, ...subtasks: Subtask[]) => {
    const parsed = parseIssueKey(key);
    if (!parsed) throw new Error(`not an issue key: ${key}`);
    return { key: parsed, issue: undefined, title: undefined, subtasks, folder: `${ROOT}/z-tickets/${key}`, notes: [] };
  };
  return { stories: [story('ACME-300', subtask('ACME-301', FIRST)), story('ACME-400', subtask('ACME-401', SECOND))], otherFolders: [], diagnostics: [] };
}

const NO_STORIES: StoriesModel = { stories: [], otherFolders: [], diagnostics: [] };
const clone = (reasons: string[]): ReferenceClone => ({ name: 'docs-site', path: `${ROOT}/docs-site`, branch: 'main', defaultBranch: 'main', shallow: false, reasons });

const WHERE: [string, StoriesModel, ReferenceClone[], string | undefined][] = [
    ['in the Reference that git confirmed as a clone, up to date', twoWorktrees(), [clone([])], `${ROOT}/docs-site`],
    ['in the Reference that git confirmed as a clone, in alert', twoWorktrees(), [clone(['local changes'])], `${ROOT}/docs-site`],
    ['in the Reference of a repo with no worktree', NO_STORIES, [clone([])], `${ROOT}/docs-site`],
    ['in the first worktree, in the order of the Stories, of a repo with no Reference', twoWorktrees(), [], FIRST],
    ['nowhere for a repo with no clone and no worktree', NO_STORIES, [], undefined],
];

describe('where the Unshallow of a repo runs', () => {
  it.each(WHERE)('runs %s', (_name, model, clones, folder) => {
    expect(unshallowRepo('docs-site', model, clones)?.folder).toBe(folder);
  });

  it('runs in the folder where the Sync fetches the repo, in every case', () => {
    for (const [name, model, clones] of WHERE) {
      expect(unshallowRepo('docs-site', model, clones)?.folder, name).toBe(reposToSync({ kind: 'all' }, model, clones)[0]?.folder);
    }
  });

  it('gives the name of the repo with the folder', () => {
    expect(unshallowRepo('docs-site', twoWorktrees(), [])).toEqual({ name: 'docs-site', folder: FIRST });
  });
});

describe('the notice of an Unshallow that failed', () => {
  const REPO = { name: 'docs-site', folder: '/workspace/docs-site' };
  const MISSING = "fatal: '/sandbox/remotes/docs-site.git' does not appear to be a git repository";

  it('says Unshallow failed in the repo and the first line of git, with the button Show output, for a remote that is not there', () => {
    const warning = unshallowFailed(REPO, { output: `${MISSING}\nfatal: Could not read from remote repository.\n\nPlease make sure you have the correct access rights\nand the repository exists.\n` });
    expect(warning).toEqual({
      text: `Unshallow failed in docs-site. ${MISSING}`,
      button: 'Show output',
      outputLine: `/workspace/docs-site: ${MISSING}`,
      moreOutputLines: [MISSING, 'fatal: Could not read from remote repository.', '', 'Please make sure you have the correct access rights', 'and the repository exists.'],
    });
  });

  it('says timed out after 30 minutes for an Unshallow stopped by the limit of time', () => {
    const warning = unshallowFailed(REPO, { output: 'timed out after 30 minutes' });
    expect(warning.text).toBe('Unshallow failed in docs-site. timed out after 30 minutes');
    expect(warning.outputLine).toBe('/workspace/docs-site: timed out after 30 minutes');
    expect(warning.moreOutputLines).toEqual(['timed out after 30 minutes']);
  });

  it('says the first line of the lock for an Unshallow that found the lock of another fetch twice', () => {
    const lock = "error: cannot lock ref 'refs/remotes/origin/main': Unable to create '/workspace/docs-site/.git/refs/remotes/origin/main.lock': File exists.";
    const warning = unshallowFailed(REPO, { output: `${lock}\n\nAnother git process seems to be running in this repository.` });
    expect(warning.text).toBe(`Unshallow failed in docs-site. ${lock}`);
  });

  it('runs in a worktree as well: the line of the output channel has the folder of the worktree', () => {
    const warning = unshallowFailed({ name: 'docs-site', folder: FIRST }, { output: MISSING });
    expect(warning.outputLine).toBe(`${FIRST}: ${MISSING}`);
  });

  it('leaves the hints and the blank lines at the ends of the error out, and says the first line that is not a hint', () => {
    const warning = unshallowFailed(REPO, { output: '\n  hint: one\r\nfatal: refused\r\n\r\nmore\r\n\r\n' });
    expect(warning.text).toBe('Unshallow failed in docs-site. fatal: refused');
    expect(warning.moreOutputLines).toEqual(['fatal: refused', '', 'more']);
  });

  it('takes the user and the password of an address out of the text and of every line of the output channel', () => {
    const warning = unshallowFailed(REPO, { output: "fatal: unable to access 'https://x:segredo@host/r.git/'\nfatal: could not read Password for 'https://x:segredo@host'" });
    expect(warning.text).toBe("Unshallow failed in docs-site. fatal: unable to access 'https://host/r.git/'");
    expect([warning.text, warning.outputLine, ...(warning.moreOutputLines ?? [])].join('\n')).not.toMatch(/segredo/);
  });

  it.each([
    ['nothing but hints', 'hint: one\nhint:\nhint: two'],
    ['nothing at all', ''],
  ])('says git failed, with nothing under the folder line, when the error is %s', (_name, output) => {
    const warning = unshallowFailed(REPO, { output });
    expect(warning.text).toBe('Unshallow failed in docs-site. git failed');
    expect(warning.outputLine).toBe('/workspace/docs-site: git failed');
    expect(warning.moreOutputLines).toEqual([]);
  });
});
