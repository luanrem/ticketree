import { beforeEach, describe, expect, it } from 'vitest';
import * as vscode from 'vscode';
import { host } from './host.ts';

/** Watches `pattern` under `/ws` and reports which of the paths the imitation of the file system told it about. */
function created(pattern: string, paths: string[], base: string | vscode.Uri | vscode.WorkspaceFolder = '/ws'): string[] {
  const seen: string[] = [];
  vscode.workspace.createFileSystemWatcher(new vscode.RelativePattern(base, pattern)).onDidCreate((uri) => seen.push(uri.fsPath));
  for (const path of paths) host.fireWatchers('created', path);
  return seen;
}

describe('RelativePattern', () => {
  beforeEach(() => host.reset());

  it('keeps the pattern and the base given as a path', () => {
    const relative = new vscode.RelativePattern('/ws', 'z-tickets/*');
    expect([relative.pattern, relative.base, relative.baseUri.fsPath]).toEqual(['z-tickets/*', '/ws', '/ws']);
  });

  it('takes the base from a Uri', () => {
    expect(new vscode.RelativePattern(vscode.Uri.file('/ws'), '*').base).toBe('/ws');
  });

  it('takes the base from a workspace folder', () => {
    host.setWorkspaceFolders(['/ws']);
    const folder = vscode.workspace.workspaceFolders?.[0];
    if (!folder) throw new Error('no workspace folder');
    expect(new vscode.RelativePattern(folder, '*').base).toBe('/ws');
  });
});

describe('a file watcher made with a RelativePattern', () => {
  beforeEach(() => host.reset());

  it('hears about a path that matches the pattern relative to the base', () => {
    expect(created('z-tickets/*/*', ['/ws/z-tickets/ACME-100/ACME-103'])).toEqual(['/ws/z-tickets/ACME-100/ACME-103']);
  });

  it('does not hear about a path under another base, even when the rest matches', () => {
    expect(created('z-tickets/*', ['/other/z-tickets/ACME-100', '/wsz-tickets/ACME-100'])).toEqual([]);
  });

  it('does not let a star cross a folder separator', () => {
    expect(created('z-tickets/*', ['/ws/z-tickets/ACME-100/ACME-103'])).toEqual([]);
  });

  it('lets two stars cross folders, and match none', () => {
    expect(created('z-tickets/**/*.md', ['/ws/z-tickets/a.md', '/ws/z-tickets/a/b/c.md', '/ws/z-tickets/a/b/c.txt'])).toEqual([
      '/ws/z-tickets/a.md',
      '/ws/z-tickets/a/b/c.md',
    ]);
  });

  it('matches one of the alternatives of a group, with a folder separator inside it', () => {
    expect(created('z-tickets/{*,*/.git}', ['/ws/z-tickets/a', '/ws/z-tickets/a/.git', '/ws/z-tickets/a/b'])).toEqual(['/ws/z-tickets/a', '/ws/z-tickets/a/.git']);
  });

  it('matches one character with a question mark', () => {
    expect(created('a?c', ['/ws/abc', '/ws/ac', '/ws/a/c'])).toEqual(['/ws/abc']);
  });

  it('takes a dot in the pattern as a dot', () => {
    expect(created('*.md', ['/ws/a.md', '/ws/aXmd'])).toEqual(['/ws/a.md']);
  });

  it('counts the watchers the path reached', () => {
    vscode.workspace.createFileSystemWatcher(new vscode.RelativePattern('/ws', '*'));
    vscode.workspace.createFileSystemWatcher(new vscode.RelativePattern('/ws', 'a/*'));
    expect(host.fireWatchers('created', '/ws/a')).toBe(1);
  });

  it('stops hearing once disposed', () => {
    const watcher = vscode.workspace.createFileSystemWatcher(new vscode.RelativePattern('/ws', '*'));
    watcher.dispose();
    expect(host.fireWatchers('created', '/ws/a')).toBe(0);
  });
});

describe('a file watcher made with a string pattern', () => {
  beforeEach(() => host.reset());

  it('matches the pattern against the path of the file', () => {
    const seen: string[] = [];
    vscode.workspace.createFileSystemWatcher('**/z-tickets/**').onDidCreate((uri) => seen.push(uri.fsPath));
    host.fireWatchers('created', '/ws/z-tickets/ACME-100/ACME-103');
    host.fireWatchers('created', '/ws/src/index.ts');
    expect(seen).toEqual(['/ws/z-tickets/ACME-100/ACME-103']);
  });
});
