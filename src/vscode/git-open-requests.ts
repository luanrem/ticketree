import * as vscode from 'vscode';
import { NO_OPEN_REQUESTS, openRequestFailed, planOpenRequests } from '../core/git-open-requests.ts';

/** The extension of the Git that comes with VS Code. */
const GIT_EXTENSION_ID = 'vscode.git';

/** The one part of the API of that extension that is used: opening the repository of a folder. It answers null when it did not open one. */
interface GitApi {
  openRepository(root: vscode.Uri): Promise<unknown>;
}

/** What the extension exports. `getAPI` is its API, versioned. */
interface GitExtensionExports {
  getAPI(version: 1): GitApi;
}

/** Asks the VS Code Git to open the repository of each worktree the tree shows. */
export interface GitOpenRequests {
  /**
   * Takes the worktrees of a reading of the tree, by the path of their folders, and asks for the ones that need it. It does not wait
   * for the answers: nothing that reads waits for them.
   */
  list(paths: readonly string[]): void;
}

/**
 * Asks the VS Code Git, through its API (`openRepository`), to open the repository of each worktree that the tree shows, so that VS Code
 * puts the letter of the Git on its files. It decides nothing: the core says which worktrees to ask for. It reads nothing from the VS Code Git,
 * closes no repository and writes no setting.
 */
export function createGitOpenRequests(): GitOpenRequests {
  let requests = NO_OPEN_REQUESTS;

  /** Resolves true when the VS Code Git opened the repository; false when it is not there or did not open it. */
  const open = async (path: string): Promise<boolean> => {
    const extension = vscode.extensions.getExtension<GitExtensionExports>(GIT_EXTENSION_ID);
    if (!extension?.isActive) return false;
    return (await extension.exports.getAPI(1).openRepository(vscode.Uri.file(path))) !== null;
  };

  const remember = (path: string): void => {
    requests = openRequestFailed(requests, path);
  };

  return {
    list(paths) {
      const plan = planOpenRequests(paths, requests);
      requests = plan.state;
      for (const path of plan.paths) {
        open(path).then(
          (opened) => {
            if (!opened) remember(path);
          },
          () => remember(path),
        );
      }
    },
  };
}
