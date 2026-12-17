import type { GitPort } from './ports.ts';
import { runUpdate, type UpdateOutcome, type UpdateTarget, type UpdateTurnPorts } from './update.ts';

/**
 * The only queue of the Updates of the window, the one of the button of a row and the one of a list alike: one merge at a time, in the order the Updates were asked for. A merge
 * changes the files of a worktree and may stop in conflict, so none runs beside another, and the next one starts when the one before is over, whether it worked, stopped in
 * conflict, failed or was skipped.
 */
export interface UpdateQueue {
  /**
   * Puts the Update of the target at the end of the queue. When every Update asked for before it is over, its turn comes: it reads the worktree again through `ports` and
   * runs `runUpdate`. Resolves with what that gives, the error notice of a failure, the notice of a skip, or nothing; rejects when git throws, and the queue goes on.
   */
  request(target: UpdateTarget, ports: UpdateTurnPorts): Promise<UpdateOutcome>;
}

export function createUpdateQueue(git: Pick<GitPort, 'mergeDefault' | 'abortMerge'>): UpdateQueue {
  // The end of the last Update asked for, which the next one waits for; one that threw is over too, and its request is the one that says so.
  let last: Promise<unknown> = Promise.resolve();
  return {
    request(target, ports) {
      const turn = last.then(() => runUpdate(git, ports, target));
      last = turn.catch(() => undefined);
      return turn;
    },
  };
}
