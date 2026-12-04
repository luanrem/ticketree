// The worktrees that scripts/sandbox.ts creates, as the example disk and the example git both need them.
// src/node/worktree-status.test.ts checks that the real git reads the same from the sandbox, so this list cannot drift from it.
import type { BranchReading, ConflictPreview, WorktreeStatus } from '../../src/core/ports.ts';

/** What git says about a worktree on a branch of the sandbox that the remote has, level with `main`, with the counts that differ. */
function status(branch: string, counts: Partial<Extract<WorktreeStatus, { kind: 'read' }>>): WorktreeStatus {
  return { kind: 'read', branch: { kind: 'branch', name: branch }, defaultBranch: 'main', behindDefault: 0, behindRemote: 0, unpushed: 0, localOnly: false, localChanges: [], shallow: false, ...counts };
}

/**
 * Where each worktree is, relative to the workspace root, the branch it is on, what git says about it, one of its files, relative to the worktree,
 * its folders of git, relative to the workspace root (the clone is the Reference next to the Stories folder), and the files of its last commit that the
 * status changes, by path relative to the repo: the new file is not there, as in the real last commit. `preview` is what merging `main` would do once the worktree has nothing
 * to commit, as src/node/worktree-status.test.ts checks with the real git: ACME-101 is in conflict with nothing after its two files are committed, and ACME-201 is in conflict in two files.
 */
export const EXAMPLE_WORKTREES: { path: string; branch: BranchReading; status: WorktreeStatus; file: string; gitFolders: { gitDir: string; commonDir: string }; committed: Record<string, string>; preview: ConflictPreview }[] = [
  {
    path: 'z-tickets/ACME-100/ACME-101/billing-api',
    branch: { kind: 'branch', name: 'ACME-101-late-fee' },
    status: status('ACME-101-late-fee', {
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
  },
  {
    path: 'z-tickets/ACME-200/ACME-201/web-app',
    branch: { kind: 'branch', name: 'ACME-201-invoice-filters' },
    status: status('ACME-201-invoice-filters', { behindDefault: 5, unpushed: 2 }),
    file: 'src/invoices/filters.tsx',
    gitFolders: { gitDir: 'web-app/.git/worktrees/web-app', commonDir: 'web-app/.git' },
    committed: {},
    preview: { kind: 'conflict', files: ['src/invoices/filters.tsx', 'src/invoices/list.tsx'] },
  },
  {
    path: 'z-tickets/ACME-200/ACME-202/shared-types',
    branch: { kind: 'branch', name: 'ACME-202-filter-types' },
    status: status('ACME-202-filter-types', { behindRemote: 4 }),
    file: 'src/filters.ts',
    gitFolders: { gitDir: 'shared-types/.git/worktrees/shared-types', commonDir: 'shared-types/.git' },
    committed: {},
    preview: { kind: 'clean' },
  },
];
