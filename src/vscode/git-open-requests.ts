import * as vscode from 'vscode';
import { NO_OPEN_REQUESTS, openFailureLine, openRequestFailed, planOpenRequests, type OpenFailure } from '../core/git-open-requests.ts';

/** The extension of the Git that comes with VS Code. */
const GIT_EXTENSION_ID = 'vscode.git';

/** The parts of the API of that extension that are used: its state, and opening the repository of a folder. */
interface GitApi {
  readonly state: 'uninitialized' | 'initialized';
  onDidChangeState(listener: (state: 'uninitialized' | 'initialized') => unknown): vscode.Disposable;
  openRepository(root: vscode.Uri): Promise<unknown>;
}

/** What the extension exports. `getAPI` is its API, versioned; `enabled` is false when `git.enabled` is off. */
interface GitExtensionExports {
  readonly enabled: boolean;
  getAPI(version: 1): GitApi;
}

/** Asks the VS Code Git to open the repository of each worktree the tree shows. */
export interface GitOpenRequests {
  /**
   * Takes the worktrees of a reading of the tree, by the path of their folders, and asks for the ones that need it. It does not wait
   * for the answers: nothing that reads waits for them, not even for the VS Code Git to be ready.
   */
  list(paths: readonly string[]): void;
  /**
   * Only for the test inside VS Code. Resolves when every request made until this call has its answer, granted or failed, and
   * never rejects. A request made after the call is not waited for.
   */
  answered(): Promise<void>;
}

/**
 * Asks the VS Code Git, through its API (`openRepository`), to open the repository of each worktree that the tree shows, so that VS Code
 * puts the letter of the Git on its files. It decides nothing: the core says which worktrees to ask for and the line to write when a
 * request fails. From the VS Code Git it reads only what tells whether it is ready to take the request: whether its extension is active
 * (`activate()` starts it), whether its exports say `enabled`, and the `state` of its API, with `onDidChangeState` to wait for
 * `initialized`. It reads no repository, closes none and writes no setting. A request fails quietly: one line in the output channel,
 * and the screen does not change.
 */
export function createGitOpenRequests(context: vscode.ExtensionContext, output: vscode.OutputChannel): GitOpenRequests {
  let requests = NO_OPEN_REQUESTS;
  // What an answer that comes after the extension was turned off must not touch, and the waits that no answer will end.
  let off = false;
  const waits = new Set<vscode.Disposable>();
  // The requests that have no answer yet.
  const pending = new Set<Promise<void>>();
  context.subscriptions.push({
    dispose() {
      off = true;
      for (const wait of waits) wait.dispose();
      waits.clear();
    },
  });

  /** Waits for the API of the VS Code Git to say `initialized`, as long as it takes. */
  const untilInitialized = (api: GitApi): Promise<void> =>
    new Promise((resolve) => {
      const wait = api.onDidChangeState((state) => {
        if (state !== 'initialized') return;
        wait.dispose();
        waits.delete(wait);
        resolve();
      });
      waits.add(wait);
    });

  /** The steps of one request. Gives why it failed, or nothing when the repository opened or the extension was turned off meanwhile. */
  const open = async (path: string): Promise<OpenFailure | undefined> => {
    // Looked for at each request: the user may turn the Git on or off while the window is open.
    const extension = vscode.extensions.getExtension<GitExtensionExports>(GIT_EXTENSION_ID);
    if (!extension) return { kind: 'off' };
    const exports = extension.isActive ? extension.exports : await extension.activate();
    if (off) return undefined;
    if (!exports.enabled) return { kind: 'off' };
    const api = exports.getAPI(1);
    if (api.state === 'uninitialized') await untilInitialized(api);
    if (off) return undefined;
    const repository = await api.openRepository(vscode.Uri.file(path));
    if (off) return undefined;
    return repository ? undefined : { kind: 'not-opened' };
  };

  const request = async (path: string): Promise<void> => {
    let failure: OpenFailure | undefined;
    try {
      failure = await open(path);
    } catch (error) {
      failure = { kind: 'error', error };
    }
    if (!failure || off) return;
    const failed = openRequestFailed(requests, path);
    requests = failed.state;
    // A worktree that left the tree and came back can have two requests out: the line is written for the first failure only.
    if (failed.isNew) output.appendLine(openFailureLine(path, failure));
  };

  return {
    list(paths) {
      const plan = planOpenRequests(paths, requests);
      requests = plan.state;
      // `request` never rejects: whatever goes wrong with a step is a failure it writes down.
      for (const path of plan.paths) {
        const asking = request(path).finally(() => pending.delete(asking));
        pending.add(asking);
      }
    },
    answered: async () => {
      await Promise.all([...pending]);
    },
  };
}
