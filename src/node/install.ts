import { spawn, type ChildProcessByStdio } from 'node:child_process';
import { constants } from 'node:os';
import { createInterface } from 'node:readline';
import type { Readable } from 'node:stream';
import { firstLineOf } from '../core/first-line.ts';
import type { InstallPort, InstallResult } from '../core/ports.ts';

/** How long an install may take before it is stopped, with every process it opened: 10 minutes. The text of the failure says 10 minutes whatever the limit a test gives. */
export const DEFAULT_INSTALL_TIMEOUT_MS = 10 * 60 * 1000;
const TIMED_OUT = 'timed out after 10 minutes';

/** How long the install waits, once the command ended or was stopped, for its output and its error to close: 5 seconds. What comes after is not read. */
export const DEFAULT_INSTALL_GRACE_MS = 5 * 1000;

/** Resolves when every line of the stream was given to `onLine`, as they come. */
function eachLine(stream: Readable, onLine: (line: string) => void): Promise<void> {
  const lines = createInterface({ input: stream, crlfDelay: Infinity });
  lines.on('line', onLine);
  return new Promise((resolve) => lines.once('close', resolve));
}

/** Kills the group of processes the shell leads, with whatever is left in it, so that a child that waits for the network does not stay behind. */
function killGroup(child: ChildProcessByStdio<null, Readable, Readable>): void {
  try {
    if (child.pid !== undefined) process.kill(-child.pid, 'SIGKILL');
  } catch {
    // The group is gone already, or the system has no groups of processes: the shell at least goes.
    child.kill('SIGKILL');
  }
}

/**
 * Runs install commands on this machine. `env` is the environment of the command, the one of the extension unless a test gives another; `shell` is the shell, the one of the
 * system unless a test gives another; `timeoutMs` is how long a command may take, `DEFAULT_INSTALL_TIMEOUT_MS` unless a test gives another; `graceMs` is how long the output
 * may stay open after the command ended, `DEFAULT_INSTALL_GRACE_MS` unless a test gives another.
 */
export function createNodeInstall(options: { env?: NodeJS.ProcessEnv; shell?: string; timeoutMs?: number; graceMs?: number } = {}): InstallPort {
  return {
    run(folder, command, onLine) {
      return new Promise<InstallResult>((resolve) => {
        let child: ChildProcessByStdio<null, Readable, Readable>;
        try {
          // The keyboard is closed, so a command that reads from it gets nothing and goes on. Its own group of processes lets the whole command be stopped at once.
          child = spawn(command, {
            cwd: folder,
            shell: options.shell ?? true,
            stdio: ['ignore', 'pipe', 'pipe'],
            detached: true,
            // A process of its own group gets a console window of its own on Windows, unless it is hidden.
            windowsHide: true,
            env: { ...(options.env ?? process.env), GIT_TERMINAL_PROMPT: '0' },
          });
        } catch (error) {
          // A folder that is a file makes Node throw at once, before there is a process (docs/reference/git-commands.md).
          resolve({ kind: 'notStarted', detail: firstLineOf(error) });
          return;
        }
        let reading = true;
        const give = (line: string) => {
          if (reading) onLine(line);
        };
        const read = Promise.all([eachLine(child.stdout, give), eachLine(child.stderr, give)]);
        let ended = false;
        // The end of the command: what is left of its group goes at once, and the result comes when the output closed, or after the wait, with the output then no longer read. A
        // process that left the group, in a session of its own, may hold the output for ever; it is not looked for.
        const end = (result: InstallResult) => {
          if (ended) return;
          ended = true;
          clearTimeout(limit);
          killGroup(child);
          const grace = setTimeout(() => {
            reading = false;
            child.stdout.destroy();
            child.stderr.destroy();
            resolve(result);
          }, options.graceMs ?? DEFAULT_INSTALL_GRACE_MS);
          void read.then(() => {
            clearTimeout(grace);
            resolve(result);
          });
        };
        // A command that ignores the end it is asked for would keep the row in `installing…`, so it is not asked: it is killed.
        const limit = setTimeout(() => end({ kind: 'timedOut', detail: TIMED_OUT }), options.timeoutMs ?? DEFAULT_INSTALL_TIMEOUT_MS);
        // A command that did not start says so with `error` only.
        child.once('error', (error) => {
          ended = true;
          clearTimeout(limit);
          resolve({ kind: 'notStarted', detail: firstLineOf(error) });
        });
        // The shell ended: the result is its own. A command stopped by a signal has no code; a shell gives it 128 and the number of the signal, and so does this.
        child.once('exit', (code, signal) => {
          if (code === 0) end({ kind: 'installed' });
          else end({ kind: 'failed', code: code ?? 128 + (signal === null ? 0 : constants.signals[signal]) });
        });
      });
    },
  };
}
