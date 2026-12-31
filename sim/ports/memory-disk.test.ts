import { describe, expect, it } from 'vitest';
import { createMemoryDisk } from './memory-disk.ts';

describe('the in-memory disk', () => {
  const disk = createMemoryDisk({ '/ws/a/ticket.md': 'text', '/ws/a/b/c.md': 'deep', '/ws/empty/': '' });

  it('lists the folders and files directly inside a folder', async () => {
    expect(await disk.list('/ws')).toEqual([
      { name: 'a', kind: 'directory', link: false },
      { name: 'empty', kind: 'directory', link: false },
    ]);
    expect(await disk.list('/ws/a')).toEqual([
      { name: 'ticket.md', kind: 'file', link: false },
      { name: 'b', kind: 'directory', link: false },
    ]);
  });

  it('lists an empty folder as empty and a folder that does not exist as empty too', async () => {
    expect(await disk.list('/ws/empty')).toEqual([]);
    expect(await disk.list('/ws/nowhere')).toEqual([]);
  });

  it('reads a file, and gives nothing for a missing file or a folder', async () => {
    expect(await disk.readText('/ws/a/ticket.md')).toBe('text');
    expect(await disk.readText('/ws/a/missing.md')).toBeUndefined();
    expect(await disk.readText('/ws/a')).toBeUndefined();
  });

  it('tells a file that is not there from one that is, and calls a folder a file that cannot be read', async () => {
    expect(await disk.tryReadText('/ws/a/ticket.md')).toEqual({ kind: 'text', text: 'text' });
    expect(await disk.tryReadText('/ws/a/missing.md')).toEqual({ kind: 'missing' });
    expect(await disk.tryReadText('/ws/a')).toMatchObject({ kind: 'failed' });
  });

  it('reads the bytes of a text file, those of a file given as bytes as they are, and tells a missing file from a folder', async () => {
    const bytes = Uint8Array.from([0xff, 0xfe, 0x00, 0x80]);
    const mixed = createMemoryDisk({ '/ws/a.txt': 'text', '/ws/b.bin': bytes });
    expect(await mixed.tryReadBytes('/ws/a.txt')).toEqual({ kind: 'bytes', bytes: new TextEncoder().encode('text') });
    expect(await mixed.tryReadBytes('/ws/b.bin')).toEqual({ kind: 'bytes', bytes });
    expect(await mixed.tryReadBytes('/ws/missing.bin')).toEqual({ kind: 'missing' });
    expect(await mixed.tryReadBytes('/ws')).toMatchObject({ kind: 'failed' });
  });

  it('tells a folder from a file, and a path that is not there is no folder', async () => {
    expect(await disk.isDirectory('/ws/a')).toBe(true);
    expect(await disk.isDirectory('/ws/a/b')).toBe(true);
    expect(await disk.isDirectory('/ws/empty')).toBe(true);
    expect(await disk.isDirectory('/ws/a/ticket.md')).toBe(false);
    expect(await disk.isDirectory('/ws/a/missing')).toBe(false);
  });

  it('writes a file, creating the folders that are missing, and reads it back and lists it', async () => {
    const written = createMemoryDisk({});
    await written.writeText('/ws/z-tickets/.ticketree/colors.json', '{}');
    expect(await written.readText('/ws/z-tickets/.ticketree/colors.json')).toBe('{}');
    expect(await written.list('/ws/z-tickets')).toEqual([{ name: '.ticketree', kind: 'directory', link: false }]);
    expect(await written.list('/ws/z-tickets/.ticketree')).toEqual([{ name: 'colors.json', kind: 'file', link: false }]);
  });

  it('replaces the text of a file that was there', async () => {
    const written = createMemoryDisk({ '/ws/a.json': 'old' });
    await written.writeText('/ws/a.json', 'new');
    expect(await written.readText('/ws/a.json')).toBe('new');
    expect(await written.list('/ws')).toEqual([{ name: 'a.json', kind: 'file', link: false }]);
  });

  it('lists a link to a folder as a folder and a link to a file, or to nothing, as a file, each marked as a link, and follows them', async () => {
    const linked = createMemoryDisk(
      { '/ws/story/spec.md': 'spec', '/ws/story/docs/adr.md': 'adr', '/ws/elsewhere/design.md': 'design' },
      { '/ws/story/docs/self': '/ws/story', '/ws/story/design.md': '/ws/elsewhere/design.md', '/ws/story/broken': '/ws/nowhere' },
    );
    expect(await linked.list('/ws/story')).toEqual([
      { name: 'spec.md', kind: 'file', link: false },
      { name: 'docs', kind: 'directory', link: false },
      { name: 'design.md', kind: 'file', link: true },
      { name: 'broken', kind: 'file', link: true },
    ]);
    expect(await linked.list('/ws/story/docs')).toEqual([
      { name: 'adr.md', kind: 'file', link: false },
      { name: 'self', kind: 'directory', link: true },
    ]);
    expect(await linked.list('/ws/story/docs/self/docs')).toEqual(await linked.list('/ws/story/docs'));
    expect(await linked.isDirectory('/ws/story/docs/self')).toBe(true);
    expect(await linked.readText('/ws/story/design.md')).toBe('design');
    expect(await linked.readText('/ws/story/broken')).toBeUndefined();
  });

  it('fails to write over a folder', async () => {
    await expect(createMemoryDisk({ '/ws/a/b.md': 'x' }).writeText('/ws/a', 'text')).rejects.toThrow();
  });

  it('creates an empty folder, and the folders that are missing above it', async () => {
    const disk = createMemoryDisk({ '/ws/readme.md': 'x' });
    await disk.createFolder('/ws/z-tickets/ACME-400');
    expect(await disk.list('/ws')).toEqual([
      { name: 'readme.md', kind: 'file', link: false },
      { name: 'z-tickets', kind: 'directory', link: false },
    ]);
    expect(await disk.list('/ws/z-tickets')).toEqual([{ name: 'ACME-400', kind: 'directory', link: false }]);
    expect(await disk.isDirectory('/ws/z-tickets/ACME-400')).toBe(true);
    expect(await disk.list('/ws/z-tickets/ACME-400')).toEqual([]);
  });

  it('fails to create a folder where there is a folder or a file already, and leaves what was there', async () => {
    const disk = createMemoryDisk({ '/ws/z-tickets/ACME-100/ticket.md': 'x', '/ws/z-tickets/ACME-400': 'a file' });
    await expect(disk.createFolder('/ws/z-tickets/ACME-100')).rejects.toThrow('EEXIST');
    await expect(disk.createFolder('/ws/z-tickets/ACME-400')).rejects.toThrow('EEXIST');
    expect(await disk.readText('/ws/z-tickets/ACME-100/ticket.md')).toBe('x');
    expect(await disk.readText('/ws/z-tickets/ACME-400')).toBe('a file');
  });

  it('fails to create a folder whose folder above is missing, with parents: false, and creates nothing', async () => {
    const disk = createMemoryDisk({ '/ws/z-tickets/ACME-300/ticket.md': 'x' });
    await expect(disk.createFolder('/ws/z-tickets/ACME-400/ACME-402', { parents: false })).rejects.toThrow('ENOENT');
    expect(await disk.isDirectory('/ws/z-tickets/ACME-400')).toBe(false);
    await disk.createFolder('/ws/z-tickets/ACME-300/ACME-302', { parents: false });
    expect(await disk.list('/ws/z-tickets/ACME-300/ACME-302')).toEqual([]);
  });

  it('fails to create a folder below a file', async () => {
    const disk = createMemoryDisk({ '/ws/z-tickets': 'a file' });
    await expect(disk.createFolder('/ws/z-tickets/ACME-400')).rejects.toThrow('ENOTDIR');
    expect(await disk.readText('/ws/z-tickets')).toBe('a file');
  });

  describe('the size of a folder', () => {
    const sized = createMemoryDisk(
      { '/ws/a/ticket.md': 'text', '/ws/a/b/c.md': 'deep', '/ws/a/b/bytes.bin': new Uint8Array(10), '/ws/a/accents.md': 'é', '/ws/empty/': '', '/ws/outside/big.bin': new Uint8Array(500) },
      { '/ws/a/link': '/ws/outside' },
      { '/ws/a/heavy': 440401920 },
    );

    it('sums the bytes of the files in the folder and below it, as the real disk counts them, and not what a link points to', async () => {
      expect(await sized.sizeOf('/ws/a')).toEqual({ kind: 'size', bytes: 4 + 4 + 10 + 2 });
      expect(await sized.sizeOf('/ws/a/b/')).toEqual({ kind: 'size', bytes: 14 });
      expect(await sized.sizeOf('/ws/empty')).toEqual({ kind: 'size', bytes: 0 });
    });

    it('gives the size it was given for a folder, whatever is in it', async () => {
      expect(await sized.sizeOf('/ws/a/heavy')).toEqual({ kind: 'size', bytes: 440401920 });
    });

    it('fails, as the real disk does, for a folder that is missing and for a file', async () => {
      expect(await sized.sizeOf('/ws/nowhere')).toEqual({ kind: 'failed', detail: "ENOENT: no such file or directory, scandir '/ws/nowhere'" });
      expect(await sized.sizeOf('/ws/a/ticket.md')).toEqual({ kind: 'failed', detail: "ENOTDIR: not a directory, scandir '/ws/a/ticket.md'" });
    });
  });
});
