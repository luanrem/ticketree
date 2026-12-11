import { chmod, mkdtemp, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

/**
 * For tests only, and never imported by the extension: a `gh` that is a shell script, to put first in the PATH of the adapter, in the mould of `fakeGit`.
 * It writes the script, as an executable `gh`, in a new folder inside `folder` (the folder of the test, which the test removes at the end) and gives back
 * `base` with a PATH that has that folder in front of the PATH of the machine, so that the tools the script calls (`cat`, `printf`, `sleep`) are still found.
 * No test reaches the network: the script answers on its own, and the `gh` of the machine, if there is one, comes after it.
 */
export async function fakeGh(folder: string, body: string, base: NodeJS.ProcessEnv): Promise<NodeJS.ProcessEnv> {
  const bin = await mkdtemp(join(folder, 'fake-gh-'));
  await writeFile(join(bin, 'gh'), `#!/bin/sh\n${body}\n`);
  await chmod(join(bin, 'gh'), 0o755);
  return { ...base, PATH: `${bin}:${process.env.PATH ?? ''}` };
}
