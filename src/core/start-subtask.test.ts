import { describe, expect, it } from 'vitest';
import { createExampleGit } from '../../sim/ports/example-git.ts';
import { createManualClock, type ManualClock } from '../../sim/ports/manual-clock.ts';
import { createMemoryDisk } from '../../sim/ports/memory-disk.ts';
import type { AddWorktreeResult, DiskPort, GitPort, PrepareBranchResult, RemoteBranchesReading, RemovalResult, WorktreeStatus } from './ports.ts';
import type { ReferenceClone, ReferenceItem } from './reference-view.ts';
import {
  branchNameBox,
  branchSearchHelp,
  branchStep,
  nameBoxOf,
  repoStep,
  START_REPO_HELP,
  startRepos,
  startSubtask,
  startTitle,
  type StartRepo,
  type StartRepos,
  type StartTarget,
} from './start-subtask.ts';

const repo = (name: string, defaultBranch = 'main', more: Partial<StartRepo> = {}): StartRepo => ({ name, clone: `/workspace/${name}`, defaultBranch, shallow: false, noAccess: false, referenceBranch: undefined, ...more });

/** The repos of the sandbox, out of order, as the Reference list may have them. */
const SANDBOX = [repo('web-app'), repo('admin-tools', 'master'), repo('shared-types'), repo('billing-api'), repo('legacy-reports'), repo('docs-site')];

const ACME_102: StartTarget = { key: 'ACME-102', shortKey: '102', folder: '/workspace/z-tickets/ACME-100/ACME-102', repo: 'web-app', title: '[web-app] Show late fee', prBranch: undefined };
const ACME_201: StartTarget = { key: 'ACME-201', shortKey: '201', folder: '/workspace/z-tickets/ACME-200/ACME-201', repo: 'web-app', title: 'Invoice list filters', prBranch: undefined };
const ACME_303: StartTarget = { key: 'ACME-303', shortKey: '303', folder: '/workspace/z-tickets/ACME-300/ACME-303', repo: '', title: undefined, prBranch: undefined };
const ACME_501: StartTarget = { key: 'ACME-501', shortKey: '501', folder: '/workspace/z-tickets/ACME-500/ACME-501', repo: '', title: 'New page', prBranch: undefined };
const ACME_301: StartTarget = { key: 'ACME-301', shortKey: '301', folder: '/workspace/z-tickets/ACME-300/ACME-301', repo: '', title: '[billing-api] CSV export endpoint', prBranch: undefined };

/** What the search of the remote of web-app finds in the sandbox: its default and the branch of ACME-201. */
const REMOTE_OF_WEB_APP: RemoteBranchesReading = { kind: 'branches', names: ['main', 'ACME-201-invoice-filters'] };

describe('the title of the steps of the Start', () => {
  it('is Start and the short key of the Sub-task: Start 102', () => {
    expect(startTitle(ACME_102)).toBe('Start 102');
  });
});

describe('repoStep, the step of the repo', () => {
  const step = (repos: StartRepo[], proposed: string, unavailable: StartRepos['unavailable'] = []) => repoStep({ title: 'Start 102', help: START_REPO_HELP }, { repos, unavailable }, proposed);

  it('has the title and the help text it is given: Start 102 and Pick the repo', () => {
    expect(step(SANDBOX, 'web-app')).toMatchObject({ title: 'Start 102', help: 'Pick the repo' });
  });

  it('lists the repos in alphabetical order, each with its name as the label', () => {
    expect(step(SANDBOX, 'web-app').options.map((option) => option.label)).toEqual(['admin-tools', 'billing-api', 'docs-site', 'legacy-reports', 'shared-types', 'web-app']);
  });

  it('orders the names as the Explorer does, with no regard to case', () => {
    expect(step([repo('Zeta'), repo('alpha'), repo('Beta')], '').options.map((option) => option.label)).toEqual(['alpha', 'Beta', 'Zeta']);
  });

  it('keeps with each option the repo it stands for, so that the choice says which clone and which default', () => {
    expect(step(SANDBOX, 'web-app').options[0]?.repo).toEqual({ name: 'admin-tools', clone: '/workspace/admin-tools', defaultBranch: 'master', shallow: false, noAccess: false });
  });

  it.each([
    ['a clone that is neither shallow nor with no access', {}, ''],
    ['a shallow clone, such as docs-site', { shallow: true }, 'shallow'],
    ['a repo in no access in this window', { noAccess: true }, 'no access'],
    ['a shallow clone in no access', { shallow: true, noAccess: true }, 'shallow no access'],
  ] as [string, Partial<StartRepo>, string][])('describes %s with %j', (_name, more, description) => {
    expect(step([repo('docs-site', 'main', more)], '').options[0]?.description).toBe(description);
  });

  it('describes docs-site, the shallow clone of the sandbox, as shallow, and the other repos with nothing', () => {
    const options = step([...SANDBOX.filter(({ name }) => name !== 'docs-site'), repo('docs-site', 'main', { shallow: true })], '').options;
    expect(options.map(({ label, description }) => [label, description])).toEqual([
      ['admin-tools', ''],
      ['billing-api', ''],
      ['docs-site', 'shallow'],
      ['legacy-reports', ''],
      ['shared-types', ''],
      ['web-app', ''],
    ]);
  });

  it.each([
    ['no repo out', [], 'Pick the repo'],
    ['a folder that is no git repo', [{ name: 'old-tool', reason: 'not a git repo' }], 'Pick the repo · 1 not available (not a git repo)'],
    ['a clone whose default is unknown', [{ name: 'old-tool', reason: 'default branch unknown' }], 'Pick the repo · 1 not available (default branch unknown)'],
    [
      'two repos out for different reasons, which come in order, whatever the order of the list',
      [
        { name: 'a-tool', reason: 'default branch unknown' },
        { name: 'old-tool', reason: 'not a git repo' },
      ],
      'Pick the repo · 2 not available (not a git repo, default branch unknown)',
    ],
    [
      'two repos out for the same reason, said once',
      [
        { name: 'old-tool', reason: 'not a git repo' },
        { name: 'other-tool', reason: 'not a git repo' },
      ],
      'Pick the repo · 2 not available (not a git repo)',
    ],
  ] as [string, StartRepos['unavailable'], string][])('counts in the help text, with %s: %s', (_name, unavailable, help) => {
    expect(step(SANDBOX, 'web-app', unavailable).help).toBe(help);
  });

  it('leaves the repos out of the options, and marks nothing for a proposed repo that is out', () => {
    const shown = step(SANDBOX, 'old-tool', [{ name: 'old-tool', reason: 'not a git repo' }]);
    expect([shown.options.map(({ label }) => label), shown.picked]).toEqual([SANDBOX.map(({ name }) => name).sort(), undefined]);
  });

  it.each([
    ['the repo of the row, which is among the options', 'web-app', 'web-app'],
    ['another repo of the list', 'billing-api', 'billing-api'],
    ['no repo, for a Sub-task with no plan and no saved PR such as ACME-301', '', undefined],
    ['a repo that is not among the options', 'mobile-app', undefined],
    ['a repo that differs from an option only in case', 'Web-App', undefined],
  ])('marks, for %s, %s', (_name, proposed, marked) => {
    expect(step(SANDBOX, proposed).picked).toBe(marked);
  });
});

describe('branchNameBox, the box of the name of the new branch', () => {
  it('has the title Start 102, the help text with the default of the clone chosen, and the proposed name as its value', () => {
    expect(branchNameBox(ACME_102, repo('web-app'), '{key}-{slug}')).toEqual({ title: 'Start 102', prompt: 'Name the new branch, made from origin/main', value: 'ACME-102-show-late-fee' });
  });

  it('says the default of the clone chosen, origin/master for admin-tools', () => {
    expect(branchNameBox(ACME_102, repo('admin-tools', 'master'), '{key}-{slug}').prompt).toBe('Name the new branch, made from origin/master');
  });

  it('fills the value with the template of the setting', () => {
    expect(branchNameBox(ACME_102, repo('web-app'), 'feature/{key}-{slug}').value).toBe('feature/ACME-102-show-late-fee');
  });

  it.each([
    ['the typed title Export totals of a Sub-task with no issue file', 'Export totals', 'ACME-302-export-totals'],
    ['a title that still has the repo label of its Summary', '[billing-api] Export totals', 'ACME-302-export-totals'],
    ['no title that counts', undefined, 'ACME-302-'],
  ])('proposes, for %s, the name %s', (_what, title, name) => {
    const target: StartTarget = { key: 'ACME-302', shortKey: '302', folder: '/workspace/z-tickets/ACME-300/ACME-302', repo: '', title, prBranch: undefined };
    expect(branchNameBox(target, repo('billing-api'), '{key}-{slug}').value).toBe(name);
  });
});

describe('startRepos, the repos the Start can create a worktree of', () => {
  const clone = (name: string, more: Partial<ReferenceClone> = {}): ReferenceClone => ({ name, path: `/workspace/${name}`, branch: 'main', defaultBranch: 'main', shallow: false, reasons: [], ...more });
  const upToDate = (name: string, shallow = false): ReferenceItem => ({ name, status: { kind: 'upToDate', defaultBranch: 'main', shallow } });
  const alert = (name: string, ...reasons: Extract<ReferenceItem['status'], { kind: 'alert' }>['reasons']): ReferenceItem => ({ name, status: { kind: 'alert', reasons, defaultBranch: 'main' } });

  it('takes each clone of the Reference, in the order of the list, with its folder, its default, whether it is shallow and whether it has no access', () => {
    const items = [upToDate('web-app'), alert('admin-tools', 'onSubtaskBranch'), upToDate('docs-site', true), alert('legacy-reports', 'noAccess')];
    const clones = [
      clone('web-app'),
      clone('admin-tools', { branch: 'ACME-104-audit-log', defaultBranch: 'master', reasons: ['on a Sub-task branch'] }),
      clone('docs-site', { shallow: true }),
      clone('legacy-reports', { reasons: ['no access'] }),
    ];
    expect(startRepos({ items, clones })).toEqual({
      repos: [
        { name: 'web-app', clone: '/workspace/web-app', defaultBranch: 'main', shallow: false, noAccess: false, referenceBranch: 'main' },
        { name: 'admin-tools', clone: '/workspace/admin-tools', defaultBranch: 'master', shallow: false, noAccess: false, referenceBranch: 'ACME-104-audit-log' },
        { name: 'docs-site', clone: '/workspace/docs-site', defaultBranch: 'main', shallow: true, noAccess: false, referenceBranch: 'main' },
        { name: 'legacy-reports', clone: '/workspace/legacy-reports', defaultBranch: 'main', shallow: false, noAccess: true, referenceBranch: 'main' },
      ],
      unavailable: [],
    });
  });

  it('takes the branch the Reference is on, and none for a Reference on no branch, a detached HEAD', () => {
    const repos = startRepos({ items: [upToDate('web-app'), upToDate('shared-types')], clones: [clone('web-app', { branch: 'ACME-201-invoice-filters' }), clone('shared-types', { branch: undefined })] }).repos;
    expect(repos.map(({ name, referenceBranch }) => [name, referenceBranch])).toEqual([['web-app', 'ACME-201-invoice-filters'], ['shared-types', undefined]]);
  });

  it('says shallow also for a shallow clone in alert, which the item does not say', () => {
    expect(startRepos({ items: [alert('docs-site', 'localChanges', 'noAccess')], clones: [clone('docs-site', { shallow: true })] }).repos).toEqual([
      { name: 'docs-site', clone: '/workspace/docs-site', defaultBranch: 'main', shallow: true, noAccess: true, referenceBranch: 'main' },
    ]);
  });

  it('leaves out, with the reason, a folder that is no git repo, one git could not read, and a clone whose default is unknown', () => {
    const items: ReferenceItem[] = [
      alert('old-tool', 'notAGitRepo'),
      { name: 'broken', status: { kind: 'alert', reasons: ['notAGitRepo'], defaultBranch: undefined, detail: 'fatal: bad object HEAD' } },
      upToDate('web-app'),
      { name: 'odd', status: { kind: 'alert', reasons: ['defaultBranchUnknown', 'notOnDefault'], defaultBranch: undefined } },
    ];
    expect(startRepos({ items, clones: [clone('web-app'), clone('odd', { defaultBranch: undefined, reasons: ['default branch unknown'] })] })).toEqual({
      repos: [{ name: 'web-app', clone: '/workspace/web-app', defaultBranch: 'main', shallow: false, noAccess: false, referenceBranch: 'main' }],
      unavailable: [
        { name: 'old-tool', reason: 'not a git repo' },
        { name: 'broken', reason: 'not a git repo' },
        { name: 'odd', reason: 'default branch unknown' },
      ],
    });
  });
});

describe('nameBoxOf, the box of the name ready to open', () => {
  it('has the box of the name, and answers by the branches of the clone of the repo chosen, listed once', async () => {
    const { git, calls } = recording();
    const reading = await nameBoxOf(git, ACME_102, repo('web-app'), '{key}-{slug}', REMOTE_OF_WEB_APP);
    expect(reading.kind === 'box' && reading.box).toEqual({ title: 'Start 102', prompt: 'Name the new branch, made from origin/main, or type a branch of the remote', value: 'ACME-102-show-late-fee' });
    expect(reading.kind === 'box' && [reading.answer('ACME-201-invoice-filters'), reading.answer(''), reading.answer('ACME-102-show-late-fee')]).toEqual([
      { kind: 'refused', text: 'Branch ACME-201-invoice-filters already exists.' },
      { kind: 'refused', text: 'Enter a branch name.' },
      { kind: 'new' },
    ]);
    expect(calls).toEqual([['listLocalBranches', '/workspace/web-app']]);
  });

  it('says the default of the clone chosen in the help text: origin/master for admin-tools', async () => {
    const reading = await nameBoxOf(recording().git, ACME_102, repo('admin-tools', 'master'), '{key}-{slug}', { kind: 'branches', names: ['master'] });
    expect(reading.kind === 'box' && reading.box.prompt).toBe('Name the new branch, made from origin/master, or type a branch of the remote');
  });

  it('ends the Start with its error notice when the branches of the clone cannot be listed', async () => {
    const { git } = recording();
    const reading = await nameBoxOf({ ...git, listLocalBranches: () => Promise.resolve({ kind: 'failed', output: 'fatal: bad object refs/heads/broken' }) }, ACME_102, repo('web-app'), '{key}-{slug}', REMOTE_OF_WEB_APP);
    expect(reading).toEqual({
      kind: 'failed',
      warning: {
        text: 'Start failed in web-app (102). fatal: bad object refs/heads/broken',
        button: 'Show output',
        outputLine: '/workspace/z-tickets/ACME-100/ACME-102/web-app: fatal: bad object refs/heads/broken',
        moreOutputLines: ['fatal: bad object refs/heads/broken'],
      },
    });
  });

  it('answers a name that is on the remote with the information to press Enter, when the search of the remote worked', async () => {
    const reading = await nameBoxOf(recording().git, ACME_303, repo('billing-api'), '{key}-{slug}', { kind: 'branches', names: ['main', 'export-totals'] });
    expect(reading.kind === 'box' && [reading.answer('export-totals'), reading.answer(' export-totals '), reading.answer('Export-Totals')]).toEqual([
      { kind: 'remote', text: 'Branch export-totals is on the remote. Press Enter to start on it.' },
      { kind: 'remote', text: 'Branch export-totals is on the remote. Press Enter to start on it.' },
      { kind: 'new' },
    ]);
  });

  it('refuses a name that is on the remote, as not available, in a shallow clone, and keeps the help text of before, with no branch of the remote offered', async () => {
    const reading = await nameBoxOf(recording().git, ACME_501, repo('docs-site', 'main', { shallow: true }), '{key}-{slug}', { kind: 'branches', names: ['main', 'ACME-501-new-page'] });
    expect(reading.kind === 'box' && reading.box.prompt).toBe('Name the new branch, made from origin/main');
    expect(reading.kind === 'box' && reading.answer('ACME-501-new-page')).toEqual({ kind: 'refused', text: 'Branch ACME-501-new-page is on the remote, but not available: shallow clone.' });
  });

  it('says in the help text that the remote could not be checked, and makes the name a new branch, when the search failed', async () => {
    const reading = await nameBoxOf(recording().git, ACME_301, repo('legacy-reports'), '{key}-{slug}', { kind: 'failed', output: 'timed out after 30 seconds' });
    expect(reading.kind === 'box' && reading.box).toEqual({ title: 'Start 301', prompt: 'Name the new branch, made from origin/main · no access: cannot check the remote', value: 'ACME-301-csv-export-endpoint' });
    expect(reading.kind === 'box' && reading.answer('ACME-301-export-csv')).toEqual({ kind: 'new' });
  });

  it('keeps the two refusals of the clone when the search failed: empty, and a name the clone has', async () => {
    const reading = await nameBoxOf(recording().git, ACME_102, repo('web-app'), '{key}-{slug}', { kind: 'failed', output: 'timed out after 30 seconds' });
    expect(reading.kind === 'box' && [reading.answer(' '), reading.answer('ACME-201-invoice-filters')]).toEqual([
      { kind: 'refused', text: 'Enter a branch name.' },
      { kind: 'refused', text: 'Branch ACME-201-invoice-filters already exists.' },
    ]);
  });
});

describe('the step of the branch', () => {
  const found = (...names: string[]): RemoteBranchesReading => ({ kind: 'branches', names });

  it('says, while the remote is searched, which key it looks for: Looking for branches of ACME-301 on the remote…', () => {
    expect(branchSearchHelp(ACME_301)).toBe('Looking for branches of ACME-301 on the remote…');
  });

  it('offers the key branch of the remote, on the remote, first, and Create a new branch, from origin/main, second, with the help text Pick the branch', () => {
    expect(branchStep(ACME_301, repo('billing-api'), found('main', 'ACME-101-late-fee', 'ACME-301-export-csv'))).toEqual({
      kind: 'pick',
      help: 'Pick the branch',
      options: [
        { label: 'ACME-301-export-csv', description: 'on the remote', existing: 'ACME-301-export-csv', available: true },
        { label: 'Create a new branch', description: 'from origin/main', existing: undefined, available: true },
      ],
    });
  });

  it('offers, in a shallow clone, the key branches not available: shallow clone, and Create a new branch as it is', () => {
    const shallow = repo('docs-site', 'main', { shallow: true });
    expect(branchStep({ ...ACME_301, key: 'ACME-501', shortKey: '501' }, shallow, found('main', 'ACME-501-new-page', 'ACME-501-old-page'))).toEqual({
      kind: 'pick',
      help: 'Pick the branch',
      options: [
        { label: 'ACME-501-new-page', description: 'not available: shallow clone', existing: 'ACME-501-new-page', available: false },
        { label: 'ACME-501-old-page', description: 'not available: shallow clone', existing: 'ACME-501-old-page', available: false },
        { label: 'Create a new branch', description: 'from origin/main', existing: undefined, available: true },
      ],
    });
  });

  it('goes to the box of the name in a shallow clone too, when the remote has no branch with the key', () => {
    expect(branchStep(ACME_301, repo('docs-site', 'main', { shallow: true }), found('main'))).toEqual({ kind: 'box', outputLine: undefined });
  });

  it('offers two key branches in alphabetical order, before Create a new branch', () => {
    const step = branchStep(ACME_301, repo('billing-api'), found('ACME-301-export-csv-v2', 'main', 'ACME-301-export-csv'));
    expect(step.kind === 'pick' && step.options.map(({ label }) => label)).toEqual(['ACME-301-export-csv', 'ACME-301-export-csv-v2', 'Create a new branch']);
  });

  it('says the default of the clone chosen: from origin/master in admin-tools', () => {
    const step = branchStep({ ...ACME_301, key: 'ACME-104', shortKey: '104' }, repo('admin-tools', 'master'), found('master', 'ACME-104-audit-log'));
    expect(step.kind === 'pick' && step.options.at(-1)).toEqual({ label: 'Create a new branch', description: 'from origin/master', existing: undefined, available: true });
  });

  it('goes to the box of the name, with nothing for the output channel, when the remote has no branch with the key', () => {
    expect(branchStep(ACME_301, repo('billing-api'), found('main', 'ACME-101-late-fee', 'ACME-3010-other'))).toEqual({ kind: 'box', outputLine: undefined });
  });

  describe('the branch of the pull request the Sub-task was registered by', () => {
    const SAVED: StartTarget = { ...ACME_102, prBranch: { repo: 'web-app', branch: 'fix-invoice-filters' } };
    const labels = (step: ReturnType<typeof branchStep>): string[] | undefined => (step.kind === 'pick' ? step.options.map(({ label }) => label) : undefined);

    it('comes first, on the remote, with no key in its name, before the key branches and Create a new branch', () => {
      expect(branchStep(SAVED, repo('web-app'), found('main', 'fix-invoice-filters', 'ACME-102-show-late-fee'))).toEqual({
        kind: 'pick',
        help: 'Pick the branch',
        options: [
          { label: 'fix-invoice-filters', description: 'on the remote', existing: 'fix-invoice-filters', available: true },
          { label: 'ACME-102-show-late-fee', description: 'on the remote', existing: 'ACME-102-show-late-fee', available: true },
          { label: 'Create a new branch', description: 'from origin/main', existing: undefined, available: true },
        ],
      });
    });

    it.each([
      ['the PR branch alone', found('main', 'fix-invoice-filters'), ['fix-invoice-filters', 'Create a new branch']],
      ['a PR branch with the key, which is not repeated among the key branches', found('ACME-102-z', 'ACME-102-a', 'main'), ['ACME-102-z', 'ACME-102-a', 'Create a new branch']],
    ] as [string, RemoteBranchesReading, string[]][])('offers, for %s, the PR branch first', (_name, search, expected) => {
      const branch = expected[0] ?? '';
      expect(labels(branchStep({ ...SAVED, prBranch: { repo: 'web-app', branch } }, repo('web-app'), search))).toEqual(expected);
    });

    it.each([
      ['another repo chosen', repo('billing-api'), found('main', 'fix-invoice-filters')],
      ['a PR branch that is no longer on the remote', repo('web-app'), found('main')],
      ['a PR branch whose name differs in case', repo('web-app'), found('main', 'Fix-Invoice-Filters')],
    ] as [string, StartRepo, RemoteBranchesReading][])('leaves it out, and goes to the box of the name with no key branch, for %s', (_name, chosen, search) => {
      expect(branchStep(SAVED, chosen, search)).toEqual({ kind: 'box', outputLine: undefined });
    });

    it('leaves it out, and keeps the key branches, with another repo chosen', () => {
      expect(labels(branchStep(SAVED, repo('billing-api'), found('fix-invoice-filters', 'ACME-102-show-late-fee')))).toEqual(['ACME-102-show-late-fee', 'Create a new branch']);
    });

    it('comes not available: shallow clone in a shallow clone, as the key branches do', () => {
      const shallow = repo('web-app', 'main', { shallow: true });
      const step = branchStep(SAVED, shallow, found('main', 'fix-invoice-filters'));
      expect(step.kind === 'pick' && step.options[0]).toEqual({ label: 'fix-invoice-filters', description: 'not available: shallow clone', existing: 'fix-invoice-filters', available: false });
    });

    it('goes to the box of the name, with the line for the output channel, when the search failed', () => {
      expect(branchStep(SAVED, repo('web-app'), { kind: 'failed', output: 'timed out after 30 seconds' })).toEqual({ kind: 'box', outputLine: '/workspace/web-app: timed out after 30 seconds' });
    });
  });

  describe('the default branch of the clone and the branch the Reference is on', () => {
    const SAVED_MAIN: StartTarget = { ...ACME_102, prBranch: { repo: 'web-app', branch: 'main' } };
    const SAVED_KEY: StartTarget = { ...ACME_201, prBranch: { repo: 'web-app', branch: 'ACME-201-invoice-filters' } };
    const first = (step: ReturnType<typeof branchStep>) => (step.kind === 'pick' ? step.options[0] : undefined);

    it.each([
      ['the saved default branch', SAVED_MAIN, repo('web-app'), found('main', 'ACME-102-show-late-fee'), 'main', 'not available: default branch'],
      ['the saved default branch of a clone whose default is master', { ...SAVED_MAIN, prBranch: { repo: 'admin-tools', branch: 'master' } }, repo('admin-tools', 'master'), found('master', 'ACME-102-x'), 'master', 'not available: default branch'],
      ['the saved branch the Reference is on', SAVED_KEY, repo('web-app', 'main', { referenceBranch: 'ACME-201-invoice-filters' }), found('main', 'ACME-201-invoice-filters'), 'ACME-201-invoice-filters', 'not available: in use by the Reference'],
      ['a key branch the Reference is on', ACME_201, repo('web-app', 'main', { referenceBranch: 'ACME-201-invoice-filters' }), found('main', 'ACME-201-invoice-filters'), 'ACME-201-invoice-filters', 'not available: in use by the Reference'],
      ['the default branch in a shallow clone', SAVED_MAIN, repo('web-app', 'main', { shallow: true }), found('main'), 'main', 'not available: default branch'],
      ['the branch the Reference is on in a shallow clone', ACME_201, repo('web-app', 'main', { shallow: true, referenceBranch: 'ACME-201-invoice-filters' }), found('ACME-201-invoice-filters'), 'ACME-201-invoice-filters', 'not available: in use by the Reference'],
      ['a branch that is the default and the one the Reference is on', SAVED_MAIN, repo('web-app', 'main', { referenceBranch: 'main' }), found('main'), 'main', 'not available: default branch'],
    ] as [string, StartTarget, StartRepo, RemoteBranchesReading, string, string][])('says, for %s, that the branch is not available, with the reason, and offers Create a new branch as it is', (_name, target, chosen, search, label, description) => {
      const step = branchStep(target, chosen, search);
      expect(first(step)).toEqual({ label, description, existing: label, available: false });
      expect(step.kind === 'pick' && step.options.at(-1)).toEqual({ label: 'Create a new branch', description: `from origin/${chosen.defaultBranch}`, existing: undefined, available: true });
    });

    it('marks each branch with its own reason, the default and the one of the Reference, with the saved branch first', () => {
      const chosen = repo('web-app', 'main', { referenceBranch: 'ACME-201-invoice-filters' });
      const step = branchStep({ ...ACME_201, prBranch: { repo: 'web-app', branch: 'main' } }, chosen, found('main', 'ACME-201-invoice-filters', 'ACME-201-other'));
      expect(step.kind === 'pick' && step.options.map(({ label, description, available }) => [label, description, available])).toEqual([
        ['main', 'not available: default branch', false],
        ['ACME-201-invoice-filters', 'not available: in use by the Reference', false],
        ['ACME-201-other', 'on the remote', true],
        ['Create a new branch', 'from origin/main', true],
      ]);
    });

    it('marks nothing for a Reference with no branch, a detached HEAD', () => {
      const step = branchStep(ACME_201, repo('web-app', 'main', { referenceBranch: undefined }), found('main', 'ACME-201-invoice-filters'));
      expect(first(step)).toEqual({ label: 'ACME-201-invoice-filters', description: 'on the remote', existing: 'ACME-201-invoice-filters', available: true });
    });

    it('marks nothing for a branch that is neither the default nor the one the Reference is on', () => {
      const step = branchStep({ ...SAVED_MAIN, prBranch: { repo: 'web-app', branch: 'trunk' } }, repo('web-app', 'main', { referenceBranch: 'ACME-999-other' }), found('trunk', 'ACME-102-a'));
      expect(step.kind === 'pick' && step.options.map(({ description }) => description)).toEqual(['on the remote', 'on the remote', 'from origin/main']);
    });

    it('goes to the box of the name when the only branch of the remote is not offered, as before', () => {
      expect(branchStep(ACME_102, repo('web-app', 'main', { referenceBranch: 'main' }), found('main'))).toEqual({ kind: 'box', outputLine: undefined });
    });
  });

  describe('the branch of a pull request from a fork', () => {
    const FORK: StartTarget = {
      ...ACME_102,
      key: 'ACME-201',
      shortKey: '201',
      folder: '/workspace/z-tickets/ACME-200/ACME-201',
      prBranch: { repo: 'web-app', branch: 'fix-invoice-filters', fork: true },
    };
    const labels = (step: ReturnType<typeof branchStep>): string[] | undefined => (step.kind === 'pick' ? step.options.map(({ label }) => label) : undefined);

    it.each([
      ['with key branches', found('main', 'fix-invoice-filters', 'ACME-201-z', 'ACME-201-a'), ['ACME-201-a', 'ACME-201-z', 'Create a new branch']],
      ['with the key branch only', found('fix-invoice-filters', 'ACME-201-invoice-filters'), ['ACME-201-invoice-filters', 'Create a new branch']],
    ] as [string, RemoteBranchesReading, string[]][])('does not offer first the branch of the same name of the remote, %s, as for a Sub-task registered by its key', (_name, search, expected) => {
      expect(labels(branchStep(FORK, repo('web-app'), search))).toEqual(expected);
    });

    it('goes to the box of the name when the remote has the branch of the same name and no branch with the key', () => {
      expect(branchStep(FORK, repo('web-app'), found('main', 'fix-invoice-filters'))).toEqual({ kind: 'box', outputLine: undefined });
    });

    it('goes to the box of the name in a shallow clone too, when the remote has the branch of the same name and no branch with the key', () => {
      expect(branchStep(FORK, repo('web-app', 'main', { shallow: true }), found('main', 'fix-invoice-filters'))).toEqual({ kind: 'box', outputLine: undefined });
    });

    it('offers, in a shallow clone, only the key branches, not available: shallow clone', () => {
      const shallow = repo('web-app', 'main', { shallow: true });
      expect(branchStep(FORK, shallow, found('fix-invoice-filters', 'ACME-201-invoice-filters'))).toEqual({
        kind: 'pick',
        help: 'Pick the branch',
        options: [
          { label: 'ACME-201-invoice-filters', description: 'not available: shallow clone', existing: 'ACME-201-invoice-filters', available: false },
          { label: 'Create a new branch', description: 'from origin/main', existing: undefined, available: true },
        ],
      });
    });

    it('offers the branch of the fork with the key, on the remote, in alphabetical order among the key branches', () => {
      const withKey: StartTarget = { ...FORK, prBranch: { repo: 'web-app', branch: 'ACME-201-invoice-filters', fork: true } };
      expect(branchStep(withKey, repo('web-app'), found('ACME-201-z', 'ACME-201-invoice-filters', 'ACME-201-a'))).toEqual({
        kind: 'pick',
        help: 'Pick the branch',
        options: [
          { label: 'ACME-201-a', description: 'on the remote', existing: 'ACME-201-a', available: true },
          { label: 'ACME-201-invoice-filters', description: 'on the remote', existing: 'ACME-201-invoice-filters', available: true },
          { label: 'ACME-201-z', description: 'on the remote', existing: 'ACME-201-z', available: true },
          { label: 'Create a new branch', description: 'from origin/main', existing: undefined, available: true },
        ],
      });
    });

    it.each([
      ['no fork', { repo: 'web-app', branch: 'fix-invoice-filters' }],
      ['the fork false, as read from the file', { repo: 'web-app', branch: 'fix-invoice-filters', fork: undefined }],
    ])('offers first, for an entry of the repo itself with %s, the branch of the pull request, as before', (_name, prBranch) => {
      expect(labels(branchStep({ ...FORK, prBranch }, repo('web-app'), found('main', 'fix-invoice-filters', 'ACME-201-a')))).toEqual(['fix-invoice-filters', 'ACME-201-a', 'Create a new branch']);
    });
  });

  it.each([
    ['a remote that does not exist', "fatal: '/remotes/missing.git' does not appear to be a git repository\nfatal: Could not read from remote repository.", "/workspace/legacy-reports: fatal: '/remotes/missing.git' does not appear to be a git repository"],
    ['a search that took more than 30 seconds', 'timed out after 30 seconds', '/workspace/legacy-reports: timed out after 30 seconds'],
    ['a git that said nothing', '', '/workspace/legacy-reports: git failed'],
  ])('goes to the box of the name, and gives the output channel the path of the Reference and the first line of the error, for %s', (_name, output, line) => {
    expect(branchStep(ACME_301, repo('legacy-reports'), { kind: 'failed', output })).toEqual({ kind: 'box', outputLine: line });
  });
});

/** A git that records each call of the Start, in order, and answers the creation of the worktree with `added`. */
function recording(added: AddWorktreeResult = { kind: 'added' }): { git: GitPort; calls: string[][] } {
  const calls: string[][] = [];
  const inner = createExampleGit('/workspace');
  const git: GitPort = {
    ...inner,
    listLocalBranches: (clone) => (calls.push(['listLocalBranches', clone]), inner.listLocalBranches(clone)),
    addWorktreeOnNewBranch: (clone, folder, branch, defaultBranch) => (calls.push(['addWorktreeOnNewBranch', clone, folder, branch, defaultBranch]), Promise.resolve(added)),
  };
  return { git, calls };
}

/** The ports of the Start with the example disk, where the folder of ACME-102 has no folder web-app, and a git that records each call. */
function startPorts(added: AddWorktreeResult = { kind: 'added' }): { git: GitPort; disk: DiskPort; clock: ManualClock; calls: string[][] } {
  return { ...recording(added), disk: createMemoryDisk({ [`${ACME_102.folder}/ACME-102.md`]: '' }), clock: createManualClock() };
}

describe('startSubtask, on a new branch', () => {
  it('creates, from the clone of the Reference, the worktree in a folder with the name of the repo inside the folder of the Sub-task, on the branch, from the default of the clone', async () => {
    const ports = startPorts();
    await startSubtask(ports, { target: ACME_102, repo: repo('web-app'), branch: 'ACME-102-show-late-fee' });
    expect(ports.calls.filter(([name]) => name === 'addWorktreeOnNewBranch')).toEqual([['addWorktreeOnNewBranch', '/workspace/web-app', '/workspace/z-tickets/ACME-100/ACME-102/web-app', 'ACME-102-show-late-fee', 'main']]);
  });

  it('takes the name without the spaces of its ends', async () => {
    const ports = startPorts();
    await startSubtask(ports, { target: ACME_102, repo: repo('web-app'), branch: '  ACME-102-fee ' });
    expect(ports.calls.find(([name]) => name === 'addWorktreeOnNewBranch')?.[3]).toBe('ACME-102-fee');
  });

  it('says it was created, and where the worktree is, when git creates it', async () => {
    expect(await startSubtask(startPorts(), { target: ACME_102, repo: repo('web-app'), branch: 'ACME-102-show-late-fee' })).toEqual({ kind: 'started', worktree: '/workspace/z-tickets/ACME-100/ACME-102/web-app' });
  });

  describe('when git refuses', () => {
    const start = (output: string) => startSubtask(startPorts({ kind: 'failed', output }), { target: ACME_102, repo: repo('web-app'), branch: 'bad..name' });

    it("gives the error notice Start failed in {repo} ({shortKey}). with the first line of the error and the button Show output: fatal: 'bad..name' is not a valid branch name", async () => {
      expect(await start("fatal: 'bad..name' is not a valid branch name")).toEqual({
        kind: 'failed',
        warning: {
          text: "Start failed in web-app (102). fatal: 'bad..name' is not a valid branch name",
          button: 'Show output',
          outputLine: "/workspace/z-tickets/ACME-100/ACME-102/web-app: fatal: 'bad..name' is not a valid branch name",
          moreOutputLines: ["fatal: 'bad..name' is not a valid branch name"],
        },
      });
    });

    it('takes the first line that is not a hint, and leaves the hints out of the lines of the output channel', async () => {
      const result = await start("hint: Use 'git branch -m' to rename it.\nfatal: a branch named 'bad..name' already exists\nmore detail");
      expect(result.kind === 'failed' && result.warning).toMatchObject({
        text: "Start failed in web-app (102). fatal: a branch named 'bad..name' already exists",
        moreOutputLines: ["fatal: a branch named 'bad..name' already exists", 'more detail'],
      });
    });

    it.each([
      ['empty', ''],
      ['only of hints', 'hint: one\nhint: two'],
    ])('says git failed for an error %s', async (_name, output) => {
      const result = await start(output);
      expect(result.kind === 'failed' && result.warning.text).toBe('Start failed in web-app (102). git failed');
    });

    it('cleans the user and the password of an address out of the notice and the lines of the output channel', async () => {
      const result = await start("fatal: unable to access 'https://sam:secret@git.example/acme/web-app.git/'");
      expect(JSON.stringify(result)).not.toContain('secret');
      expect(result.kind === 'failed' && result.warning.text).toBe("Start failed in web-app (102). fatal: unable to access 'https://git.example/acme/web-app.git/'");
    });
  });
});

/** How git's creation of the worktree ends, in a test of what the Start undoes: what it leaves behind when it fails with `output`. */
interface Creation {
  output: string;
  /** The new branch is left in the clone, as when the checkout of the files fails after git made the branch. */
  branch: boolean;
  /** The folder of the worktree is left, with a file in it, as when git is stopped before it cleans up. */
  folder: boolean;
  /** An empty folder that was there before is taken away, as git takes away the folder of a worktree it fails to make. */
  takesEmptyFolder?: boolean;
}

/**
 * The clone of web-app and the folder of ACME-102 as the Start sees them, through its two ports, and every call of the Start that changes or reads them, in order. Before the click
 * the clone has `branches`, and the folder of ACME-102 has, by the name web-app, nothing, an empty folder or a folder with a file. `creation` stands in for git creating the
 * worktree, which works unless it says how it fails; `removal`, `deletion` and the readings stand in for git undoing it, and for the readings of the clone and of the disk.
 */
function clone(
  options: {
    branches?: string[];
    before?: 'nothing' | 'emptyFolder' | 'folderWithFile';
    creation?: Creation;
    removal?: RemovalResult;
    deletion?: RemovalResult;
    /** Each reading of the branches fails with this output, from the nth on (1 is the one before the creation). */
    branchesFailFrom?: { reading: number; output: string };
    /** Each listing of the folder of ACME-102 throws this error, from the nth on. */
    folderFailsFrom?: { listing: number; error: Error };
    /** The creation of a folder throws this error. */
    createFolderFails?: Error;
    /** What git answers each time it is asked to get a branch of the remote ready, in order; once they run out, it is ready, with the line of fetch added by that call. */
    preparations?: PrepareBranchResult[];
    /** What git answers when it is asked to take away the line of fetch of a branch. */
    fetchLineRemoval?: RemovalResult;
  } = {},
): { git: GitPort; disk: DiskPort; clock: ManualClock; calls: string[][]; branches: Set<string>; folder: () => 'nothing' | 'emptyFolder' | 'folderWithFile' } {
  const calls: string[][] = [];
  const branches = new Set(options.branches ?? ['main']);
  let folder = options.before ?? 'nothing';
  let branchReadings = 0;
  let folderListings = 0;
  const preparations = [...(options.preparations ?? [])];
  /** git creating the worktree, on a new branch or on one of the remote: it works unless `creation` says how it fails. */
  const create = (branch: string): Promise<AddWorktreeResult> => {
    const failure = options.creation;
    if (failure === undefined) {
      branches.add(branch);
      folder = 'folderWithFile';
      return Promise.resolve({ kind: 'added' });
    }
    if (failure.branch) branches.add(branch);
    if (failure.folder) folder = 'folderWithFile';
    if (failure.takesEmptyFolder && folder === 'emptyFolder') folder = 'nothing';
    return Promise.resolve({ kind: 'failed', output: failure.output });
  };
  const git: GitPort = {
    ...createExampleGit('/workspace'),
    listLocalBranches(at) {
      calls.push(['listLocalBranches', at]);
      const failing = options.branchesFailFrom;
      if (failing && ++branchReadings >= failing.reading) return Promise.resolve({ kind: 'failed', output: failing.output });
      return Promise.resolve({ kind: 'branches', names: [...branches] });
    },
    prepareExistingBranch(at, branch) {
      calls.push(['prepareExistingBranch', at, branch]);
      return Promise.resolve(preparations.shift() ?? { kind: 'prepared', addedFetchLine: true });
    },
    removeFetchLine(at, branch) {
      calls.push(['removeFetchLine', at, branch]);
      return Promise.resolve(options.fetchLineRemoval ?? { kind: 'removed' });
    },
    addWorktreeOnNewBranch(at, path, branch, defaultBranch) {
      calls.push(['addWorktreeOnNewBranch', at, path, branch, defaultBranch]);
      return create(branch);
    },
    addWorktreeOnExistingBranch(at, path, branch) {
      calls.push(['addWorktreeOnExistingBranch', at, path, branch]);
      return create(branch);
    },
    removeWorktree(at, path) {
      calls.push(['removeWorktree', at, path]);
      const result = options.removal ?? { kind: 'removed' };
      if (result.kind === 'removed') folder = 'nothing';
      return Promise.resolve(result);
    },
    deleteBranch(at, branch) {
      calls.push(['deleteBranch', at, branch]);
      const result = options.deletion ?? { kind: 'removed' };
      if (result.kind === 'removed') branches.delete(branch);
      return Promise.resolve(result);
    },
  };
  const disk: DiskPort = {
    ...createMemoryDisk({}),
    list(path) {
      calls.push(['list', path]);
      const failing = options.folderFailsFrom;
      if (failing && ++folderListings >= failing.listing) return Promise.reject(failing.error);
      return Promise.resolve(path === ACME_102.folder && folder !== 'nothing' ? [{ name: 'web-app', kind: 'directory', link: false }] : []);
    },
    createFolder(path, given) {
      calls.push(['createFolder', path, JSON.stringify(given)]);
      if (options.createFolderFails) return Promise.reject(options.createFolderFails);
      if (path === `${ACME_102.folder}/web-app`) folder = 'emptyFolder';
      return Promise.resolve();
    },
  };
  return { git, disk, clock: createManualClock(), calls, branches, folder: () => folder };
}

const WEB_APP = '/workspace/web-app';
const WORKTREE = `${ACME_102.folder}/web-app`;
const INVALID = "fatal: 'bad..name' is not a valid branch name";
const SMUDGE = 'error: external filter false failed 1\nfatal: src/index.ts: smudge filter bad failed';

describe('startSubtask, the install it asks for at its end', () => {
  const NEW_WORKTREE = `${ACME_102.folder}/web-app`;
  /** What git reads of the new worktree of web-app in the sandbox: on the new branch, `local only`, with the hooks of Husky in its last commit and `package-lock.json` at its root. */
  const NEW_READING: Extract<WorktreeStatus, { kind: 'read' }> = {
    kind: 'read',
    branch: { kind: 'branch', name: 'ACME-102-show-late-fee' },
    defaultBranch: 'main',
    commit: '0123456789abcdef0123456789abcdef01234567',
    defaultCommit: '0123456789abcdef0123456789abcdef01234567',
    behindDefault: 0,
    behindRemote: 0,
    unpushed: 0,
    localOnly: true,
    localChanges: [],
    shallow: false,
    merging: false,
    huskyCommitted: true,
    huskyGenerated: false,
    hooksPath: '.husky/_',
    lockfiles: ['package-lock.json'],
    dependenciesCommitted: false,
  };

  /** The ports of a Start of ACME-102 in web-app, whose git creates the worktree with `added` and then reads it as `reading`, and records each folder it reads. */
  function startedWith(reading: WorktreeStatus, added: AddWorktreeResult = { kind: 'added' }): { ports: ReturnType<typeof startPorts>; read: string[] } {
    const ports = startPorts(added);
    const read: string[] = [];
    ports.git = { ...ports.git, readWorktreeStatus: (path) => (read.push(path), Promise.resolve(reading)) };
    return { ports, read };
  }

  const startIn = (ports: ReturnType<typeof startPorts>, installCommands?: unknown) =>
    startSubtask(ports, { target: ACME_102, repo: repo('web-app'), branch: 'ACME-102-show-late-fee', installCommands });

  it('asks for npm ci in the new worktree of web-app, with the repo and the keys of ACME-102, read from the worktree once it is created', async () => {
    const { ports, read } = startedWith(NEW_READING);
    expect(await startIn(ports)).toEqual({
      kind: 'started',
      worktree: NEW_WORKTREE,
      install: { worktree: NEW_WORKTREE, repo: 'web-app', shortKey: '102', command: 'npm ci' },
    });
    expect(read).toEqual([NEW_WORKTREE]);
  });

  it('asks for the command of ticketree.installCommands for web-app over the one of the lockfile', async () => {
    const { ports } = startedWith(NEW_READING);
    expect(await startIn(ports, { 'web-app': 'npm ci && npm run build' })).toMatchObject({ install: { command: 'npm ci && npm run build' } });
  });

  it('asks for no install in a repo that keeps node_modules in git, whatever the setting says', async () => {
    const { ports } = startedWith({ ...NEW_READING, dependenciesCommitted: true });
    const outcome = await startIn(ports, { 'web-app': 'npm ci' });
    expect(outcome).toEqual({ kind: 'started', worktree: NEW_WORKTREE, install: undefined });
  });

  it.each([
    ['no lockfile it knows and no setting', [], undefined],
    ['the command empty in the setting', ['package-lock.json'], { 'web-app': '' }],
    ['the command of only spaces in the setting', ['package-lock.json'], { 'web-app': '   ' }],
  ] as [string, string[], unknown][])('asks for no install in a repo with %s', async (_name, lockfiles, installCommands) => {
    const { ports } = startedWith({ ...NEW_READING, lockfiles });
    expect(await startIn(ports, installCommands)).toEqual({ kind: 'started', worktree: NEW_WORKTREE, install: undefined });
  });

  it('asks for no install when the new worktree cannot be read', async () => {
    const { ports } = startedWith({ kind: 'failed', detail: 'fatal: not a git repository (or any of the parent directories): .git' });
    expect(await startIn(ports)).toEqual({ kind: 'started', worktree: NEW_WORKTREE, install: undefined });
  });

  it('asks for no install, and reads no worktree, when the Start fails', async () => {
    const { ports, read } = startedWith(NEW_READING, { kind: 'failed', output: "fatal: 'bad..name' is not a valid branch name" });
    const outcome = await startIn(ports);
    expect(outcome.kind).toBe('failed');
    expect(outcome).not.toHaveProperty('install');
    expect(read).toEqual([]);
  });
});

describe('startSubtask, what it undoes when the creation fails', () => {
  const startIn = (ports: ReturnType<typeof clone>, branch = 'ACME-102-show-late-fee') => startSubtask(ports, { target: ACME_102, repo: repo('web-app'), branch });
  const undoing = (calls: string[][]) => calls.filter(([name]) => ['removeWorktree', 'deleteBranch', 'createFolder'].includes(name ?? ''));

  it('notes, before the creation, the branches of the clone and what is in the folder of the Sub-task', async () => {
    const ports = clone();
    await startIn(ports);
    expect(ports.calls.slice(0, 2).map(([name, at]) => [name, at]).sort()).toEqual([
      ['list', ACME_102.folder],
      ['listLocalBranches', WEB_APP],
    ]);
    expect(ports.calls[2]?.[0]).toBe('addWorktreeOnNewBranch');
  });

  it('undoes nothing when the Start works', async () => {
    const ports = clone();
    expect(await startIn(ports)).toEqual({ kind: 'started', worktree: WORKTREE });
    expect(undoing(ports.calls)).toEqual([]);
  });

  it('undoes nothing when git refuses before it made anything, such as an invalid name, and the notice is the refusal of git', async () => {
    const ports = clone({ creation: { output: INVALID, branch: false, folder: false } });
    const result = await startIn(ports, 'bad..name');
    expect(undoing(ports.calls)).toEqual([]);
    expect(result).toEqual({ kind: 'failed', warning: { text: `Start failed in web-app (102). ${INVALID}`, button: 'Show output', outputLine: `${WORKTREE}: ${INVALID}`, moreOutputLines: [INVALID] } });
  });

  it('deletes the new branch that git made before the checkout of the files failed, and leaves the folder of the Sub-task as it was', async () => {
    const ports = clone({ creation: { output: SMUDGE, branch: true, folder: false } });
    const result = await startIn(ports);
    expect(undoing(ports.calls)).toEqual([['deleteBranch', WEB_APP, 'ACME-102-show-late-fee']]);
    expect([...ports.branches]).toEqual(['main']);
    expect(ports.folder()).toBe('nothing');
    expect(result.kind === 'failed' && result.warning.text).toBe('Start failed in web-app (102). error: external filter false failed 1');
  });

  it('takes away the worktree that git left, and then its branch, which git cannot delete while a worktree is on it', async () => {
    const ports = clone({ creation: { output: SMUDGE, branch: true, folder: true } });
    await startIn(ports);
    expect(undoing(ports.calls)).toEqual([
      ['removeWorktree', WEB_APP, WORKTREE],
      ['deleteBranch', WEB_APP, 'ACME-102-show-late-fee'],
    ]);
    expect([ports.folder(), [...ports.branches]]).toEqual(['nothing', ['main']]);
  });

  it('deletes the branch by the name without the spaces of its ends, the one git made', async () => {
    const ports = clone({ creation: { output: SMUDGE, branch: true, folder: false } });
    await startIn(ports, '  ACME-102-fee ');
    expect(undoing(ports.calls)).toEqual([['deleteBranch', WEB_APP, 'ACME-102-fee']]);
  });

  it('does not touch a branch that was there before the click', async () => {
    const ports = clone({ branches: ['main', 'ACME-102-show-late-fee'], creation: { output: "fatal: a branch named 'ACME-102-show-late-fee' already exists", branch: true, folder: false } });
    await startIn(ports);
    expect(undoing(ports.calls)).toEqual([]);
    expect([...ports.branches]).toEqual(['main', 'ACME-102-show-late-fee']);
  });

  it('does not touch a folder web-app that was there before the click, with files in it', async () => {
    const ports = clone({ before: 'folderWithFile', creation: { output: `fatal: '${WORKTREE}' already exists`, branch: false, folder: true } });
    await startIn(ports);
    expect(undoing(ports.calls)).toEqual([]);
    expect(ports.folder()).toBe('folderWithFile');
  });

  it('makes again the empty folder web-app that was there before the click, when git took it away with the worktree it failed to make', async () => {
    const ports = clone({ before: 'emptyFolder', creation: { output: SMUDGE, branch: true, folder: false, takesEmptyFolder: true } });
    await startIn(ports);
    expect(undoing(ports.calls)).toEqual([
      ['createFolder', WORKTREE, JSON.stringify({ parents: false })],
      ['deleteBranch', WEB_APP, 'ACME-102-show-late-fee'],
    ]);
    expect(ports.folder()).toBe('emptyFolder');
  });

  describe('when it cannot note what is there before the creation', () => {
    it('ends with the error notice of the Start and creates nothing, when the branches of the clone cannot be listed', async () => {
      const ports = clone({ branchesFailFrom: { reading: 1, output: 'fatal: bad object refs/heads/broken' } });
      const result = await startIn(ports);
      expect(ports.calls.map(([name]) => name)).not.toContain('addWorktreeOnNewBranch');
      expect(result).toEqual({
        kind: 'failed',
        warning: { text: 'Start failed in web-app (102). fatal: bad object refs/heads/broken', button: 'Show output', outputLine: `${WORKTREE}: fatal: bad object refs/heads/broken`, moreOutputLines: ['fatal: bad object refs/heads/broken'] },
      });
    });

    it('ends with the error notice of the Start and creates nothing, when the folder of the Sub-task cannot be listed', async () => {
      const ports = clone({ folderFailsFrom: { listing: 1, error: new Error(`EACCES: permission denied, scandir '${ACME_102.folder}'`) } });
      const result = await startIn(ports);
      expect(ports.calls.map(([name]) => name)).not.toContain('addWorktreeOnNewBranch');
      expect(result.kind === 'failed' && result.warning).toMatchObject({
        text: `Start failed in web-app (102). EACCES: permission denied, scandir '${ACME_102.folder}'`,
        outputLine: `${WORKTREE}: EACCES: permission denied, scandir '${ACME_102.folder}'`,
      });
    });

    it('gives the notice of the first reading that failed, and writes the other to the output channel, when neither the folder nor the branches can be read', async () => {
      const ports = clone({ folderFailsFrom: { listing: 1, error: new Error('EIO: i/o error') }, branchesFailFrom: { reading: 1, output: 'hint: x\nfatal: bad object refs/heads/broken' } });
      const result = await startIn(ports);
      expect(ports.calls.map(([name]) => name)).not.toContain('addWorktreeOnNewBranch');
      expect(result).toEqual({
        kind: 'failed',
        warning: { text: 'Start failed in web-app (102). EIO: i/o error', button: 'Show output', outputLine: `${WORKTREE}: EIO: i/o error`, moreOutputLines: ['EIO: i/o error', `${WEB_APP}: fatal: bad object refs/heads/broken`] },
      });
    });
  });

  describe('when the undoing fails', () => {
    it('writes the failure of taking the worktree away to the output channel, under the error, and keeps the notice of the creation', async () => {
      const ports = clone({ creation: { output: SMUDGE, branch: true, folder: true }, removal: { kind: 'failed', output: 'hint: x\nfatal: cannot remove a locked working tree' }, deletion: { kind: 'failed', output: `error: cannot delete branch 'ACME-102-show-late-fee' used by worktree at '${WORKTREE}'` } });
      const result = await startIn(ports);
      expect(result.kind === 'failed' && result.warning).toEqual({
        text: 'Start failed in web-app (102). error: external filter false failed 1',
        button: 'Show output',
        outputLine: `${WORKTREE}: error: external filter false failed 1`,
        moreOutputLines: [
          'error: external filter false failed 1',
          'fatal: src/index.ts: smudge filter bad failed',
          `${WORKTREE}: fatal: cannot remove a locked working tree`,
          `${WEB_APP}: error: cannot delete branch 'ACME-102-show-late-fee' used by worktree at '${WORKTREE}'`,
        ],
      });
    });

    it('writes the failure of deleting the new branch to the output channel, under the error, and keeps the notice of the creation', async () => {
      const ports = clone({ creation: { output: SMUDGE, branch: true, folder: false }, deletion: { kind: 'failed', output: 'hint: x\nerror: unable to delete the ref' } });
      const result = await startIn(ports);
      expect([...ports.branches]).toEqual(['main', 'ACME-102-show-late-fee']);
      expect(result.kind === 'failed' && result.warning).toMatchObject({
        text: 'Start failed in web-app (102). error: external filter false failed 1',
        moreOutputLines: ['error: external filter false failed 1', 'fatal: src/index.ts: smudge filter bad failed', `${WEB_APP}: error: unable to delete the ref`],
      });
    });

    it('writes to the output channel that the branches of the clone could not be listed again, and deletes no branch', async () => {
      const ports = clone({ creation: { output: SMUDGE, branch: true, folder: false }, branchesFailFrom: { reading: 2, output: 'fatal: bad object refs/heads/broken' } });
      const result = await startIn(ports);
      expect(undoing(ports.calls)).toEqual([]);
      expect(result.kind === 'failed' && result.warning.moreOutputLines?.at(-1)).toBe(`${WEB_APP}: fatal: bad object refs/heads/broken`);
    });

    it('writes to the output channel that the folder of the Sub-task could not be listed again, and takes no worktree away', async () => {
      const ports = clone({ creation: { output: SMUDGE, branch: true, folder: true }, folderFailsFrom: { listing: 2, error: new Error('EIO: i/o error') } });
      const result = await startIn(ports);
      expect(undoing(ports.calls)).toEqual([['deleteBranch', WEB_APP, 'ACME-102-show-late-fee']]);
      expect(result.kind === 'failed' && result.warning.moreOutputLines?.at(-1)).toBe(`${ACME_102.folder}: EIO: i/o error`);
    });

    it('writes to the output channel that the empty folder could not be made again', async () => {
      const ports = clone({ before: 'emptyFolder', creation: { output: SMUDGE, branch: false, folder: false, takesEmptyFolder: true }, createFolderFails: new Error('EACCES: permission denied') });
      const result = await startIn(ports);
      expect(result.kind === 'failed' && result.warning.moreOutputLines?.at(-1)).toBe(`${WORKTREE}: EACCES: permission denied`);
    });

    it('cleans the user and the password of an address out of the lines of the undoing', async () => {
      const ports = clone({ creation: { output: SMUDGE, branch: true, folder: false }, deletion: { kind: 'failed', output: "fatal: unable to access 'https://sam:secret@git.example/acme/web-app.git/'" } });
      const result = await startIn(ports);
      expect(JSON.stringify(result)).not.toContain('secret');
    });
  });
});

/** Resolves once the Start waits on the clock, so that the time a test moves counts from the start of the wait. */
async function waitedOnce(clock: ManualClock): Promise<void> {
  while (clock.pending() === 0) await new Promise((resolve) => setImmediate(resolve));
}

describe('startSubtask, on a branch of the remote', () => {
  const LOCKED = "error: cannot lock ref 'refs/remotes/origin/ACME-102-show-late-fee': Unable to create '/workspace/web-app/.git/refs/remotes/origin/ACME-102-show-late-fee.lock': File exists.";
  const startOn = (ports: ReturnType<typeof clone>, branch = 'ACME-102-show-late-fee') => startSubtask(ports, { target: ACME_102, repo: repo('web-app'), branch, existing: true });
  const gitCalls = (calls: string[][]) => calls.filter(([name]) => name !== 'list' && name !== 'listLocalBranches');

  it('notes what is there, gets the branch of the remote ready in the clone, and creates the worktree on it, in the folder web-app of ACME-102', async () => {
    const ports = clone();
    expect(await startOn(ports)).toEqual({ kind: 'started', worktree: WORKTREE });
    expect(ports.calls.slice(0, 2).map(([name]) => name).sort()).toEqual(['list', 'listLocalBranches']);
    expect(gitCalls(ports.calls)).toEqual([
      ['prepareExistingBranch', WEB_APP, 'ACME-102-show-late-fee'],
      ['addWorktreeOnExistingBranch', WEB_APP, WORKTREE, 'ACME-102-show-late-fee'],
    ]);
  });

  it('tries the fetch again once, 5 seconds later by the clock, when it found the lock of another fetch, and then creates the worktree', async () => {
    const ports = clone({ preparations: [{ kind: 'locked', output: LOCKED, addedFetchLine: true }, { kind: 'prepared', addedFetchLine: false }] });
    const started = startOn(ports);
    await waitedOnce(ports.clock);
    await ports.clock.advance(4999);
    expect(gitCalls(ports.calls)).toEqual([['prepareExistingBranch', WEB_APP, 'ACME-102-show-late-fee']]);
    await ports.clock.advance(1);
    expect(await started).toEqual({ kind: 'started', worktree: WORKTREE });
    expect(gitCalls(ports.calls).map(([name]) => name)).toEqual(['prepareExistingBranch', 'prepareExistingBranch', 'addWorktreeOnExistingBranch']);
  });

  it('fails as a creation that fails, with the line of the lock, and creates nothing, when it finds the lock again', async () => {
    const ports = clone({
      preparations: [
        { kind: 'locked', output: LOCKED, addedFetchLine: true },
        { kind: 'locked', output: `${LOCKED}\n\nAnother git process seems to be running in this repository`, addedFetchLine: false },
      ],
    });
    const started = startOn(ports);
    await waitedOnce(ports.clock);
    await ports.clock.advance(5000);
    const result = await started;
    expect(gitCalls(ports.calls)).toEqual([
      ['prepareExistingBranch', WEB_APP, 'ACME-102-show-late-fee'],
      ['prepareExistingBranch', WEB_APP, 'ACME-102-show-late-fee'],
      ['removeFetchLine', WEB_APP, 'ACME-102-show-late-fee'],
    ]);
    expect(result.kind === 'failed' && result.warning).toMatchObject({ text: `Start failed in web-app (102). ${LOCKED}`, button: 'Show output', outputLine: `${WORKTREE}: ${LOCKED}` });
    expect([ports.folder(), [...ports.branches]]).toEqual(['nothing', ['main']]);
  });

  it('fails with the error of git, and creates nothing, when the fetch of the branch fails', async () => {
    const ports = clone({ preparations: [{ kind: 'failed', output: "fatal: couldn't find remote ref ACME-102-show-late-fee", addedFetchLine: true }] });
    const result = await startOn(ports);
    expect(gitCalls(ports.calls).map(([name]) => name)).toEqual(['prepareExistingBranch', 'removeFetchLine']);
    expect(result.kind === 'failed' && result.warning.text).toBe("Start failed in web-app (102). fatal: couldn't find remote ref ACME-102-show-late-fee");
  });

  it('leaves the line of fetch that was there before the click, when the fetch of the branch fails', async () => {
    const ports = clone({ preparations: [{ kind: 'failed', output: "fatal: couldn't find remote ref ACME-102-show-late-fee", addedFetchLine: false }] });
    await startOn(ports);
    expect(gitCalls(ports.calls).map(([name]) => name)).toEqual(['prepareExistingBranch']);
  });

  it('puts the line of a line of fetch it cannot take away under the error, in the output channel, with the notice as it was', async () => {
    const ports = clone({
      preparations: [{ kind: 'failed', output: "fatal: couldn't find remote ref ACME-102-show-late-fee", addedFetchLine: true }],
      fetchLineRemoval: { kind: 'failed', output: 'error: could not lock config file /workspace/web-app/.git/config: File exists' },
    });
    const result = await startOn(ports);
    expect(result.kind === 'failed' && result.warning).toMatchObject({
      text: "Start failed in web-app (102). fatal: couldn't find remote ref ACME-102-show-late-fee",
      moreOutputLines: ["fatal: couldn't find remote ref ACME-102-show-late-fee", `${WEB_APP}: error: could not lock config file /workspace/web-app/.git/config: File exists`],
    });
  });

  it('undoes what the click made when the creation fails after git made the branch: the worktree, and then the branch', async () => {
    const ports = clone({ creation: { output: SMUDGE, branch: true, folder: true } });
    const result = await startOn(ports);
    expect(gitCalls(ports.calls).map(([name, ...rest]) => [name, rest.at(-1)])).toEqual([
      ['prepareExistingBranch', 'ACME-102-show-late-fee'],
      ['addWorktreeOnExistingBranch', 'ACME-102-show-late-fee'],
      ['removeWorktree', WORKTREE],
      ['deleteBranch', 'ACME-102-show-late-fee'],
      ['removeFetchLine', 'ACME-102-show-late-fee'],
    ]);
    expect([ports.folder(), [...ports.branches]]).toEqual(['nothing', ['main']]);
    expect(result.kind === 'failed' && result.warning.text).toBe('Start failed in web-app (102). error: external filter false failed 1');
  });

  it('takes away the line of fetch the first try added, when the creation fails after a fetch tried again', async () => {
    const ports = clone({ preparations: [{ kind: 'locked', output: LOCKED, addedFetchLine: true }, { kind: 'prepared', addedFetchLine: false }], creation: { output: SMUDGE, branch: false, folder: false } });
    const started = startOn(ports);
    await waitedOnce(ports.clock);
    await ports.clock.advance(5000);
    await started;
    expect(gitCalls(ports.calls).map(([name]) => name)).toEqual(['prepareExistingBranch', 'prepareExistingBranch', 'addWorktreeOnExistingBranch', 'removeFetchLine']);
  });

  it('does not touch a branch the clone had, already open in another folder, when git refuses it', async () => {
    const used = "fatal: 'ACME-102-show-late-fee' is already used by worktree at '/workspace/web-app'";
    const ports = clone({ branches: ['main', 'ACME-102-show-late-fee'], preparations: [{ kind: 'prepared', addedFetchLine: false }], creation: { output: used, branch: false, folder: false } });
    const result = await startOn(ports);
    expect(gitCalls(ports.calls).map(([name]) => name)).toEqual(['prepareExistingBranch', 'addWorktreeOnExistingBranch']);
    expect([...ports.branches]).toEqual(['main', 'ACME-102-show-late-fee']);
    expect(result.kind === 'failed' && result.warning.text).toBe(`Start failed in web-app (102). ${used}`);
  });
});
