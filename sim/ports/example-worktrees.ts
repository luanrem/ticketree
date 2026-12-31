// The worktrees that scripts/sandbox.ts creates, as the example disk and the example git both need them.
// src/node/worktree-status.test.ts checks that the real git reads the same from the sandbox, so this list cannot drift from it.
import type { BranchReading, ConflictPreview, WorktreeStatus } from '../../src/core/ports.ts';

type Read = Extract<WorktreeStatus, { kind: 'read' }>;

/** The hooks of Husky of billing-api and web-app, installed in the worktree as the sandbox installs them: the generated folder, and `core.hooksPath` in the clone. */
const HOOKS_INSTALLED: Pick<Read, 'huskyCommitted' | 'huskyGenerated' | 'hooksPath'> = { huskyCommitted: true, huskyGenerated: true, hooksPath: '.husky/_' };

/**
 * What git says about a worktree on a branch of the sandbox that the remote has, level with `main`, with no hooks of Husky and no lockfile, with the counts that differ. The commits are made up: the real ones change
 * with each build of the sandbox, and src/node/worktree-status.test.ts checks that the real ones are two whole commits, as these are, and that they differ as these do.
 */
export function status(branch: string, commits: Pick<Read, 'commit' | 'defaultCommit'>, counts: Partial<Read>): WorktreeStatus {
  return { kind: 'read', branch: { kind: 'branch', name: branch }, defaultBranch: 'main', ...commits, behindDefault: 0, behindRemote: 0, unpushed: 0, localOnly: false, localChanges: [], shallow: false, merging: false, huskyCommitted: false, huskyGenerated: false, hooksPath: undefined, lockfiles: [], dependenciesCommitted: false, ...counts };
}

export type ExampleWorktree = { path: string; branch: BranchReading; status: WorktreeStatus; file: string; gitFolders: { gitDir: string; commonDir: string }; committed: Record<string, string>; preview: ConflictPreview; ignored?: string[]; bytes?: number };

/**
 * Where each worktree is, relative to the workspace root, the branch it is on, what git says about it, one of its files, relative to the worktree,
 * its folders of git, relative to the workspace root (the clone is the Reference next to the Stories folder), and the files of its last commit that the
 * status changes, by path relative to the repo: the new file is not there, as in the real last commit. `preview` is what merging `main` would do once the worktree has nothing
 * to commit, as src/node/conflict-preview.test.ts checks with the real git: ACME-101 is in conflict with nothing after its two files are committed, and ACME-201 is in conflict in two files.
 * `ignored` are the files the worktree has and git ignores, by path relative to the worktree, as `git ls-files --others --ignored` lists them, and src/node/git-remove-worktree.test.ts checks them
 * against the real git: the sandbox installs the hooks of Husky in ACME-101 and ACME-201, which leaves `.husky/_/.gitignore`; none when it is not given. `bytes` is what the worktree takes on the
 * disk, made up as the disk of the sandbox has no dependencies installed; the disk of the example measures the folder as that when it is given, and as its files otherwise.
 */
export const EXAMPLE_WORKTREES: ExampleWorktree[] = [
  {
    path: 'z-tickets/ACME-100/ACME-101/billing-api',
    branch: { kind: 'branch', name: 'ACME-101-late-fee' },
    status: status('ACME-101-late-fee', { commit: '1a0e5b7c3d9f4a8e6b2c0d1f7a3e9b5c8d4f2a60', defaultCommit: '9c1d3e5f7a2b4c6d8e0f1a3b5c7d9e1f2a4b6c80' }, {
      ...HOOKS_INSTALLED,
      lockfiles: ['yarn.lock'],
      dependenciesCommitted: false,
      behindDefault: 3,
      localChanges: [
        { path: 'src/late-fee.test.ts', oldPath: undefined, code: 'A ' },
        { path: 'src/late-fee.ts', oldPath: undefined, code: 'M ' },
      ],
    }),
    file: 'src/late-fee.ts',
    gitFolders: { gitDir: 'billing-api/.git/worktrees/billing-api', commonDir: 'billing-api/.git' },
    committed: { 'src/late-fee.ts': 'export function lateFee(): number {\n  return 0;\n}\n' },
    preview: { kind: 'clean' },
    ignored: ['.husky/_/.gitignore'],
    // 420 MB, which the confirmation of the removal shows as `Frees 420 MB.`
    bytes: 440401920,
  },
  {
    path: 'z-tickets/ACME-200/ACME-201/web-app',
    branch: { kind: 'branch', name: 'ACME-201-invoice-filters' },
    status: status('ACME-201-invoice-filters', { commit: '2b1f6c8d4e0a5b9f7c3d1e8a6b4f0c2d9e5a7b31', defaultCommit: '8d2e4f6a1b3c5d7e9f0a2b4c6d8e1f3a5b7c9d91' }, { ...HOOKS_INSTALLED, lockfiles: ['package-lock.json'], behindDefault: 5, unpushed: 2 }),
    file: 'src/invoices/filters.tsx',
    gitFolders: { gitDir: 'web-app/.git/worktrees/web-app', commonDir: 'web-app/.git' },
    committed: {},
    preview: { kind: 'conflict', files: ['src/invoices/filters.tsx', 'src/invoices/list.tsx'] },
    ignored: ['.husky/_/.gitignore'],
  },
  {
    path: 'z-tickets/ACME-200/ACME-202/shared-types',
    branch: { kind: 'branch', name: 'ACME-202-filter-types' },
    status: status('ACME-202-filter-types', { commit: '3c2a7d9e5f1b6c0a8d4e2f9b7c5a1d3e0f6b8c42', defaultCommit: '7e3f5a1b2c4d6e8f0a9b1c3d5e7f2a4b6c8d0e02' }, { lockfiles: ['pnpm-lock.yaml'], behindRemote: 4 }),
    file: 'src/filters.ts',
    gitFolders: { gitDir: 'shared-types/.git/worktrees/shared-types', commonDir: 'shared-types/.git' },
    committed: {},
    preview: { kind: 'clean' },
  },
];

/**
 * An extra worktree of web-app in ACME-101, next to the one of billing-api, on a new branch from `main`, level with it and with nothing to commit. It is not in the sandbox:
 * the tests and the scenarios of the extra repo mount it, with `invoice.tsx` as its file.
 */
export const EXTRA_WORKTREE_101: ExampleWorktree = {
  path: 'z-tickets/ACME-100/ACME-101/web-app',
  branch: { kind: 'branch', name: 'ACME-101-invoice-late-fee' },
  status: status('ACME-101-invoice-late-fee', { commit: '8d2e4f6a1b3c5d7e9f0a2b4c6d8e1f3a5b7c9d91', defaultCommit: '8d2e4f6a1b3c5d7e9f0a2b4c6d8e1f3a5b7c9d91' }, {}),
  file: 'src/invoice.tsx',
  gitFolders: { gitDir: 'web-app/.git/worktrees/web-app1', commonDir: 'web-app/.git' },
  committed: {},
  preview: { kind: 'clean' },
};

/** What git says about a worktree once its local changes are committed: nothing local, one more commit that no remote branch has, and the new commit that holds it. */
export function afterCommit(status: Read): Read {
  // The new commit is made up from the old one by changing its first digit, which is what makes it another commit and nothing else.
  const first = status.commit.startsWith('f') ? '0' : 'f';
  return { ...status, commit: first + status.commit.slice(1), localChanges: [], unpushed: status.unpushed + 1 };
}

/**
 * What git says about a worktree once a merge of `main` stops in conflict in it, as src/node/worktree-status.test.ts checks with the real git for ACME-201: the merge in progress, the file
 * that `main` brought staged, and the two files of the preview not merged. The branch stays where it was, so the counts do not change.
 */
export function mergingInConflict(status: Read): Read {
  return {
    ...status,
    merging: true,
    localChanges: [
      { path: 'docs/CHANGELOG.md', oldPath: undefined, code: 'A ' },
      { path: 'src/invoices/filters.tsx', oldPath: undefined, code: 'UU' },
      { path: 'src/invoices/list.tsx', oldPath: undefined, code: 'UU' },
    ],
  };
}
