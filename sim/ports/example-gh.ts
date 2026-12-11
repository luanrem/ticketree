// The pull requests of the example branches as a GhPort: what gh answers for the branch of each example worktree, from the recorded outputs of fixtures/gh.

import { readPrList } from '../../src/core/gh-pr-list.ts';
import type { GhPort, PrListReading } from '../../src/core/ports.ts';
import acme101 from '../../fixtures/gh/pr-list-acme-101.json' with { type: 'json' };
import acme201 from '../../fixtures/gh/pr-list-acme-201.json' with { type: 'json' };
import acme202 from '../../fixtures/gh/pr-list-acme-202.json' with { type: 'json' };

/** The recorded answer of gh for each example branch. */
const RECORDED: Record<string, unknown> = {
  'ACME-101-late-fee': acme101,
  'ACME-201-invoice-filters': acme201,
  'ACME-202-filter-types': acme202,
};

/**
 * A gh that answers by the branch, whatever the folder it is asked in, so that it serves the example workspace and the sandbox alike: the recorded list of the branch, read
 * as the adapter reads it, and an empty list, no pull request, for a branch with no recorded answer. `failing` gives, by the name of the repo, which is the last folder of
 * the worktree, the error gh writes for every worktree of that repo, as when the token does not reach it.
 */
export function createExampleGh(failing: Record<string, string> = {}): GhPort {
  return {
    listBranchPrs(worktree, branch): Promise<PrListReading> {
      const detail = failing[worktree.replace(/\/+$/, '').split('/').pop() ?? ''];
      if (detail !== undefined) return Promise.resolve({ kind: 'failed', detail });
      return Promise.resolve(readPrList(JSON.stringify(RECORDED[branch] ?? [])));
    },
  };
}
