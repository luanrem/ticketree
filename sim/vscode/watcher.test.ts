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

describe('a file watcher on a folder outside the workspace or inside a .git folder', () => {
  beforeEach(() => {
    host.reset();
    host.setWorkspaceFolders(['/ws']);
  });

  it('hears about a path under a base that is not in any workspace folder', () => {
    expect(created('**', ['/clones/billing-api/.git/refs/heads/main', '/ws/src/index.ts'], '/clones/billing-api/.git')).toEqual(['/clones/billing-api/.git/refs/heads/main']);
  });

  it('hears about a folder that starts with a dot, and about the .git entry of a worktree, with two stars', () => {
    expect(created('**', ['/ws/tree/.git', '/ws/tree/.github/workflows/ci.yml', '/ws/tree/src/a.ts'], '/ws/tree')).toEqual(['/ws/tree/.git', '/ws/tree/.github/workflows/ci.yml', '/ws/tree/src/a.ts']);
  });

  it('hears about the own entries of a git folder and about nothing else of it, with a group that has a two stars alternative', () => {
    expect(
      created('{HEAD,index,logs/**}', ['/c/.git/worktrees/w/HEAD', '/c/.git/worktrees/w/index', '/c/.git/worktrees/w/logs/refs/heads/work', '/c/.git/worktrees/w/ORIG_HEAD', '/c/.git/worktrees/w/gitdir'], '/c/.git/worktrees/w'),
    ).toEqual(['/c/.git/worktrees/w/HEAD', '/c/.git/worktrees/w/index', '/c/.git/worktrees/w/logs/refs/heads/work']);
  });

  it('hears about the shared refs of a clone and not about its objects, with a group that has a two stars alternative', () => {
    expect(created('{refs/**,packed-refs}', ['/c/.git/refs/heads/main', '/c/.git/refs/remotes/origin/main', '/c/.git/packed-refs', '/c/.git/objects/ab/cdef', '/c/.git/config'], '/c/.git')).toEqual([
      '/c/.git/refs/heads/main',
      '/c/.git/refs/remotes/origin/main',
      '/c/.git/packed-refs',
    ]);
  });

  it('hears about a change and a delete as it does about a create, from a folder outside the workspace', () => {
    const seen: string[] = [];
    const watcher = vscode.workspace.createFileSystemWatcher(new vscode.RelativePattern('/c/.git', 'packed-refs'));
    watcher.onDidChange((uri) => seen.push(`changed ${uri.fsPath}`));
    watcher.onDidDelete((uri) => seen.push(`deleted ${uri.fsPath}`));
    host.fireWatchers('changed', '/c/.git/packed-refs');
    host.fireWatchers('deleted', '/c/.git/packed-refs');
    expect(seen).toEqual(['changed /c/.git/packed-refs', 'deleted /c/.git/packed-refs']);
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

describe('the watchers the host lists', () => {
  beforeEach(() => host.reset());

  it('lists the pattern of each watcher that was made and not disposed, so that a test can say there are none', () => {
    expect(host.watcherPatterns).toEqual([]);
    const watcher = vscode.workspace.createFileSystemWatcher('**/z-tickets/**');
    vscode.workspace.createFileSystemWatcher(new vscode.RelativePattern('/c/.git', 'packed-refs'));
    expect(host.watcherPatterns).toEqual(['**/z-tickets/**', 'packed-refs']);
    watcher.dispose();
    expect(host.watcherPatterns).toEqual(['packed-refs']);
  });
});
