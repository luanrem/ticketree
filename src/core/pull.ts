import type { WorktreeStatus } from './ports.ts';

/** The command of the button `Pull`, on the `subtask.behindRemote` row; it takes the row, whose `pull` says what to pull (DESIGN.md C4). */
export const PULL = { command: 'ticketree.pull', title: 'Pull' } as const;

/** What a click on the button `Pull` of a row needs: where the worktree is and whose it is. The thin layer hands it to the command and decides nothing. */
export interface PullTarget {
  /** The folder of the worktree. */
  worktree: string;
  /** The name of the repo. */
  repo: string;
  /** The short key of the Sub-task, such as `202`. */
  shortKey: string;
  /** The whole key of the Sub-task, such as `ACME-202`. */
  key: string;
}

/**
 * Whether the button `Pull` is on the row of a worktree: its reading worked, it is on a branch, it is not a shallow clone, and it is behind the branch it has on the
 * remote. Its own commits, its local changes and the repo being out of access do not count. It is the condition of the piece `⇣` of the indicators, which
 * `indicatorsOf` takes from here, so the button and the piece cannot disagree. A worktree that was not read yet, or that has none, has no button.
 */
export function pullApplies(status: WorktreeStatus | undefined): boolean {
  return status?.kind === 'read' && status.branch.kind === 'branch' && !status.shallow && status.behindRemote > 0;
}
