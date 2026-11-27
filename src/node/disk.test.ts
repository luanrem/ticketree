import { chmod, mkdtemp, rm, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildSandbox, type Sandbox } from '../../scripts/sandbox.ts';
import { createMemoryGit } from '../../sim/ports/memory-git.ts';
import type { DiskEntry } from '../core/ports.ts';
import { readStoriesFolder } from '../core/stories.ts';
import { DEFAULT_STORIES_SETTINGS } from '../core/settings.ts';
import { createNodeDisk } from './disk.ts';

// The order the disk gives is not defined, so the tests compare by code unit.
const byName = (entries: DiskEntry[]): DiskEntry[] => [...entries].sort((a, b) => (a.name < b.name ? -1 : 1));

describe('the disk adapter, against the sandbox', () => {
  let folder: string;
  let sandbox: Sandbox;
  const disk = createNodeDisk();

  beforeAll(async () => {
    folder = await mkdtemp(join(tmpdir(), 'ticketree-disk-'));
    sandbox = await buildSandbox(folder);
  });

  afterAll(async () => {
    await rm(folder, { recursive: true, force: true });
  });

  it('lists the folders and files of the Stories folder', async () => {
    const entries = await disk.list(sandbox.storiesRoot);
    expect(byName(entries)).toEqual([
      { name: 'ACME-100', kind: 'directory' },
      { name: 'ACME-200', kind: 'directory' },
      { name: 'ACME-300', kind: 'directory' },
      { name: 'GLOSSARY.md', kind: 'file' },
      { name: 'OPS-7', kind: 'directory' },
      { name: '_retro', kind: 'directory' },
      { name: 'scratch', kind: 'directory' },
    ]);
  });

  it('lists a folder that does not exist as empty', async () => {
    expect(await disk.list(join(sandbox.workspace, 'nowhere'))).toEqual([]);
  });

  it('lists a path that is a file as empty', async () => {
    expect(await disk.list(join(sandbox.storiesRoot, 'GLOSSARY.md'))).toEqual([]);
  });

  it.skipIf(process.getuid?.() === 0)('passes on the error of a folder that cannot be read', async () => {
    const locked = await mkdtemp(join(tmpdir(), 'ticketree-locked-'));
    try {
      await chmod(locked, 0o000);
      await expect(disk.list(locked)).rejects.toMatchObject({ code: 'EACCES' });
    } finally {
      await chmod(locked, 0o755);
      await rm(locked, { recursive: true, force: true });
    }
  });

  it('reads the text of a file', async () => {
    const text = await disk.readText(join(sandbox.storiesRoot, 'ACME-100', 'ticket.md'));
    expect(text).toContain('**Summary:** Late fees on invoices');
  });

  it('gives nothing for a file that does not exist', async () => {
    expect(await disk.readText(join(sandbox.storiesRoot, 'ACME-100', 'missing.md'))).toBeUndefined();
  });

  it('gives nothing for a path that is a folder', async () => {
    expect(await disk.readText(join(sandbox.storiesRoot, 'ACME-100'))).toBeUndefined();
  });

  it('lists a symbolic link to a folder as a folder and a broken link as a file', async () => {
    const links = await mkdtemp(join(tmpdir(), 'ticketree-links-'));
    try {
      await symlink(sandbox.storiesRoot, join(links, 'to-folder'));
      await symlink(join(links, 'nowhere'), join(links, 'broken'));
      expect(byName(await disk.list(links))).toEqual([
        { name: 'broken', kind: 'file' },
        { name: 'to-folder', kind: 'directory' },
      ]);
    } finally {
      await rm(links, { recursive: true, force: true });
    }
  });

  it('lets the core find the three Stories and the three other folders of the sandbox', async () => {
    const model = await readStoriesFolder(disk, createMemoryGit({}), sandbox.workspace, DEFAULT_STORIES_SETTINGS);
    expect(model.stories.map((story) => story.key.key)).toEqual(['ACME-100', 'ACME-200', 'ACME-300']);
    expect(model.otherFolders.map((other) => other.name)).toEqual(['_retro', 'OPS-7', 'scratch']);
  });
});
