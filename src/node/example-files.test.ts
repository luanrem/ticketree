import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildSandbox, type Sandbox } from '../../scripts/sandbox.ts';
import { EXAMPLE_FILES } from '../../sim/ports/example-files.ts';

describe('the files of the example disk', () => {
  let folder: string;
  let sandbox: Sandbox;

  beforeAll(async () => {
    folder = await mkdtemp(join(tmpdir(), 'ticketree-example-files-'));
    sandbox = await buildSandbox(folder);
  });

  afterAll(async () => {
    await rm(folder, { recursive: true, force: true });
  });

  it('have the same content as the files of the sandbox, so that the simulator shows what the real disk would', async () => {
    const found = await Promise.all(Object.keys(EXAMPLE_FILES).map(async (path) => [path, await readFile(join(sandbox.workspace, path), 'utf8')] as const));
    expect(Object.fromEntries(found)).toEqual(EXAMPLE_FILES);
  });
});
