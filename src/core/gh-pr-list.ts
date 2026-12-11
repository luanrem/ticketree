import type { CheckResult, PrListReading, PullRequest } from './ports.ts';

/** What a failure says when gh answered and the answer is not a list of pull requests the extension understands (DESIGN.md C11). */
export const UNEXPECTED_GH_ANSWER = 'unexpected answer from gh';

const STATES: readonly string[] = ['OPEN', 'MERGED', 'CLOSED'] satisfies PullRequest['state'][];

/** The conclusions of a finished check run that do not stop a pull request from being green; any other, known or not, is a failure. */
const PASSING_CONCLUSIONS = ['SUCCESS', 'SKIPPED', 'NEUTRAL'];

/** The states of a commit status that is not finished yet; `SUCCESS` passes and any other, known or not, is a failure. */
const RUNNING_STATUS_STATES = ['PENDING', 'EXPECTED'];

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * The result of one item of `statusCheckRollup`, which holds two kinds of check: a check run (`CheckRun`) and a commit status (`StatusContext`). A value GitHub may add later
 * fails, and never passes: it must not paint the CI green.
 */
function checkResultOf(check: unknown): CheckResult {
  if (!isObject(check)) return 'failing';
  if (check.__typename === 'CheckRun') {
    if (check.status !== 'COMPLETED') return 'running';
    return PASSING_CONCLUSIONS.includes(check.conclusion as string) ? 'passing' : 'failing';
  }
  if (check.__typename === 'StatusContext') {
    if (check.state === 'SUCCESS') return 'passing';
    return RUNNING_STATUS_STATES.includes(check.state as string) ? 'running' : 'failing';
  }
  return 'failing';
}

/** One pull request of the answer, or undefined when it lacks what makes it one: a number, an address and a known state. The other fields are read with tolerance. */
function pullRequestOf(item: unknown): PullRequest | undefined {
  if (!isObject(item)) return undefined;
  const { number, url, state } = item;
  if (typeof number !== 'number' || typeof url !== 'string' || typeof state !== 'string' || !STATES.includes(state)) return undefined;
  return {
    number,
    title: typeof item.title === 'string' ? item.title : '',
    state: state as PullRequest['state'],
    isDraft: item.isDraft === true,
    url,
    isCrossRepository: item.isCrossRepository === true,
    checks: Array.isArray(item.statusCheckRollup) ? item.statusCheckRollup.map(checkResultOf) : [],
  };
}

/**
 * The pull requests in what `gh pr list --json number,title,state,isDraft,url,isCrossRepository,statusCheckRollup` wrote, or the failure `unexpected answer from gh` when it is
 * not a list of them: a text that is not JSON, JSON that is not a list, or a pull request without number, address or a known state. One strange pull request makes the whole
 * answer strange, since the one that counts could be that one.
 */
export function readPrList(text: string): PrListReading {
  let answer: unknown;
  try {
    answer = JSON.parse(text);
  } catch {
    return { kind: 'failed', detail: UNEXPECTED_GH_ANSWER };
  }
  if (!Array.isArray(answer)) return { kind: 'failed', detail: UNEXPECTED_GH_ANSWER };
  const prs = answer.map(pullRequestOf);
  if (prs.some((pr) => pr === undefined)) return { kind: 'failed', detail: UNEXPECTED_GH_ANSWER };
  return { kind: 'list', prs: prs as PullRequest[] };
}
