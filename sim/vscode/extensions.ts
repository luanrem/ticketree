// The extensions of the window. Only `vscode.git` is imitated, and only what the request to open a repository uses.

import type { Uri } from './types.ts';
import { state } from './state.ts';

const GIT_ID = 'vscode.git';

/** What `openRepository` answers with: the repository of the folder. The real one has much more, which nothing here uses. */
export interface FakeGitRepository {
  readonly rootUri: Uri;
}

export interface FakeGitApi {
  readonly state: 'uninitialized' | 'initialized';
  onDidChangeState(listener: (state: 'uninitialized' | 'initialized') => unknown): { dispose(): void };
  /** Answers with the repository of the folder, as an extension that is on does for a folder it can open, unless the stage says otherwise. */
  openRepository(root: Uri): Promise<FakeGitRepository | null>;
}

/** What the extension exports. `enabled` is false when `git.enabled` is off, and then there is no API. */
export interface FakeGitExports {
  readonly enabled: boolean;
  getAPI(version: number): FakeGitApi;
}

/** The same object, with the name of each member read from it kept in `state.gitMembersRead`, as the ones that it does not have are. */
function recorded<T extends object>(target: T): T {
  return new Proxy(target, {
    get(object, member, receiver) {
      if (typeof member === 'string') state.gitMembersRead.add(member);
      return Reflect.get(object, member, receiver);
    },
  });
}

/** The extension that is in the window now, made for the object `state.gitExtensionCurrent` holds. */
function createGitExtension(owner: object) {
  const api: FakeGitApi = recorded<FakeGitApi>({
    get state() {
      return state.gitApiState;
    },
    onDidChangeState(listener) {
      return state.gitApiStateChanged.event(listener);
    },
    openRepository(root) {
      // An extension that is not the one in the window any more opens nothing and is not asked.
      if (!isCurrent(owner)) return Promise.resolve(null);
      state.openRepositoryRequests.push(root.fsPath);
      const answer = state.openRepositoryAnswers.get(root.fsPath);
      if (answer?.kind === 'null') return Promise.resolve(null);
      if (answer?.kind === 'error') return Promise.reject(new Error(answer.message));
      return Promise.resolve({ rootUri: root });
    },
  });

  const exports: FakeGitExports = recorded<FakeGitExports>({
    get enabled() {
      return state.gitExtensionEnabled;
    },
    getAPI(version) {
      // The extension has no model while it is off, and says so with this message.
      if (!state.gitExtensionEnabled) throw new Error('Git model not found');
      if (version !== 1) throw new Error(`No API version ${version} found.`);
      return api;
    },
  });

  return recorded({
    id: GIT_ID,
    get isActive() {
      return state.gitExtensionActive;
    },
    /** As in VS Code, an extension that is not active has no exports yet. */
    get exports() {
      return state.gitExtensionActive ? exports : undefined;
    },
    /** Answers with the exports once the extension is active: at once if it is, when the stage finishes the activation if it is not. */
    activate(): Promise<FakeGitExports> {
      if (state.gitExtensionActive) return Promise.resolve(exports);
      return new Promise((resolve) => state.gitActivationWaiting.push(() => resolve(exports)));
    },
  });
}

function isCurrent(owner: object): boolean {
  return state.gitExtensionPresent && state.gitExtensionCurrent === owner;
}

/** One extension object for each `state.gitExtensionCurrent`, so that asking again gives the same one until the stage gives another. */
const gitExtensions = new WeakMap<object, ReturnType<typeof createGitExtension>>();

function currentGitExtension(): ReturnType<typeof createGitExtension> {
  const owner = state.gitExtensionCurrent;
  let extension = gitExtensions.get(owner);
  if (!extension) {
    extension = createGitExtension(owner);
    gitExtensions.set(owner, extension);
  }
  return extension;
}

/** An extension as VS Code gives it; `T` is what the caller says its exports are. */
export interface FakeExtension<T> {
  readonly id: string;
  readonly isActive: boolean;
  readonly exports: T;
  activate(): Promise<T>;
}

export const extensions = {
  /** Only the Git of VS Code; any other extension is not there. `T` is what the caller says its exports are, as in VS Code. */
  getExtension<T = unknown>(id: string): FakeExtension<T> | undefined {
    return id === GIT_ID && state.gitExtensionPresent ? (currentGitExtension() as unknown as FakeExtension<T>) : undefined;
  },
};
