// The worktrees that scripts/sandbox.ts creates, as the example disk and the example git both need them.

import type { BranchReading } from '../../src/core/ports.ts';

/** Where each worktree is, relative to the workspace root, and the branch it is on. */
export const EXAMPLE_WORKTREES: { path: string; branch: BranchReading }[] = [
  { path: 'z-tickets/ACME-100/ACME-101/billing-api', branch: { kind: 'branch', name: 'ACME-101-late-fee' } },
  { path: 'z-tickets/ACME-200/ACME-201/web-app', branch: { kind: 'branch', name: 'ACME-201-invoice-filters' } },
  { path: 'z-tickets/ACME-200/ACME-202/shared-types', branch: { kind: 'branch', name: 'ACME-202-filter-types' } },
];
