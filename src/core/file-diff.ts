import type { ChangedFile } from './ports.ts';
import { SHOW_OUTPUT, type Warning } from './warning.ts';

/** The command of the button `Open diff` and of the click on a changed file; it takes the row. The title is the tooltip of the button (DESIGN.md C4). */
export const OPEN_DIFF = { command: 'ticketree.openDiff', title: 'Open diff' } as const;

/** The scheme of the addresses of the left side of a diff, which a read-only file system of the extension answers (docs/reference/settings.md). */
export const LEFT_SCHEME = 'ticketree-commit';

/** The left side of a diff: what the last commit has of the file, or nothing, for a file the last commit does not have. */
export type DiffLeft = { kind: 'empty' } | { kind: 'lastCommit'; path: string };

/** The right side of a diff: the file as the disk has it, or nothing, for a file that is not on the disk any more. */
export type DiffRight = { kind: 'disk'; path: string } | { kind: 'empty' };

/** What the editor of a changed file compares. Facts only: the thin layer turns them into addresses and asks VS Code. */
export interface FileDiff {
  /** The folder of the worktree, where git is asked for the last commit. */
  worktree: string;
  left: DiffLeft;
  /** The path of the file the row has, relative to the repo: the new name of a renamed file. */
  path: string;
  /** The file the right side shows, with its absolute path in the worktree, which the user may edit; or nothing, for a deleted file. */
  right: DiffRight;
  title: string;
  /** The name of the repo and the short key of the Sub-task, for the notice of a diff that could not be opened. */
  repo: string;
  shortKey: string;
}

/** The copy of a repo a changed file is in: the folder of its worktree, the short key of its Sub-task, its name on the screen (`copyNameOf`) and its repo. */
export interface DiffCopy {
  worktree: string;
  shortKey: string;
  name: string;
  repo: string;
}

// Codes of `status` with a file that two sides changed, which a conflict leaves for the person to solve.
const UNMERGED = new Set(['DD', 'AU', 'UD', 'UA', 'DU', 'AA', 'UU']);

/**
 * What the diff of a changed file compares, from the code of `status` and nothing else: asking git whether the last commit has the file would
 * fail with exit 128, like any other failure. The last commit is on the left, by the old path for a renamed file, except for a file that is new,
 * staged or not, which has nothing on the left. The disk is on the right, except for a file that is deleted, which has nothing on the right.
 * A conflicted file and a copied file have no diff yet: the spec does not say which side a copy has. The title has the name of the copy; the notice of a diff that does not open, its repo and short key.
 */
export function fileDiffOf({ worktree, shortKey, name: copyName, repo }: DiffCopy, file: ChangedFile): FileDiff | undefined {
  const { code, path, oldPath } = file;
  if (UNMERGED.has(code) || code.includes('C')) return undefined;
  const name = path.split('/').pop() ?? path;
  const isNew = code === '??' || code.includes('A');
  return {
    worktree,
    left: isNew ? { kind: 'empty' } : { kind: 'lastCommit', path: code.includes('R') && oldPath !== undefined ? oldPath : path },
    path,
    right: code.includes('D') ? { kind: 'empty' } : { kind: 'disk', path: `${worktree}/${path}` },
    title: `${name} · ${copyName} (last commit ↔ disk)`,
    repo,
    shortKey,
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

/** What the right side of a diff is asked for: the file on the disk, or an address of the empty side, which the same file system answers. */
export type RightAddress = { kind: 'disk'; path: string } | { kind: 'empty'; address: { scheme: string; path: string; query: string } };

/** The address of the right side. The empty side ends with the path of the file too, so that the editor knows the language. */
export function rightAddress(diff: FileDiff): RightAddress {
  if (diff.right.kind === 'disk') return diff.right;
  return { kind: 'empty', address: { scheme: LEFT_SCHEME, path: `/${diff.path}`, query: '' } };
}

/** The notice (DESIGN.md C11) for a diff whose left side could not be read; `detail` is the first line of the error of git. */
export function unreadableDiff(diff: FileDiff, detail: string): Warning {
  return {
    text: `Could not open the diff of ${diff.path} in ${diff.repo} (${diff.shortKey}).`,
    button: SHOW_OUTPUT,
    outputLine: `${diff.worktree}: ${detail}`,
  };
}
