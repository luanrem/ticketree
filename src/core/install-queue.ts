import { runInstall, type InstallTarget } from './install.ts';
import type { InstallPort } from './ports.ts';
import type { Warning } from './warning.ts';

/**
 * The only queue of the installs of the window: one install at a time, in the order they were asked for, apart from the queue of the Sync, which is of git. An install can take
 * minutes, and two at once could break the cache of the package manager.
 */
export interface InstallQueue {
  /**
   * Puts the install of the target at the end of the queue. It runs when every install asked for before it is over, whether it worked or not, and writes to the output channel by
   * `write` as `runInstall` does. Resolves with what `runInstall` gives: the error notice of a failure, or nothing.
   */
  request(target: InstallTarget, write: (line: string) => void): Promise<Warning | undefined>;
}

export function createInstallQueue(port: InstallPort): InstallQueue {
  // The end of the last install asked for, which the next one waits for; one that threw is over too, and its request is the one that says so.
  let last: Promise<unknown> = Promise.resolve();
  return {
    request(target, write) {
      const install = last.then(() => runInstall(port, target, write));
      last = install.catch(() => undefined);
      return install;
    },
  };
}
