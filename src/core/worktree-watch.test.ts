import { describe, expect, it } from 'vitest';
import { globMatches } from '../../sim/vscode/glob.ts';
import { worktreeWatchTargets, worktreesOfFile, worktreesToRead, type WorktreeFolders } from './worktree-watch.ts';

const BILLING = '/workspace/z-tickets/ACME-100/ACME-101/billing-api';
const WEB_APP = '/workspace/z-tickets/ACME-200/ACME-201/web-app';
const WEB_APP_SECOND = '/workspace/z-tickets/ACME-300/ACME-301/web-app';

// Two Sub-tasks of the same clone, and one of another clone, with the clones next to the Stories folder as in the sandbox.
const FOLDERS: WorktreeFolders[] = [
  { path: BILLING, gitDir: '/workspace/billing-api/.git/worktrees/billing-api', commonDir: '/workspace/billing-api/.git' },
  { path: WEB_APP, gitDir: '/workspace/web-app/.git/worktrees/web-app', commonDir: '/workspace/web-app/.git' },
  { path: WEB_APP_SECOND, gitDir: '/workspace/web-app/.git/worktrees/web-app1', commonDir: '/workspace/web-app/.git' },
];

describe('which worktrees a notice of the watcher asks to read again', () => {
  it('reads only the worktree that holds the path, for a file inside it', () => {
    expect(worktreesToRead(`${BILLING}/src/late-fee.ts`, FOLDERS)).toEqual([BILLING]);
  });

  it('reads the worktree for a notice on its own folder or on its .git entry', () => {
    expect(worktreesToRead(BILLING, FOLDERS)).toEqual([BILLING]);
    expect(worktreesToRead(`${BILLING}/.git`, FOLDERS)).toEqual([BILLING]);
  });

  it.each(['HEAD', 'index', 'MERGE_HEAD', 'logs/HEAD', 'logs/refs/heads/ACME-101-late-fee'])('reads only the worktree whose own git folder holds %s', (inside) => {
    expect(worktreesToRead(`/workspace/web-app/.git/worktrees/web-app/${inside}`, FOLDERS)).toEqual([WEB_APP]);
  });

  it.each(['refs/heads/ACME-201-invoice-filters', 'refs/remotes/origin/main', 'refs/tags/v1', 'packed-refs'])(
    'reads every worktree of the clone for a notice on the shared %s, and no worktree of another clone',
    (inside) => {
      expect(worktreesToRead(`/workspace/web-app/.git/${inside}`, FOLDERS)).toEqual([WEB_APP, WEB_APP_SECOND]);
    },
  );

  it('reads nothing for a notice on the objects of git, shared or of a worktree', () => {
    expect(worktreesToRead('/workspace/web-app/.git/objects/ab/cdef', FOLDERS)).toEqual([]);
    expect(worktreesToRead('/workspace/web-app/.git/worktrees/web-app/objects/ab/cdef', FOLDERS)).toEqual([]);
  });

  it('reads nothing for a notice outside every worktree and every git folder', () => {
    expect(worktreesToRead('/workspace/src/index.ts', FOLDERS)).toEqual([]);
    expect(worktreesToRead('/elsewhere/billing-api/src/late-fee.ts', FOLDERS)).toEqual([]);
    expect(worktreesToRead('/workspace/billing-api/src/late-fee.ts', FOLDERS)).toEqual([]);
  });

  it('reads nothing for a notice on the shared git folder files that no worktree reads, such as the config', () => {
    expect(worktreesToRead('/workspace/web-app/.git/config', FOLDERS)).toEqual([]);
    expect(worktreesToRead('/workspace/web-app/.git/FETCH_HEAD', FOLDERS)).toEqual([]);
  });

  it('does not take a folder whose name only starts like a worktree for that worktree', () => {
    expect(worktreesToRead(`${BILLING}-old/src/index.ts`, FOLDERS)).toEqual([]);
    expect(worktreesToRead('/workspace/web-app/.git/worktrees/web-app-other/HEAD', FOLDERS)).toEqual([]);
    expect(worktreesToRead('/workspace/web-app/.git/refs-old/x', FOLDERS)).toEqual([]);
  });

  it('reads the worktree for its own git folder and for the shared refs when its git folder is the shared one', () => {
    const main: WorktreeFolders[] = [{ path: '/clone', gitDir: '/clone/.git', commonDir: '/clone/.git' }];
    expect(worktreesToRead('/clone/.git/index', main)).toEqual(['/clone']);
    expect(worktreesToRead('/clone/.git/refs/heads/main', main)).toEqual(['/clone']);
    expect(worktreesToRead('/clone/.git/objects/ab/cdef', main)).toEqual([]);
  });

  it('still reads a worktree whose git folders git could not tell, for a file inside it', () => {
    const unknown: WorktreeFolders[] = [{ path: BILLING, gitDir: undefined, commonDir: undefined }];
    expect(worktreesToRead(`${BILLING}/src/late-fee.ts`, unknown)).toEqual([BILLING]);
    expect(worktreesToRead('/workspace/billing-api/.git/refs/heads/main', unknown)).toEqual([]);
  });

  it('reads nothing when no worktree is known', () => {
    expect(worktreesToRead(`${BILLING}/src/late-fee.ts`, [])).toEqual([]);
  });
});

describe('which worktrees a notice of the watcher says had a file changed', () => {
  it('gives the worktree that holds the path, for a file inside it, and only that one', () => {
    expect(worktreesOfFile(`${BILLING}/src/late-fee.ts`, FOLDERS)).toEqual([BILLING]);
  });

  it('gives none for a notice in the git folders, shared or of a worktree, which are not files of a worktree', () => {
    expect(worktreesOfFile('/workspace/web-app/.git/worktrees/web-app/HEAD', FOLDERS)).toEqual([]);
    expect(worktreesOfFile('/workspace/web-app/.git/refs/heads/ACME-201-invoice-filters', FOLDERS)).toEqual([]);
    expect(worktreesOfFile('/workspace/web-app/.git/packed-refs', FOLDERS)).toEqual([]);
  });

  it('gives none for a path outside every worktree, and for a folder whose name only starts like a worktree', () => {
    expect(worktreesOfFile('/workspace/billing-api/src/late-fee.ts', FOLDERS)).toEqual([]);
    expect(worktreesOfFile(`${BILLING}-old/src/index.ts`, FOLDERS)).toEqual([]);
  });

  it('gives the worktree for a notice on its own folder', () => {
    expect(worktreesOfFile(BILLING, FOLDERS)).toEqual([BILLING]);
  });
});

describe('what the watchers of the worktrees cover', () => {
  /** Whether some target of the folders hears a notice on this path: the path is under its base and matches its pattern. */
  const hears = (path: string, folders = FOLDERS): boolean =>
    worktreeWatchTargets(folders).some(({ base, pattern }) => path.startsWith(`${base}/`) && globMatches(pattern, path.slice(base.length + 1)));

  it('has a target for each worktree, for each own git folder and once for each clone', () => {
    expect(worktreeWatchTargets(FOLDERS).map(({ base }) => base)).toEqual([
      BILLING,
      '/workspace/billing-api/.git/worktrees/billing-api',
      '/workspace/billing-api/.git',
      WEB_APP,
      '/workspace/web-app/.git/worktrees/web-app',
      '/workspace/web-app/.git',
      WEB_APP_SECOND,
      '/workspace/web-app/.git/worktrees/web-app1',
    ]);
  });

  it('hears every path that makes a worktree be read again, and no path that does not', () => {
    const paths = [
      `${BILLING}/src/late-fee.ts`,
      `${BILLING}/.git`,
      '/workspace/web-app/.git/worktrees/web-app/HEAD',
      '/workspace/web-app/.git/worktrees/web-app/index',
      '/workspace/web-app/.git/worktrees/web-app/logs/HEAD',
      '/workspace/web-app/.git/refs/heads/ACME-201-invoice-filters',
      '/workspace/web-app/.git/refs/remotes/origin/main',
      '/workspace/web-app/.git/packed-refs',
      '/workspace/web-app/.git/objects/ab/cdef',
      '/workspace/web-app/.git/config',
      '/workspace/web-app/.git/worktrees/web-app/objects/ab/cdef',
      '/workspace/src/index.ts',
    ];
    for (const path of paths) expect(hears(path), path).toBe(worktreesToRead(path, FOLDERS).length > 0);
  });

  it('hears the MERGE_HEAD of the own git folder of a worktree, which a merge started or ended outside the extension writes or deletes', () => {
    expect(hears('/workspace/web-app/.git/worktrees/web-app/MERGE_HEAD')).toBe(true);
  });

  it('does not watch a git folder git could not tell, and still watches the worktree', () => {
    const unknown: WorktreeFolders[] = [{ path: BILLING, gitDir: undefined, commonDir: undefined }];
    expect(worktreeWatchTargets(unknown).map(({ base }) => base)).toEqual([BILLING]);
  });
});
