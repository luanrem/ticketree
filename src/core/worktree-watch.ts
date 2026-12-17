/**
 * The folders of one worktree that a watcher must hear: the worktree itself, and the two folders of git that change when something is
 * committed, pushed or fetched. A worktree has a `.git` file, not a folder, so git is the one that says where its folders are. A folder
 * git could not tell is undefined: the worktree is still watched, and the window getting the focus back still reads it.
 */
export interface WorktreeFolders {
  path: string;
  /** The folder of git that is the worktree's own: its `HEAD`, its index and its log. */
  gitDir: string | undefined;
  /** The folder of git that the clone shares among its worktrees: the refs and `packed-refs`. */
  commonDir: string | undefined;
}

/** A folder to watch and the glob, relative to it, of what to hear there. */
export interface WatchTarget {
  base: string;
  pattern: string;
}

/** What of the own folder of git a commit, a switch, a stage or a merge that stops writes. The rest of it is not the state of the worktree. */
const OWN_GIT_ENTRIES = ['HEAD', 'index', 'MERGE_HEAD', 'logs'];
/** What of the shared folder of git a commit, a push or a fetch writes. The objects stay out: they change in every one of them and say nothing the refs do not. */
const SHARED_GIT_ENTRIES = ['refs', 'packed-refs'];

const OWN_GIT_PATTERN = `{HEAD,index,MERGE_HEAD,logs/**}`;
const SHARED_GIT_PATTERN = `{refs/**,packed-refs}`;

/** The first entry of `path` below `folder`, or undefined when `path` is not below it (the folder itself is not below it). */
function entryBelow(folder: string, path: string): string | undefined {
  const prefix = `${folder.replace(/\/+$/, '')}/`;
  return path.startsWith(prefix) ? path.slice(prefix.length).split('/')[0] : undefined;
}

/** Whether `path` is the worktree or something of its files. In a clone's own worktree `.git` is a folder, and what is inside it is for git folders to say. */
function isInside(worktree: string, path: string): boolean {
  if (path === worktree) return true;
  const entry = entryBelow(worktree, path);
  return entry !== undefined && (entry !== '.git' || path === `${worktree}/.git`);
}

/** The worktrees that hold the file or folder `changed`, in the order of `known`: a notice in the git folders is no file of a worktree. */
export function worktreesOfFile(changed: string, known: readonly WorktreeFolders[]): string[] {
  return known.filter(({ path }) => isInside(path, changed)).map(({ path }) => path);
}

/**
 * The worktrees to read again for a notice of the watcher on `changed`, in the order of `known`:
 *
 * - inside a worktree: that worktree;
 * - in the own folder of git of a worktree (its `HEAD`, index, `MERGE_HEAD` and log): that worktree;
 * - in the refs the clone shares (`refs`, `packed-refs`): every worktree of that clone;
 * - anywhere else, the objects of git among it: none.
 */
export function worktreesToRead(changed: string, known: readonly WorktreeFolders[]): string[] {
  return known
    .filter(({ path, gitDir, commonDir }) => {
      if (isInside(path, changed)) return true;
      const own = gitDir === undefined ? undefined : entryBelow(gitDir, changed);
      if (own !== undefined && OWN_GIT_ENTRIES.includes(own)) return true;
      const shared = commonDir === undefined ? undefined : entryBelow(commonDir, changed);
      return shared !== undefined && SHARED_GIT_ENTRIES.includes(shared);
    })
    .map(({ path }) => path);
}

/**
 * What to watch for these worktrees, each folder once: a worktree, its own folder of git and the shared folder of its clone, with the
 * patterns that cover exactly what `worktreesToRead` reads for. The bases can be outside the workspace: a clone may live anywhere.
 */
export function worktreeWatchTargets(known: readonly WorktreeFolders[]): WatchTarget[] {
  const targets = new Map<string, WatchTarget>();
  for (const { path, gitDir, commonDir } of known) {
    const wanted: WatchTarget[] = [{ base: path, pattern: '**' }];
    if (gitDir !== undefined) wanted.push({ base: gitDir, pattern: OWN_GIT_PATTERN });
    if (commonDir !== undefined) wanted.push({ base: commonDir, pattern: SHARED_GIT_PATTERN });
    for (const target of wanted) targets.set(`${target.base}\n${target.pattern}`, target);
  }
  return [...targets.values()];
}
