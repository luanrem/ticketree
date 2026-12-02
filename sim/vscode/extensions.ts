// The extensions of the window. Only `vscode.git` is imitated, and only what the request to open a repository uses.

import type { Uri } from './types.ts';
import { state } from './state.ts';

const GIT_ID = 'vscode.git';

/** What `openRepository` answers with: the repository of the folder. The real one has much more, which nothing here uses. */
export interface FakeGitRepository {
  readonly rootUri: Uri;
}

export interface FakeGitApi {
  readonly state: 'initialized';
  /** Answers every request with a repository, as an extension that is on does for a folder it can open. */
  openRepository(root: Uri): Promise<FakeGitRepository | null>;
}

const api: FakeGitApi = {
  state: 'initialized',
  openRepository(root) {
    state.openRepositoryRequests.push(root.fsPath);
    return Promise.resolve({ rootUri: root });
  },
};

const gitExtension = {
  id: GIT_ID,
  isActive: true,
  exports: {
    getAPI(version: number): FakeGitApi {
      if (version !== 1) throw new Error(`No API version ${version} found.`);
      return api;
    },
  },
};

export const extensions = {
  /** Only the Git of VS Code; any other extension is not there. `T` is what the caller says its exports are, as in VS Code. */
  getExtension<T = unknown>(id: string): { readonly id: string; readonly isActive: boolean; readonly exports: T } | undefined {
    return id === GIT_ID && state.gitExtensionPresent ? (gitExtension as { id: string; isActive: boolean; exports: T }) : undefined;
  },
};
