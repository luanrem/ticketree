import type { ChangedFile } from './ports.ts';

/** The command of the button `Open diff` and of the click on a changed file; it takes the row. The title is the tooltip of the button (DESIGN.md C4). */
export const OPEN_DIFF = { command: 'ticketree.openDiff', title: 'Open diff' } as const;

/** The scheme of the addresses of the left side of a diff, which a read-only file system of the extension answers (docs/reference/settings.md). */
export const LEFT_SCHEME = 'ticketree-commit';

/** The left side of a diff: what the last commit has of the file, or nothing, for a file the last commit does not have. */
export type DiffLeft = { kind: 'empty' } | { kind: 'lastCommit'; path: string };

/** What the editor of a changed file compares. Facts only: the thin layer turns them into addresses and asks VS Code. */
export interface FileDiff {
  /** The folder of the worktree, where git is asked for the last commit. */
  worktree: string;
  left: DiffLeft;
  /** The path of the file the right side shows, relative to the repo. */
  path: string;
  /** The absolute path of that file in the worktree, the right side, which the user may edit. */
  right: string;
  title: string;
}

// Codes of `status` with a file that two sides changed, which a conflict leaves for the person to solve.
const UNMERGED = new Set(['DD', 'AU', 'UD', 'UA', 'DU', 'AA', 'UU']);

/**
 * What the diff of a changed file compares, from the code of `status` and nothing else: asking git whether the last commit has the file would
 * fail with exit 128, like any other failure. A file that is only changed, in the last commit and on the disk, has the last commit on the left; a
 * new file, staged or not, has nothing on the left. A deleted, renamed or conflicted file has no diff yet.
 */
export function fileDiffOf(worktree: string, shortKey: string, file: ChangedFile): FileDiff | undefined {
  const { code, path } = file;
  if (UNMERGED.has(code) || /[DRC]/.test(code)) return undefined;
  const name = path.split('/').pop() ?? path;
  return {
    worktree,
    left: code === '??' || code.includes('A') ? { kind: 'empty' } : { kind: 'lastCommit', path },
    path,
    right: `${worktree}/${path}`,
    title: `${name} · ${shortKey} (last commit ↔ disk)`,
  };
}

/** The address of the left side. It ends with the path of the file, so that the editor knows the language; the query is the worktree, and an empty side has none. */
export function leftAddress(diff: FileDiff): { scheme: string; path: string; query: string } {
  if (diff.left.kind === 'empty') return { scheme: LEFT_SCHEME, path: `/${diff.path}`, query: '' };
  return { scheme: LEFT_SCHEME, path: `/${diff.left.path}`, query: diff.worktree };
}

/** What an address of the left side asks for: nothing, or a file of the last commit of a worktree. */
export type LeftRequest = { kind: 'empty' } | { kind: 'lastCommit'; worktree: string; path: string };

/** What an address of the left side asks for; undefined for an address that is not one of those the extension makes. */
export function leftOf(address: { scheme: string; path: string; query: string }): LeftRequest | undefined {
  const path = address.path.replace(/^\//, '');
  if (address.scheme !== LEFT_SCHEME || path === '') return undefined;
  return address.query === '' ? { kind: 'empty' } : { kind: 'lastCommit', worktree: address.query, path };
}
