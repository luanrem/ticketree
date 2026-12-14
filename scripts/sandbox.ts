// Builds the example workspace described in fixtures/README.md: repos with local remotes,
// the Stories folder and the worktrees. Run with `pnpm sandbox` (writes to .sandbox/).
// Tests call buildSandbox() on a temporary folder.
//
// The result is deterministic: fixed authors and dates, and no use of the machine's git config.

import { execFile } from 'node:child_process';
import { cp, mkdir, rm, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { withoutPaperclipLauncher } from './direct-git.ts';

const run = promisify(execFile);
const projectRoot = join(dirname(fileURLToPath(import.meta.url)), '..');

export interface Sandbox {
  /** The folder that holds everything. */
  root: string;
  /** The workspace root: the folder a user would open in VS Code. */
  workspace: string;
  /** The Stories folder, inside the workspace. */
  storiesRoot: string;
  /** The bare repos that play the part of the remote server. */
  remotes: string;
  /** The Reference clone of a repo. */
  reference(repo: string): string;
  /** The worktree of a Sub-task. */
  worktree(story: string, subtask: string, repo: string): string;
  /** Runs git in a folder, with the sandbox's environment, and returns the trimmed output. */
  git(cwd: string, ...args: string[]): Promise<string>;
}

type Files = Record<string, string>;

/** The repos of the sandbox, in alphabetical order. All of them are Reference. */
export const REFERENCE_REPOS = ['admin-tools', 'billing-api', 'docs-site', 'legacy-reports', 'shared-types', 'web-app'];

function createGit(): Sandbox['git'] {
  let tick = 0;
  return async (cwd, ...args) => {
    // Every call gets its own second, so commits made in sequence have a stable order.
    const date = new Date(Date.UTC(2026, 10, 1, 10, 0, tick++)).toISOString();
    const { stdout } = await run('git', args, {
      cwd,
      env: {
        ...process.env,
        GIT_CONFIG_GLOBAL: '/dev/null',
        GIT_CONFIG_NOSYSTEM: '1',
        GIT_TERMINAL_PROMPT: '0',
        GIT_AUTHOR_NAME: 'Sandbox',
        GIT_AUTHOR_EMAIL: 'sandbox@example.test',
        GIT_COMMITTER_NAME: 'Sandbox',
        GIT_COMMITTER_EMAIL: 'sandbox@example.test',
        GIT_AUTHOR_DATE: date,
        GIT_COMMITTER_DATE: date,
      },
    });
    return stdout.trim();
  };
}

async function write(folder: string, files: Files): Promise<void> {
  for (const [path, content] of Object.entries(files)) {
    await mkdir(dirname(join(folder, path)), { recursive: true });
    await writeFile(join(folder, path), content);
  }
}

const manifest = (name: string, version: string): string => `${JSON.stringify({ name, version, private: true }, null, 2)}\n`;

/** Builds the example workspace in `target`, replacing whatever is there. */
export async function buildSandbox(target: string): Promise<Sandbox> {
  const root = resolve(target);
  const workspace = join(root, 'workspace');
  const remotes = join(root, 'remotes');
  const upstream = join(root, 'upstream');
  const storiesRoot = join(workspace, 'z-tickets');
  const git = createGit();

  await rm(root, { recursive: true, force: true });
  await mkdir(workspace, { recursive: true });
  await mkdir(remotes, { recursive: true });
  await mkdir(upstream, { recursive: true });
  await cp(join(projectRoot, 'fixtures/workspace/z-tickets'), storiesRoot, { recursive: true });

  const commit = async (folder: string, message: string, files: Files): Promise<void> => {
    await write(folder, files);
    await git(folder, 'add', '-A');
    await git(folder, 'commit', '--quiet', '-m', message);
  };

  /** A repo on the "server" with one commit, plus the clone other people push from. */
  const createRepo = async (name: string, defaultBranch: string, files: Files): Promise<string> => {
    const other = join(upstream, name);
    await mkdir(other, { recursive: true });
    await git(other, 'init', '--quiet', '-b', defaultBranch);
    await commit(other, 'Initial commit', { 'README.md': `# ${name}\n`, ...files });
    await git(root, 'clone', '--quiet', '--bare', other, join(remotes, `${name}.git`));
    await git(other, 'remote', 'add', 'origin', join(remotes, `${name}.git`));
    await git(other, 'fetch', '--quiet', 'origin');
    await git(other, 'branch', '--quiet', `--set-upstream-to=origin/${defaultBranch}`);
    return other;
  };

  const clone = (name: string, ...options: string[]): Promise<string> =>
    git(workspace, 'clone', '--quiet', ...options, join(remotes, `${name}.git`), name);

  const reference = (repo: string): string => join(workspace, repo);
  const worktree = (story: string, subtask: string, repo: string): string => join(storiesRoot, story, subtask, repo);

  /**
   * Installs the hooks of Husky in a worktree as Husky 9 does, but with no hook in them: `core.hooksPath` in the clone, and the generated folder `.husky/_` with only a
   * `.gitignore` that ignores it whole. So the worktree has no `hooks missing`, its `●` does not change, and the commits of the tests run no hook.
   */
  const installHooks = async (clone: string, tree: string): Promise<void> => {
    await git(clone, 'config', 'core.hooksPath', '.husky/_');
    await write(tree, { '.husky/_/.gitignore': '*\n' });
  };

  // billing-api: ACME-101 is 3 commits behind main, without conflict, with 2 staged files.
  {
    const other = await createRepo('billing-api', 'main', {
      'package.json': manifest('billing-api', '2.3.0'),
      'yarn.lock': '',
      '.husky/pre-commit': 'yarn lint\n',
      'src/invoice.ts': 'export interface Invoice {\n  id: string;\n  total: number;\n  dueDate: string;\n}\n',
      'src/late-fee.ts': 'export function lateFee(): number {\n  return 0;\n}\n',
    });
    await clone('billing-api');
    await git(other, 'switch', '--quiet', '-c', 'ACME-101-late-fee');
    await commit(other, 'ACME-101: add the daily rate', { 'src/fees/rate.ts': 'export const DAILY_RATE = 0.001;\n' });
    await git(other, 'push', '--quiet', '-u', 'origin', 'ACME-101-late-fee');
    await git(other, 'switch', '--quiet', 'main');
    for (const step of [1, 2, 3]) {
      await commit(other, `Update the changelog (${step})`, { 'docs/CHANGELOG.md': `${'- change\n'.repeat(step)}` });
    }
    await git(other, 'push', '--quiet', 'origin', 'main');

    const ref = reference('billing-api');
    await git(ref, 'fetch', '--quiet', '--prune', 'origin');
    await git(ref, 'merge', '--quiet', '--ff-only', 'origin/main');
    const tree = worktree('ACME-100', 'ACME-101', 'billing-api');
    await git(ref, 'worktree', 'add', '--quiet', tree, 'ACME-101-late-fee');
    await installHooks(ref, tree);
    await write(tree, {
      'src/late-fee.ts': "import { DAILY_RATE } from './fees/rate';\n\nexport function lateFee(total: number, daysOverdue: number): number {\n  return total * DAILY_RATE * daysOverdue;\n}\n",
      'src/late-fee.test.ts': "import { lateFee } from './late-fee';\n\nconsole.assert(lateFee(1000, 0) === 0);\n",
    });
    await git(tree, 'add', '-A');
  }

  // web-app: ACME-201 is 5 commits behind main, with a conflict in 2 files, and has 2 unpushed commits.
  {
    const other = await createRepo('web-app', 'main', {
      'package.json': manifest('web-app', '0.9.1'),
      'package-lock.json': '{}\n',
      '.husky/pre-commit': 'npm run lint\n',
      'src/invoices/filters.tsx': "export const filters = ['all'];\n",
      'src/invoices/list.tsx': "export const emptyMessage = 'No invoices.';\n",
      'src/invoices/page.tsx': "export const title = 'Invoices';\n",
    });
    await clone('web-app');
    await git(other, 'switch', '--quiet', '-c', 'ACME-201-invoice-filters');
    await commit(other, 'ACME-201: add status filter to the invoice list', {
      'src/invoices/filters.tsx': "export const filters = ['all', 'paid', 'overdue'];\n",
      'src/invoices/list.tsx': "export const emptyMessage = 'No invoices match this filter.';\n",
    });
    await git(other, 'push', '--quiet', '-u', 'origin', 'ACME-201-invoice-filters');
    await git(other, 'switch', '--quiet', 'main');
    await commit(other, 'Add the draft status', { 'src/invoices/filters.tsx': "export const filters = ['all', 'draft'];\n" });
    await commit(other, 'Reword the empty list', { 'src/invoices/list.tsx': "export const emptyMessage = 'Nothing to show.';\n" });
    for (const step of [1, 2, 3]) {
      await commit(other, `Update the changelog (${step})`, { 'docs/CHANGELOG.md': `${'- change\n'.repeat(step)}` });
    }
    await git(other, 'push', '--quiet', 'origin', 'main');

    const ref = reference('web-app');
    await git(ref, 'fetch', '--quiet', '--prune', 'origin');
    await git(ref, 'merge', '--quiet', '--ff-only', 'origin/main');
    const tree = worktree('ACME-200', 'ACME-201', 'web-app');
    await git(ref, 'worktree', 'add', '--quiet', tree, 'ACME-201-invoice-filters');
    await installHooks(ref, tree);
    await commit(tree, 'ACME-201: keep the filter in the URL', { 'src/invoices/url.ts': "export const param = 'status';\n" });
    await commit(tree, 'ACME-201: name the page', { 'src/invoices/page.tsx': "export const title = 'Invoices by status';\n" });
  }

  // shared-types: ACME-202 is 4 commits behind its own remote branch and level with main.
  {
    const other = await createRepo('shared-types', 'main', {
      'package.json': manifest('shared-types', '1.4.0-alpha.2'),
      'pnpm-lock.yaml': '',
      'src/filters.ts': "export type InvoiceFilter = 'all';\n",
    });
    await clone('shared-types');
    await git(other, 'switch', '--quiet', '-c', 'ACME-202-filter-types');
    await commit(other, 'ACME-202: add the paid filter', { 'src/filters.ts': "export type InvoiceFilter = 'all' | 'paid';\n" });
    await git(other, 'push', '--quiet', '-u', 'origin', 'ACME-202-filter-types');

    const ref = reference('shared-types');
    await git(ref, 'fetch', '--quiet', '--prune', 'origin');
    await git(ref, 'worktree', 'add', '--quiet', worktree('ACME-200', 'ACME-202', 'shared-types'), 'ACME-202-filter-types');

    for (const step of [1, 2, 3, 4]) {
      await commit(other, `ACME-202: document the filters (${step})`, { 'docs/filters.md': `${'- filter\n'.repeat(step)}` });
    }
    await git(other, 'push', '--quiet', 'origin', 'ACME-202-filter-types');
    await git(ref, 'fetch', '--quiet', '--prune', 'origin');
  }

  // docs-site: a shallow clone. A local path ignores --depth, so the clone goes through file://.
  {
    const other = await createRepo('docs-site', 'main', { 'index.md': '# Docs\n' });
    await commit(other, 'Add the billing page', { 'billing.md': '# Billing\n' });
    await commit(other, 'Add the invoices page', { 'invoices.md': '# Invoices\n' });
    await git(other, 'push', '--quiet', 'origin', 'main');
    await git(workspace, 'clone', '--quiet', '--depth=1', `file://${join(remotes, 'docs-site.git')}`, 'docs-site');
  }

  // admin-tools: default branch is master, and the Reference was left on a Sub-task branch.
  {
    await createRepo('admin-tools', 'master', { 'src/audit.ts': 'export const audit = false;\n' });
    await clone('admin-tools');
    const ref = reference('admin-tools');
    await git(ref, 'switch', '--quiet', '-c', 'ACME-104-audit-log');
    await commit(ref, 'ACME-104: turn the audit log on', { 'src/audit.ts': 'export const audit = true;\n' });
  }

  // legacy-reports: the remote is gone, which is how "no access" looks to git.
  {
    await createRepo('legacy-reports', 'main', { 'report.sql': 'select 1;\n' });
    await clone('legacy-reports');
    await git(reference('legacy-reports'), 'remote', 'set-url', 'origin', join(remotes, 'missing.git'));
  }

  // The workspace settings a user would have: which repos are Reference.
  await write(workspace, {
    '.vscode/settings.json': `${JSON.stringify({ 'ticketree.referenceRepos': REFERENCE_REPOS }, null, 2)}\n`,
  });

  await rm(upstream, { recursive: true, force: true });
  return { root, workspace, storiesRoot, remotes, reference, worktree, git };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const target = process.argv[2];
  if (!target) {
    console.error('Usage: node scripts/sandbox.ts <folder>');
    process.exit(1);
  }
  process.env.PATH = withoutPaperclipLauncher(process.env.PATH);
  const sandbox = await buildSandbox(target);
  console.log(`Sandbox ready. Open this folder as the workspace: ${sandbox.workspace}`);
}
