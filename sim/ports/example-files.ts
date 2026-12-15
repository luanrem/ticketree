// The files of the sandbox that the example disk holds with their content, by path relative to the workspace root: the README of each Reference, which puts its folder in the
// workspace root, the Reference of `billing-api` and the worktree of ACME-101.
// src/node/example-files.test.ts checks that the sandbox has the same bytes, so this list cannot drift from it.

/** `src/late-fee.ts` as the `main` of `billing-api` has it, which the Reference checks out. */
const LATE_FEE_IN_REFERENCE = 'export function lateFee(): number {\n  return 0;\n}\n';

/** `src/late-fee.ts` as the worktree of ACME-101 has it: it differs from the Reference. */
const LATE_FEE_IN_ACME_101 = "import { DAILY_RATE } from './fees/rate';\n\nexport function lateFee(total: number, daysOverdue: number): number {\n  return total * DAILY_RATE * daysOverdue;\n}\n";

/** A file only the worktree of ACME-101 has: the Reference does not. */
const LATE_FEE_TEST_IN_ACME_101 = "import { lateFee } from './late-fee';\n\nconsole.assert(lateFee(1000, 0) === 0);\n";

export const EXAMPLE_FILES: Record<string, string> = {
  'admin-tools/README.md': '# admin-tools\n',
  'billing-api/README.md': '# billing-api\n',
  'docs-site/README.md': '# docs-site\n',
  'legacy-reports/README.md': '# legacy-reports\n',
  'shared-types/README.md': '# shared-types\n',
  'web-app/README.md': '# web-app\n',
  'billing-api/src/late-fee.ts': LATE_FEE_IN_REFERENCE,
  'z-tickets/ACME-100/ACME-101/billing-api/src/late-fee.ts': LATE_FEE_IN_ACME_101,
  'z-tickets/ACME-100/ACME-101/billing-api/src/late-fee.test.ts': LATE_FEE_TEST_IN_ACME_101,
};
