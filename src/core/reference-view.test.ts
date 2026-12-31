import { describe, expect, it } from 'vitest';
import type { GitPort, ReferenceReading } from './ports.ts';
import type { ReferenceReason } from './reference-status.ts';
import { buildReferenceView, loadReferenceView, type ReferenceItem } from './reference-view.ts';
import { contextValueOf, type Row } from './row.ts';

const upToDate = (name: string, defaultBranch = 'main', shallow = false): ReferenceItem => ({ name, status: { kind: 'upToDate', defaultBranch, shallow } });
const alert = (name: string, reasons: ReferenceReason[], defaultBranch: string | undefined = 'main', detail?: string): ReferenceItem => ({
  name,
  status: detail === undefined ? { kind: 'alert', reasons, defaultBranch } : { kind: 'alert', reasons, defaultBranch, detail },
});
const MISSING = "fatal: '/sandbox/remotes/missing.git' does not appear to be a git repository";

/** One line for each row: `label | description`, with the children below, indented. */
function tree(rows: Row[], depth = 0): string[] {
  return rows.flatMap((row) => [`${'  '.repeat(depth)}${row.label} | ${row.description}`, ...tree(row.children, depth + 1)]);
}

describe('the Reference view', () => {
  const sandbox = [
    alert('admin-tools', ['onSubtaskBranch'], 'master'),
    upToDate('billing-api'),
    upToDate('docs-site', 'main', true),
    upToDate('legacy-reports'),
    upToDate('shared-types'),
    upToDate('web-app'),
  ];

  describe('rows', () => {
    it('puts the Reference that needs action at the top and the others in a group, closed, after it', () => {
      const { rows } = buildReferenceView(sandbox);
      expect(rows.map((row) => [row.kind, row.label, row.initialState])).toEqual([
        ['referenceAlert', 'admin-tools', 'none'],
        ['referenceGroup', 'up to date', 'collapsed'],
      ]);
    });

    it('gives the row of a Reference that needs action the warning icon and the label in the error color, the reason as description and the reasons as tooltip', () => {
      const [row] = buildReferenceView(sandbox).rows;
      expect(row).toMatchObject({
        kind: 'referenceAlert',
        label: 'admin-tools',
        highlights: [],
        description: 'on a Sub-task branch',
        icon: 'warning',
        iconColor: 'list.errorForeground',
        labelColor: 'list.errorForeground',
        tooltip: 'on a Sub-task branch',
        children: [],
      });
    });

    it('says not on the default branch with the name of the default of that repo', () => {
      const { rows } = buildReferenceView([alert('admin-tools', ['notOnDefault'], 'master'), alert('web-app', ['notOnDefault'], 'main')]);
      expect(rows.map((row) => row.description)).toEqual(['not on master', 'not on main']);
    });

    it('says not a git repo for a folder that is not a clone', () => {
      const { rows } = buildReferenceView([alert('z-tickets', ['notAGitRepo'], undefined)]);
      expect(rows[0]).toMatchObject({ description: 'not a git repo', tooltip: 'not a git repo' });
    });

    it('gives the tooltip of a Reference that needs action even when there is one reason only', () => {
      expect(buildReferenceView([alert('web-app', ['notOnDefault'])]).rows[0]?.tooltip).toBe('not on main');
    });

    it('shows the first reason as description and all of them in the tooltip, one in each line', () => {
      const { rows } = buildReferenceView([alert('web-app', ['notAGitRepo', 'onSubtaskBranch', 'notOnDefault'])]);
      expect(rows[0]).toMatchObject({ description: 'not a git repo', tooltip: 'not a git repo\non a Sub-task branch\nnot on main' });
    });

    it('gives the group the lock icon, the count as description and no tooltip, and the up to date Reference inside it', () => {
      const group = buildReferenceView(sandbox).rows[1];
      expect(group).toMatchObject({ kind: 'referenceGroup', icon: 'lock', iconColor: undefined, labelColor: undefined, description: '(5)', tooltip: undefined });
      expect(tree(group?.children ?? [])).toEqual(['billing-api | main', 'docs-site | main · shallow', 'legacy-reports | main', 'shared-types | main', 'web-app | main']);
    });

    it('gives the row of an up to date Reference the lock icon, the default branch as description, no tooltip and no color on the label', () => {
      const [billing, docs] = buildReferenceView(sandbox).rows[1]?.children ?? [];
      expect(billing).toMatchObject({
        kind: 'referenceRepo',
        label: 'billing-api',
        icon: 'lock',
        iconColor: undefined,
        labelColor: undefined,
        description: 'main',
        tooltip: undefined,
        initialState: 'none',
        children: [],
      });
      expect(docs).toMatchObject({ label: 'docs-site', description: 'main · shallow' });
    });

    describe('the Unshallow, by table', () => {
      it.each([
        ['up to date and shallow', upToDate('docs-site', 'main', true), 'referenceRepo.shallow', 'main · shallow', 'docs-site'],
        ['up to date and complete', upToDate('billing-api'), 'referenceRepo', 'main', undefined],
        ['in alert and shallow, with local changes', alert('docs-site', ['localChanges']), 'referenceAlert', 'local changes', undefined],
        ['in alert and complete', alert('billing-api', ['localChanges']), 'referenceAlert', 'local changes', undefined],
      ])('a Reference %s is a %s row, with the description %s and the repo of the Unshallow %s', (_case, item, kind, description, unshallow) => {
        const row = buildReferenceView([item]).rows.flatMap((top) => [top, ...top.children]).find((candidate) => candidate.label === item.name);
        expect(row).toMatchObject({ kind, label: item.name, description, unshallow });
      });

      it('gives the row of a shallow Reference whose Unshallow runs the kind referenceRepo.running, the icon loading~spin and the description unshallowing…, with no repo of the Unshallow and its label as it was', () => {
        const [docs] = buildReferenceView([upToDate('docs-site', 'main', true)], [], new Set(['docs-site'])).rows[0]?.children ?? [];
        expect(docs).toMatchObject({ id: 'referenceRepo:docs-site', kind: 'referenceRepo.running', label: 'docs-site', icon: 'loading~spin', description: 'unshallowing…', tooltip: undefined, unshallow: undefined });
      });

      it('gives the up to date row of a repo whose Unshallow runs unshallowing… even when the reading already says it is complete, until it leaves the set', () => {
        const [docs] = buildReferenceView([upToDate('docs-site')], [], new Set(['docs-site'])).rows[0]?.children ?? [];
        expect(docs).toMatchObject({ kind: 'referenceRepo.running', description: 'unshallowing…' });
      });

      it('leaves the row of a Reference in alert as it is while its Unshallow runs, and the other rows too', () => {
        const items = [alert('docs-site', ['localChanges']), upToDate('billing-api'), upToDate('web-app', 'main', true)];
        expect(buildReferenceView(items, [], new Set(['docs-site']))).toEqual(buildReferenceView(items));
      });

      it('counts a row in unshallowing… in the group and in the summary as up to date', () => {
        const view = buildReferenceView([upToDate('docs-site', 'main', true), upToDate('billing-api')], [], new Set(['docs-site']));
        expect(view.header).toBe('2 up to date');
        expect(view.rows[0]).toMatchObject({ kind: 'referenceGroup', description: '(2)' });
      });
    });

    it('shows the default branch that the repo says, not main for every repo', () => {
      const children = buildReferenceView([upToDate('admin-tools', 'master'), upToDate('web-app', 'main')]).rows[0]?.children;
      expect(children?.map((row) => row.description)).toEqual(['master', 'main']);
    });

    it('orders the Reference that need action and those in the group alphabetically, ignoring letter case', () => {
      const { rows } = buildReferenceView([
        upToDate('web-app'),
        alert('Zeta-tools', ['notOnDefault']),
        upToDate('Billing-api'),
        alert('alpha-tools', ['notOnDefault']),
        upToDate('docs-site'),
        upToDate('admin-ui'),
      ]);
      expect(rows.map((row) => row.label)).toEqual(['alpha-tools', 'Zeta-tools', 'up to date']);
      expect(rows[2]?.children.map((row) => row.label)).toEqual(['admin-ui', 'Billing-api', 'docs-site', 'web-app']);
    });

    it('leaves out the group when no Reference is up to date', () => {
      const { rows } = buildReferenceView([alert('admin-tools', ['onSubtaskBranch'], 'master'), alert('web-app', ['notOnDefault'])]);
      expect(rows.map((row) => row.kind)).toEqual(['referenceAlert', 'referenceAlert']);
    });

    it('has the group alone when every Reference is up to date', () => {
      const { rows } = buildReferenceView([upToDate('billing-api'), upToDate('web-app')]);
      expect(rows.map((row) => [row.kind, row.description])).toEqual([['referenceGroup', '(2)']]);
    });

    it('keeps the id of a row the same from one reading to the next, so VS Code keeps the group open', () => {
      const first = buildReferenceView(sandbox).rows;
      const second = buildReferenceView([...sandbox].reverse()).rows;
      expect(first.map((row) => row.id)).toEqual(second.map((row) => row.id));
      expect(new Set([...first, ...(first[1]?.children ?? [])].map((row) => row.id)).size).toBe(7);
    });

    it('has no rows with an empty list', () => {
      expect(buildReferenceView([]).rows).toEqual([]);
    });

    it('says default branch unknown, with the reasons of the tooltip, for a clone that does not say its default', () => {
      const { rows } = buildReferenceView([alert('web-app', ['defaultBranchUnknown'], undefined)]);
      expect(rows[0]).toMatchObject({ description: 'default branch unknown', tooltip: 'default branch unknown' });
    });

    it('says local changes, for a Reference on its default branch with a file changed', () => {
      const { rows } = buildReferenceView([alert('billing-api', ['localChanges'])]);
      expect(rows[0]).toMatchObject({ kind: 'referenceAlert', description: 'local changes', tooltip: 'local changes' });
    });

    it('says local commits, with no button, for a Reference on its default branch with a commit that the remote does not have', () => {
      const { rows } = buildReferenceView([alert('billing-api', ['localCommits'])]);
      expect(rows[0]).toMatchObject({ kind: 'referenceAlert', label: 'billing-api', description: 'local commits', tooltip: 'local commits' });
    });

    it('says no access, with the first line of the error last in the tooltip, for a Reference whose fetch failed', () => {
      const { rows } = buildReferenceView([alert('legacy-reports', ['noAccess'], 'main', MISSING)]);
      expect(rows[0]).toMatchObject({ kind: 'referenceAlert.noAccess', label: 'legacy-reports', description: 'no access', tooltip: `no access\n${MISSING}` });
    });

    it('keeps the id of the row the same with no access, so that VS Code keeps what the user did with it', () => {
      expect(buildReferenceView([alert('legacy-reports', ['noAccess'], 'main', MISSING)]).rows[0]?.id).toBe('referenceAlert:legacy-reports');
    });

    it('gives the contextValue referenceAlert.noAccess also when no access is not the first reason, and says the first in the description', () => {
      const { rows } = buildReferenceView([alert('admin-tools', ['onSubtaskBranch', 'noAccess'], 'master', MISSING)]);
      expect(rows[0]).toMatchObject({ kind: 'referenceAlert.noAccess', description: 'on a Sub-task branch', tooltip: `on a Sub-task branch\nno access\n${MISSING}` });
      expect(contextValueOf(rows[0] as Row)).toBe('referenceAlert.noAccess');
    });

    it('keeps the contextValue referenceAlert for a row with no no access', () => {
      const { rows } = buildReferenceView([alert('admin-tools', ['onSubtaskBranch'], 'master')]);
      expect(contextValueOf(rows[0] as Row)).toBe('referenceAlert');
    });

    it('counts a Reference with no access in the summary and in the counter of the icon, like any alert', () => {
      const view = buildReferenceView([...sandbox.filter((item) => item.name !== 'legacy-reports'), alert('legacy-reports', ['noAccess'], 'main', MISSING)]);
      expect(view.header).toBe('4 up to date, 2 need action');
      expect(view.badge).toEqual({ value: 2, tooltip: '2 need action' });
    });

    it('shows local changes in the description and both reasons in the tooltip, one in each line, when a Reference has local changes and local commits', () => {
      const { rows } = buildReferenceView([alert('billing-api', ['localChanges', 'localCommits'])]);
      expect(rows[0]).toMatchObject({ description: 'local changes', tooltip: 'local changes\nlocal commits' });
    });

    it('shows a Reference off the default with local changes once, with the description of the branch and the two reasons in the tooltip, one in each line', () => {
      const { rows } = buildReferenceView([alert('admin-tools', ['onSubtaskBranch', 'localChanges'], 'master'), alert('web-app', ['notOnDefault', 'localChanges'])]);
      expect(rows.map((row) => [row.label, row.description, row.tooltip])).toEqual([
        ['admin-tools', 'on a Sub-task branch', 'on a Sub-task branch\nlocal changes'],
        ['web-app', 'not on main', 'not on main\nlocal changes'],
      ]);
    });

    it('shows default branch unknown first and the branch reason after it, in the tooltip', () => {
      const { rows } = buildReferenceView([alert('admin-tools', ['defaultBranchUnknown', 'onSubtaskBranch', 'localChanges'], undefined)]);
      expect(rows[0]).toMatchObject({ description: 'default branch unknown', tooltip: 'default branch unknown\non a Sub-task branch\nlocal changes' });
    });

    it('puts the first line of the error of git under not a git repo in the tooltip of a reading that failed', () => {
      const item: ReferenceItem = { name: 'billing-api', status: { kind: 'alert', reasons: ['notAGitRepo'], defaultBranch: undefined, detail: 'fatal: bad object HEAD' } };
      expect(buildReferenceView([item]).rows[0]).toMatchObject({ description: 'not a git repo', tooltip: 'not a git repo\nfatal: bad object HEAD' });
    });

    it('counts a Reference with only local changes as one that needs action', () => {
      const view = buildReferenceView([alert('billing-api', ['localChanges']), upToDate('web-app')]);
      expect(view.header).toBe('1 up to date, 1 needs action');
      expect(view.badge).toEqual({ value: 1, tooltip: '1 needs action' });
    });
  });

  describe('header', () => {
    it.each([
      ['five up to date and one that needs action', sandbox, '5 up to date, 1 needs action'],
      ['all six up to date', ['a', 'b', 'c', 'd', 'e', 'f'].map((name) => upToDate(name)), '6 up to date'],
      ['one up to date and two that need action', [upToDate('a'), alert('b', ['notOnDefault']), alert('c', ['notOnDefault'])], '1 up to date, 2 need action'],
      ['none up to date and one that needs action', [alert('a', ['notOnDefault'])], '1 needs action'],
      ['none up to date and six that need action', ['a', 'b', 'c', 'd', 'e', 'f'].map((name) => alert(name, ['notOnDefault'])), '6 need action'],
      ['one up to date only', [upToDate('a')], '1 up to date'],
    ])('says, with %s, %j', (_name, items, text) => {
      expect(buildReferenceView(items).header).toBe(text);
    });

    it('has no text with an empty list', () => {
      expect(buildReferenceView([]).header).toBeUndefined();
    });
  });

  describe('counter', () => {
    it('counts the Reference that need action, with the tooltip in the singular for one', () => {
      expect(buildReferenceView(sandbox).badge).toEqual({ value: 1, tooltip: '1 needs action' });
    });

    it('counts several with the tooltip in the plural', () => {
      const items = [alert('a', ['notOnDefault']), alert('b', ['notOnDefault']), upToDate('c')];
      expect(buildReferenceView(items).badge).toEqual({ value: 2, tooltip: '2 need action' });
    });

    it('does not exist when no Reference needs action', () => {
      expect(buildReferenceView([upToDate('billing-api')]).badge).toBeUndefined();
    });

    it('does not exist with an empty list', () => {
      expect(buildReferenceView([]).badge).toBeUndefined();
    });
  });
});

describe('loading the Reference view', () => {
  const repo = (branch: string, defaultBranch: string | undefined, localChanges = false): ReferenceReading => ({
    kind: 'repo',
    branch: { kind: 'branch', name: branch },
    defaultBranch,
    localChanges,
    localCommits: 0,
    shallow: false,
  });
  const empty = { rows: [], header: undefined, badge: undefined, warnings: [], findings: { repos: [], failed: [] }, clones: [], items: [] };

  /** A git that knows the clones it is given and reads them in the order of the asks. */
  function gitWith(readings: Record<string, ReferenceReading>, asked: string[] = []): GitPort {
    return {
      isWorktreeRoot: () => Promise.reject(new Error('not asked')),
      currentBranch: () => Promise.reject(new Error('not asked')),
      readWorktreeStatus: () => Promise.reject(new Error('not asked')),
      worktreeGitFolders: () => Promise.reject(new Error('not asked')),
      readCommittedFile: () => Promise.reject(new Error('not asked')),
      fetch: () => Promise.reject(new Error('not asked')),
      advanceReference: () => Promise.reject(new Error('not asked')),
      pull: () => Promise.reject(new Error('not asked')),
      push: () => Promise.reject(new Error('not asked')),
      abortMerge: () => Promise.reject(new Error('not asked')),
      finishMerge: () => Promise.reject(new Error('not asked')),
      commit: () => Promise.reject(new Error('not asked')),
      readBranchMessages: () => Promise.reject(new Error('not asked')),
      undoMerge: () => Promise.reject(new Error('not asked')),
      mergeDefault: () => Promise.reject(new Error('not asked')),
      unshallow: () => Promise.reject(new Error('not asked')),
      previewConflicts: () => Promise.reject(new Error('not asked')),
      readLastFetch: () => Promise.reject(new Error('not asked')),
      listLocalBranches: () => Promise.reject(new Error('not asked')),
      addWorktreeOnNewBranch: () => Promise.reject(new Error('not asked')),
      removeWorktree: () => Promise.reject(new Error('not asked')),
      deleteBranch: () => Promise.reject(new Error('not asked')),
      removeFetchLine: () => Promise.reject(new Error('not asked')),
      listIgnoredFiles: () => Promise.reject(new Error('not asked')),
      readCloneFolder: () => Promise.reject(new Error('not asked')),
      removeRegisteredWorktree: () => Promise.reject(new Error('not asked')),
      deleteBranchIfMerged: () => Promise.reject(new Error('not asked')),
      listRemoteBranches: () => Promise.reject(new Error('not asked')),
      prepareExistingBranch: () => Promise.reject(new Error('not asked')),
      addWorktreeOnExistingBranch: () => Promise.reject(new Error('not asked')),
      readReference: (path) => {
        asked.push(path);
        return Promise.resolve(readings[path] ?? { kind: 'notARepo' });
      },
    };
  }

  it('reads each folder of the list below the workspace root, in the order of the list', async () => {
    const asked: string[] = [];
    const git = gitWith({ '/ws/web-app': repo('main', 'main'), '/ws/admin-tools': repo('ACME-104-audit-log', 'master') }, asked);
    const view = await loadReferenceView(git, '/ws', ['web-app', 'admin-tools']);
    expect(asked).toEqual(['/ws/web-app', '/ws/admin-tools']);
    expect(view.header).toBe('1 up to date, 1 needs action');
  });

  it('reads the folders one after the other, not all at once', async () => {
    let running = 0;
    let most = 0;
    const git: GitPort = {
      ...gitWith({}),
      readReference: async () => {
        running++;
        most = Math.max(most, running);
        await Promise.resolve();
        running--;
        return repo('main', 'main');
      },
    };
    await loadReferenceView(git, '/ws', ['a', 'b', 'c']);
    expect(most).toBe(1);
  });

  it('cleans the list before reading: spaces at the ends, empty and repeated names, and an item that is not text', async () => {
    const asked: string[] = [];
    await loadReferenceView(gitWith({}, asked), '/ws', [' billing-api', 'billing-api', '', 3]);
    expect(asked).toEqual(['/ws/billing-api']);
  });

  it('shows a folder that is not a clone as a Reference that needs action, with no warning', async () => {
    const view = await loadReferenceView(gitWith({}), '/ws', ['z-tickets']);
    expect(view.rows[0]).toMatchObject({ label: 'z-tickets', description: 'not a git repo' });
    expect(view.warnings).toEqual([]);
  });

  it.each([['libs/billing'], ['../outro'], ['libs\\billing'], ['.'], ['..']])(
    'shows the name %j as not a git repo without asking git, because it is not a folder of the workspace root',
    async (name) => {
      const asked: string[] = [];
      const view = await loadReferenceView(gitWith({ [`/ws/${name}`]: repo('main', 'main') }, asked), '/ws', [name]);
      expect(asked).toEqual([]);
      expect(view.rows).toHaveLength(1);
      expect(view.rows[0]).toMatchObject({ kind: 'referenceAlert', label: name, description: 'not a git repo', tooltip: 'not a git repo' });
      expect(view.warnings).toEqual([]);
    },
  );

  it('asks git for a name with a dot that is no more than part of the name', async () => {
    const asked: string[] = [];
    await loadReferenceView(gitWith({}, asked), '/ws', ['.github', 'web.app', '...']);
    expect(asked).toEqual(['/ws/.github', '/ws/web.app', '/ws/...']);
  });

  it('reads the names that are not a folder of the workspace root together with the others, and counts them as needing action', async () => {
    const view = await loadReferenceView(gitWith({ '/ws/billing-api': repo('main', 'main') }), '/ws', ['billing-api', 'libs/billing']);
    expect(view.rows.map((row) => [row.kind, row.label])).toEqual([
      ['referenceAlert', 'libs/billing'],
      ['referenceGroup', 'up to date'],
    ]);
    expect(view.header).toBe('1 up to date, 1 needs action');
  });

  it('shows a Reference on its default branch with local changes as one that needs action', async () => {
    const view = await loadReferenceView(gitWith({ '/ws/billing-api': repo('main', 'main', true) }), '/ws', ['billing-api']);
    expect(view.rows[0]).toMatchObject({ kind: 'referenceAlert', description: 'local changes' });
  });

  it('shows default branch unknown for a clone that does not say its default', async () => {
    const view = await loadReferenceView(gitWith({ '/ws/web-app': repo('main', undefined) }), '/ws', ['web-app']);
    expect(view.rows[0]).toMatchObject({ kind: 'referenceAlert', description: 'default branch unknown' });
  });

  it('reads nothing and shows nothing with an empty list, a value that is not a list or no workspace folder', async () => {
    const asked: string[] = [];
    const git = gitWith({}, asked);
    for (const view of [await loadReferenceView(git, '/ws', []), await loadReferenceView(git, '/ws', 'web-app'), await loadReferenceView(git, undefined, ['web-app'])]) {
      expect(view).toEqual(empty);
    }
    expect(asked).toEqual([]);
  });

  describe('what it found out about the list', () => {
    it('names as repos the Reference that git confirmed as a clone, up to date or in alert, in the order of the list', async () => {
      const git = gitWith({ '/ws/web-app': repo('main', 'main'), '/ws/admin-tools': repo('ACME-104-audit-log', 'master'), '/ws/docs-site': repo('main', undefined, true) });
      const view = await loadReferenceView(git, '/ws', ['web-app', 'admin-tools', 'docs-site']);
      expect(view.findings).toEqual({ repos: ['web-app', 'admin-tools', 'docs-site'], failed: [] });
    });

    it('names as neither a repo nor a failure a name that git says is not a repo, one that is not a folder of the workspace root and one that does not exist', async () => {
      const asked: string[] = [];
      const view = await loadReferenceView(gitWith({ '/ws/billing-api': repo('main', 'main') }, asked), '/ws', ['notes', 'z-tickets', 'libs/billing', '..', 'missing', 'billing-api']);
      expect(view.findings).toEqual({ repos: ['billing-api'], failed: [] });
    });

    it('names as failed a Reference whose reading failed, apart from the repos', async () => {
      const git = gitWith({ '/ws/billing-api': { kind: 'failed', detail: 'fatal: x' }, '/ws/web-app': repo('main', 'main') });
      const view = await loadReferenceView(git, '/ws', ['billing-api', 'web-app']);
      expect(view.findings).toEqual({ repos: ['web-app'], failed: ['billing-api'] });
    });
  });

  describe('the clones, for the file item of the status bar', () => {
    it('gives each Reference that git confirmed as a clone its path and the branch it is on, in the order of the list', async () => {
      const git = gitWith({ '/ws/web-app': repo('main', 'main'), '/ws/admin-tools': repo('ACME-104-audit-log', 'master') });
      const view = await loadReferenceView(git, '/ws', ['web-app', 'admin-tools']);
      expect(view.clones.map(({ name, path, branch }) => [name, path, branch])).toEqual([
        ['web-app', '/ws/web-app', 'main'],
        ['admin-tools', '/ws/admin-tools', 'ACME-104-audit-log'],
      ]);
    });

    it('gives each clone the default branch its reading says, and an undefined one when the clone does not say', async () => {
      const unknown: ReferenceReading = { kind: 'repo', branch: { kind: 'branch', name: 'main' }, defaultBranch: undefined, localChanges: false, localCommits: 0, shallow: false };
      const git = gitWith({ '/ws/web-app': repo('main', 'main'), '/ws/admin-tools': repo('master', 'master'), '/ws/docs-site': unknown });
      const view = await loadReferenceView(git, '/ws', ['web-app', 'admin-tools', 'docs-site']);
      expect(view.clones.map(({ name, defaultBranch }) => [name, defaultBranch])).toEqual([
        ['web-app', 'main'],
        ['admin-tools', 'master'],
        ['docs-site', undefined],
      ]);
    });

    it('gives a Reference that is up to date no reason', async () => {
      const view = await loadReferenceView(gitWith({ '/ws/web-app': repo('main', 'main') }), '/ws', ['web-app']);
      expect(view.clones[0]?.reasons).toEqual([]);
    });

    it('gives a Reference in alert every reason, in the text of the tooltip of its row', async () => {
      const view = await loadReferenceView(gitWith({ '/ws/web-app': repo('feature', 'main', true), '/ws/admin-tools': repo('ACME-104-audit-log', 'master') }), '/ws', ['web-app', 'admin-tools']);
      expect(view.clones.map((clone) => clone.reasons)).toEqual([['not on main', 'local changes'], ['on a Sub-task branch']]);
    });

    it('gives a Reference on no branch an undefined branch', async () => {
      const detached: ReferenceReading = { kind: 'repo', branch: { kind: 'detachedHead' }, defaultBranch: 'main', localChanges: false, localCommits: 0, shallow: false };
      const view = await loadReferenceView(gitWith({ '/ws/web-app': detached }), '/ws', ['web-app']);
      expect(view.clones).toEqual([{ name: 'web-app', path: '/ws/web-app', branch: undefined, defaultBranch: 'main', shallow: false, reasons: ['not on main'] }]);
    });

    it('says of each clone whether its reading says it is shallow, also for one in alert', async () => {
      const shallow = (branch: string): ReferenceReading => ({ kind: 'repo', branch: { kind: 'branch', name: branch }, defaultBranch: 'main', localChanges: false, localCommits: 0, shallow: true });
      const git = gitWith({ '/ws/web-app': repo('main', 'main'), '/ws/docs-site': shallow('main'), '/ws/old-docs': shallow('feature') });
      const view = await loadReferenceView(git, '/ws', ['web-app', 'docs-site', 'old-docs']);
      expect(view.clones.map(({ name, shallow: isShallow, reasons }) => [name, isShallow, reasons])).toEqual([
        ['web-app', false, []],
        ['docs-site', true, []],
        ['old-docs', true, ['not on main']],
      ]);
    });

    it('leaves out a name that is no repo, a name that is not a folder of the workspace root and a Reference whose reading failed', async () => {
      const git = gitWith({ '/ws/billing-api': { kind: 'failed', detail: 'fatal: x' }, '/ws/web-app': repo('main', 'main') });
      const view = await loadReferenceView(git, '/ws', ['billing-api', 'z-tickets', 'libs/web', 'web-app']);
      expect(view.clones.map((clone) => clone.name)).toEqual(['web-app']);
    });
  });

  describe('when the Unshallow of a repo runs', () => {
    it('shows its up to date Reference in unshallowing…, and hands back what it read of each Reference, so that the rows can be built again without git', async () => {
      const git = gitWith({ '/ws/docs-site': { kind: 'repo', branch: { kind: 'branch', name: 'main' }, defaultBranch: 'main', localChanges: false, localCommits: 0, shallow: true }, '/ws/web-app': repo('main', 'main') });
      const view = await loadReferenceView(git, '/ws', ['docs-site', 'web-app'], new Map(), new Set(['docs-site']));
      expect(view.rows[0]?.children.map((row) => [row.kind, row.description])).toEqual([
        ['referenceRepo.running', 'unshallowing…'],
        ['referenceRepo', 'main'],
      ]);
      expect(view.items).toEqual([
        { name: 'docs-site', status: { kind: 'upToDate', defaultBranch: 'main', shallow: true } },
        { name: 'web-app', status: { kind: 'upToDate', defaultBranch: 'main', shallow: false } },
      ]);
      expect(buildReferenceView(view.items).rows[0]?.children[0]).toMatchObject({ kind: 'referenceRepo.shallow', description: 'main · shallow' });
    });
  });

  describe('when the last fetch of a repo failed', () => {
    const lost ={ folder: '/ws/billing-api', detail: MISSING, output: `${MISSING}\nfatal: Could not read from remote repository.` };

    it('shows the Reference of that repo, by its name, as no access, and leaves the others as they are', async () => {
      const git = gitWith({ '/ws/billing-api': repo('main', 'main'), '/ws/web-app': repo('main', 'main') });
      const view = await loadReferenceView(git, '/ws', ['billing-api', 'web-app'], new Map([['billing-api', lost]]));
      expect(view.header).toBe('1 up to date, 1 needs action');
      expect(view.rows[0]).toMatchObject({ kind: 'referenceAlert.noAccess', label: 'billing-api', description: 'no access', tooltip: `no access\n${MISSING}` });
    });

    it('shows no warning for it, because the failure of a fetch is no error notice', async () => {
      const view = await loadReferenceView(gitWith({ '/ws/billing-api': repo('main', 'main') }), '/ws', ['billing-api'], new Map([['billing-api', lost]]));
      expect(view.warnings).toEqual([]);
    });

    it('ignores a repo that has no Reference on the list', async () => {
      const view = await loadReferenceView(gitWith({ '/ws/web-app': repo('main', 'main') }), '/ws', ['web-app'], new Map([['billing-api', lost]]));
      expect(view.header).toBe('1 up to date');
    });

    it('gives the clone no access among its reasons, for the status bar and the view Where am I', async () => {
      const view = await loadReferenceView(gitWith({ '/ws/billing-api': repo('ACME-104-audit-log', 'main') }), '/ws', ['billing-api'], new Map([['billing-api', lost]]));
      expect(view.clones[0]?.reasons).toEqual(['on a Sub-task branch', 'no access']);
    });
  });

  describe('when git fails to read a Reference', () => {
    const failing = (detail: string): ReferenceReading => ({ kind: 'failed', detail });

    it('shows the Reference at the top as not a git repo, with the first line of the error under it in the tooltip', async () => {
      const view = await loadReferenceView(gitWith({ '/ws/billing-api': failing('fatal: bad object HEAD') }), '/ws', ['billing-api']);
      expect(view.rows[0]).toMatchObject({ kind: 'referenceAlert', description: 'not a git repo', tooltip: 'not a git repo\nfatal: bad object HEAD' });
    });

    it('warns Could not read the Reference with the Show output button, and gives the output channel the path of the folder and the error', async () => {
      const view = await loadReferenceView(gitWith({ '/ws/billing-api': failing('fatal: bad object HEAD') }), '/ws', ['billing-api']);
      expect(view.warnings).toEqual([{ text: 'Could not read the Reference billing-api.', button: 'Show output', outputLine: '/ws/billing-api: fatal: bad object HEAD' }]);
    });

    it('warns once for each Reference that failed, in the order of the list, and not for the others', async () => {
      const git = gitWith({ '/ws/web-app': failing('fatal: two'), '/ws/billing-api': failing('fatal: one'), '/ws/docs-site': repo('main', 'main') });
      const view = await loadReferenceView(git, '/ws', ['web-app', 'docs-site', 'billing-api', 'z-tickets']);
      expect(view.warnings.map((warning) => warning.text)).toEqual(['Could not read the Reference web-app.', 'Could not read the Reference billing-api.']);
    });

    it('keeps the rows of the other Reference when one fails', async () => {
      const git = gitWith({ '/ws/billing-api': failing('git does not run'), '/ws/web-app': repo('main', 'main'), '/ws/docs-site': repo('main', 'main') });
      const view = await loadReferenceView(git, '/ws', ['billing-api', 'web-app', 'docs-site']);
      expect(view.rows.map((row) => [row.kind, row.label, row.description])).toEqual([
        ['referenceAlert', 'billing-api', 'not a git repo'],
        ['referenceGroup', 'up to date', '(2)'],
      ]);
      expect(view.rows[1]?.children.map((row) => row.label)).toEqual(['docs-site', 'web-app']);
    });

    it('counts the Reference that failed as needing action', async () => {
      const view = await loadReferenceView(gitWith({ '/ws/billing-api': failing('fatal: x') }), '/ws', ['billing-api']);
      expect(view.header).toBe('1 needs action');
      expect(view.badge).toEqual({ value: 1, tooltip: '1 needs action' });
    });
  });
});
