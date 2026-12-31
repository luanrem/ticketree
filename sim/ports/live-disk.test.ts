import { describe, expect, it } from 'vitest';
import { createLiveDisk } from './live-disk.ts';
import { createMemoryDisk } from './memory-disk.ts';

describe('a disk over a record of files that a test changes', () => {
  it('reads a file that the test added to the record after the disk was made', async () => {
    const files: Record<string, string> = {};
    const disk = createLiveDisk(files);
    expect(await disk.readText('/workspace/z-tickets/note.md')).toBeUndefined();
    files['/workspace/z-tickets/note.md'] = 'hello';
    expect(await disk.readText('/workspace/z-tickets/note.md')).toBe('hello');
    expect(await disk.tryReadText('/workspace/z-tickets/note.md')).toEqual({ kind: 'text', text: 'hello' });
    expect(await disk.tryReadBytes('/workspace/z-tickets/note.md')).toEqual({ kind: 'bytes', bytes: new TextEncoder().encode('hello') });
    expect((await disk.list('/workspace/z-tickets')).map((entry) => entry.name)).toContain('note.md');
  });

  it('writes what it is given into the record, and the folder it creates as a path that ends with a slash', async () => {
    const files: Record<string, string> = {};
    const disk = createLiveDisk(files);
    await disk.writeText('/workspace/z-tickets/note.md', 'hello');
    await disk.createFolder('/workspace/z-tickets/ACME-1');
    expect(files).toEqual({ '/workspace/z-tickets/note.md': 'hello', '/workspace/z-tickets/ACME-1/': '' });
    expect(await disk.isDirectory('/workspace/z-tickets/ACME-1')).toBe(true);
    expect(await disk.readText('/workspace/z-tickets/note.md')).toBe('hello');
  });

  it('shows the example workspace by default, and only what is in the record over the disk it is given', async () => {
    expect(await createLiveDisk({}).isDirectory('/workspace/z-tickets')).toBe(true);
    const memory = createLiveDisk({ '/a/b.txt': 'b' }, { base: createMemoryDisk });
    expect(await memory.isDirectory('/workspace/z-tickets')).toBe(false);
    expect((await memory.list('/a')).map((entry) => entry.name)).toEqual(['b.txt']);
  });

  it('passes the options of the folder to the disk it is over, so that with no parents and the folder above missing it fails as that disk does, and nothing lands in the record', async () => {
    const files: Record<string, string> = {};
    const disk = createLiveDisk(files, { base: createMemoryDisk });
    await expect(disk.createFolder('/a/b/c', { parents: false })).rejects.toThrow('ENOENT');
    expect(files).toEqual({});
    await disk.createFolder('/a/b/c');
    expect(files).toEqual({ '/a/b/c/': '' });
  });

  describe('failures', () => {
    it('fails every folder it is asked to create with the error given, and nothing lands in the record', async () => {
      const files: Record<string, string> = {};
      const error = new Error('EACCES: permission denied');
      const disk = createLiveDisk(files, { failures: { create: error } });
      await expect(disk.createFolder('/workspace/z-tickets/ACME-1')).rejects.toBe(error);
      await expect(disk.createFolder('/workspace/z-tickets/ACME-2')).rejects.toBe(error);
      expect(files).toEqual({});
    });

    it('fails the listing of that path only', async () => {
      const error = new Error('EACCES: permission denied, scandir');
      const disk = createLiveDisk({}, { failures: { list: { path: '/workspace/z-tickets', error } } });
      await expect(disk.list('/workspace/z-tickets')).rejects.toBe(error);
      expect(await disk.list('/workspace')).toEqual(expect.arrayContaining([expect.objectContaining({ name: 'z-tickets' })]));
    });

    it('fails the writing of that path only, and the record does not change', async () => {
      const files: Record<string, string> = {};
      const error = new Error('EACCES: permission denied, open');
      const disk = createLiveDisk(files, { failures: { write: { path: '/w/a.json', error } } });
      await expect(disk.writeText('/w/a.json', 'x')).rejects.toBe(error);
      expect(files).toEqual({});
      await disk.writeText('/w/b.json', 'y');
      expect(files).toEqual({ '/w/b.json': 'y' });
    });

    it('fails from the moment the test sets the failure, even after the disk was made and used', async () => {
      const files: Record<string, string> = {};
      const failures: NonNullable<Parameters<typeof createLiveDisk>[1]>['failures'] = {};
      const disk = createLiveDisk(files, { failures });
      await disk.createFolder('/workspace/z-tickets/ACME-1');
      await disk.writeText('/w/a.json', 'x');
      await disk.list('/workspace/z-tickets');
      const error = new Error('EIO');
      failures.create = error;
      failures.list = { path: '/workspace/z-tickets', error };
      failures.write = { path: '/w/a.json', error };
      await expect(disk.createFolder('/workspace/z-tickets/ACME-2')).rejects.toBe(error);
      await expect(disk.list('/workspace/z-tickets')).rejects.toBe(error);
      await expect(disk.writeText('/w/a.json', 'z')).rejects.toBe(error);
      expect(files['/w/a.json']).toBe('x');
    });
  });

  it('measures a folder over the record as it is now, with the files the test added', async () => {
    const files: Record<string, string> = {};
    const disk = createLiveDisk(files, { base: createMemoryDisk });
    expect(await disk.sizeOf('/a')).toMatchObject({ kind: 'failed' });
    files['/a/b.txt'] = 'hello';
    expect(await disk.sizeOf('/a')).toEqual({ kind: 'size', bytes: 5 });
  });

  it('gives the size of the example for the worktree of ACME-101 over the example workspace', async () => {
    expect(await createLiveDisk({}).sizeOf('/workspace/z-tickets/ACME-100/ACME-101/billing-api')).toEqual({ kind: 'size', bytes: 440401920 });
  });
});
