import { mkdir, mkdtemp, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, relative } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildSandbox, type Sandbox } from '../../scripts/sandbox.ts';
import { EXAMPLE_WORKTREES } from '../../sim/ports/example-worktrees.ts';
import { GIT_FAILED } from '../core/first-line.ts';
import { SEVERITY_COLORS, indicatorsOf } from '../core/indicators.ts';
import type { CommitPair, GitPort } from '../core/ports.ts';
import { createRememberedPreviews } from '../core/remembered-previews.ts';
import { readWorktreeState } from '../core/worktree-state.ts';
import { worktreesToRead } from '../core/worktree-watch.ts';
import { fakeGit } from './fake-git.ts';
import { createNodeGit } from './git.ts';

// The machine's git configuration never counts (CODING_STANDARDS.md 15).
const hermetic = { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1', GIT_TERMINAL_PROMPT: '0' };

describe('what the git adapter says about the conflict that merging the default branch would make', () => {
  let folder: string;
  let sandbox: Sandbox;
  const git = createNodeGit({ env: hermetic });
  let scratchCount = 0;

  const acme101 = (): string => sandbox.worktree('ACME-100', 'ACME-101', 'billing-api');
  const acme201 = (): string => sandbox.worktree('ACME-200', 'ACME-201', 'web-app');
  const acme202 = (): string => sandbox.worktree('ACME-200', 'ACME-202', 'shared-types');

  /** The two commits the preview of a worktree is a preview of: the one it is on and the one of `origin/<default>`, as the last fetch left it, which is what the reading of the worktree gives. */
  async function pairOf(path: string, defaultBranch = 'main'): Promise<CommitPair> {
    return { commit: await sandbox.git(path, 'rev-parse', 'HEAD'), defaultCommit: await sandbox.git(path, 'rev-parse', `origin/${defaultBranch}`) };
  }

  /** What the row of the worktree shows, as the core makes it from one reading with the preview: the description and the color of the label. */
  async function rowOf(path: string, port: GitPort = git): Promise<{ description: string; color: string | undefined }> {
    const { state } = await readWorktreeState(port, path, createRememberedPreviews());
    const { description, severity } = indicatorsOf(state.status, path, undefined, state.preview);
    return { description, color: severity && SEVERITY_COLORS[severity] };
  }

  /** A git port that is the real one and counts the previews asked of it. */
  function counting(): { port: GitPort; asked: string[] } {
    const asked: string[] = [];
    return { port: { ...git, previewConflicts: (path, pair) => (asked.push(path), git.previewConflicts(path, pair)) }, asked };
  }

  /** Each file below the folder with its size and modification time, the objects of git among them, to see what a command wrote. */
  async function snapshot(base: string, folderPath: string = base, found: Map<string, string> = new Map()): Promise<Map<string, string>> {
    for (const entry of await readdir(folderPath, { withFileTypes: true })) {
      const path = join(folderPath, entry.name);
      if (entry.isDirectory()) {
        await snapshot(base, path, found);
      } else {
        const info = await stat(path);
        found.set(path, `${info.size}:${info.mtimeMs}`);
      }
    }
    return found;
  }

  /** Commits the two staged files of ACME-101; resolves with what undoes it, leaving the two files staged as they were. */
  async function commitAcme101(): Promise<() => Promise<void>> {
    await sandbox.git(acme101(), 'commit', '--quiet', '-m', 'Add the late fee');
    return async () => {
      await sandbox.git(acme101(), 'reset', '--quiet', '--soft', 'HEAD~1');
    };
  }

  /** A worktree of billing-api at the commit of ACME-101, on a detached HEAD. */
  async function detachedWorktree(): Promise<string> {
    const path = join(folder, `detached-${++scratchCount}`);
    await sandbox.git(sandbox.reference('billing-api'), 'worktree', 'add', '--quiet', '--detach', path, await sandbox.git(acme101(), 'rev-parse', 'HEAD'));
    return path;
  }

  // Building the sandbox takes long, so there is one for the whole file, and a test that changes what another reads puts it back.
  beforeAll(async () => {
    folder = await mkdtemp(join(tmpdir(), 'ticketree-conflict-preview-'));
    sandbox = await buildSandbox(join(folder, 'sandbox'));
  });

  afterAll(async () => {
    await rm(folder, { recursive: true, force: true });
  });

  describe('the preview itself', () => {
    it('says the two files of ACME-201 in conflict with main, with the whole path of each, in the order git gives them', async () => {
      expect(await git.previewConflicts(acme201(), await pairOf(acme201()))).toEqual({ kind: 'conflict', files: ['src/invoices/filters.tsx', 'src/invoices/list.tsx'] });
    });

    it('says the preview of the example worktrees of the simulator, ACME-201 in conflict and ACME-101 clean once its files are committed', async () => {
      const undo = await commitAcme101();
      try {
        for (const { path, preview } of EXAMPLE_WORKTREES.filter(({ path }) => !path.includes('ACME-202'))) {
          const [, story, subtask, repo] = path.split('/');
          const worktree = sandbox.worktree(story ?? '', subtask ?? '', repo ?? '');
          expect(await git.previewConflicts(worktree, await pairOf(worktree)), path).toEqual(preview);
        }
      } finally {
        await undo();
      }
    });

    it('says clean for a branch that merges main with nothing in conflict, ACME-202, even though main has nothing for it', async () => {
      expect(await git.previewConflicts(acme202(), await pairOf(acme202()))).toEqual({ kind: 'clean' });
    });

    it('merges the two commits it is given and not the HEAD of the folder: main with itself, asked in the folder of ACME-201, is clean', async () => {
      const { defaultCommit } = await pairOf(acme201());
      expect(await git.previewConflicts(acme201(), { commit: defaultCommit, defaultCommit })).toEqual({ kind: 'clean' });
    });

    it('says failed, with the first line of the error, for a commit that the clone does not have', async () => {
      const result = await git.previewConflicts(acme201(), { ...(await pairOf(acme201())), defaultCommit: 'd'.repeat(40) });
      // Git says it with exit code 1, as it does for a conflict, and says nothing on the output: the detail is what it wrote as the error, not the text for a conflict with no file.
      expect(result).toEqual({ kind: 'failed', detail: `merge-tree: ${'d'.repeat(40)} - not something we can merge` });
    });

    it('says failed, with the first line of the error, for a folder that is no repo', async () => {
      const outside = join(folder, 'not-a-repo');
      await mkdir(outside, { recursive: true });
      expect(await git.previewConflicts(outside, await pairOf(acme201()))).toEqual({ kind: 'failed', detail: expect.stringMatching(/^fatal: /) as string });
    });

    it('says failed, and does not throw, when git cannot run at all', async () => {
      const without = createNodeGit({ env: { ...hermetic, PATH: join(folder, 'no-git-here') } });
      const result = await without.previewConflicts(acme201(), await pairOf(acme201()));
      expect(result).toEqual({ kind: 'failed', detail: expect.stringMatching(/\S/) as string });
      // The message of the system says what happened, where git failed would say that git ran.
      expect(result).not.toMatchObject({ detail: GIT_FAILED });
    });

    it('says failed with git failed when git exits 128 and writes nothing', async () => {
      const mute = createNodeGit({ env: await fakeGit(folder, 'exit 128', hermetic) });
      expect(await mute.previewConflicts(acme201(), await pairOf(acme201()))).toEqual({ kind: 'failed', detail: GIT_FAILED });
    });

    it('says failed with the text for a conflict with no file when git exits 1 and writes nothing', async () => {
      const mute = createNodeGit({ env: await fakeGit(folder, 'exit 1', hermetic) });
      expect(await mute.previewConflicts(acme201(), await pairOf(acme201()))).toEqual({ kind: 'failed', detail: 'git reported a conflict without naming a file' });
    });

    it('stops a calculation that does not end, after the limit of time, and fails with timed out after 30 seconds, whatever the limit of the test', async () => {
      // A git that sleeps: `exec` makes the sleep the process that the limit stops.
      const quick = createNodeGit({ env: await fakeGit(folder, 'exec sleep 30', hermetic), previewTimeoutMs: 400 });
      const started = Date.now();
      expect(await quick.previewConflicts(acme201(), await pairOf(acme201()))).toEqual({ kind: 'failed', detail: 'timed out after 30 seconds' });
      // It does not wait for the sleeping git: the limit was 0.4 s.
      expect(Date.now() - started).toBeLessThan(10_000);
    });

    it('does not stop a calculation that ends before the limit of time', async () => {
      const slowly = createNodeGit({ env: hermetic, previewTimeoutMs: 60_000 });
      expect(await slowly.previewConflicts(acme201(), await pairOf(acme201()))).toMatchObject({ kind: 'conflict' });
    });

    it('runs the calculation with GIT_TERMINAL_PROMPT=0, so that git never stops to ask for a password, whatever the environment it was given', async () => {
      const { GIT_TERMINAL_PROMPT: _asked, ...without } = await fakeGit(folder, 'echo "prompt=$GIT_TERMINAL_PROMPT" >&2; exit 128', hermetic);
      expect(await createNodeGit({ env: without }).previewConflicts(acme201(), await pairOf(acme201()))).toEqual({ kind: 'failed', detail: 'prompt=0' });
    });

    it('lists a path with a space and an accent as it is, with no quotes', async () => {
      const reference = sandbox.reference('shared-types');
      const path = join(folder, `accent-${++scratchCount}`);
      const file = 'relatório final/cobrança de multa.md';
      await sandbox.git(reference, 'worktree', 'add', '--quiet', '--no-track', '-b', `accent-${scratchCount}`, path, 'origin/main');
      await mkdir(dirname(join(path, file)), { recursive: true });
      await writeFile(join(path, file), 'mine\n');
      await sandbox.git(path, 'add', '-A');
      await sandbox.git(path, 'commit', '--quiet', '-m', 'Add the fee note');
      const other = join(folder, `accent-other-${scratchCount}`);
      await sandbox.git(folder, 'clone', '--quiet', join(sandbox.remotes, 'shared-types.git'), other);
      await mkdir(dirname(join(other, file)), { recursive: true });
      await writeFile(join(other, file), 'theirs\n');
      await sandbox.git(other, 'add', '-A');
      await sandbox.git(other, 'commit', '--quiet', '-m', 'Add the fee note too');
      await sandbox.git(other, 'push', '--quiet', 'origin', 'HEAD:refs/heads/accent-main');
      await sandbox.git(path, 'fetch', '--quiet', 'origin', 'accent-main:refs/remotes/origin/accent-main');
      expect(await git.previewConflicts(path, await pairOf(path, 'accent-main'))).toEqual({ kind: 'conflict', files: [file] });
    });
  });

  describe('the line of a Sub-task', () => {
    it('says ↓5 · conflict in 2 files ↑2 for ACME-201, and the label is in the color of error', async () => {
      expect(await rowOf(acme201())).toEqual({ description: '↓5 · conflict in 2 files ↑2', color: 'list.errorForeground' });
    });

    it('says ↓3 ●2 for ACME-101 with its two files staged, with no preview, and the label is in the color of attention', async () => {
      const { port, asked } = counting();
      expect(await rowOf(acme101(), port)).toEqual({ description: '↓3 ●2', color: 'list.warningForeground' });
      expect(asked).toEqual([]);
    });

    it('says ↓3 · no conflicts ↑1 for ACME-101 once the test commits its two files, and the label stays in the color of attention', async () => {
      const undo = await commitAcme101();
      try {
        expect(await rowOf(acme101())).toEqual({ description: '↓3 · no conflicts ↑1', color: 'list.warningForeground' });
      } finally {
        await undo();
      }
    });

    it('says no conflicts and no conflict in for ACME-202, which is not behind the default branch, and does not ask git for the preview', async () => {
      const { port, asked } = counting();
      const { description } = await rowOf(acme202(), port);
      expect(description).toBe('⇣4 from remote');
      expect(description).not.toMatch(/no conflicts|conflict in/);
      expect(asked).toEqual([]);
    });

    it('says no conflicts and no conflict in for a worktree of the shallow clone of docs-site, and does not ask git for the preview', async () => {
      const path = join(folder, `shallow-${++scratchCount}`);
      await sandbox.git(sandbox.reference('docs-site'), 'worktree', 'add', '--quiet', '--no-track', '-b', `shallow-${scratchCount}`, path, 'origin/main');
      const { port, asked } = counting();
      const { description } = await rowOf(path, port);
      expect(description).not.toMatch(/no conflicts|conflict in/);
      expect(asked).toEqual([]);
    });

    it('says no conflicts and no conflict in for a worktree of the shallow clone of docs-site that is behind the default branch, and does not ask git for the preview', async () => {
      const reference = sandbox.reference('docs-site');
      const before = await sandbox.git(reference, 'rev-parse', 'origin/main');
      const other = join(folder, `docs-site-other-${++scratchCount}`);
      const path = join(folder, `shallow-behind-${scratchCount}`);
      const branch = `shallow-behind-${scratchCount}`;
      await sandbox.git(folder, 'clone', '--quiet', join(sandbox.remotes, 'docs-site.git'), other);
      await writeFile(join(other, 'docs-note.md'), 'a new note\n');
      await sandbox.git(other, 'add', '-A');
      await sandbox.git(other, 'commit', '--quiet', '-m', 'Add a note to the docs');
      try {
        await sandbox.git(other, 'push', '--quiet', 'origin', 'HEAD:main');
        expect(await git.fetch(reference)).toEqual({ kind: 'fetched' });
        // The worktree is made on the commit of before the fetch, so that it is behind the default branch of the clone.
        await sandbox.git(reference, 'worktree', 'add', '--quiet', '--no-track', '-b', branch, path, before);
        // The two things that make the rule the one reached: the clone is shallow and the worktree is behind. Without them the test would not prove it.
        const { state } = await readWorktreeState(git, path, createRememberedPreviews());
        expect(state.status).toMatchObject({ kind: 'read', shallow: true, behindDefault: 1 });
        const { port, asked } = counting();
        const { description } = await rowOf(path, port);
        expect(description).not.toMatch(/no conflicts|conflict in/);
        expect(asked).toEqual([]);
      } finally {
        // The commit leaves the remote and the clone: the other tests read docs-site as the sandbox made it.
        await sandbox.git(other, 'push', '--quiet', '--force', 'origin', `${before}:refs/heads/main`);
        await sandbox.git(reference, 'update-ref', 'refs/remotes/origin/main', before);
      }
    });

    it('says ↓3 · no conflicts hooks missing for a clean new worktree on a detached HEAD at the commit of ACME-101, which has no generated folder of Husky', async () => {
      expect(await rowOf(await detachedWorktree())).toEqual({ description: '↓3 · no conflicts hooks missing', color: 'list.warningForeground' });
    });

    it('says ↓4 · conflict in 1 file for ACME-101, clean, once main of the remote gets a commit on the same lines and the Sync fetches it', async () => {
      const reference = sandbox.reference('billing-api');
      const undo = await commitAcme101();
      const before = await sandbox.git(reference, 'rev-parse', 'origin/main');
      try {
        const other = join(folder, `billing-api-other-${++scratchCount}`);
        await sandbox.git(folder, 'clone', '--quiet', join(sandbox.remotes, 'billing-api.git'), other);
        await writeFile(join(other, 'src/late-fee.ts'), 'export function lateFee(): number {\n  return 10;\n}\n');
        await sandbox.git(other, 'commit', '--quiet', '-am', 'Charge a flat late fee');
        await sandbox.git(other, 'push', '--quiet', 'origin', 'HEAD:main');
        expect(await git.fetch(reference)).toEqual({ kind: 'fetched' });
        expect(await rowOf(acme101())).toEqual({ description: '↓4 · conflict in 1 file ↑1', color: 'list.errorForeground' });
      } finally {
        await undo();
        await sandbox.git(reference, 'update-ref', 'refs/remotes/origin/main', before);
      }
    });
  });

  describe('what the calculation leaves alone', () => {
    it('leaves the commit of the branch, the stage and the files of ACME-201 as they were, with no merge going on', async () => {
      const tree = acme201();
      // A change of the stage and of the files to see: the preview sees only what is committed, and must not touch either.
      const state = async (): Promise<string[]> => [
        await sandbox.git(tree, 'rev-parse', 'HEAD'),
        await sandbox.git(tree, 'rev-parse', 'refs/heads/ACME-201-invoice-filters'),
        await sandbox.git(tree, 'ls-files', '--stage'),
        await sandbox.git(tree, 'status', '--porcelain=v2', '--branch'),
        await readFile(join(tree, 'src/invoices/filters.tsx'), 'utf8'),
        await readFile(join(tree, 'src/invoices/list.tsx'), 'utf8'),
      ];
      const before = await state();
      expect(await git.previewConflicts(tree, await pairOf(tree))).toMatchObject({ kind: 'conflict' });
      expect(await state()).toEqual(before);
      const gitDir = await sandbox.git(tree, 'rev-parse', '--absolute-git-dir');
      await expect(stat(join(gitDir, 'MERGE_HEAD'))).rejects.toMatchObject({ code: 'ENOENT' });
      expect(await sandbox.git(tree, 'status', '--porcelain')).toBe('');
    });

    it('writes nothing in the folders of git that the watcher listens to, so that it does not make the core read the worktree again', async () => {
      const tree = acme201();
      const reading = await git.worktreeGitFolders(tree);
      if (reading.kind !== 'folders') throw new Error(reading.detail);
      const folders = [{ path: tree, gitDir: reading.gitDir, commonDir: reading.commonDir }];
      const [ownBefore, sharedBefore] = [await snapshot(reading.gitDir), await snapshot(reading.commonDir)];
      expect(await git.previewConflicts(tree, await pairOf(tree))).toMatchObject({ kind: 'conflict' });
      const [ownAfter, sharedAfter] = [await snapshot(reading.gitDir), await snapshot(reading.commonDir)];
      const changed = [...ownAfter, ...sharedAfter].filter(([path, mark]) => (ownBefore.get(path) ?? sharedBefore.get(path)) !== mark).map(([path]) => path);
      // The calculation writes the tree it merges as objects, and git folders have nothing else of it: none of what it wrote is one the core reads a worktree for.
      expect(changed.every((path) => relative(reading.commonDir, path).startsWith('objects/'))).toBe(true);
      expect(changed.filter((path) => worktreesToRead(path, folders).length > 0)).toEqual([]);
    });
  });
});
