import { spawn, type ChildProcessByStdio } from 'node:child_process';
import { constants } from 'node:os';
import { createInterface } from 'node:readline';
import type { Readable } from 'node:stream';
import { firstLineOf } from '../core/first-line.ts';
import type { InstallPort, InstallResult } from '../core/ports.ts';

/** How long an install may take before it is stopped, with every process it opened: 10 minutes. */
export const DEFAULT_INSTALL_TIMEOUT_MS = 10 * 60 * 1000;

/** Resolves when every line of the stream was given to `onLine`, as they come. */
function eachLine(stream: Readable, onLine: (line: string) => void): Promise<void> {
  const lines = createInterface({ input: stream, crlfDelay: Infinity });
  lines.on('line', onLine);
  return new Promise((resolve) => lines.once('close', resolve));
}

/**
 * Runs install commands on this machine. `env` is the environment of the command, the one of the extension unless a test gives another; `shell` is the shell, the one of the
 * system unless a test gives another; `timeoutMs` is how long a command may take, `DEFAULT_INSTALL_TIMEOUT_MS` unless a test gives another.
 */
export function createNodeInstall(options: { env?: NodeJS.ProcessEnv; shell?: string; timeoutMs?: number } = {}): InstallPort {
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
        // Past the limit, the whole group goes, the shell and everything it opened, so that a child that waits for the network does not stay behind. A command that ignores
        // the end it is asked for would keep the row in `installing…`, so it is not asked: it is killed.
        let timedOut = false;
        const limit = setTimeout(() => {
          // A shell that has ended, and whose output a process it left is still holding, ended in time: that process goes all the same.
          timedOut = child.exitCode === null && child.signalCode === null;
          try {
            if (child.pid !== undefined) process.kill(-child.pid, 'SIGKILL');
          } catch {
            // The group is gone already, or the system has no groups of processes: the shell at least goes.
            child.kill('SIGKILL');
          }
        }, options.timeoutMs ?? DEFAULT_INSTALL_TIMEOUT_MS);
        // A command that did not start says so with `error` only; `close` may come after it, and changes nothing then.
        child.once('error', (error) => {
          clearTimeout(limit);
          resolve({ kind: 'notStarted', detail: firstLineOf(error) });
        });
        const read = Promise.all([eachLine(child.stdout, onLine), eachLine(child.stderr, onLine)]);
        child.once('close', (code, signal) => {
          clearTimeout(limit);
          void read.then(() => {
            if (timedOut) resolve({ kind: 'timedOut' });
            else if (code === 0) resolve({ kind: 'installed' });
            // A command stopped by a signal has no code; a shell gives it 128 and the number of the signal, and so does this.
            else resolve({ kind: 'failed', code: code ?? 128 + (signal === null ? 0 : constants.signals[signal]) });
          });
        });
      });
    },
  };
}
