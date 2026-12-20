import { chmod, mkdir, mkdtemp, readdir, readFile, rm, stat, unlink, utimes, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildSandbox, type Sandbox } from '../../scripts/sandbox.ts';
import { createExampleGit } from '../../sim/ports/example-git.ts';
import { EXAMPLE_WORKTREES } from '../../sim/ports/example-worktrees.ts';
import type { CommittedFileReading } from '../core/ports.ts';
import { createNodeGit } from './git.ts';

// The machine's git configuration never counts (CODING_STANDARDS.md 15).
const hermetic = { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1', GIT_TERMINAL_PROMPT: '0' };

/** Every file under the folder, by path, with its size, its modification time and its content: what changes when something writes there. */
async function fingerprint(folder: string, skip: string[] = []): Promise<Record<string, string>> {
  const found: Record<string, string> = {};
  const walk = async (path: string): Promise<void> => {
    for (const entry of await readdir(path, { withFileTypes: true })) {
      const full = join(path, entry.name);
      if (skip.includes(full)) continue;
      if (entry.isDirectory()) await walk(full);
      else found[full] = `${(await stat(full)).mtimeMs}:${(await readFile(full)).toString('base64')}`;
    }
  };
  await walk(folder);
  return found;
}

function bytesOf(reading: CommittedFileReading): Uint8Array | string {
  return reading.kind === 'bytes' ? reading.bytes : reading.detail;
}

describe('what the git adapter reads of a file in the last commit of a worktree', () => {
  let folder: string;
  let sandbox: Sandbox;
  const git = createNodeGit({ env: hermetic });
  let scratchCount = 0;

  const acme101 = (): string => sandbox.worktree('ACME-100', 'ACME-101', 'billing-api');

  /** A worktree of billing-api of its own, on a new branch, so that a test may commit what it likes. */
  async function scratchWorktree(): Promise<string> {
    const name = `scratch-${++scratchCount}`;
    const path = join(folder, name);
    await sandbox.git(sandbox.reference('billing-api'), 'worktree', 'add', '--quiet', '--no-track', '-b', name, path, 'origin/main');
    return path;
  }

  async function commitFile(tree: string, path: string, content: Uint8Array | string): Promise<void> {
    await mkdir(dirname(join(tree, path)), { recursive: true });
    await writeFile(join(tree, path), content);
    await sandbox.git(tree, 'add', '--', path);
    await sandbox.git(tree, 'commit', '--quiet', '-m', `Add ${path}`);
  }

  beforeAll(async () => {
    folder = await mkdtemp(join(tmpdir(), 'ticketree-committed-file-'));
    sandbox = await buildSandbox(join(folder, 'sandbox'));
  });

  afterAll(async () => {
    await rm(folder, { recursive: true, force: true });
  });

  it('gives the bytes of src/late-fee.ts of ACME-101 as the last commit has it, not as the disk has it', async () => {
    const reading = await git.readCommittedFile(acme101(), 'src/late-fee.ts');
    expect(reading.kind === 'bytes' && Buffer.from(reading.bytes).toString('utf8')).toBe('export function lateFee(): number {\n  return 0;\n}\n');
    expect(await readFile(join(acme101(), 'src/late-fee.ts'), 'utf8')).not.toBe('export function lateFee(): number {\n  return 0;\n}\n');
  });

  it('reads the last commit of ACME-101 as the example git of the simulator has it: the same bytes for the changed file, and a failure for the new one', async () => {
    const example = createExampleGit('/workspace');
    const { path } = EXAMPLE_WORKTREES[0] ?? { path: '' };
    const [, story, subtask, repo] = path.split('/');
    const tree = sandbox.worktree(story ?? '', subtask ?? '', repo ?? '');
    expect(await git.readCommittedFile(tree, 'src/late-fee.ts')).toEqual(await example.readCommittedFile(`/workspace/${path}`, 'src/late-fee.ts'));
    // Only the first line of the message differs: the real git also says whether the file is on the disk, which the example does not know.
    expect([(await git.readCommittedFile(tree, 'src/late-fee.test.ts')).kind, (await example.readCommittedFile(`/workspace/${path}`, 'src/late-fee.test.ts')).kind]).toEqual(['failed', 'failed']);
  });

  it('gives the bytes of a binary file that was created and committed, the same as the commit has them, all 256 values and no conversion', async () => {
    const tree = await scratchWorktree();
    const binary = Uint8Array.from({ length: 1024 }, (_, index) => index % 256);
    await commitFile(tree, 'assets/logo.bin', binary);
    const reading = await git.readCommittedFile(tree, 'assets/logo.bin');
    expect(reading.kind).toBe('bytes');
    expect(Buffer.from(bytesOf(reading) as Uint8Array).equals(Buffer.from(binary))).toBe(true);
  });

  it('gives a text file as the commit stores it, with no conversion of line endings, in a repo set to convert them', async () => {
    const tree = await scratchWorktree();
    // The commit stores the lines with LF (the conversion happens on `add`), and a read through the work tree would give CRLF back.
    await sandbox.git(tree, 'config', 'core.autocrlf', 'true');
    await commitFile(tree, 'notes.txt', 'one\r\ntwo\nthree\r\nno newline at the end');
    const reading = await git.readCommittedFile(tree, 'notes.txt');
    expect(Buffer.from(bytesOf(reading) as Uint8Array).toString('utf8')).toBe('one\ntwo\nthree\nno newline at the end');
  });

  it('gives a file of more than a few megabytes whole', async () => {
    const tree = await scratchWorktree();
    const big = Buffer.alloc(5 * 1024 * 1024, 'ab');
    await commitFile(tree, 'big.bin', big);
    const reading = await git.readCommittedFile(tree, 'big.bin');
    expect(Buffer.from(bytesOf(reading) as Uint8Array).equals(big)).toBe(true);
  });

  it('gives the last commit and not the stage nor the disk, when the file was changed and staged after it', async () => {
    const tree = await scratchWorktree();
    await commitFile(tree, 'src/rate.ts', 'export const rate = 1;\n');
    await writeFile(join(tree, 'src/rate.ts'), 'export const rate = 2;\n');
    await sandbox.git(tree, 'add', 'src/rate.ts');
    await writeFile(join(tree, 'src/rate.ts'), 'export const rate = 3;\n');
    const reading = await git.readCommittedFile(tree, 'src/rate.ts');
    expect(Buffer.from(bytesOf(reading) as Uint8Array).toString('utf8')).toBe('export const rate = 1;\n');
  });

  it('gives a file with a space and an accent in its name', async () => {
    const tree = await scratchWorktree();
    await commitFile(tree, 'docs/relatório final.md', '# relatório\n');
    const reading = await git.readCommittedFile(tree, 'docs/relatório final.md');
    expect(Buffer.from(bytesOf(reading) as Uint8Array).toString('utf8')).toBe('# relatório\n');
  });

  it.each([
    ['not staged', false],
    ['staged', true],
  ])('gives the bytes of the last commit for a file that was deleted and %s, though the disk no longer has it', async (_how, stage) => {
    const tree = await scratchWorktree();
    const binary = Uint8Array.from({ length: 300 }, (_, index) => (index * 5) % 256);
    await commitFile(tree, 'assets/old.bin', binary);
    if (stage) await sandbox.git(tree, 'rm', '--quiet', '--', 'assets/old.bin');
    else await unlink(join(tree, 'assets/old.bin'));
    const reading = await git.readCommittedFile(tree, 'assets/old.bin');
    expect(reading.kind).toBe('bytes');
    expect(Buffer.from(bytesOf(reading) as Uint8Array).equals(Buffer.from(binary))).toBe(true);
  });

  it('gives the bytes of the last commit by the old path for a file renamed with git mv, and fails by the new path, which the last commit does not have', async () => {
    const tree = await scratchWorktree();
    await commitFile(tree, 'src/rate.ts', 'export const rate = 1;\n');
    await sandbox.git(tree, 'mv', 'src/rate.ts', 'src/fee-rate.ts');
    const old = await git.readCommittedFile(tree, 'src/rate.ts');
    expect(Buffer.from(bytesOf(old) as Uint8Array).toString('utf8')).toBe('export const rate = 1;\n');
    expect(await git.readCommittedFile(tree, 'src/fee-rate.ts')).toEqual({ kind: 'failed', detail: "fatal: path 'src/fee-rate.ts' exists on disk, but not in 'HEAD'" });
  });

  it('fails with the first line of the error for a file that is new and staged, which the last commit does not have', async () => {
    expect(await git.readCommittedFile(acme101(), 'src/late-fee.test.ts')).toEqual({
      kind: 'failed',
      detail: "fatal: path 'src/late-fee.test.ts' exists on disk, but not in 'HEAD'",
    });
  });

  it('fails with the first line of the error for a path that is nowhere, not with an exception', async () => {
    expect(await git.readCommittedFile(acme101(), 'src/nowhere.ts')).toEqual({ kind: 'failed', detail: "fatal: path 'src/nowhere.ts' does not exist in 'HEAD'" });
  });

  it('fails for a path that is a folder of the last commit', async () => {
    const reading = await git.readCommittedFile(acme101(), 'src');
    expect(reading).toMatchObject({ kind: 'failed' });
    expect(reading.kind === 'failed' && reading.detail.startsWith('fatal:')).toBe(true);
  });

  it('fails for a folder that is not a worktree', async () => {
    const reading = await git.readCommittedFile(folder, 'src/late-fee.ts');
    expect(reading.kind === 'failed' && reading.detail.startsWith('fatal: not a git repository')).toBe(true);
  });

  it('fails for a folder that does not exist, because git cannot start in it', async () => {
    expect(await git.readCommittedFile(join(folder, 'gone'), 'src/late-fee.ts')).toMatchObject({ kind: 'failed' });
  });

  it('writes nothing: no file of the worktree and no file of its git folder changes in content or in modification time, the index included', async () => {
    const tree = acme101();
    const gitDir = await sandbox.git(tree, 'rev-parse', '--absolute-git-dir');
    // A file touched with no change of content makes the index stale: a git that may write would refresh it, and that is the write that must not happen.
    const when = new Date(Date.UTC(2026, 10, 2));
    await utimes(join(tree, 'README.md'), when, when);
    const before = [await fingerprint(tree, [join(tree, '.git')]), await fingerprint(gitDir)];
    await git.readCommittedFile(tree, 'src/late-fee.ts');
    await git.readCommittedFile(tree, 'src/late-fee.test.ts');
    const after = [await fingerprint(tree, [join(tree, '.git')]), await fingerprint(gitDir)];
    expect(after).toEqual(before);
    expect(Object.keys(before[1] ?? {}).some((path) => path.endsWith('/index'))).toBe(true);
  });
});

describe('the language git speaks when it reads a file of the last commit', () => {
  let folder: string;

  beforeAll(async () => {
    folder = await mkdtemp(join(tmpdir(), 'ticketree-committed-file-env-'));
    // A git that writes the environment it was given and the arguments it was called with, and then answers with one byte.
    const bin = join(folder, 'bin');
    await mkdir(bin);
    await writeFile(join(bin, 'git'), '#!/bin/sh\n/usr/bin/env > "$FAKE_GIT_ENV"\nprintf "%s\\n" "$*" > "$FAKE_GIT_ARGS"\nprintf x\n');
    await chmod(join(bin, 'git'), 0o755);
  });

  afterAll(async () => {
    await rm(folder, { recursive: true, force: true });
  });

  /** The environment the fake git received, as it wrote it, and the arguments it was called with. */
  async function asked(given: NodeJS.ProcessEnv): Promise<{ env: Map<string, string>; args: string }> {
    const envFile = join(folder, 'env.txt');
    const argsFile = join(folder, 'args.txt');
    const git = createNodeGit({ env: { ...given, PATH: join(folder, 'bin'), FAKE_GIT_ENV: envFile, FAKE_GIT_ARGS: argsFile } });
    expect(await git.readCommittedFile(folder, 'package.json')).toEqual({ kind: 'bytes', bytes: new TextEncoder().encode('x') });
    const env = new Map<string, string>();
    for (const line of (await readFile(envFile, 'utf8')).split('\n')) {
      const at = line.indexOf('=');
      if (at > 0) env.set(line.slice(0, at), line.slice(at + 1));
    }
    return { env, args: (await readFile(argsFile, 'utf8')).trim() };
  }

  it('reads it with LC_ALL=C and without LANGUAGE, whatever other language the environment has, and leaves the rest of the environment as it is', async () => {
    const { env, args } = await asked({ LANG: 'pt_BR.UTF-8', LC_ALL: 'pt_BR.UTF-8', LANGUAGE: 'pt_BR:pt', GIT_AUTHOR_NAME: 'Someone' });
    expect(env.get('LC_ALL')).toBe('C');
    expect(env.has('LANGUAGE')).toBe(false);
    expect(env.get('LANG')).toBe('pt_BR.UTF-8');
    expect(env.get('GIT_AUTHOR_NAME')).toBe('Someone');
    expect(args).toBe('cat-file blob HEAD:package.json');
  });

  it('reads it with LC_ALL=C when the environment has no language at all', async () => {
    const { env } = await asked({});
    expect(env.get('LC_ALL')).toBe('C');
    expect(env.has('LANGUAGE')).toBe(false);
  });
});
