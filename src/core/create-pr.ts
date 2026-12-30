import type { AwaitingPr } from './awaiting-pr.ts';
import { firstLineOfFailure } from './first-line.ts';
import { pathFailureLine } from './output-lines.ts';
import type { GhPort } from './ports.ts';
import { SHOW_OUTPUT, type Notice, type Warning } from './warning.ts';
import type { WorktreeState } from './worktree-state.ts';

/** The command of the button `Create PR`, on the row whose kind is `pr.none`; it takes the row, whose `createPr` says which worktree (DESIGN.md C4). */
export const CREATE_PR = { command: 'ticketree.createPr', title: 'Create PR' } as const;

/** What a click on the button `Create PR` of a row needs: which worktree it is, and whose, for the text of the error notice. The thin layer hands it to the command and decides nothing. */
export interface CreatePrTarget {
  /** The folder of the worktree. */
  worktree: string;
  /** The name of the repo. */
  repo: string;
  /** The short key of the Sub-task, such as `202`. */
  shortKey: string;
}

/**
 * The address of the page of GitHub that compares a branch with the default branch of the repo and opens the creation of the pull request, as GitHub names it: `{repoUrl}/compare/{branch}?expand=1`. Each part
 * of the branch between slashes is encoded for an address, and the slashes stay.
 */
export function createPrAddress(repoUrl: string, branch: string): string {
  return `${repoUrl}/compare/${branch.split('/').map(encodeURIComponent).join('/')}?expand=1`;
}

/**
 * The error notice (DESIGN.md C11) of a Create PR that could not open the page, because gh did not say the repo or VS Code did not open it: `Could not open the page to create the PR in {repo}
 * ({shortKey}).`. The output channel gets `{folder}: {first line of the error}`, with no secret.
 */
export function createPrRefused(target: CreatePrTarget, detail: string): Warning {
  return { text: `Could not open the page to create the PR in ${target.repo} (${target.shortKey}).`, button: SHOW_OUTPUT, outputLine: pathFailureLine(target.worktree, firstLineOfFailure(detail)) };
}

/** What the Create PR needs: gh, which only reads, the reading of the worktree, and VS Code opening an address outside it. */
export interface CreatePrPorts {
  gh: Pick<GhPort, 'repoUrl'>;
  /** Reads the worktree of the target again and gives the reading the rows are made with; undefined when it has none. */
  read(): Promise<WorktreeState | undefined>;
  /** Asks VS Code to open the address in the browser: false when the user refused the question of VS Code about opening the site, and a rejection when it could not. */
  openExternal(address: string): Promise<boolean>;
  /** Where the worktree is marked as awaiting its pull request, once VS Code opened the page. */
  awaiting: Pick<AwaitingPr, 'pageOpened'>;
}

/**
 * The Create PR of the target, in this order: it reads the worktree again, because the row may be old; on no branch it stops with no notice; with the branch not on the remote it stops with the notice
 * `Push the branch first.`, with no question to gh and no page; else it asks gh for the address of the repo, also when the branch has commits not on the remote yet, which the next Push sends, builds
 * the address of the page of the branch and asks VS Code to open it. The user creates the pull request there: nothing here writes to gh. Gives the error notice when gh does not say the repo or
 * VS Code could not open the page, and nothing when the page was opened or the user refused to open the site, which is no failure. Only a page that was opened marks the worktree as awaiting its pull request,
 * for the next return of the focus to the window: a refusal, an error and the notice to push first mark nothing.
 */
export async function createPr(ports: CreatePrPorts, target: CreatePrTarget): Promise<Warning | Notice | undefined> {
  const status = (await ports.read())?.status;
  if (status?.kind !== 'read' || status.branch.kind !== 'branch') return undefined;
  if (status.localOnly) return { text: 'Push the branch first.' };
  try {
    const reading = await ports.gh.repoUrl(target.worktree);
    if (reading.kind === 'failed') return createPrRefused(target, reading.detail);
    if (await ports.openExternal(createPrAddress(reading.url, status.branch.name))) ports.awaiting.pageOpened(target.worktree);
    return undefined;
  } catch (error) {
    return createPrRefused(target, firstLineOfFailure(error));
  }
}
