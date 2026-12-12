import { GIT_FAILED } from './first-line.ts';
import type { FetchResult, UnshallowResult } from './ports.ts';

/** A repo whose last fetch in this window failed, as the Sync remembers it. Nothing here is written anywhere: a reload forgets it. */
export interface NoAccess {
  /** The folder where the fetch ran: the Reference, or else the first worktree. */
  folder: string;
  /** The first line of the error, with no secret in it. It is what the tooltips and the output channel show. */
  detail: string;
  /** All of the error, with no secret in it. It is what the Diagnose shows. */
  output: string;
}

/** The scheme, `://` and everything up to the last `@` that comes before the first `/` or space: the user and the password of an address. */
const ADDRESS_WITH_USER = /\b([a-z][a-z0-9+.-]*:\/\/)[^\s/]*@/gi;

/**
 * The text of an error of git with the user and the password of every address taken out (`https://x:segredo@host/r.git` is `https://host/r.git`), so that no
 * tooltip and no line of the output channel shows a token. Text with no such address is the same.
 */
export function withoutSecret(text: string): string {
  return text.replace(ADDRESS_WITH_USER, '$1');
}

/**
 * What is known of the repos that have no access, after the fetch of one repo: a fetch that failed puts it there with its error, a fetch that worked takes it
 * out, and one that found the lock of another fetch says nothing about access, so the repo stays as it was. The map that was given is not changed; when nothing changes,
 * it is the one that comes back. The errors are as the queue gave them, with no secret in them.
 */
export function noAccessAfterFetch(known: ReadonlyMap<string, NoAccess>, repo: { name: string; folder: string }, fetch: FetchResult): ReadonlyMap<string, NoAccess> {
  if (fetch.kind === 'locked') return known;
  if (fetch.kind === 'fetched') {
    if (!known.has(repo.name)) return known;
    const next = new Map(known);
    next.delete(repo.name);
    return next;
  }
  const before = known.get(repo.name);
  if (before?.folder === repo.folder && before.detail === fetch.detail && before.output === fetch.output) return known;
  return new Map(known).set(repo.name, { folder: repo.folder, detail: fetch.detail, output: fetch.output });
}

/**
 * What is known of the repos that have no access, after an Unshallow of one repo: one that worked takes it out, because the remote answered, as a fetch that worked does.
 * One that failed, or that found the lock of another fetch, changes nothing, and so gives back the very map it was given.
 */
export function noAccessAfterUnshallow(known: ReadonlyMap<string, NoAccess>, repo: string, result: UnshallowResult): ReadonlyMap<string, NoAccess> {
  if (result.kind !== 'unshallowed' || !known.has(repo)) return known;
  const next = new Map(known);
  next.delete(repo);
  return next;
}

/** The command of the button `Diagnose`, on the `referenceAlert.noAccess` row; it takes the row, whose label is the repo. The title is the tooltip of the button (DESIGN.md C4). */
export const DIAGNOSE = { command: 'ticketree.diagnose', title: 'Diagnose' } as const;

/** The command that the Sync runs in every repo, which is the one the Diagnose says failed (docs/reference/git-commands.md). */
const FETCH_COMMAND = 'git fetch --prune origin';

/**
 * The lines that the button "Diagnose" writes at the end of the output channel for a repo with no access (DESIGN.md C11): the repo, the folder where the fetch ran,
 * the command, and the whole error of the last fetch that failed, one line for each of its lines. The error is cleaned of secret again, though the queue already did it,
 * so that no way of getting here shows a user, a password or a token. The account that the environment uses is not shown. An error with no text, from a git that said nothing, is the line `git failed`.
 */
export function diagnoseBlock(repo: string, noAccess: NoAccess): string[] {
  const error = withoutSecret(noAccess.output).split(/\r?\n/);
  while (error.at(-1)?.trim() === '') error.pop();
  return [`Diagnose ${repo}`, `Folder: ${noAccess.folder}`, `Command: ${FETCH_COMMAND}`, ...(error.length > 0 ? error : [GIT_FAILED])];
}
