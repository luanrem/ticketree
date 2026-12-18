// The pull requests of the example branches as a GhPort: what gh answers for the branch of each example worktree, from the recorded outputs of fixtures/gh.

import { readPrList } from '../../src/core/gh-pr-list.ts';
import { readPrView } from '../../src/core/gh-pr-view.ts';
import { readRepoUrl } from '../../src/core/gh-repo-url.ts';
import type { GhPort, PrListReading, PrViewReading, RepoUrlReading } from '../../src/core/ports.ts';
import acme101 from '../../fixtures/gh/pr-list-acme-101.json' with { type: 'json' };
import acme201 from '../../fixtures/gh/pr-list-acme-201.json' with { type: 'json' };
import acme202 from '../../fixtures/gh/pr-list-acme-202.json' with { type: 'json' };
import pr58 from '../../fixtures/gh/pr-view-58.json' with { type: 'json' };
import repoSharedTypes from '../../fixtures/gh/repo-view-shared-types.json' with { type: 'json' };

/** The recorded answer of gh for each example branch. */
const RECORDED: Record<string, unknown> = {
  'ACME-101-late-fee': acme101,
  'ACME-201-invoice-filters': acme201,
  'ACME-202-filter-types': acme202,
};

/** The recorded answer of gh for the address of each example pull request. */
const RECORDED_VIEWS: Record<string, unknown> = {
  'https://github.example/acme/web-app/pull/58': pr58,
};

/** The recorded answer of gh for the address of each example repo, by the name of the repo. */
const RECORDED_REPOS: Record<string, unknown> = {
  'shared-types': repoSharedTypes,
};

/** The name of the repo of a worktree, which is the last folder of its path. */
const repoOf = (worktree: string): string => worktree.replace(/\/+$/, '').split('/').pop() ?? '';

/**
 * A gh that answers by the branch, whatever the folder it is asked in, so that it serves the example workspace and the sandbox alike: the recorded list of the branch, read
 * as the adapter reads it, and an empty list, no pull request, for a branch with no recorded answer. `failing` gives, by the name of the repo, which is the last folder of
 * the worktree, the error gh writes for every worktree of that repo, as when the token does not reach it. By the address, whatever the folder, it answers the recorded pull
 * request, read as the adapter reads it, and fails with `HTTP 404: Not Found` for an address with no recorded answer, as for a pull request that does not exist. For the address of
 * the repo of a worktree it answers, by the name of the repo, the recorded answer, read as the adapter reads it, and fails with `HTTP 404: Not Found` for a repo with none.
 */
export function createExampleGh(failing: Record<string, string> = {}): GhPort {
  return {
    listBranchPrs(worktree, branch): Promise<PrListReading> {
      const detail = failing[repoOf(worktree)];
      if (detail !== undefined) return Promise.resolve({ kind: 'failed', detail });
      return Promise.resolve(readPrList(JSON.stringify(RECORDED[branch] ?? [])));
    },
    readPr(_folder, url): Promise<PrViewReading> {
      const recorded = RECORDED_VIEWS[url];
      return Promise.resolve(recorded === undefined ? { kind: 'failed', detail: 'HTTP 404: Not Found' } : readPrView(JSON.stringify(recorded)));
    },
    repoUrl(worktree): Promise<RepoUrlReading> {
      const repo = repoOf(worktree);
      const detail = failing[repo];
      if (detail !== undefined) return Promise.resolve({ kind: 'failed', detail });
      const recorded = RECORDED_REPOS[repo];
      return Promise.resolve(recorded === undefined ? { kind: 'failed', detail: 'HTTP 404: Not Found' } : readRepoUrl(JSON.stringify(recorded)));
    },
  };
}
