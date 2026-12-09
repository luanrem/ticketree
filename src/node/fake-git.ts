import { chmod, mkdtemp, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

/**
 * For tests only, and never imported by the extension: a `git` that is a shell script, to put first in the PATH of the adapter.
 * It writes the script, as an executable `git`, in a new folder inside `folder` (the folder of the test, which the test removes at the end) and gives back
 * `base` with a PATH that has that folder in front of the PATH of the machine, so that the tools the script calls (`head`, `tr`, `sleep`) are still found.
 * It gives the environment, and not the adapter: each test creates the adapter with the options it needs.
 */
export async function fakeGit(folder: string, body: string, base: NodeJS.ProcessEnv): Promise<NodeJS.ProcessEnv> {
  const bin = await mkdtemp(join(folder, 'fake-git-'));
  await writeFile(join(bin, 'git'), `#!/bin/sh\n${body}\n`);
  await chmod(join(bin, 'git'), 0o755);
  return { ...base, PATH: `${bin}:${process.env.PATH ?? ''}` };
}
