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

/** The disk port over `node:fs`. */
export function createNodeDisk(): DiskPort {
  return {
    async list(path) {
      // A folder that is missing, or that is not a folder, or cannot be read, lists as empty: the tree just shows nothing.
      const entries = await readdir(path, { withFileTypes: true }).catch(() => []);
      return Promise.all(entries.map(async (entry) => ({ name: entry.name, kind: await kindOf(path, entry) })));
    },
    async readText(path) {
      return readFile(path, 'utf8').catch(() => undefined);
    },
  };
}
