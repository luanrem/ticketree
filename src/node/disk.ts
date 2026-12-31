import { lstat, mkdir, readdir, readFile, stat, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { firstLineOf } from '../core/first-line.ts';
import type { DiskEntry, DiskPort } from '../core/ports.ts';

async function kindOf(parent: string, entry: { name: string; isDirectory(): boolean; isSymbolicLink(): boolean }): Promise<DiskEntry['kind']> {
  if (entry.isDirectory()) return 'directory';
  if (!entry.isSymbolicLink()) return 'file';
  // A link counts as what it points to; a link that points nowhere is not a folder.
  return (await stat(`${parent}/${entry.name}`).then(
    (info) => info.isDirectory(),
    () => false,
  ))
    ? 'directory'
    : 'file';
}

function isMissing(error: unknown): boolean {
  const code = (error as NodeJS.ErrnoException).code;
  return code === 'ENOENT' || code === 'ENOTDIR';
}

/** The bytes of the files in the folder and in every folder below it. A symbolic link is neither a file nor a folder here (`withFileTypes` does not follow it), so it adds nothing and is not entered. */
async function bytesIn(folder: string): Promise<number> {
  const entries = await readdir(folder, { withFileTypes: true });
  const sizes = await Promise.all(
    entries.map(async (entry) => {
      const path = `${folder}/${entry.name}`;
      if (entry.isDirectory()) return bytesIn(path);
      return entry.isFile() ? (await lstat(path)).size : 0;
    }),
  );
  return sizes.reduce((total, size) => total + size, 0);
}

export function createNodeDisk(): DiskPort {
  return {
    async list(path) {
      // Only a folder that is missing, or a path that is not a folder, lists as empty. Any other failure (no permission, I/O) is the caller's to report.
      const entries = await readdir(path, { withFileTypes: true }).catch((error: unknown) => {
        if (isMissing(error)) return [];
        throw error;
      });
      return Promise.all(entries.map(async (entry) => ({ name: entry.name, kind: await kindOf(path, entry), link: entry.isSymbolicLink() })));
    },
    async isDirectory(path) {
      // `stat` follows a link, so a link to a folder is a folder, as in `list`.
      return stat(path).then(
        (info) => info.isDirectory(),
        (error: unknown) => {
          if (isMissing(error)) return false;
          throw error;
        },
      );
    },
    async readText(path) {
      // The spec reads an unreadable file as "nothing", the same as a missing one.
      return readFile(path, 'utf8').catch(() => undefined);
    },
    async tryReadText(path) {
      return readFile(path, 'utf8').then(
        (text) => ({ kind: 'text', text }) as const,
        (error: unknown) => (isMissing(error) ? ({ kind: 'missing' } as const) : ({ kind: 'failed', detail: firstLineOf(error) } as const)),
      );
    },
    async tryReadBytes(path) {
      return readFile(path).then(
        // A view of the same bytes: the Buffer of Node is a Uint8Array, and a plain one is what the core promises.
        (buffer) => ({ kind: 'bytes', bytes: new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength) }) as const,
        (error: unknown) => (isMissing(error) ? ({ kind: 'missing' } as const) : ({ kind: 'failed', detail: firstLineOf(error) } as const)),
      );
    },
    async writeText(path, text) {
      await mkdir(dirname(path), { recursive: true });
      await writeFile(path, text, 'utf8');
    },
    async createFolder(path, options) {
      if (options?.parents !== false) await mkdir(dirname(path), { recursive: true });
      // Not recursive, so that a path that is already there, folder or file, fails with EEXIST instead of passing.
      await mkdir(path);
    },
    async sizeOf(folder) {
      return bytesIn(folder).then(
        (bytes) => ({ kind: 'size', bytes }) as const,
        (error: unknown) => ({ kind: 'failed', detail: firstLineOf(error) }) as const,
      );
    },
  };
}
