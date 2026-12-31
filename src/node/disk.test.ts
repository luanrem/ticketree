import { chmod, mkdir, mkdtemp, readdir, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { buildSandbox, type Sandbox } from '../../scripts/sandbox.ts';
import { createMemoryDisk } from '../../sim/ports/memory-disk.ts';
import { createMemoryGit } from '../../sim/ports/memory-git.ts';
import type { DiskEntry } from '../core/ports.ts';
import { saveDocLink } from '../core/doc-links.ts';
import { readNotes } from '../core/notes.ts';
import { readStoriesFolder } from '../core/stories.ts';
import { saveTitle } from '../core/titles.ts';
import { syncWorkspaceSettings } from '../core/workspace-settings.ts';
import { loadStoriesView } from '../core/stories-view.ts';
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
      { name: 'ACME-100', kind: 'directory', link: false },
      { name: 'ACME-200', kind: 'directory', link: false },
      { name: 'ACME-300', kind: 'directory', link: false },
      { name: 'GLOSSARY.md', kind: 'file', link: false },
      { name: 'OPS-7', kind: 'directory', link: false },
      { name: '_retro', kind: 'directory', link: false },
      { name: 'scratch', kind: 'directory', link: false },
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

  it('tells a folder from a file, and a path that is not there is no folder', async () => {
    expect(await disk.isDirectory(join(sandbox.storiesRoot, 'ACME-100'))).toBe(true);
    expect(await disk.isDirectory(join(sandbox.storiesRoot, 'ACME-100', 'ticket.md'))).toBe(false);
    expect(await disk.isDirectory(join(sandbox.storiesRoot, 'ACME-100', 'missing'))).toBe(false);
    expect(await disk.isDirectory(join(sandbox.storiesRoot, 'ACME-100', 'ticket.md', 'below'))).toBe(false);
  });

  it('counts a symbolic link to a folder as a folder', async () => {
    const links = await mkdtemp(join(tmpdir(), 'ticketree-links-'));
    try {
      await symlink(sandbox.storiesRoot, join(links, 'to-folder'));
      expect(await disk.isDirectory(join(links, 'to-folder'))).toBe(true);
    } finally {
      await rm(links, { recursive: true, force: true });
    }
  });

  it.skipIf(process.getuid?.() === 0)('passes on the error of a path it cannot look at', async () => {
    const locked = await mkdtemp(join(tmpdir(), 'ticketree-locked-'));
    try {
      await mkdir(join(locked, 'inside'));
      await chmod(locked, 0o000);
      await expect(disk.isDirectory(join(locked, 'inside'))).rejects.toMatchObject({ code: 'EACCES' });
    } finally {
      await chmod(locked, 0o755);
      await rm(locked, { recursive: true, force: true });
    }
  });

  it('lists a symbolic link to a folder as a folder and one to a file, or a broken one, as a file, each marked as a link', async () => {
    const links = await mkdtemp(join(tmpdir(), 'ticketree-links-'));
    try {
      await mkdir(join(links, 'folder'));
      await writeFile(join(links, 'file.md'), '');
      await symlink(sandbox.storiesRoot, join(links, 'to-folder'));
      await symlink(join(sandbox.storiesRoot, 'GLOSSARY.md'), join(links, 'to-file'));
      await symlink(join(links, 'nowhere'), join(links, 'broken'));
      expect(byName(await disk.list(links))).toEqual([
        { name: 'broken', kind: 'file', link: true },
        { name: 'file.md', kind: 'file', link: false },
        { name: 'folder', kind: 'directory', link: false },
        { name: 'to-file', kind: 'file', link: true },
        { name: 'to-folder', kind: 'directory', link: true },
      ]);
    } finally {
      await rm(links, { recursive: true, force: true });
    }
  });

  it('creates the folder ACME-400 empty in the Stories folder', async () => {
    await disk.createFolder(`${sandbox.storiesRoot}/ACME-400`);
    expect(await readdir(`${sandbox.storiesRoot}/ACME-400`)).toEqual([]);
    expect(byName(await disk.list(sandbox.storiesRoot)).map((entry) => entry.name)).toContain('ACME-400');
    await rm(`${sandbox.storiesRoot}/ACME-400`, { recursive: true });
  });

  it('fails to create the folder of a Story that is there, ACME-100, and of a file, GLOSSARY.md, and leaves them as they were', async () => {
    const before = await readdir(`${sandbox.storiesRoot}/ACME-100`);
    await expect(disk.createFolder(`${sandbox.storiesRoot}/ACME-100`)).rejects.toThrow('EEXIST');
    await expect(disk.createFolder(`${sandbox.storiesRoot}/GLOSSARY.md`)).rejects.toThrow('EEXIST');
    expect(await readdir(`${sandbox.storiesRoot}/ACME-100`)).toEqual(before);
    expect(await disk.isDirectory(`${sandbox.storiesRoot}/GLOSSARY.md`)).toBe(false);
  });

  it('criterion 5 of feature 19: creates the folder ACME-302 empty in the folder of ACME-300, with parents: false', async () => {
    await disk.createFolder(`${sandbox.storiesRoot}/ACME-300/ACME-302`, { parents: false });
    expect(await readdir(`${sandbox.storiesRoot}/ACME-300/ACME-302`)).toEqual([]);
    await rm(`${sandbox.storiesRoot}/ACME-300/ACME-302`, { recursive: true });
  });

  it('fails to create the folder ACME-301 that is there in the folder of ACME-300, with parents: false, and leaves it as it was', async () => {
    const before = await readdir(`${sandbox.storiesRoot}/ACME-300/ACME-301`);
    await expect(disk.createFolder(`${sandbox.storiesRoot}/ACME-300/ACME-301`, { parents: false })).rejects.toThrow('EEXIST');
    expect(await readdir(`${sandbox.storiesRoot}/ACME-300/ACME-301`)).toEqual(before);
  });

  it('fails to create the folder ACME-402 in the folder of ACME-400, which is missing, with parents: false, and creates neither', async () => {
    await expect(disk.createFolder(`${sandbox.storiesRoot}/ACME-400/ACME-402`, { parents: false })).rejects.toThrow('ENOENT');
    expect(await disk.isDirectory(`${sandbox.storiesRoot}/ACME-400`)).toBe(false);
  });

  it('lets the core find the three Stories and the three other folders of the sandbox', async () => {
    const model = await readStoriesFolder(disk, createMemoryGit({}), sandbox.workspace, DEFAULT_STORIES_SETTINGS);
    expect(model.stories.map((story) => story.key.key)).toEqual(['ACME-100', 'ACME-200', 'ACME-300']);
    expect(model.otherFolders.map((other) => other.name)).toEqual(['_retro', 'OPS-7', 'scratch']);
  });
});

describe('the disk adapter, with the notes of a Story that has a link to itself', () => {
  let folder: string;
  const disk = createNodeDisk();

  beforeEach(async () => {
    folder = await mkdtemp(join(tmpdir(), 'ticketree-notes-'));
  });

  afterEach(async () => {
    await rm(folder, { recursive: true, force: true });
  });

  it('reads the notes to the end, each once, with nothing of docs/self and no line in the diagnostics', async () => {
    const story = join(folder, 'z-tickets', 'ACME-100');
    await mkdir(join(story, 'docs', 'adr'), { recursive: true });
    await writeFile(join(story, 'ticket.md'), '# ACME-100');
    await writeFile(join(story, 'spec.md'), '');
    await writeFile(join(story, 'docs', 'adr', '0001-round-late-fees-per-invoice.md'), '');
    await symlink(story, join(story, 'docs', 'self'));
    const diagnostics: string[] = [];
    const notes = await readNotes(disk, story, 'ticket.md', diagnostics);
    expect([...notes].sort()).toEqual(['docs/adr/0001-round-late-fees-per-invoice.md', 'spec.md']);
    expect(diagnostics).toEqual([]);
  });
});

describe('the disk adapter, reading and writing text', () => {
  let folder: string;
  const disk = createNodeDisk();

  beforeAll(async () => {
    folder = await mkdtemp(join(tmpdir(), 'ticketree-text-'));
  });

  afterAll(async () => {
    await rm(folder, { recursive: true, force: true });
  });

  it('reads the text of a file that is there', async () => {
    await writeFile(join(folder, 'here.json'), '{"a":1}');
    expect(await disk.tryReadText(join(folder, 'here.json'))).toEqual({ kind: 'text', text: '{"a":1}' });
  });

  it('tells a file that is not there, and a path below a file, from one that cannot be read', async () => {
    await writeFile(join(folder, 'in-the-way.json'), '{}');
    expect(await disk.tryReadText(join(folder, 'nowhere.json'))).toEqual({ kind: 'missing' });
    expect(await disk.tryReadText(join(folder, 'in-the-way.json', 'below.json'))).toEqual({ kind: 'missing' });
  });

  it('says a folder cannot be read as text, with the first line of the error', async () => {
    const reading = await disk.tryReadText(folder);
    expect(reading).toMatchObject({ kind: 'failed' });
    if (reading.kind === 'failed') expect(reading.detail).toMatch(/EISDIR/);
  });

  it.skipIf(process.getuid?.() === 0)('says a file with no permission cannot be read, and does not call it missing', async () => {
    const locked = join(folder, 'locked.json');
    await writeFile(locked, 'x');
    await chmod(locked, 0o000);
    try {
      const reading = await disk.tryReadText(locked);
      expect(reading.kind).toBe('failed');
      if (reading.kind === 'failed') expect(reading.detail).toContain('EACCES');
    } finally {
      await chmod(locked, 0o644);
    }
  });

  it('reads the bytes of a file as they are, with no conversion of what is not UTF-8', async () => {
    const everyByte = Uint8Array.from({ length: 256 }, (_, value) => value);
    await writeFile(join(folder, 'binary.bin'), everyByte);
    expect(await disk.tryReadBytes(join(folder, 'binary.bin'))).toEqual({ kind: 'bytes', bytes: everyByte });
  });

  it('tells a file that is not there, and a path below a file, from bytes that cannot be read', async () => {
    await writeFile(join(folder, 'in-the-way.bin'), 'x');
    expect(await disk.tryReadBytes(join(folder, 'nowhere.bin'))).toEqual({ kind: 'missing' });
    expect(await disk.tryReadBytes(join(folder, 'in-the-way.bin', 'below.bin'))).toEqual({ kind: 'missing' });
  });

  it('says a folder cannot be read as bytes, with the first line of the error', async () => {
    const reading = await disk.tryReadBytes(folder);
    expect(reading).toMatchObject({ kind: 'failed' });
    if (reading.kind === 'failed') expect(reading.detail).toMatch(/EISDIR/);
  });

  it.skipIf(process.getuid?.() === 0)('says a file with no permission cannot be read as bytes, and does not call it missing', async () => {
    const locked = join(folder, 'locked.bin');
    await writeFile(locked, 'x');
    await chmod(locked, 0o000);
    try {
      const reading = await disk.tryReadBytes(locked);
      expect(reading.kind).toBe('failed');
      if (reading.kind === 'failed') expect(reading.detail).toContain('EACCES');
    } finally {
      await chmod(locked, 0o644);
    }
  });

  it('writes a file, creating the folders that are missing, and replaces it on the next write', async () => {
    const path = join(folder, 'new', 'deeper', 'file.json');
    await disk.writeText(path, 'first');
    expect(await readFile(path, 'utf8')).toBe('first');
    await disk.writeText(path, 'second');
    expect(await readFile(path, 'utf8')).toBe('second');
  });

  it('fails to write a file where there is a folder', async () => {
    await mkdir(join(folder, 'is-a-folder'));
    await expect(disk.writeText(join(folder, 'is-a-folder'), 'x')).rejects.toThrow();
  });

  it('creates the Stories folder and the folder of the Story, empty, in a workspace with no Stories folder', async () => {
    const workspace = join(folder, 'no-stories-folder');
    await mkdir(workspace);
    await disk.createFolder(join(workspace, 'z-tickets', 'ACME-400'));
    expect(await readdir(workspace)).toEqual(['z-tickets']);
    expect(await readdir(join(workspace, 'z-tickets'))).toEqual(['ACME-400']);
    expect(await readdir(join(workspace, 'z-tickets', 'ACME-400'))).toEqual([]);
  });
});

describe('the disk adapter, with the colors of the Stories', () => {
  let folder: string;
  const disk = createNodeDisk();

  beforeAll(async () => {
    folder = await mkdtemp(join(tmpdir(), 'ticketree-colors-'));
    for (const key of ['ACME-100', 'ACME-200', 'ACME-300']) {
      await mkdir(join(folder, 'z-tickets', key), { recursive: true });
      await writeFile(join(folder, 'z-tickets', key, 'ticket.md'), '**Type:** Story\n');
    }
  });

  afterAll(async () => {
    await rm(folder, { recursive: true, force: true });
  });

  it('saves the colors in the state folder and gives the same colors on the next reading', async () => {
    const first = await loadStoriesView(disk, createMemoryGit({}), folder, DEFAULT_STORIES_SETTINGS, new Map());
    const iconColors = (rows: { iconColor: string | undefined }[]): (string | undefined)[] => rows.map((row) => row.iconColor);
    expect(iconColors(first.view.rows)).toEqual(['ticketree.storyBlue', 'ticketree.storyPurple', 'ticketree.storyTeal']);
    const saved: unknown = JSON.parse(await readFile(join(folder, 'z-tickets', '.ticketree', 'story-colors.json'), 'utf8'));
    expect(saved).toEqual({ version: 1, colors: { 'ACME-100': 'blue', 'ACME-200': 'purple', 'ACME-300': 'teal' } });

    // A later activation starts with nothing in memory: the colors come from the file.
    const next = await loadStoriesView(disk, createMemoryGit({}), folder, DEFAULT_STORIES_SETTINGS, new Map());
    expect(iconColors(next.view.rows)).toEqual(iconColors(first.view.rows));
    expect(next.view.warnings).toEqual([]);
  });
});

describe('the disk adapter, with the doc links', () => {
  let folder: string;
  const disk = createNodeDisk();
  const descriptions = (rows: { children: { kind: string; description: string }[] }[]): (string | undefined)[] =>
    rows.map((story) => story.children.find((row) => row.kind === 'docLink')?.description);

  beforeEach(async () => {
    folder = await mkdtemp(join(tmpdir(), 'ticketree-doc-links-'));
    for (const key of ['ACME-100', 'ACME-200']) {
      await mkdir(join(folder, 'z-tickets', key), { recursive: true });
      await writeFile(join(folder, 'z-tickets', key, 'ticket.md'), '**Type:** Story\n');
    }
  });

  afterEach(async () => {
    await rm(folder, { recursive: true, force: true });
  });

  it('shows every Story not set and creates nothing while the file is not there', async () => {
    const loaded = await loadStoriesView(disk, createMemoryGit({}), folder, DEFAULT_STORIES_SETTINGS, new Map());
    expect(descriptions(loaded.view.rows)).toEqual(['not set', 'not set']);
    expect(loaded.view.warnings).toEqual([]);
    await expect(readFile(join(folder, 'z-tickets', '.ticketree', 'doc-links.json'), 'utf8')).rejects.toThrow();
  });

  it('reads the link of the file in the state folder, and reads it again on a later activation, with ACME-200 not set', async () => {
    const text = '{"version":1,"links":{"ACME-100":{"url":"https://docs.example/late-fees","name":"Late fees design"}}}';
    await mkdir(join(folder, 'z-tickets', '.ticketree'), { recursive: true });
    await writeFile(join(folder, 'z-tickets', '.ticketree', 'doc-links.json'), text);

    const first = await loadStoriesView(disk, createMemoryGit({}), folder, DEFAULT_STORIES_SETTINGS, new Map());
    expect(descriptions(first.view.rows)).toEqual(['Late fees design', 'not set']);
    // A later activation starts with nothing in memory: the link comes from the file.
    const next = await loadStoriesView(disk, createMemoryGit({}), folder, DEFAULT_STORIES_SETTINGS, new Map());
    expect(descriptions(next.view.rows)).toEqual(['Late fees design', 'not set']);
    expect(await readFile(join(folder, 'z-tickets', '.ticketree', 'doc-links.json'), 'utf8')).toBe(text);
  });
});

describe('the disk adapter, with the typed titles', () => {
  let folder: string;
  const disk = createNodeDisk();
  const stateFile = (): string => join(folder, 'z-tickets', '.ticketree', 'titles.json');
  const labels = (rows: { label: string }[]): string[] => rows.map((row) => row.label);

  beforeEach(async () => {
    folder = await mkdtemp(join(tmpdir(), 'ticketree-titles-'));
    await mkdir(join(folder, 'z-tickets', 'ACME-100'), { recursive: true });
    await writeFile(join(folder, 'z-tickets', 'ACME-100', 'ticket.md'), '**Type:** Story\n**Summary:** Late fees on invoices\n');
    // A Story that was just added: the folder, and nothing in it.
    await mkdir(join(folder, 'z-tickets', 'ACME-400'), { recursive: true });
  });

  afterEach(async () => {
    await rm(folder, { recursive: true, force: true });
  });

  it('shows the Summary and creates nothing while the file is not there, with no notice', async () => {
    const loaded = await loadStoriesView(disk, createMemoryGit({}), folder, DEFAULT_STORIES_SETTINGS, new Map());
    expect(labels(loaded.view.rows)).toEqual(['100 Late fees on invoices', '400']);
    expect(loaded.view.warnings).toEqual([]);
    await expect(readFile(stateFile(), 'utf8')).rejects.toThrow();
  });

  it('shows the typed title of the file in the state folder, 400 Late fee rules, and reads it again on a later activation', async () => {
    const text = '{\n  "version": 1,\n  "titles": {\n    "ACME-100": "Fees",\n    "ACME-400": " Late fee rules "\n  }\n}\n';
    await mkdir(join(folder, 'z-tickets', '.ticketree'), { recursive: true });
    await writeFile(stateFile(), text);

    const first = await loadStoriesView(disk, createMemoryGit({}), folder, DEFAULT_STORIES_SETTINGS, new Map());
    expect(labels(first.view.rows)).toEqual(['100 Fees', '400 Late fee rules']);
    const next = await loadStoriesView(disk, createMemoryGit({}), folder, DEFAULT_STORIES_SETTINGS, new Map());
    expect(labels(next.view.rows)).toEqual(['100 Fees', '400 Late fee rules']);
    expect(await readFile(stateFile(), 'utf8')).toBe(text);
  });

  it('warns that the file cannot be read, with the path and the first line of the error, shows the Summary and leaves the file as it was, byte by byte', async () => {
    // The bytes that no text of JSON has, in a file that cannot be read.
    const bytes = Buffer.from([0x7b, 0x22, 0x76, 0xff, 0xfe, 0x0a, 0x0a]);
    await mkdir(join(folder, 'z-tickets', '.ticketree'), { recursive: true });
    await writeFile(stateFile(), bytes);

    const loaded = await loadStoriesView(disk, createMemoryGit({}), folder, DEFAULT_STORIES_SETTINGS, new Map());
    expect(labels(loaded.view.rows)).toEqual(['100 Late fees on invoices', '400']);
    expect(loaded.view.warnings).toHaveLength(1);
    expect(loaded.view.warnings[0]).toMatchObject({ text: 'Could not read the titles.', button: 'Show output' });
    expect(loaded.view.warnings[0]?.outputLine.startsWith(`${stateFile()}: `)).toBe(true);
    expect(loaded.view.warnings[0]?.outputLine).not.toContain('\n');
    expect(await readFile(stateFile())).toEqual(bytes);
  });

  it('warns that the file cannot be read when it is a folder, and leaves it there', async () => {
    await mkdir(stateFile(), { recursive: true });
    const loaded = await loadStoriesView(disk, createMemoryGit({}), folder, DEFAULT_STORIES_SETTINGS, new Map());
    expect(loaded.view.warnings.map((warning) => warning.text)).toEqual(['Could not read the titles.']);
    expect(labels(loaded.view.rows)).toEqual(['100 Late fees on invoices', '400']);
    expect((await readdir(join(folder, 'z-tickets', '.ticketree'))).includes('titles.json')).toBe(true);
  });
});

describe('the disk adapter, saving the typed titles', () => {
  let folder: string;
  const disk = createNodeDisk();
  const stories = (): string => join(folder, 'z-tickets');
  const file = (): string => join(stories(), '.ticketree', 'titles.json');
  const labels = async (): Promise<string[]> => (await loadStoriesView(disk, createMemoryGit({}), folder, DEFAULT_STORIES_SETTINGS, new Map())).view.rows.map((row) => row.label);

  beforeEach(async () => {
    folder = await mkdtemp(join(tmpdir(), 'ticketree-titles-save-'));
    await mkdir(join(stories(), 'ACME-400'), { recursive: true });
    await mkdir(join(stories(), 'ACME-100'), { recursive: true });
    await writeFile(join(stories(), 'ACME-100', 'ticket.md'), '**Type:** Story\n**Summary:** Late fees on invoices\n');
  });

  afterEach(async () => {
    await rm(folder, { recursive: true, force: true });
  });

  it('creates neither the state folder nor the file to remove a title while there is none', async () => {
    expect(await saveTitle(disk, stories(), 'ACME-400', '')).toBeUndefined();
    expect((await readdir(stories())).sort()).toEqual(['ACME-100', 'ACME-400']);
  });

  it('creates the state folder and the file with the first title, by the whole key, and reads it back on the next reading', async () => {
    expect(await saveTitle(disk, stories(), 'ACME-400', ' Late fee rules ')).toBeUndefined();
    expect(JSON.parse(await readFile(file(), 'utf8'))).toEqual({ version: 1, titles: { 'ACME-400': 'Late fee rules' } });
    expect(await readFile(file(), 'utf8')).toBe('{\n  "version": 1,\n  "titles": {\n    "ACME-400": "Late fee rules"\n  }\n}\n');
    expect(await labels()).toEqual(['100 Late fees on invoices', '400 Late fee rules']);
  });

  it('changes only the key of the click and keeps the title of a Story whose folder is gone', async () => {
    await mkdir(join(stories(), '.ticketree'), { recursive: true });
    await writeFile(file(), '{"version":1,"titles":{"ACME-900":"Gone"}}');
    await saveTitle(disk, stories(), 'ACME-400', 'Late fee rules');
    expect(JSON.parse(await readFile(file(), 'utf8'))).toEqual({ version: 1, titles: { 'ACME-900': 'Gone', 'ACME-400': 'Late fee rules' } });
  });

  it('leaves the file with the titles empty, and does not delete it, when the last title is removed', async () => {
    await saveTitle(disk, stories(), 'ACME-400', 'Late fee rules');
    expect(await saveTitle(disk, stories(), 'ACME-400', '')).toBeUndefined();
    expect(JSON.parse(await readFile(file(), 'utf8'))).toEqual({ version: 1, titles: {} });
    expect(await labels()).toEqual(['100 Late fees on invoices', '400']);
  });

  it('writes nothing to remove a title the file does not have: the file stays as it was, byte by byte', async () => {
    await mkdir(join(stories(), '.ticketree'), { recursive: true });
    const text = '{"version":1,  "titles":{"ACME-900":"Gone"}}';
    await writeFile(file(), text);
    expect(await saveTitle(disk, stories(), 'ACME-400', ' ')).toBeUndefined();
    expect(await readFile(file(), 'utf8')).toBe(text);
  });

  it('never writes a file that cannot be read: it gives the read notice and leaves the file byte by byte as it was', async () => {
    const bytes = Buffer.from([0x7b, 0x22, 0x76, 0xff, 0xfe, 0x0a, 0x0a]);
    await mkdir(join(stories(), '.ticketree'), { recursive: true });
    await writeFile(file(), bytes);
    expect(await saveTitle(disk, stories(), 'ACME-400', 'Late fee rules')).toMatchObject({ text: 'Could not read the titles.', button: 'Show output' });
    expect(await saveTitle(disk, stories(), 'ACME-400', '')).toMatchObject({ text: 'Could not read the titles.' });
    expect(await readFile(file())).toEqual(bytes);
  });
});

describe('the disk adapter, saving the doc links', () => {
  let folder: string;
  const disk = createNodeDisk();
  const stories = (): string => join(folder, 'z-tickets');
  const file = (): string => join(stories(), '.ticketree', 'doc-links.json');
  const descriptions = async (): Promise<(string | undefined)[]> => {
    const loaded = await loadStoriesView(disk, createMemoryGit({}), folder, DEFAULT_STORIES_SETTINGS, new Map());
    return loaded.view.rows.map((story) => story.children.find((row) => row.kind === 'docLink')?.description);
  };

  beforeEach(async () => {
    folder = await mkdtemp(join(tmpdir(), 'ticketree-doc-links-save-'));
    for (const key of ['ACME-100', 'ACME-200']) {
      await mkdir(join(folder, 'z-tickets', key), { recursive: true });
      await writeFile(join(folder, 'z-tickets', key, 'ticket.md'), '**Type:** Story\n');
    }
  });

  afterEach(async () => {
    await rm(folder, { recursive: true, force: true });
  });

  it('creates neither the state folder nor the file to remove a link while there is none', async () => {
    expect(await saveDocLink(disk, stories(), 'ACME-100', undefined)).toBeUndefined();
    expect((await readdir(stories())).sort()).toEqual(['ACME-100', 'ACME-200']);
  });

  it('creates the state folder and the file with the first link, by the whole key, and reads it back on the next reading, with ACME-200 not set', async () => {
    expect(await saveDocLink(disk, stories(), 'ACME-100', { url: 'https://docs.example/late-fees', name: 'Late fees design' })).toBeUndefined();
    expect(JSON.parse(await readFile(file(), 'utf8'))).toEqual({ version: 1, links: { 'ACME-100': { url: 'https://docs.example/late-fees', name: 'Late fees design' } } });
    expect(await descriptions()).toEqual(['Late fees design', 'not set']);
  });

  it('leaves the file with the list empty, and does not delete it, when the last link is removed', async () => {
    await saveDocLink(disk, stories(), 'ACME-100', { url: 'https://docs.example/late-fees', name: '' });
    expect(await saveDocLink(disk, stories(), 'ACME-100', undefined)).toBeUndefined();
    expect(JSON.parse(await readFile(file(), 'utf8'))).toEqual({ version: 1, links: {} });
    expect(await descriptions()).toEqual(['not set', 'not set']);
  });
});

describe('the disk adapter, with the file of the tab labels', () => {
  let folder: string;
  const disk = createNodeDisk();
  const registry = (): string => join(folder, 'z-tickets', '.ticketree', 'vscode-settings.json');
  const pattern = 'workspace/z-tickets/ACME-100/ACME-101/billing-api/**';
  const label = '${filename}.${extname} · 101';

  beforeAll(async () => {
    folder = await mkdtemp(join(tmpdir(), 'ticketree-labels-file-'));
    await mkdir(join(folder, 'z-tickets'));
  });

  afterAll(async () => {
    await rm(folder, { recursive: true, force: true });
  });

  it('saves the entries in the state folder, creating it, and gives the same entries on the next reading without saving again', async () => {
    const model = await readStoriesFolder(
      createMemoryDisk({ '/ws/z-tickets/ACME-100/ACME-101/billing-api/f.ts': '' }),
      createMemoryGit({ '/ws/z-tickets/ACME-100/ACME-101/billing-api': { kind: 'branch', name: 'b' } }),
      '/ws',
      DEFAULT_STORIES_SETTINGS,
    );
    const input = { stories: model, references: { repos: [], failed: [] }, workspaceName: 'workspace', storiesFolder: 'z-tickets', ownedEntriesFolder: 'z-tickets', locks: undefined };
    const saved: unknown[] = [];
    const save = {
      saveLabels: (patterns: unknown): Promise<void> => (saved.push(patterns), Promise.resolve()),
      saveLocks: (): Promise<void> => Promise.reject(new Error('the locks are not written when there is no Reference')),
      unsavedSettingsFile: () => undefined,
    };

    // There is no `.ticketree` yet: the first reading creates it.
    const first = await syncWorkspaceSettings(disk, folder, { ...input, labels: undefined }, save);
    expect(first).toEqual({ warnings: [], waitsForSave: false, ownedEntriesFolder: 'z-tickets' });
    const onDisk: unknown = JSON.parse(await readFile(registry(), 'utf8'));
    expect(onDisk).toEqual({ version: 1, customLabels: { [pattern]: label }, readonlyInclude: {} });
    expect(saved).toEqual([{ [pattern]: label }]);

    // The next activation finds the entry in the file and in the setting: nothing changes, nothing is written.
    const before = await readFile(registry(), 'utf8');
    const next = await syncWorkspaceSettings(disk, folder, { ...input, labels: { [pattern]: label } }, save);
    expect(next).toEqual({ warnings: [], waitsForSave: false, ownedEntriesFolder: 'z-tickets' });
    expect(saved).toHaveLength(1);
    expect(await readFile(registry(), 'utf8')).toBe(before);
  });
});

describe('the size of a folder on the disk adapter', () => {
  let folder: string;
  const disk = createNodeDisk();

  beforeEach(async () => {
    folder = await mkdtemp(join(tmpdir(), 'ticketree-disk-size-'));
  });

  afterEach(async () => {
    await rm(folder, { recursive: true, force: true });
  });

  it('sums the files in the folder and in the folders below it, and not what a symbolic link points to', async () => {
    const outside = join(folder, 'outside');
    const worktree = join(folder, 'worktree');
    await mkdir(join(outside, 'big'), { recursive: true });
    await writeFile(join(outside, 'big', 'file.bin'), Buffer.alloc(5000));
    await mkdir(join(worktree, 'src', 'deep'), { recursive: true });
    await writeFile(join(worktree, 'a.txt'), Buffer.alloc(100));
    await writeFile(join(worktree, 'src', 'b.txt'), Buffer.alloc(2000));
    await writeFile(join(worktree, 'src', 'deep', 'c.txt'), Buffer.alloc(30));
    await writeFile(join(worktree, 'empty.txt'), '');
    await symlink(join(outside, 'big'), join(worktree, 'link-to-folder'));
    await symlink(join(outside, 'big', 'file.bin'), join(worktree, 'link-to-file'));
    await symlink(worktree, join(worktree, 'src', 'link-to-itself'));
    await symlink(join(folder, 'missing'), join(worktree, 'link-to-nothing'));
    expect(await disk.sizeOf(worktree)).toEqual({ kind: 'size', bytes: 2130 });
  });

  it('gives 0 for an empty folder', async () => {
    expect(await disk.sizeOf(folder)).toEqual({ kind: 'size', bytes: 0 });
  });

  it('fails, with the first line of the error, for a folder that is missing and for a path that is a file', async () => {
    const file = join(folder, 'a.txt');
    await writeFile(file, 'text');
    const missing = await disk.sizeOf(join(folder, 'missing'));
    expect(missing.kind === 'failed' && missing.detail).toMatch(/^ENOENT: no such file or directory/);
    const notFolder = await disk.sizeOf(file);
    expect(notFolder.kind === 'failed' && notFolder.detail).toMatch(/^ENOTDIR: not a directory/);
  });

  it('fails for a folder inside it that cannot be read', async () => {
    // A user that can read everything, as root, reads it anyway.
    if (process.getuid?.() === 0) return;
    await mkdir(join(folder, 'locked'));
    await writeFile(join(folder, 'locked', 'a.txt'), 'text');
    await chmod(join(folder, 'locked'), 0o000);
    try {
      const reading = await disk.sizeOf(folder);
      expect(reading.kind === 'failed' && reading.detail).toMatch(/^EACCES: permission denied/);
    } finally {
      await chmod(join(folder, 'locked'), 0o755);
    }
  });
});
