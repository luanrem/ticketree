// A `git` for the PATH of the real adapter, whose `merge-tree` is slow and keeps writing into the clone while it lasts: the preview of a
// conflict as it is on a slow disk, which writes its objects into the clone for as long as it runs. Every other command is the real git.

import { accessSync, constants } from 'node:fs';
import { chmod, mkdir, writeFile } from 'node:fs/promises';
import { delimiter, join } from 'node:path';

// Set by the slow `git` when it hands a command on, so that a `git` which finds it again in the PATH makes it fail instead of calling
// itself without end. Not a `GIT_` name: a `git` wrapper may drop those.
const GUARD = 'TICKETREE_SLOW_GIT_DELEGATED';

/** What `installSlowMergeTree` gives back. */
export interface SlowMergeTree {
  /** The environment for `createNodeGit`: the one it was given, with the folder of the slow `git` first in the PATH. */
  env: NodeJS.ProcessEnv;
  /** The file that the slow `merge-tree` creates when it starts, before it writes anything. */
  started: string;
}

/** The first `git` that the PATH finds. */
export function realGit(path: string | undefined): string {
  for (const folder of (path ?? '').split(delimiter)) {
    const candidate = join(folder, 'git');
    try {
      accessSync(candidate, constants.X_OK);
      return candidate;
    } catch {
      // Not in this folder.
    }
  }
  throw new Error('no git in the PATH');
}

/**
 * Writes the slow `git` in `folder` and gives the environment that finds it. Its `merge-tree` creates `started`, then writes a new file
 * in the objects of the clone, as fast as it can, for `lastsMs`, and then does what the real one does.
 */
export async function installSlowMergeTree(folder: string, env: NodeJS.ProcessEnv, lastsMs: number): Promise<SlowMergeTree> {
  const real = realGit(env.PATH);
  const started = join(folder, 'merge-tree-started');
  const bin = join(folder, 'bin');
  await mkdir(bin, { recursive: true });
  const script = `#!${process.execPath}
const { spawnSync } = require('node:child_process');
const { mkdirSync, writeFileSync } = require('node:fs');
const { delimiter, join } = require('node:path');
if (process.env.${GUARD}) {
  process.stderr.write('the slow git called itself\\n');
  process.exit(127);
}
const env = { ...process.env, ${GUARD}: '1', PATH: (process.env.PATH ?? '').split(delimiter).filter((entry) => entry !== ${JSON.stringify(bin)}).join(delimiter) };
const args = process.argv.slice(2);
if (args[0] === 'merge-tree') {
  const common = spawnSync(${JSON.stringify(real)}, ['rev-parse', '--path-format=absolute', '--git-common-dir'], { encoding: 'utf8', env }).stdout.trim();
  const objects = join(common, 'objects', 'ff');
  mkdirSync(objects, { recursive: true });
  writeFileSync(${JSON.stringify(started)}, '');
  const end = Date.now() + ${lastsMs};
  for (let index = 0; Date.now() < end; index++) writeFileSync(join(objects, 'slow-' + index), '');
}
process.exit(spawnSync(${JSON.stringify(real)}, args, { stdio: 'inherit', env }).status ?? 1);
`;
  await writeFile(join(bin, 'git'), script);
  await chmod(join(bin, 'git'), 0o755);
  return { env: { ...env, PATH: `${bin}${delimiter}${env.PATH ?? ''}` }, started };
}
