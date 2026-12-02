import type * as vs from 'vscode';
import { beforeEach, describe, expect, it } from 'vitest';
import { host } from './host.ts';
import * as vscode from './index.ts';

interface GitExports {
  getAPI(version: number): { state: string; openRepository(root: vs.Uri): Promise<{ rootUri: vs.Uri } | null> };
}

function gitApi(): ReturnType<GitExports['getAPI']> {
  const extension = vscode.extensions.getExtension<GitExports>('vscode.git');
  if (!extension) throw new Error('no git extension');
  return extension.exports.getAPI(1);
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
});
