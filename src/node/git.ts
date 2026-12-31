import { execFile } from 'node:child_process';
import { readdir, realpath, rm, stat } from 'node:fs/promises';
import { dirname } from 'node:path';
import { promisify } from 'node:util';
import type { CallEnvironmentSource, Credential } from '../core/call-environment.ts';
import { conflictedFiles } from '../core/conflicted-file.ts';
import { GIT_FAILED } from '../core/git-failed.ts';
import { LOCKFILE_COMMANDS } from '../core/install.ts';
import type { AbortMergeResult, AddWorktreeResult, AdvanceResult, BranchMessagesReading, BranchReading, ChangedFile, CloneFolderReading, CommittedFileReading, CommitResult, ConflictPreviewResult, FetchResult, FinishMergeResult, GitPort, IgnoredFilesReading, LastFetchReading, LocalBranchesReading, MergeDefaultResult, PrepareBranchResult, PullResult, PushResult, ReferenceReading, RemoteBranchesReading, RemovalResult, SafeBranchDeletion, UndoMergeResult, UnshallowResult, WorktreeGitFoldersReading, WorktreeRootReading, WorktreeStatus } from '../core/ports.ts';
import { askCallSource } from './call-source.ts';

const run = promisify(execFile);

/**
 * How long each request may take before it is stopped (DESIGN.md C11), in one place so that a test reads them: a fetch and the advance of a Reference 2 minutes, the calculation of the preview
 * of a conflict 30 seconds, the Unshallow 30 minutes, all of its commands together, and the search of the branches of the remote of the Start 30 seconds. The text of a failure says it in
 * minutes or in seconds, whatever the limit a test gives.
 */
export const DEFAULT_TIMEOUTS_MS = { fetch: 2 * 60 * 1000, preview: 30 * 1000, advance: 2 * 60 * 1000, unshallow: 30 * 60 * 1000, remoteBranches: 30 * 1000 };
/** The fetch and the advance of a Reference say the same text, so that the case is known without learning another. */
const TIMED_OUT = 'timed out after 2 minutes';
/** The preview of a conflict and the search of the branches of the remote say the same text, as they have the same limit. */
const PREVIEW_TIMED_OUT = 'timed out after 30 seconds';
const UNSHALLOW_TIMED_OUT = 'timed out after 30 minutes';

/**
 * What git says when a fetch finds the lock of another fetch in the same repo, as the autofetch of the Git of VS Code leaves it: the update of a ref fails with
 * `error: cannot lock ref '...': Unable to create '....lock': File exists.` (docs/reference/git-commands.md). The lock is in the text, and in no exit code.
 */
const LOCKED = /Unable to create '[^']*\.lock': File exists/;

/** The line of fetch that `git remote set-branches --add origin <branch>` writes in the configuration of the clone. */
function fetchLineOf(branch: string): string {
  return `+refs/heads/${branch}:refs/remotes/origin/${branch}`;
}

interface GitFailure {
  /** The exit code of git; a text like `ENOENT` when git could not be started. */
  code?: number | string;
  /** Set when the process was stopped by the limit of time. */
  killed?: boolean;
  stderr?: string;
  message?: string;
}

function firstLine(text: string | undefined): string {
  return (text ?? '').trim().split(/\r?\n/)[0]?.trim() ?? '';
}

/**
 * Whether git never started: the code is then a text of the system, like `ENOENT`, and the message says why. The message of a git that ran and failed is the line that Node
 * makes of the whole command (`Command failed: git …`), which is no reason and is never shown.
 */
function notStarted(failure: GitFailure): boolean {
  return typeof failure.code === 'string';
}

/** The first line with text of what git said when it failed; of a git that never started, the first line of the message of the system; of a git that said nothing, `git failed`. */
function describeFailure(error: unknown): string {
  const failure = error as GitFailure;
  return firstLine(failure.stderr) || (notStarted(failure) ? firstLine(failure.message) : '') || GIT_FAILED;
}

/** All of what git said when it failed, trimmed; of a git that never started, the message of the system; of a git that said nothing, nothing. */
function describeFailureInFull(error: unknown): string {
  const failure = error as GitFailure;
  return (failure.stderr ?? '').trim() || (notStarted(failure) ? (failure.message ?? '').trim() : '');
}

/** What a guarded request gives: git worked, with what it wrote, or it failed with `error`, and `timedOut` says whether it was the limit of time that stopped it. */
type GuardedAnswer =
  | { kind: 'done'; stdout: string }
  // `credential` is the one of the source for that call, and none when there was no source, or it failed and git did not run.
  | { kind: 'failed'; timedOut: boolean; error: unknown; credential?: Credential };

/**
 * The files of `status --porcelain -z`: each entry is `XY path` ended by NUL. A rename or a copy is followed by one more entry, the path it
 * came from (`R  new\0old\0`). `-z` keeps a name as it is, with no quotes and no codes for a space or an accent.
 */
function parseChangedFiles(output: string): ChangedFile[] {
  const entries = output.split('\0');
  const files: ChangedFile[] = [];
  for (let index = 0; index < entries.length; index++) {
    const entry = entries[index] ?? '';
    // The last entry is empty, after the final NUL; a line is two letters, a space and a path.
    if (entry.length < 4) continue;
    const code = entry.slice(0, 2);
    const moved = code.includes('R') || code.includes('C');
    files.push({ path: entry.slice(3), oldPath: moved ? entries[++index] : undefined, code });
  }
  return files;
}

/** Whether the path is a folder. A path that is missing, or below a file, is no folder; any other failure is thrown. */
async function isFolder(path: string): Promise<boolean> {
  try {
    return (await stat(path)).isDirectory();
  } catch (error) {
    const code = (error as { code?: string }).code;
    if (code === 'ENOENT' || code === 'ENOTDIR') return false;
    throw error;
  }
}

/** Whether the path is a file. A path that is missing, or below a file, is no file; any other failure is thrown. */
async function isFile(path: string): Promise<boolean> {
  return stat(path).then((found) => found.isFile(), ignoreMissing(false));
}

/** For `.catch`: a file or folder that is not there gives `fallback`; any other failure goes up. */
function ignoreMissing<T>(fallback: T): (error: unknown) => T {
  return (error) => {
    const code = (error as { code?: string }).code;
    if (code === 'ENOENT' || code === 'ENOTDIR') return fallback;
    throw error;
  };
}

/**
 * `git` on this machine. `environment` is asked at each call, of every kind, and gives the environment git runs with; when it fails, the call fails with the first line of its error and git
 * does not run. With no `environment`, `env` is the environment of every call, the one of the process unless a test gives another: the tests pass one that leaves the machine's git configuration out.
 * `fetchTimeoutMs` is how long a fetch may take, 2 minutes unless a test makes it short; `previewTimeoutMs` is how long the calculation of a preview may take, 30 seconds likewise;
 * `advanceTimeoutMs` is how long the advance of a Reference may take, 2 minutes likewise; `unshallowTimeoutMs` is how long the Unshallow may take, all of its commands together,
 * 30 minutes likewise; `remoteBranchesTimeoutMs` is how long the search of the branches of the remote may take, 30 seconds likewise.
 */
export function createNodeGit(
  options: { environment?: CallEnvironmentSource; env?: NodeJS.ProcessEnv; fetchTimeoutMs?: number; previewTimeoutMs?: number; advanceTimeoutMs?: number; unshallowTimeoutMs?: number; remoteBranchesTimeoutMs?: number } = {},
): GitPort {
  /**
   * The environment of this call, and the credential that goes with it, from the source when there is one (`askCallSource`). A source that fails gives a failure shaped like one of git, whose error output is the first line of its error, so that every
   * request tells it as it tells a failure of git: git did not run, and the reason is the line.
   */
  const callOf = (): { environment: NodeJS.ProcessEnv; credential?: Credential } => {
    const call = askCallSource(options);
    if (call.kind === 'failed') throw Object.assign(new Error('The environment of the call could not be read.'), { stderr: call.reason });
    return call;
  };

  // The limit of output that Node puts on a child process (1 MB) is lifted: a big output is not a failure of the repo. The status of a worktree with thousands of new files, or the
  // merge of a Reference thousands of files behind, writes more than that, and the cut would read as a failure of git, with an error that git never wrote.
  const git = async (cwd: string, ...args: string[]): Promise<string> => {
    const { stdout } = await run('git', args, { cwd, env: callOf().environment, maxBuffer: Infinity });
    return stdout;
  };

  /** Like `git`, with the output as bytes: a file is not always text, and text decoding would scramble the rest. `adjust` makes the environment of this command alone from the one of the call. */
  const gitBytes = async (cwd: string, adjust: (environment: NodeJS.ProcessEnv) => NodeJS.ProcessEnv, ...args: string[]): Promise<Uint8Array> => {
    try {
      // A file may be as big as the repo allows, so the limit of the output is lifted.
      const { stdout } = await run('git', args, { cwd, env: adjust(callOf().environment), encoding: 'buffer', maxBuffer: Infinity });
      return new Uint8Array(stdout);
    } catch (error) {
      // With the output as bytes the message comes as bytes too; the failure goes up with it as text, like that of `git`.
      const failure = error as { stderr?: Buffer | string };
      failure.stderr = failure.stderr?.toString();
      throw error;
    }
  };

  /**
   * A request with the guards of the requests that change a repo or ask its remote, in one place so that none of them is without one: git never stops to ask for a user or a
   * password, whatever the environment says, and a big output is not a failure. `timeoutMs` is how long git may take before it is stopped; with none it has no limit.
   */
  const guarded = async (cwd: string, args: string[], timeoutMs?: number): Promise<GuardedAnswer> => {
    let credential: Credential | undefined;
    try {
      const call = callOf();
      credential = call.credential;
      const { stdout } = await run('git', args, { cwd, env: { ...call.environment, GIT_TERMINAL_PROMPT: '0' }, maxBuffer: Infinity, timeout: timeoutMs ?? 0 });
      return { kind: 'done', stdout };
    } catch (error) {
      return { kind: 'failed', timedOut: (error as GitFailure).killed === true, error, ...(credential && { credential }) };
    }
  };

  /** Runs a git command that says "no" by exiting 1. Any other failure is a real one and goes up. */
  const gitOrExit1 = async (cwd: string, ...args: string[]): Promise<string | undefined> => {
    try {
      return await git(cwd, ...args);
    } catch (error) {
      if ((error as GitFailure).code === 1) return undefined;
      throw error;
    }
  };

  /**
   * The default branch of a clone. The clone says it itself (`origin/HEAD`); when it does not, it is `main` if the clone kept
   * `origin/main` from its last fetch, else `master` if it kept `origin/master`, and else none. Nothing here asks the remote.
   */
  const readDefaultBranch = async (cwd: string): Promise<string | undefined> => {
    // `-q` makes a missing or not symbolic `origin/HEAD` exit 1 with no message; without it the exit is 128, like a real failure.
    const head = await gitOrExit1(cwd, 'symbolic-ref', '-q', '--short', 'refs/remotes/origin/HEAD');
    // `origin/master` is the remote-tracking name; the default branch is what comes after the remote.
    const named = (head ?? '').trim().replace(/^origin\//, '');
    if (named !== '') return named;
    for (const candidate of ['main', 'master']) {
      // `show-ref --verify --quiet` exits 1 when the ref is not there.
      if ((await gitOrExit1(cwd, 'show-ref', '--verify', '--quiet', `refs/remotes/origin/${candidate}`)) !== undefined) return candidate;
    }
    return undefined;
  };

  const isWorktreeRoot = async (path: string): Promise<WorktreeRootReading> => {
    // From a subfolder `--show-toplevel` gives the folder above, so the folder is a root only when the answer is the folder itself.
    // It exits 128 for a bare repo, for the inside of a `.git` folder and for a fake `.git` outside a repo (docs/reference/git-commands.md).
    const answer = await git(path, 'rev-parse', '--show-toplevel').then(
      (stdout) => ({ stdout }),
      (error: unknown) => ({ error: error as GitFailure }),
    );
    if ('error' in answer) {
      // An exit code is git saying "no". Anything else means git did not run.
      return typeof answer.error.code === 'number' ? { root: false } : { root: false, problem: describeFailure(answer.error) };
    }
    const [top, here] = await Promise.all([realpath(answer.stdout.trim()), realpath(path)]);
    return { root: top === here };
  };

  const currentBranch = async (path: string): Promise<BranchReading> =>
    git(path, 'branch', '--show-current').then(
      (stdout) => {
        const name = stdout.trim();
        return name === '' ? { kind: 'detachedHead' } : { kind: 'branch', name };
      },
      (error: unknown) => ({ kind: 'failed', detail: describeFailure(error) }),
    );

  /** A count that git prints alone on its line (`rev-list --count`). */
  const count = (text: string): number => Number.parseInt(text.trim(), 10);

  return {
    isWorktreeRoot,

    currentBranch,

    async readReference(path): Promise<ReferenceReading> {
      // Git is asked only about a folder that is there: a missing folder would make it fail to start, and that would read as a git that
      // does not run, when the answer is simply that there is no clone.
      try {
        if (!(await isFolder(path))) return { kind: 'notARepo' };
        const top = await isWorktreeRoot(path);
        // The `problem` is git not running at all: that is a failure of the reading, not a folder that is no clone.
        if (top.problem !== undefined) return { kind: 'failed', detail: top.problem };
        if (!top.root) return { kind: 'notARepo' };
        const [branch, defaultBranch, status, shallow] = await Promise.all([
          git(path, 'branch', '--show-current'),
          readDefaultBranch(path),
          git(path, '--no-optional-locks', 'status', '--porcelain'),
          git(path, 'rev-parse', '--is-shallow-repository'),
        ]);
        const name = branch.trim();
        // Only on the default is a commit of the clone one that the Reference should not have; elsewhere it is already in alert. The second
        // number of `--left-right` is what HEAD has and the `origin/<default>` that the last fetch left does not.
        const localCommits =
          defaultBranch !== undefined && name === defaultBranch
            ? count((await git(path, 'rev-list', '--left-right', '--count', `origin/${defaultBranch}...HEAD`)).split(/\s+/)[1] ?? '0')
            : 0;
        return {
          kind: 'repo',
          branch: name === '' ? { kind: 'detachedHead' } : { kind: 'branch', name },
          defaultBranch,
          // The porcelain lists what changed, staged or not, and what is new and not ignored; a clean tree prints nothing.
          localChanges: status.trim() !== '',
          localCommits,
          shallow: shallow.trim() === 'true',
        };
      } catch (error) {
        return { kind: 'failed', detail: describeFailure(error) };
      }
    },

    async readWorktreeStatus(path): Promise<WorktreeStatus> {
      // Everything here reads what is on the disk, and nothing writes in the git folder: the only command that could, `status`, is told not to.
      try {
        const [branchText, defaultBranch, shallow, mergeHead, status, unpushed, committed, huskyGenerated, hooksPath, lockfiles] = await Promise.all([
          git(path, 'branch', '--show-current'),
          readDefaultBranch(path),
          git(path, 'rev-parse', '--is-shallow-repository'),
          // A merge stopped in the worktree leaves `MERGE_HEAD` in its own folder of git. `-q --verify` exits 1, with nothing, when it is not there.
          gitOrExit1(path, 'rev-parse', '-q', '--verify', 'MERGE_HEAD'),
          // One entry for each file. `--untracked-files=all` lists each file of a new folder, not the folder, and wins over the
          // `status.showUntrackedFiles` of the configuration.
          git(path, '--no-optional-locks', 'status', '--porcelain', '-z', '--untracked-files=all'),
          git(path, 'rev-list', '--count', 'HEAD', '--not', '--remotes=origin'),
          // One line for each of `.husky` and `node_modules` that the last commit has, with a file in it, and not the files inside: a `node_modules` in git may have thousands.
          // The paths are relative to the folder git runs in, which is the root of the worktree.
          git(path, 'ls-tree', '--name-only', 'HEAD', '--', '.husky', 'node_modules'),
          isFolder(`${path}/.husky/_`),
          // A worktree reads the configuration of its clone. It exits 1, with nothing, when the key is not set.
          gitOrExit1(path, 'config', '--get', 'core.hooksPath'),
          // The lockfiles are read from the disk, whether or not git follows them: the install command runs on what is there.
          Promise.all(LOCKFILE_COMMANDS.map(([lockfile]) => isFile(`${path}/${lockfile}`))).then((found) => LOCKFILE_COMMANDS.filter((_entry, index) => found[index]).map(([lockfile]) => lockfile)),
        ]);
        const name = branchText.trim();
        const inLastCommit = committed.split('\n');
        // The remote is asked in no way: a branch is on it when the last fetch left it among the refs of the clone.
        // `show-ref --verify --quiet` exits 1 when the ref is not there.
        const onRemote = name !== '' && (await gitOrExit1(path, 'show-ref', '--verify', '--quiet', `refs/remotes/origin/${name}`)) !== undefined;
        const [commits, behindDefault, behindRemote] = await Promise.all([
          // The commit the worktree is on and, with a default branch, the one of its `origin/<default>` as the last fetch left it: it reads refs and asks the remote nothing.
          git(path, 'rev-parse', 'HEAD', ...(defaultBranch === undefined ? [] : [`origin/${defaultBranch}`])),
          defaultBranch === undefined ? '0' : git(path, 'rev-list', '--left-right', '--count', `origin/${defaultBranch}...HEAD`).then((text) => text.split(/\s+/)[0] ?? '0'),
          onRemote ? git(path, 'rev-list', '--count', `HEAD..origin/${name}`) : '0',
        ]);
        const [commit = '', defaultCommit] = commits.trim().split('\n');
        return {
          kind: 'read',
          branch: name === '' ? { kind: 'detachedHead' } : { kind: 'branch', name },
          defaultBranch,
          commit,
          defaultCommit,
          behindDefault: count(behindDefault),
          behindRemote: count(behindRemote),
          unpushed: count(unpushed),
          localOnly: name !== '' && !onRemote,
          localChanges: parseChangedFiles(status),
          shallow: shallow.trim() === 'true',
          merging: mergeHead !== undefined,
          huskyCommitted: inLastCommit.includes('.husky'),
          huskyGenerated,
          hooksPath: hooksPath?.replace(/\n$/, ''),
          lockfiles,
          dependenciesCommitted: inLastCommit.includes('node_modules'),
        };
      } catch (error) {
        return { kind: 'failed', detail: describeFailure(error) };
      }
    },

    async readCommittedFile(worktree, path): Promise<CommittedFileReading> {
      // `cat-file` gives the object as it is stored, where `show` or a checkout would apply the filters of the repo. `HEAD:{path}` is read from
      // the root of the repo whatever the folder git runs in. It exits 128 for a path the last commit does not have, like any failure.
      // Only this reading asks git for English: the alpha warning tells "the last commit does not have it" from a failure by the words of the error. `LC_ALL=C` beats the
      // language of the machine. `LANGUAGE` is dropped because GNU gettext ignores it when the language is `C`, but another translation library may not; with a git that has no translation it changes nothing. The command is the same and every other git runs as the machine has it.
      return gitBytes(worktree, ({ LANGUAGE: _language, ...machine }) => ({ ...machine, LC_ALL: 'C' }), 'cat-file', 'blob', `HEAD:${path}`).then(
        (bytes): CommittedFileReading => ({ kind: 'bytes', bytes }),
        (error: unknown): CommittedFileReading => ({ kind: 'failed', detail: describeFailure(error) }),
      );
    },

    async fetch(folder): Promise<FetchResult> {
      // The environment decides nothing here: git never stops to ask for a user or a password, so a remote that wants one is a failure and the queue goes on.
      // A fetch that does not end is stopped by the limit of time, and that is a failure like the others: the queue goes on.
      // A fetch that writes a lot (thousands of new tags) is not cut by the limit of output of Node, which would look like the limit of time: only the limit of time ends it.
      const answer = await guarded(folder, ['fetch', '--prune', 'origin'], options.fetchTimeoutMs ?? DEFAULT_TIMEOUTS_MS.fetch);
      if (answer.kind === 'done') return { kind: 'fetched' };
      const credential = answer.credential ? { credential: answer.credential } : {};
      if (answer.timedOut) return { kind: 'failed', detail: TIMED_OUT, output: TIMED_OUT, ...credential };
      const output = describeFailureInFull(answer.error);
      if (LOCKED.test(output)) return { kind: 'locked', detail: describeFailure(answer.error), output };
      return { kind: 'failed', detail: describeFailure(answer.error), output, ...credential };
    },

    async previewConflicts(folder, { commit, defaultCommit }): Promise<ConflictPreviewResult> {
      // The two commits are the ones the reading of the worktree gave, so the answer is the one of that pair even if the worktree has moved since: `HEAD` and `origin/<default>` are not asked again.
      // `merge-tree --write-tree` merges the two commits in memory: it writes objects, which no watcher listens to, and leaves the files, the stage, the branch and `HEAD` alone.
      // It exits 0 for a merge with no conflict and 1 for one with; the files in conflict come after the first line, the tree. `-z` ends each name with a NUL, so that a path with a space
      // or an accent comes as it is, where git would quote it. Any other exit is a failure. As in the fetch, git never stops to ask for a user or a password, and a calculation
      // that does not end is stopped by the limit of time and fails: the row goes on without the preview.
      const answer = await guarded(folder, ['merge-tree', '--write-tree', '--name-only', '--no-messages', '-z', commit, defaultCommit], options.previewTimeoutMs ?? DEFAULT_TIMEOUTS_MS.preview);
      if (answer.kind === 'done') return { kind: 'clean' };
      if (answer.timedOut) return { kind: 'failed', detail: PREVIEW_TIMED_OUT };
      const failure = answer.error as GitFailure & { stdout?: string };
      if (failure.code !== 1) return { kind: 'failed', detail: describeFailure(failure) };
      const files = (failure.stdout ?? '').split('\0').slice(1).filter((name) => name !== '');
      if (files.length > 0) return { kind: 'conflict', files };
      // A commit that the clone does not have also ends with exit code 1, with nothing on the output and the error on stderr.
      return { kind: 'failed', detail: firstLine(failure.stderr) || 'git reported a conflict without naming a file' };
    },

    async advanceReference(folder, defaultBranch): Promise<AdvanceResult> {
      // `--ff-only` makes git refuse, with no change in the folder, anything that is not a straight move forward. `--no-autostash` wins over `merge.autoStash` and over `--autostash` in
      // `branch.<name>.mergeOptions`: with the autostash on, git would stash the change in the path, move the branch and pop the stash on top of the new commit.
      // The advance runs in the queue of the Sync, so it has the guards of the fetch: git never stops to ask for a user or a password (a `--filter=blob:none` clone needs the network to merge),
      // and a merge that does not end is stopped by the limit of time and fails like any other failure, so that the queue goes on. It also runs with no hooks, as `core.hooksPath=/dev/null`
      // points them to a folder with none: a `post-merge` that installs dependencies would hold the queue, in a folder that is only for reading. The Pull keeps the hooks and has no limit.
      // As in the fetch, only the limit of time ends it: a Reference thousands of files behind writes more than the limit of output of Node.
      const answer = await guarded(folder, ['-c', 'core.hooksPath=/dev/null', 'merge', '--ff-only', '--no-autostash', `origin/${defaultBranch}`], options.advanceTimeoutMs ?? DEFAULT_TIMEOUTS_MS.advance);
      if (answer.kind === 'done') return { kind: 'advanced' };
      return { kind: 'failed', output: answer.timedOut ? TIMED_OUT : describeFailureInFull(answer.error) };
    },

    async pull(folder): Promise<PullResult> {
      // The branch is asked now, at the click, and not taken from the last reading of the tree: the worktree may have changed since.
      // It is asked here and not with `currentBranch`: a failure gives all of the error, which is empty when git said nothing, and not its first line.
      const branch = await git(folder, 'branch', '--show-current').then(
        (stdout) => ({ name: stdout.trim() }),
        (error: unknown) => ({ error }),
      );
      if ('error' in branch) return { kind: 'failed', output: describeFailureInFull(branch.error) };
      if (branch.name === '') return { kind: 'failed', output: 'detached HEAD' };
      // As in the fetch, git never stops to ask for a user or a password. There is no limit of time: a merge that is cut in the middle leaves files half written, and the hooks of the repo
      // (`post-merge`) run as they do in a terminal. `--ff-only` makes git refuse, with no change in the folder, anything that is not a straight move forward,
      // and `--no-autostash` keeps it so when the autostash of the user's git is on.
      const answer = await guarded(folder, ['merge', '--ff-only', '--no-autostash', `origin/${branch.name}`]);
      if (answer.kind === 'done') return { kind: 'pulled' };
      return { kind: 'failed', output: describeFailureInFull(answer.error) };
    },

    async push(worktree, branch): Promise<PushResult> {
      // The branch is the one the confirmation showed, written in the command, so that what was confirmed is what goes, whatever the worktree is on by now. A name and nothing else: `-u`
      // makes the branch track the one of the same name on `origin`, and so mends a branch that tracked `origin/main`. The command has no `--force`, no `-f`, no `--force-with-lease`
      // and no refspec with `+`: a remote ahead is a refusal. As in the Pull, git never stops to ask for a user or a password, there is no limit of time, and the hooks of the repo
      // (`pre-push`) run as they do in a terminal.
      const answer = await guarded(worktree, ['push', '-u', 'origin', branch]);
      if (answer.kind === 'done') return { kind: 'done' };
      return { kind: 'failed', output: describeFailureInFull(answer.error) };
    },

    async mergeDefault(folder, defaultBranch): Promise<MergeDefaultResult> {
      // As in the Pull, git never stops to ask for a user or a password, there is no limit of time, and the hooks of the repo run. `--no-autostash` keeps git from putting away, and
      // back, a local change that came after the reading of the click, when the autostash of the user's git is on: git refuses it instead.
      const answer = await guarded(folder, ['merge', '--no-edit', '--no-autostash', `origin/${defaultBranch}`]);
      if (answer.kind === 'done') return { kind: 'merged' };
      const output = [describeFailureInFull(answer.error)];
      // What git left is read again: a merge stopped in conflict, one whose commit a hook refused, or none. A reading that fails leaves it unknown, and what git said of it goes
      // to the end of `output`, so that it reaches the channel.
      const reading = <T>(promise: Promise<T>): Promise<T | undefined> =>
        promise.catch((error: unknown) => {
          output.push(describeFailureInFull(error) || GIT_FAILED);
          return undefined;
        });
      const merging = await reading(gitOrExit1(folder, 'rev-parse', '-q', '--verify', 'MERGE_HEAD').then((head) => head !== undefined));
      const conflicted = merging
        ? await reading(git(folder, '--no-optional-locks', 'status', '--porcelain', '-z', '--untracked-files=no').then((status) => conflictedFiles(parseChangedFiles(status)).length > 0))
        : merging;
      return { kind: 'failed', output: output.filter((text) => text !== '').join('\n'), merging, conflicted };
    },

    async abortMerge(folder): Promise<AbortMergeResult> {
      // As in the Pull, git never stops to ask for a user or a password, and there is no limit of time: an abort cut in the middle would leave files half written.
      const answer = await guarded(folder, ['merge', '--abort']);
      if (answer.kind === 'done') return { kind: 'aborted' };
      return { kind: 'failed', output: describeFailureInFull(answer.error) };
    },

    async finishMerge(folder): Promise<FinishMergeResult> {
      // The message is the one the merge left; the hooks of the repo run, as in the Pull, with no password asked and no limit of time.
      const answer = await guarded(folder, ['commit', '--no-edit']);
      if (answer.kind === 'done') return { kind: 'finished' };
      return { kind: 'failed', output: describeFailureInFull(answer.error) };
    },

    async commit(folder, message): Promise<CommitResult> {
      // What is staged and nothing else: no `-a`, no path, and no `--no-verify`, so that the hooks of the repo run as they do in a terminal. As in the Pull, git never stops to ask for a user
      // or a password, and there is no limit of time: a hook may take long, and a commit cut in the middle would leave the stage and the index in doubt. The message goes as one argument, as typed,
      // and no shell reads it; the cleaning of the end of the message is the one `-m` does. A refusal with nothing on stderr, as git says that nothing is staged, says it on stdout.
      const answer = await guarded(folder, ['commit', '-m', message]);
      if (answer.kind === 'done') return { kind: 'committed' };
      const failure = answer.error as GitFailure & { stdout?: string };
      return { kind: 'failed', output: describeFailureInFull(failure) || (failure.stdout ?? '').trim() };
    },

    async readBranchMessages(folder, defaultBranch): Promise<BranchMessagesReading> {
      // The commits of the branch are those that `origin/<default>`, as the last fetch left it, does not have. With no default there is no telling, and the last commit is the one that counts.
      // `-z` ends each message with a NUL, so that a message with a body, or with blank lines, is not cut in the middle. It only reads: it writes no ref and takes no lock of the index.
      const range = defaultBranch === undefined ? ['-1', 'HEAD'] : [`origin/${defaultBranch}..HEAD`];
      return git(folder, 'log', '-z', '--format=%B', ...range).then(
        (stdout): BranchMessagesReading => ({ kind: 'messages', messages: stdout.split('\0').filter((message) => message !== '') }),
        (error: unknown): BranchMessagesReading => ({ kind: 'failed', detail: describeFailure(error) }),
      );
    },

    async undoMerge(folder, { branch, before, merge }): Promise<UndoMergeResult> {
      // Not `reset --merge`, which drops what is staged in a file the merge did not touch, nor `reset --keep`, which unstages it: the read-tree of two trees is what a checkout
      // does, and takes every change not committed along, staged or not, refusing with no change one in a file the merge touched. As in the Pull, git never stops to ask for a
      // user or a password, and there is no limit of time: a read-tree cut in the middle would leave files half written.
      const moved = await guarded(folder, ['read-tree', '-m', '-u', 'HEAD', before]);
      if (moved.kind === 'failed') return { kind: 'failed', output: describeFailureInFull(moved.error) };
      // The old commit makes git refuse to move a branch that is no longer on the commit of the merge.
      const updated = await guarded(folder, ['update-ref', '-m', 'ticketree: undo update', `refs/heads/${branch}`, before, merge]);
      if (updated.kind === 'done') return { kind: 'undone' };
      // The branch stayed on the commit of the merge: its files go back too, so that the worktree is as it was. What git says of a failure of that goes to the end of the output.
      const back = await guarded(folder, ['read-tree', '-m', '-u', before, merge]);
      const output = [describeFailureInFull(updated.error), ...(back.kind === 'failed' ? [describeFailureInFull(back.error) || GIT_FAILED] : [])];
      return { kind: 'failed', output: output.filter((text) => text !== '').join('\n') };
    },

    async unshallow(folder): Promise<UnshallowResult> {
      // The limit is for the Unshallow as a whole: each command gets the time that is left of it, and one that finds none left is not started.
      const deadline = Date.now() + (options.unshallowTimeoutMs ?? DEFAULT_TIMEOUTS_MS.unshallow);
      const step = (args: string[]): Promise<GuardedAnswer> => {
        const left = deadline - Date.now();
        return left > 0 ? guarded(folder, args, left) : Promise.resolve({ kind: 'failed', timedOut: true, error: undefined });
      };
      const failure = (answer: Extract<GuardedAnswer, { kind: 'failed' }>): UnshallowResult => {
        if (answer.timedOut) return { kind: 'failed', detail: UNSHALLOW_TIMED_OUT, output: UNSHALLOW_TIMED_OUT };
        // Either fetch may find the lock of another fetch, in the same text as the fetch of the Sync.
        const output = describeFailureInFull(answer.error);
        return { kind: LOCKED.test(output) ? 'locked' : 'failed', detail: describeFailure(answer.error), output };
      };
      // git refuses `--unshallow` in a clone that is complete, so it is asked first: an Unshallow that failed after the history came is finished by fetching the branches.
      const shallow = await step(['rev-parse', '--is-shallow-repository']);
      if (shallow.kind === 'failed') return failure(shallow);
      // The `*` goes as it is, with no quotes: there is no shell. The last fetch has no `--prune`, as the command was confirmed. None of them moves the branch of the folder.
      const commands = [...(shallow.stdout.trim() === 'true' ? [['fetch', '--unshallow']] : []), ['remote', 'set-branches', 'origin', '*'], ['fetch', 'origin']];
      for (const args of commands) {
        const answer = await step(args);
        if (answer.kind === 'failed') return failure(answer);
      }
      return { kind: 'unshallowed' };
    },

    async readLastFetch(folder): Promise<LastFetchReading> {
      try {
        // The folder the clone shares among its worktrees, whichever of them `folder` is. Each worktree writes the `FETCH_HEAD` of its own fetch in its own folder, below `worktrees/`.
        const commonDir = (await git(folder, 'rev-parse', '--path-format=absolute', '--git-common-dir')).trim();
        const worktrees = (await readdir(`${commonDir}/worktrees`).catch(ignoreMissing([]))) as string[];
        const times = await Promise.all([commonDir, ...worktrees.map((name) => `${commonDir}/worktrees/${name}`)].map((gitDir) => stat(`${gitDir}/FETCH_HEAD`).catch(ignoreMissing(undefined))));
        const newest = times.reduce((best, current) => (current && (!best || current.mtimeMs > best.mtimeMs) ? current : best), undefined);
        if (!newest) return { kind: 'never' };
        // A fetch that failed rewrites the file empty, so an empty one is the last attempt having failed; the one that fetched leaves a line for each ref.
        return { kind: newest.size > 0 ? 'fetched' : 'failed', time: newest.mtimeMs };
      } catch (error) {
        return { kind: 'unreadable', detail: describeFailure(error) };
      }
    },

    async listLocalBranches(clone): Promise<LocalBranchesReading> {
      // It reads the refs of the clone, which its worktrees share, and asks the remote nothing; the guards are there so that no command of the Start goes without them.
      // `lstrip=2` and not `short`, which gives `heads/<name>` for a branch that a tag shares its name with (docs/reference/git-commands.md).
      const answer = await guarded(clone, ['for-each-ref', '--format=%(refname:lstrip=2)', 'refs/heads/']);
      if (answer.kind === 'failed') return { kind: 'failed', output: describeFailureInFull(answer.error) };
      return { kind: 'branches', names: answer.stdout.split('\n').filter((name) => name !== '') };
    },

    async addWorktreeOnNewBranch(clone, folder, branch, defaultBranch): Promise<AddWorktreeResult> {
      // From `origin/<default>` as the last fetch left it, with no fetch before. `--no-track` keeps the new branch from tracking the default, which would send its push there.
      // `--quiet` keeps out the line `Preparing worktree (new branch '…')` that git writes before its error, which would be the line the notice shows (docs/reference/git-commands.md).
      // There is no limit of time: in a clone with a filter of blobs the checkout downloads the files, and a checkout cut in the middle leaves a folder half written.
      const answer = await guarded(clone, ['worktree', 'add', '--quiet', '--no-track', '-b', branch, folder, `origin/${defaultBranch}`]);
      if (answer.kind === 'done') return { kind: 'added' };
      return { kind: 'failed', output: describeFailureInFull(answer.error) };
    },

    async listRemoteBranches(clone): Promise<RemoteBranchesReading> {
      // It asks the remote, and not the refs the clone kept: a clone of one branch knows no other. No pattern goes with it, as the pattern of `ls-remote` counts case and the core
      // looks for the key with no regard to it. Each line is `<commit>\t refs/heads/<branch>`. A remote that does not answer is stopped by the limit of time, as the preview is.
      const answer = await guarded(clone, ['ls-remote', '--heads', 'origin'], options.remoteBranchesTimeoutMs ?? DEFAULT_TIMEOUTS_MS.remoteBranches);
      if (answer.kind === 'failed') return { kind: 'failed', output: answer.timedOut ? PREVIEW_TIMED_OUT : describeFailureInFull(answer.error) };
      const names = answer.stdout.split('\n').flatMap((line) => {
        const ref = line.split('\t')[1]?.trim() ?? '';
        return ref.startsWith('refs/heads/') ? [ref.slice('refs/heads/'.length)] : [];
      });
      return { kind: 'branches', names };
    },

    async prepareExistingBranch(clone, branch): Promise<PrepareBranchResult> {
      // `set-branches --add` writes one more line of fetch each time it runs, the same line again too (docs/reference/git-commands.md), so it runs only when the line is not there.
      // `config --get-all` exits 1 when the clone has no line of fetch at all, which is no failure.
      // Whether this call added the line goes back with the result, so that a Start that fails takes away only a line it added (`removeFetchLine`).
      const lines = await guarded(clone, ['config', '--get-all', 'remote.origin.fetch']);
      if (lines.kind === 'failed' && (lines.error as GitFailure).code !== 1) return { kind: 'failed', output: describeFailureInFull(lines.error), addedFetchLine: false };
      const addedFetchLine = !(lines.kind === 'done' ? lines.stdout.split('\n') : []).includes(fetchLineOf(branch));
      if (addedFetchLine) {
        const added = await guarded(clone, ['remote', 'set-branches', '--add', 'origin', branch]);
        if (added.kind === 'failed') return { kind: 'failed', output: describeFailureInFull(added.error), addedFetchLine: false };
      }
      // With the line of fetch there, the fetch of the branch writes `origin/<branch>` too, even in a clone of one branch. It has no limit of time, as the creation has none.
      // `--quiet` keeps out the line `From <remote>` that git writes before the error of a lock, which would be the line the notice shows.
      const fetched = await guarded(clone, ['fetch', '--quiet', 'origin', branch]);
      if (fetched.kind === 'done') return { kind: 'prepared', addedFetchLine };
      const output = describeFailureInFull(fetched.error);
      return { kind: LOCKED.test(output) ? 'locked' : 'failed', output, addedFetchLine };
    },

    async removeFetchLine(clone, branch): Promise<RemovalResult> {
      // `--fixed-value` compares the line as it is: without it the value is a pattern, and a dot of the name would match another line too (docs/reference/git-commands.md).
      const answer = await guarded(clone, ['config', '--fixed-value', '--unset', 'remote.origin.fetch', fetchLineOf(branch)]);
      if (answer.kind === 'done') return { kind: 'removed' };
      return { kind: 'failed', output: describeFailureInFull(answer.error) };
    },

    async addWorktreeOnExistingBranch(clone, folder, branch): Promise<AddWorktreeResult> {
      // With no branch of that name in the clone, git makes it at `origin/<branch>`, tracking it. `--quiet` keeps out the line `Preparing worktree (…)` before the error, as for a new
      // branch. There is no limit of time, as for a new branch.
      const answer = await guarded(clone, ['worktree', 'add', '--quiet', folder, branch]);
      if (answer.kind === 'done') return { kind: 'added' };
      return { kind: 'failed', output: describeFailureInFull(answer.error) };
    },

    async removeWorktree(clone, folder): Promise<RemovalResult> {
      // `--force` takes the worktree away with its changed and new files: the core calls it only on a worktree that the click made (docs/reference/git-commands.md).
      const answer = await guarded(clone, ['worktree', 'remove', '--force', folder]);
      if (answer.kind === 'done') return { kind: 'removed' };
      // A folder that git did not register, as one left by a git stopped before it cleaned up, is one git refuses with `is not a working tree`: it is deleted here, by its place
      // among the worktrees of the clone, and not by the text of the refusal.
      const listed = await guarded(clone, ['worktree', 'list', '--porcelain', '-z']);
      if (listed.kind === 'failed') return { kind: 'failed', output: describeFailureInFull(answer.error) };
      const registered = await Promise.all(
        listed.stdout
          .split('\0')
          .filter((field) => field.startsWith('worktree '))
          .map((field) => realpath(field.slice('worktree '.length)).catch(() => field.slice('worktree '.length))),
      );
      const here = await realpath(folder).catch(() => folder);
      if (registered.includes(here)) return { kind: 'failed', output: describeFailureInFull(answer.error) };
      try {
        await rm(folder, { recursive: true, force: true });
        return { kind: 'removed' };
      } catch (error) {
        return { kind: 'failed', output: describeFailureInFull(error) };
      }
    },

    async deleteBranch(clone, branch): Promise<RemovalResult> {
      // `-D` deletes the branch whether or not it was merged: a branch the click made has no commit of its own, and git would still refuse `-d` on one it cannot see merged.
      const answer = await guarded(clone, ['branch', '-D', branch]);
      if (answer.kind === 'done') return { kind: 'removed' };
      return { kind: 'failed', output: describeFailureInFull(answer.error) };
    },

    async listIgnoredFiles(worktree): Promise<IgnoredFilesReading> {
      // `--others --ignored` lists what git does not follow and ignores; without `--directory` it names each file and not the folder that holds them, so that the files are counted. `-z` keeps
      // a name as it is, with no quotes and no codes for a space or an accent. It reads and asks nothing of the remote; the guards are there so that no command of the removal goes without them.
      const answer = await guarded(worktree, ['ls-files', '--others', '--ignored', '--exclude-standard', '-z']);
      if (answer.kind === 'failed') return { kind: 'failed', detail: describeFailure(answer.error) };
      return { kind: 'files', paths: answer.stdout.split('\0').filter((path) => path !== '') };
    },

    async readCloneFolder(worktree): Promise<CloneFolderReading> {
      // The folder of git that the worktrees of a clone share is the `.git` of the clone, whichever of them the folder is; the clone is the folder that holds it.
      const answer = await guarded(worktree, ['rev-parse', '--path-format=absolute', '--git-common-dir']);
      if (answer.kind === 'failed') return { kind: 'failed', detail: describeFailure(answer.error) };
      const commonDir = answer.stdout.trim();
      if (commonDir === '') return { kind: 'failed', detail: 'git did not say where its folders are' };
      return { kind: 'clone', folder: dirname(commonDir) };
    },

    async removeRegisteredWorktree(clone, folder): Promise<RemovalResult> {
      // `--force` takes the worktree away with its changed, new and ignored files: the user has seen the list. A folder that git did not register is refused with `is not a working tree`
      // and it stays as it is: unlike the undo of the Start, nothing here deletes a folder that the extension did not make.
      const answer = await guarded(clone, ['worktree', 'remove', '--force', folder]);
      if (answer.kind === 'done') return { kind: 'removed' };
      return { kind: 'failed', output: describeFailureInFull(answer.error) };
    },

    async deleteBranchIfMerged(clone, branch): Promise<SafeBranchDeletion> {
      // `-d` deletes the branch only when it counts as merged: in the remote branch it tracks or, with none, in the `HEAD` of the clone (docs/reference/git-commands.md).
      const answer = await guarded(clone, ['branch', '-d', branch]);
      if (answer.kind === 'done') return { kind: 'deleted' };
      const output = describeFailureInFull(answer.error);
      return output.includes(`the branch '${branch}' is not fully merged`) ? { kind: 'notMerged', output } : { kind: 'failed', output };
    },

    async worktreeGitFolders(path): Promise<WorktreeGitFoldersReading> {
      try {
        // `--path-format=absolute` makes both answers absolute: without it a clone's own folder is answered as `.git`, relative to where git ran.
        const [gitDir, commonDir] = (await git(path, 'rev-parse', '--path-format=absolute', '--git-dir', '--git-common-dir')).split('\n');
        if (!gitDir || !commonDir) return { kind: 'failed', detail: 'git did not say where its folders are' };
        return { kind: 'folders', gitDir, commonDir };
      } catch (error) {
        return { kind: 'failed', detail: describeFailure(error) };
      }
    },
  };
}
