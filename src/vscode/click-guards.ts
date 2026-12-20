import type { ClickPorts } from '../core/click-ports.ts';
import type { RunningAction } from '../core/stories-view.ts';
import type { WorktreeState } from '../core/worktree-state.ts';
import type { NoAccessStates } from './no-access.ts';
import type { RunningStates } from './running.ts';
import type { UnshallowingStates } from './unshallowing.ts';

/** What the window has that says whether a worktree can be touched: the worktrees on which an action runs, the `no access` of the repos, and the repos in `unshallowing…`. */
export interface GuardWindow {
  running: RunningStates;
  noAccess: NoAccessStates;
  unshallowing: UnshallowingStates;
}

/** What a button needs to say whether the click may go on, and to hold the worktree while it does: the ports of the core that `read` leaves out, which only the button knows how to make. */
export type ClickGuards = Omit<ClickPorts, 'read'>;

/** Whether the worktree cannot be touched now: an action already runs on it, or its repo is in `unshallowing…`. */
export function busyOf(window: GuardWindow, target: { worktree: string; repo: string }): boolean {
  return window.unshallowing.all().has(target.repo) || window.running.all().has(target.worktree);
}

/** Puts the worktree of the target in `running`, with the action, keeping for the file item `state`, what the worktree had read, and the `no access` its repo had; false, and no change, when it could not. */
export function startOf(window: GuardWindow, target: { worktree: string; repo: string }, action: RunningAction, state: WorktreeState | undefined): boolean {
  return window.running.start(target.worktree, action, state && { state, noAccess: window.noAccess.all().get(target.repo) });
}

/**
 * The guards of a button that runs the action on the worktree of the target: the click of the button on the worktree, which `clicks` holds from `claim` to `release` (one set per button), whether the worktree is
 * `busy`, and putting it in `running`, with the action, at `start`, until `finish`. It decides nothing: the core says when to ask each.
 */
export function guardsOf(window: GuardWindow, target: { worktree: string; repo: string }, action: RunningAction, clicks: Set<string>): ClickGuards {
  const { worktree } = target;
  return {
    claim() {
      if (clicks.has(worktree)) return false;
      clicks.add(worktree);
      return true;
    },
    release: () => void clicks.delete(worktree),
    busy: () => busyOf(window, target),
    start: (state) => startOf(window, target, action, state),
    finish: () => window.running.finish(worktree),
  };
}
