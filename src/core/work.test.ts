import { describe, expect, it } from 'vitest';
import { createMemoryDisk } from '../../sim/ports/memory-disk.ts';
import { createMemoryGit } from '../../sim/ports/memory-git.ts';
import type { DiskPort, GitPort, UnshallowResult } from './ports.ts';
import { createWork } from './work.ts';

interface Port {
  read(path: string): Promise<string>;
}

/** A port whose answers wait until the test gives them. */
function heldPort(): { port: Port; asked: string[]; answer: (text: string) => void; fail: (error: Error) => void } {
  const asked: string[] = [];
  const waiting: { resolve: (text: string) => void; reject: (error: Error) => void }[] = [];
  const port: Port = {
    read(path) {
      asked.push(path);
      return new Promise((resolve, reject) => waiting.push({ resolve, reject }));
    },
  };
  return {
    port,
    asked,
    answer: (text) => waiting.shift()?.resolve(text),
    fail: (error) => waiting.shift()?.reject(error),
  };
}

/** Whether the promise has settled, after everything already queued has run. */
async function hasSettled(promise: Promise<unknown>): Promise<boolean> {
  let settled = false;
  void promise.then(
    () => (settled = true),
    () => (settled = true),
  );
  await new Promise((resolve) => setTimeout(resolve, 0));
  return settled;
}

describe('the work the extension leaves running on its ports', () => {
  it('is finished at once when nothing was asked', async () => {
    const work = createWork();
    expect(await hasSettled(work.finished())).toBe(true);
  });

  it('is not finished while a call to a port runs, and is when it answers', async () => {
    const held = heldPort();
    const work = createWork();
    const reading = work.track(held.port).read('a');
    const finished = work.finished();
    expect(await hasSettled(finished)).toBe(false);
    held.answer('text of a');
    expect(await reading).toBe('text of a');
    expect(await hasSettled(finished)).toBe(true);
  });

  it('counts a call that fails until it fails, and gives the failure to the caller', async () => {
    const held = heldPort();
    const work = createWork();
    const reading = work.track(held.port).read('a');
    const finished = work.finished();
    expect(await hasSettled(finished)).toBe(false);
    held.fail(new Error('no such file'));
    await expect(reading).rejects.toThrow('no such file');
    expect(await hasSettled(finished)).toBe(true);
  });

  it('waits also for a call that a running one started', async () => {
    const held = heldPort();
    const work = createWork();
    const port = work.track(held.port);
    void port.read('a').then(() => port.read('b'));
    const finished = work.finished();
    held.answer('text of a');
    expect(await hasSettled(finished)).toBe(false);
    expect(held.asked).toEqual(['a', 'b']);
    held.answer('text of b');
    expect(await hasSettled(finished)).toBe(true);
  });

  it('waits for an Unshallow of the git port, as for any other call of it', async () => {
    let answer: (result: UnshallowResult) => void = () => undefined;
    const git: GitPort = { ...createMemoryGit({}), unshallow: () => new Promise((resolve) => (answer = resolve)) };
    const work = createWork();
    const unshallowing = work.track(git).unshallow('/ws/docs-site');
    const finished = work.finished();
    expect(await hasSettled(finished)).toBe(false);
    answer({ kind: 'unshallowed' });
    expect(await unshallowing).toEqual({ kind: 'unshallowed' });
    expect(await hasSettled(finished)).toBe(true);
  });

  it('waits for the creation of a folder by the disk port, as for any other call of it, and creates none after it is stopped', async () => {
    let answer: () => void = () => undefined;
    const created: string[] = [];
    const disk: DiskPort = { ...createMemoryDisk({}), createFolder: (path) => (created.push(path), new Promise((resolve) => (answer = resolve))) };
    const work = createWork();
    const creating = work.track(disk).createFolder('/ws/z-tickets/ACME-400');
    const finished = work.finished();
    expect(await hasSettled(finished)).toBe(false);
    answer();
    await creating;
    expect(await hasSettled(finished)).toBe(true);
    work.stop();
    void work.track(disk).createFolder('/ws/z-tickets/ACME-500');
    expect(created).toEqual(['/ws/z-tickets/ACME-400']);
  });

  it('after it is stopped, starts no call on the port, and is finished when what was running answers', async () => {
    const held = heldPort();
    const work = createWork();
    const port = work.track(held.port);
    void port.read('a');
    work.stop();
    const late = port.read('b');
    const finished = work.finished();
    expect(held.asked).toEqual(['a']);
    expect(await hasSettled(finished)).toBe(false);
    held.answer('text of a');
    expect(await hasSettled(finished)).toBe(true);
    expect(await hasSettled(late)).toBe(false);
  });
});
