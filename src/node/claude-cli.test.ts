import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createNodeClaudeCli } from './claude-cli.ts';

describe('the search of the Claude CLI', () => {
  let folder: string;
  let home: string;

  beforeEach(async () => {
    folder = await mkdtemp(join(tmpdir(), 'ticketree-claude-cli-'));
    home = join(folder, 'home');
    await mkdir(home);
  });

  afterEach(async () => {
    await rm(folder, { recursive: true, force: true });
  });

  /** Puts an empty file at the path below the temporary folder, with the folders above it. */
  async function file(path: string): Promise<void> {
    await mkdir(join(folder, path, '..'), { recursive: true });
    await writeFile(join(folder, path), '');
  }

  it('finds a command the PATH of the process has', async () => {
    // The tests call git itself, so it is in the PATH they run with.
    expect(await createNodeClaudeCli({ command: 'git', path: process.env.PATH, home, platform: process.platform }).isFound()).toBe(true);
  });

  it('does not find a command that is in no folder of the PATH and in no common place', async () => {
    expect(await createNodeClaudeCli({ command: 'ticketree-no-such-command', path: process.env.PATH, home, platform: process.platform }).isFound()).toBe(false);
  });

  it('finds the command in a folder of the PATH that is not the first', async () => {
    await file('bin/claude');
    expect(await createNodeClaudeCli({ command: 'claude', path: `${join(folder, 'none')}:${join(folder, 'bin')}`, home, platform: 'linux' }).isFound()).toBe(true);
  });

  it('does not take a folder with the name of the command for the command', async () => {
    await mkdir(join(folder, 'bin/claude'), { recursive: true });
    expect(await createNodeClaudeCli({ command: 'claude', path: join(folder, 'bin'), home, platform: 'linux' }).isFound()).toBe(false);
  });

  it.each(['home/.local/bin/claude', 'home/.claude/local/claude'])('finds the command out of the PATH, in %s of the home folder', async (path) => {
    await file(path);
    expect(await createNodeClaudeCli({ command: 'claude', path: join(folder, 'bin'), home, platform: 'linux' }).isFound()).toBe(true);
  });

  it('does not find the command with no PATH and a home folder without it in a common place', async () => {
    await file('home/.local/bin/other');
    expect(await createNodeClaudeCli({ command: 'claude', path: undefined, home, platform: 'linux' }).isFound()).toBe(false);
  });

  it('finds the command on Windows with an extension of PATHEXT, in the PATH separated by semicolons', async () => {
    await file('bin/claude.CMD');
    expect(await createNodeClaudeCli({ command: 'claude', path: `${join(folder, 'none')};${join(folder, 'bin')}`, pathExt: '.EXE;.CMD', home, platform: 'win32' }).isFound()).toBe(true);
  });

  it('does not find the command on Windows without an extension of PATHEXT', async () => {
    await file('bin/claude');
    expect(await createNodeClaudeCli({ command: 'claude', path: join(folder, 'bin'), pathExt: '.EXE;.CMD', home, platform: 'win32' }).isFound()).toBe(false);
  });

  it('finds the command on Windows out of the PATH, in .local\\bin of the user profile, as claude.exe', async () => {
    await file('home/.local/bin/claude.exe');
    expect(await createNodeClaudeCli({ command: 'claude', path: undefined, pathExt: '.EXE', home, platform: 'win32' }).isFound()).toBe(true);
  });

  it('does not look in .claude/local of the user profile on Windows', async () => {
    await file('home/.claude/local/claude.exe');
    expect(await createNodeClaudeCli({ command: 'claude', path: undefined, pathExt: '.EXE', home, platform: 'win32' }).isFound()).toBe(false);
  });
});
