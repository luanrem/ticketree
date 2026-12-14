import { describe, expect, it } from 'vitest';
import { createMemoryInstall } from '../../sim/ports/memory-install.ts';
import type { InstallTarget } from './install.ts';
import { createInstallQueue } from './install-queue.ts';
import type { InstallPort, InstallResult } from './ports.ts';

const ACME_102: InstallTarget = { worktree: '/workspace/z-tickets/ACME-100/ACME-102/web-app', repo: 'web-app', shortKey: '102', key: 'ACME-102', command: 'npm ci' };
const ACME_101: InstallTarget = { worktree: '/workspace/z-tickets/ACME-100/ACME-101/billing-api', repo: 'billing-api', shortKey: '101', key: 'ACME-101', command: 'yarn install --frozen-lockfile' };
const ACME_202: InstallTarget = { worktree: '/workspace/z-tickets/ACME-200/ACME-202/shared-types', repo: 'shared-types', shortKey: '202', key: 'ACME-202', command: 'pnpm install --frozen-lockfile' };

/** An install port whose runs each wait until the test ends them, with the result it gives, and that tells which folders it was asked to run in. */
function heldPort(): { port: InstallPort; folders: string[]; end: (result?: InstallResult) => void } {
  const folders: string[] = [];
  const ends: ((result: InstallResult) => void)[] = [];
  return {
    port: { run: (folder) => (folders.push(folder), new Promise((resolve) => ends.push(resolve))) },
    folders,
    end: (result = { kind: 'installed' }) => ends.shift()?.(result),
  };
}

/** Lets the promises that are due run. */
const settled = async (): Promise<void> => {
  for (let tries = 0; tries < 10; tries++) await Promise.resolve();
};

describe('the queue of the installs of the window', () => {
  it('runs the install it is asked for through the port, in the folder of the worktree with the command, and gives what the install gives', async () => {
    const port = createMemoryInstall();
    const lines: string[] = [];
    expect(await createInstallQueue(port).request(ACME_102, (line) => lines.push(line))).toBeUndefined();
    expect(port.runs).toEqual([{ folder: ACME_102.worktree, command: 'npm ci' }]);
    expect(lines).toEqual([`Installing in ${ACME_102.worktree}: npm ci`, `${ACME_102.worktree}: install finished`]);
  });

  it('runs one install at a time: the Install of ACME-101, asked while the one of ACME-102 runs, starts only when that one is over', async () => {
    const held = heldPort();
    const queue = createInstallQueue(held.port);
    const first = queue.request(ACME_102, () => undefined);
    const second = queue.request(ACME_101, () => undefined);
    await settled();
    expect(held.folders).toEqual([ACME_102.worktree]);
    held.end();
    await first;
    await settled();
    expect(held.folders).toEqual([ACME_102.worktree, ACME_101.worktree]);
    held.end();
    await second;
  });

  it('starts the next install when the one before fails, and gives each request its own end: the notice of the failure to the first only', async () => {
    const held = heldPort();
    const queue = createInstallQueue(held.port);
    const first = queue.request(ACME_102, () => undefined);
    const second = queue.request(ACME_101, () => undefined);
    await settled();
    held.end({ kind: 'failed', code: 1 });
    expect(await first).toMatchObject({ text: 'Install failed in web-app (102).' });
    await settled();
    expect(held.folders).toEqual([ACME_102.worktree, ACME_101.worktree]);
    held.end();
    expect(await second).toBeUndefined();
  });

  it('runs the installs in the order they were asked for', async () => {
    const held = heldPort();
    const queue = createInstallQueue(held.port);
    const requests = [ACME_202, ACME_102, ACME_101].map((target) => queue.request(target, () => undefined));
    for (let ended = 0; ended < 3; ended++) {
      await settled();
      held.end();
    }
    await Promise.all(requests);
    expect(held.folders).toEqual([ACME_202.worktree, ACME_102.worktree, ACME_101.worktree]);
  });

  it('goes on to the next install when one throws, as an install port must not, and rejects only the request of the one that threw', async () => {
    const folders: string[] = [];
    const port: InstallPort = {
      run: (folder) => (folders.push(folder), folder === ACME_102.worktree ? Promise.reject(new Error('spawn sh ENOENT')) : Promise.resolve({ kind: 'installed' })),
    };
    const queue = createInstallQueue(port);
    const first = queue.request(ACME_102, () => undefined);
    const second = queue.request(ACME_101, () => undefined);
    await expect(first).rejects.toThrow('spawn sh ENOENT');
    expect(await second).toBeUndefined();
    expect(folders).toEqual([ACME_102.worktree, ACME_101.worktree]);
  });

  it('starts an install asked for after the queue emptied at once', async () => {
    const port = createMemoryInstall();
    const queue = createInstallQueue(port);
    await queue.request(ACME_102, () => undefined);
    await queue.request(ACME_101, () => undefined);
    expect(port.runs.map(({ folder }) => folder)).toEqual([ACME_102.worktree, ACME_101.worktree]);
  });
});
