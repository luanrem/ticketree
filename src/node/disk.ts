import { readdir, readFile, stat } from 'node:fs/promises';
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

export function createNodeDisk(): DiskPort {
  return {
    async list(path) {
      // Only a folder that is missing, or a path that is not a folder, lists as empty. Any other failure (no permission, I/O) is the caller's to report.
      const entries = await readdir(path, { withFileTypes: true }).catch((error: unknown) => {
        if (isMissing(error)) return [];
        throw error;
      });
      return Promise.all(entries.map(async (entry) => ({ name: entry.name, kind: await kindOf(path, entry) })));
    },
    async readText(path) {
      // The spec reads an unreadable file as "nothing", the same as a missing one.
      return readFile(path, 'utf8').catch(() => undefined);
    },
  };
}
