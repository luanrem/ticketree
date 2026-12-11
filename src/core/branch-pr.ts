import type { CheckResult, PullRequest } from './ports.ts';

/** The state of a pull request as the row says it: a draft is told apart from an open one. */
export type PrState = 'open' | 'draft' | 'merged' | 'closed';

/** The summary of the checks of a pull request (`CI passing`, `CI failing`, `CI running`). */
export type ChecksResult = CheckResult;

/** The pull request that counts for a branch, with what the row shows of it. */
export interface BranchPr {
  number: number;
  title: string;
  url: string;
  state: PrState;
  /** Undefined when the pull request has no checks: the row then says only the state. */
  checks: ChecksResult | undefined;
}

function stateOf(pr: PullRequest): PrState {
  if (pr.state === 'MERGED') return 'merged';
  if (pr.state === 'CLOSED') return 'closed';
  return pr.isDraft ? 'draft' : 'open';
}

/** Failing if one check fails, else running if one runs, else passing; nothing with no checks. A cancelled check is already a failing one (`readPrList`). */
function checksResultOf(checks: CheckResult[]): ChecksResult | undefined {
  if (checks.length === 0) return undefined;
  if (checks.includes('failing')) return 'failing';
  if (checks.includes('running')) return 'running';
  return 'passing';
}

/**
 * The pull request of a branch, out of all of those gh lists for its name, or undefined for none. A pull request from another repo is left out: `gh pr list --head` matches
 * the name of the branch only, and a fork of someone else may have a branch with the same name. Of the rest, the open one counts, a draft being open too; with no open one,
 * the one with the highest number, which GitHub gives in the order of creation, so it is the one created last. Two open ones, for different bases, are told apart the same way.
 */
export function branchPrOf(prs: readonly PullRequest[]): BranchPr | undefined {
  const own = prs.filter((pr) => !pr.isCrossRepository);
  const open = own.filter((pr) => pr.state === 'OPEN');
  const chosen = (open.length > 0 ? open : own).reduce<PullRequest | undefined>((latest, pr) => (latest === undefined || pr.number > latest.number ? pr : latest), undefined);
  if (chosen === undefined) return undefined;
  return { number: chosen.number, title: chosen.title, url: chosen.url, state: stateOf(chosen), checks: checksResultOf(chosen.checks) };
}
