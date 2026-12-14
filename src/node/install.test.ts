import { mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { InstallResult } from '../core/ports.ts';
import { createNodeInstall } from './install.ts';

describe('what the install adapter does with a command', () => {
  let folder: string;
  const install = createNodeInstall();

  beforeAll(async () => {
    // The real path: the shell says where it is without the links of the temporary folder.
    folder = await realpath(await mkdtemp(join(tmpdir(), 'ticketree-install-')));
  });

  afterAll(async () => {
    await rm(folder, { recursive: true, force: true });
  });

  /** Runs the command in the folder and gives the lines it wrote, in the order they came, with the result. */
  async function run(command: string, where = folder): Promise<{ lines: string[]; result: InstallResult }> {
    const lines: string[] = [];
    const result = await install.run(where, command, (line) => lines.push(line));
    return { lines, result };
  }

  it('runs the command with the folder as the folder of work, through the shell, so that && and > work', async () => {
    const { lines, result } = await run("pwd && printf 'done\\n' > made.txt");
    expect(result).toEqual({ kind: 'installed' });
    expect(lines).toEqual([folder]);
    expect(await readFile(join(folder, 'made.txt'), 'utf8')).toBe('done\n');
  });

  it('gives each line of the output and of the error, with no end of line, and the last line even with no end of line', async () => {
    const { lines } = await run("echo one; echo two >&2; printf 'three'");
    expect(lines).toEqual(['one', 'two', 'three']);
  });

  it('gives each line as it comes, while the command still runs', async () => {
    const lines: string[] = [];
    let release: () => void = () => undefined;
    const second = new Promise<void>((resolve) => (release = resolve));
    const ended = install.run(folder, `echo first; while [ ! -f ${join(folder, 'go')} ]; do sleep 0.05; done; echo second`, (line) => {
      lines.push(line);
      if (line === 'first') release();
    });
    await second;
    expect(lines).toEqual(['first']);
    await run('touch go');
    expect(await ended).toEqual({ kind: 'installed' });
    expect(lines).toEqual(['first', 'second']);
  });

  it('says installed for an exit of 0 and failed with the code for any other', async () => {
    expect((await run('exit 0')).result).toEqual({ kind: 'installed' });
    expect((await run('echo nope >&2; exit 3')).result).toEqual({ kind: 'failed', code: 3 });
  });

  it('gives the code a shell gives a command stopped by a signal: 128 and the number of the signal', async () => {
    expect((await run('kill -TERM $$')).result).toEqual({ kind: 'failed', code: 143 });
  });

  it('gives the command no keyboard: a command that reads from it gets nothing and ends instead of waiting', async () => {
    const { lines, result } = await run('if read answer; then echo "read $answer"; else echo "nothing to read"; fi');
    expect(result).toEqual({ kind: 'installed' });
    expect(lines).toEqual(['nothing to read']);
  });

  it('runs with the environment of the extension and GIT_TERMINAL_PROMPT=0, so that a git under the command never asks for a password', async () => {
    const withPrompt = createNodeInstall({ env: { ...process.env, GIT_TERMINAL_PROMPT: '1', TICKETREE_EXAMPLE: 'kept' } });
    const lines: string[] = [];
    await withPrompt.run(folder, 'echo "$GIT_TERMINAL_PROMPT $TICKETREE_EXAMPLE"', (line) => lines.push(line));
    expect(lines).toEqual(['0 kept']);
  });

  it('runs the command in a group of processes of its own, which the shell leads', async () => {
    // The fifth field of /proc/{pid}/stat is the group of the process; the shell leads its group when the group is its own.
    const { lines } = await run("echo $$; cut -d ' ' -f 5 /proc/$$/stat");
    const [shell, group] = lines;
    expect(shell).toMatch(/^\d+$/);
    expect(group).toBe(shell);
    expect(group).not.toBe(String(process.pid));
  });

  it('says it did not start, with the first line of the error of the system, for a folder that is not there', async () => {
    const { lines, result } = await run('echo never', join(folder, 'missing'));
    expect(lines).toEqual([]);
    expect(result).toMatchObject({ kind: 'notStarted' });
    expect(result.kind === 'notStarted' && result.detail).toMatch(/ENOENT/);
    expect(result.kind === 'notStarted' && result.detail).not.toContain('\n');
  });

  it('says it did not start, and does not throw, for a folder that is a file, where Node fails before there is a process', async () => {
    await writeFile(join(folder, 'a-file'), '');
    const { lines, result } = await run('echo never', join(folder, 'a-file'));
    expect(lines).toEqual([]);
    expect(result.kind === 'notStarted' && result.detail).toMatch(/ENOTDIR/);
  });

  it('says it did not start, with the first line of the error of the system, for a shell that does not start', async () => {
    const lines: string[] = [];
    const result = await createNodeInstall({ shell: join(folder, 'no-shell') }).run(folder, 'echo never', (line) => lines.push(line));
    expect(lines).toEqual([]);
    expect(result.kind === 'notStarted' && result.detail).toMatch(/ENOENT/);
  });
});
