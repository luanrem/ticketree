import { describe, expect, it } from 'vitest';
import { createMemoryDisk } from './memory-disk.ts';

describe('the in-memory disk', () => {
  const disk = createMemoryDisk({ '/ws/a/ticket.md': 'text', '/ws/a/b/c.md': 'deep', '/ws/empty/': '' });

  it('lists the folders and files directly inside a folder', async () => {
    expect(await disk.list('/ws')).toEqual([
      { name: 'a', kind: 'directory' },
      { name: 'empty', kind: 'directory' },
    ]);
    expect(await disk.list('/ws/a')).toEqual([
      { name: 'ticket.md', kind: 'file' },
      { name: 'b', kind: 'directory' },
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
});
