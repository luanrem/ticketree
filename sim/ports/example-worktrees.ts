// The worktrees that scripts/sandbox.ts creates, as the example disk and the example git both need them.

import type { BranchReading } from '../../src/core/ports.ts';

/** Where each worktree is, relative to the workspace root, the branch it is on and one of its files, relative to the worktree. */
export const EXAMPLE_WORKTREES: { path: string; branch: BranchReading; file: string }[] = [
  { path: 'z-tickets/ACME-100/ACME-101/billing-api', branch: { kind: 'branch', name: 'ACME-101-late-fee' }, file: 'src/late-fee.ts' },
  { path: 'z-tickets/ACME-200/ACME-201/web-app', branch: { kind: 'branch', name: 'ACME-201-invoice-filters' }, file: 'src/invoices/filters.tsx' },
  { path: 'z-tickets/ACME-200/ACME-202/shared-types', branch: { kind: 'branch', name: 'ACME-202-filter-types' }, file: 'src/filters.ts' },
];
