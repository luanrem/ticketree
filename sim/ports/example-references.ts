// The Reference of the sandbox, as the example git needs them: the six repos of scripts/sandbox.ts, each as git reads it there.
// src/node/git.test.ts checks that the real git reads the same from the sandbox, so this list cannot drift from it.

import type { ReferenceReading } from '../../src/core/ports.ts';

function clone(branch: string, defaultBranch: string, shallow = false): ReferenceReading {
  return { kind: 'repo', branch: { kind: 'branch', name: branch }, defaultBranch, localChanges: false, localCommits: 0, shallow };
}

/** The name of each Reference folder, in the workspace root, and what git says about it. */
export const EXAMPLE_REFERENCES: { name: string; reading: ReferenceReading }[] = [
  { name: 'admin-tools', reading: clone('ACME-104-audit-log', 'master') },
  { name: 'billing-api', reading: clone('main', 'main') },
  { name: 'docs-site', reading: clone('main', 'main', true) },
  { name: 'legacy-reports', reading: clone('main', 'main') },
  { name: 'shared-types', reading: clone('main', 'main') },
  { name: 'web-app', reading: clone('main', 'main') },
];
