import type * as vs from 'vscode';
import { beforeEach, describe, expect, it } from 'vitest';
import { host } from './host.ts';
import * as vscode from './index.ts';

interface GitApi {
  state: string;
  onDidChangeState(listener: (state: string) => unknown): { dispose(): void };
  openRepository(root: vs.Uri): Promise<{ rootUri: vs.Uri } | null>;
}

interface GitExports {
  enabled: boolean;
  getAPI(version: number): GitApi;
}

type GitExtension = NonNullable<ReturnType<typeof vscode.extensions.getExtension<GitExports>>>;

function gitExtension(): GitExtension {
  const extension = vscode.extensions.getExtension<GitExports>('vscode.git');
  if (!extension) throw new Error('no git extension');
  return extension;
}

/** What the promise settled with, or `'pending'` if it had not settled by the time the queued work ran. */
async function settled<T>(promise: Promise<T>): Promise<T | 'pending'> {
  return Promise.race([promise, new Promise<'pending'>((resolve) => setTimeout(() => resolve('pending'), 0))]);
}

function gitApi(): GitApi {
  return gitExtension().exports.getAPI(1);
}

describe('the VS Code Git extension of the imitation', () => {
  beforeEach(() => host.reset());

  it('is there by default, active, with an API that is initialized', () => {
    const extension = vscode.extensions.getExtension<GitExports>('vscode.git');
    expect(extension?.id).toBe('vscode.git');
    expect(extension?.isActive).toBe(true);
    expect(gitApi().state).toBe('initialized');
  });

  it('knows no other extension', () => {
    expect(vscode.extensions.getExtension('ms-python.python')).toBeUndefined();
  });

  it('answers a request to open a repository with the repository of that folder', async () => {
    const repository = await gitApi().openRepository(vscode.Uri.file('/workspace/billing-api'));
    expect(repository?.rootUri.fsPath).toBe('/workspace/billing-api');
  });

  it('keeps the folder of each request it received, in order', async () => {
    await gitApi().openRepository(vscode.Uri.file('/workspace/b'));
    await gitApi().openRepository(vscode.Uri.file('/workspace/a'));
    await gitApi().openRepository(vscode.Uri.file('/workspace/b'));
    expect(host.openRepositoryRequests).toEqual(['/workspace/b', '/workspace/a', '/workspace/b']);
  });

  it('has no request before anyone asks, and forgets them on reset', async () => {
    expect(host.openRepositoryRequests).toEqual([]);
    await gitApi().openRepository(vscode.Uri.file('/workspace/a'));
    host.reset();
    expect(host.openRepositoryRequests).toEqual([]);
  });

  it('gives no API for a version other than 1, as the extension does', () => {
    const extension = vscode.extensions.getExtension<GitExports>('vscode.git');
    expect(() => extension?.exports.getAPI(2)).toThrow('No API version 2 found.');
  });

  it('is gone when the stage takes it out, and comes back on reset', () => {
    host.removeGitExtension();
    expect(vscode.extensions.getExtension('vscode.git')).toBeUndefined();
    host.reset();
    expect(vscode.extensions.getExtension('vscode.git')).toBeDefined();
  });

  describe('when the stage gives the extension back as another one', () => {
    it('gives a different object from the one before, which opens the repositories as the first did', async () => {
      const before = gitExtension();
      host.removeGitExtension();
      host.returnGitExtension();
      const after = gitExtension();
      expect(after).not.toBe(before);
      expect(after.id).toBe('vscode.git');
      expect(after.isActive).toBe(true);
      const repository = await after.exports.getAPI(1).openRepository(vscode.Uri.file('/workspace/billing-api'));
      expect(repository?.rootUri.fsPath).toBe('/workspace/billing-api');
      expect(host.openRepositoryRequests).toEqual(['/workspace/billing-api']);
    });

    it('gives the same object again while nothing takes it out', () => {
      host.removeGitExtension();
      host.returnGitExtension();
      expect(gitExtension()).toBe(gitExtension());
    });

    it('opens nothing through the object of before, and keeps no request made by it', async () => {
      const before = gitExtension();
      host.removeGitExtension();
      host.returnGitExtension();
      expect(await before.exports.getAPI(1).openRepository(vscode.Uri.file('/workspace/stale'))).toBeNull();
      expect(host.openRepositoryRequests).toEqual([]);
      await gitApi().openRepository(vscode.Uri.file('/workspace/fresh'));
      expect(host.openRepositoryRequests).toEqual(['/workspace/fresh']);
    });

    it('opens nothing through the object of before while the extension is out, either', async () => {
      const api = gitApi();
      host.removeGitExtension();
      expect(await api.openRepository(vscode.Uri.file('/workspace/stale'))).toBeNull();
      expect(host.openRepositoryRequests).toEqual([]);
    });

    it('opens nothing through an object of before the reset, and gives a working one after it', async () => {
      const api = gitApi();
      host.reset();
      expect(await api.openRepository(vscode.Uri.file('/workspace/stale'))).toBeNull();
      expect(host.openRepositoryRequests).toEqual([]);
      await gitApi().openRepository(vscode.Uri.file('/workspace/fresh'));
      expect(host.openRepositoryRequests).toEqual(['/workspace/fresh']);
    });
  });

  it('is on by default: its exports say it is enabled', () => {
    expect(gitExtension().exports.enabled).toBe(true);
  });

  describe('when the stage turns it off', () => {
    beforeEach(() => host.disableGitExtension());

    it('is still there and active, and its exports say it is not enabled', () => {
      const extension = gitExtension();
      expect(extension.isActive).toBe(true);
      expect(extension.exports.enabled).toBe(false);
    });

    it('gives no API, as the extension does without its model', () => {
      expect(() => gitExtension().exports.getAPI(1)).toThrow('Git model not found');
    });

    it('is on again when the stage enables it, with its API', () => {
      host.enableGitExtension();
      expect(gitExtension().exports.enabled).toBe(true);
      expect(gitApi().state).toBe('initialized');
    });

    it('is back on after a reset', () => {
      host.reset();
      expect(gitExtension().exports.enabled).toBe(true);
    });
  });

  describe('when it is not active yet', () => {
    beforeEach(() => host.holdGitExtensionActivation());

    it('says it is not active and has no exports', () => {
      const extension = gitExtension();
      expect(extension.isActive).toBe(false);
      expect(extension.exports).toBeUndefined();
    });

    it('does not answer activate until the stage finishes the activation, and then answers with the exports', async () => {
      const activation = gitExtension().activate();
      expect(await settled(activation)).toBe('pending');
      host.finishGitExtensionActivation();
      const exports = await activation;
      expect(exports.enabled).toBe(true);
      expect(exports.getAPI(1).state).toBe('initialized');
    });

    it('answers every activate that waited, and answers at once the ones that come after the activation', async () => {
      const first = gitExtension().activate();
      const second = gitExtension().activate();
      host.finishGitExtensionActivation();
      expect((await first).enabled).toBe(true);
      expect((await second).enabled).toBe(true);
      expect((await gitExtension().activate()).enabled).toBe(true);
    });

    it('is active, with its exports, once the stage finishes the activation', () => {
      host.finishGitExtensionActivation();
      const extension = gitExtension();
      expect(extension.isActive).toBe(true);
      expect(extension.exports.enabled).toBe(true);
    });

    it('is active again, and answers activate at once, when it was already active', async () => {
      host.reset();
      expect((await gitExtension().activate()).enabled).toBe(true);
    });

    it('is active again after a reset, which forgets the hold and the activations that waited', () => {
      void gitExtension().activate();
      host.reset();
      expect(gitExtension().isActive).toBe(true);
    });
  });

  describe('when its API is not initialized yet', () => {
    beforeEach(() => host.holdGitInitialization());

    it('says the state of the API is uninitialized', () => {
      expect(gitApi().state).toBe('uninitialized');
    });

    it('tells the listeners of the state when the stage finishes the initialization, and says initialized after it', () => {
      const states: string[] = [];
      gitApi().onDidChangeState((state) => states.push(state));
      host.finishGitInitialization();
      expect(states).toEqual(['initialized']);
      expect(gitApi().state).toBe('initialized');
    });

    it('stops telling a listener that was disposed', () => {
      const states: string[] = [];
      gitApi().onDidChangeState((state) => states.push(state)).dispose();
      host.finishGitInitialization();
      expect(states).toEqual([]);
    });

    it('tells nobody when there is nothing new, and forgets the hold on reset', () => {
      host.reset();
      const states: string[] = [];
      gitApi().onDidChangeState((state) => states.push(state));
      host.finishGitInitialization();
      expect(states).toEqual([]);
      expect(gitApi().state).toBe('initialized');
    });
  });

  describe('the members that were read', () => {
    it('is empty before anyone reads, and keeps each member read from the extension, from its exports and from its API, once and in the order it was read', () => {
      expect(host.gitMembersRead).toEqual([]);
      const extension = gitExtension();
      expect(host.gitMembersRead).toEqual([]);
      expect(extension.isActive).toBe(true);
      const api = extension.exports.getAPI(1);
      expect(api.state).toBe('initialized');
      void api.state;
      expect(host.gitMembersRead).toEqual(['isActive', 'exports', 'getAPI', 'state']);
    });

    it('keeps a member that the extension does not have, which is what a read of something it never offered looks like', () => {
      const api = gitApi() as GitApi & { repositories?: unknown };
      expect(api.repositories).toBeUndefined();
      expect(host.gitMembersRead).toContain('repositories');
    });

    it('keeps the members of the call that were used, as the ones the extension uses are', async () => {
      const extension = gitExtension();
      const exports = await extension.activate();
      exports.getAPI(1).onDidChangeState(() => undefined);
      await exports.getAPI(1).openRepository(vscode.Uri.file('/workspace/a'));
      expect(host.gitMembersRead).toEqual(expect.arrayContaining(['activate', 'getAPI', 'onDidChangeState', 'openRepository', 'then']));
    });

    it('keeps the `then` that waiting for a promise reads from the exports', async () => {
      await gitExtension().activate();
      expect(host.gitMembersRead).toContain('then');
    });

    it('keeps the members read from the extension that came back, as it does for the first one', () => {
      host.removeGitExtension();
      host.returnGitExtension();
      expect(gitExtension().exports.getAPI(1).state).toBe('initialized');
      expect(host.gitMembersRead).toEqual(['exports', 'getAPI', 'state']);
    });

    it('keeps the members read from an extension of before the one that came back', () => {
      const before = gitExtension();
      host.removeGitExtension();
      host.returnGitExtension();
      void before.exports.getAPI(1).state;
      expect(host.gitMembersRead).toEqual(['exports', 'getAPI', 'state']);
    });

    it('forgets them on reset', () => {
      void gitApi().state;
      host.reset();
      expect(host.gitMembersRead).toEqual([]);
    });

    it('changes nothing about what the members answer', async () => {
      const extension = gitExtension();
      expect(extension.id).toBe('vscode.git');
      expect(extension.isActive).toBe(true);
      expect(extension.exports.enabled).toBe(true);
      expect(await extension.activate()).toBe(extension.exports);
    });
  });

  describe('when the stage makes a folder fail', () => {
    it('answers null for a folder it was told to refuse, and with the repository for the others', async () => {
      host.refuseToOpenRepository('/workspace/refused');
      expect(await gitApi().openRepository(vscode.Uri.file('/workspace/refused'))).toBeNull();
      expect((await gitApi().openRepository(vscode.Uri.file('/workspace/other')))?.rootUri.fsPath).toBe('/workspace/other');
    });

    it('rejects with the error it was told to give for a folder, and with the repository for the others', async () => {
      host.failToOpenRepository('/workspace/broken', 'Cannot open the repository.\nSecond line');
      await expect(gitApi().openRepository(vscode.Uri.file('/workspace/broken'))).rejects.toThrow('Cannot open the repository.\nSecond line');
      expect((await gitApi().openRepository(vscode.Uri.file('/workspace/other')))?.rootUri.fsPath).toBe('/workspace/other');
    });

    it('keeps the request it refused or failed, as it keeps the others', async () => {
      host.refuseToOpenRepository('/workspace/refused');
      host.failToOpenRepository('/workspace/broken', 'no');
      await gitApi().openRepository(vscode.Uri.file('/workspace/refused'));
      await gitApi().openRepository(vscode.Uri.file('/workspace/broken')).catch(() => undefined);
      expect(host.openRepositoryRequests).toEqual(['/workspace/refused', '/workspace/broken']);
    });

    it('answers every folder with the repository again after a reset', async () => {
      host.refuseToOpenRepository('/workspace/refused');
      host.failToOpenRepository('/workspace/broken', 'no');
      host.reset();
      expect(await gitApi().openRepository(vscode.Uri.file('/workspace/refused'))).not.toBeNull();
      expect(await gitApi().openRepository(vscode.Uri.file('/workspace/broken'))).not.toBeNull();
    });
  });
});
