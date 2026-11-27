// A DiskPort that lives in memory, for tests of the core and for the simulator.

import type { DiskEntry, DiskPort } from '../../src/core/ports.ts';

function normalize(path: string): string {
  return path
    .split('/')
    .filter((part) => part !== '')
    .join('/');
}

/**
 * `files` maps a path to its text. The folders are the paths above the files.
 * A path that ends with `/` is an empty folder.
 */
export function createMemoryDisk(files: Record<string, string>): DiskPort {
  const children = new Map<string, Map<string, DiskEntry['kind']>>();
  const texts = new Map<string, string>();

  for (const [path, text] of Object.entries(files)) {
    const parts = normalize(path).split('/');
    const emptyFolder = path.endsWith('/');
    if (!emptyFolder) texts.set(parts.join('/'), text);
    parts.forEach((name, index) => {
      const parent = parts.slice(0, index).join('/');
      const entries = children.get(parent) ?? new Map<string, DiskEntry['kind']>();
      entries.set(name, index === parts.length - 1 && !emptyFolder ? 'file' : 'directory');
      children.set(parent, entries);
    });
  }

  return {
    list: (path) => Promise.resolve([...(children.get(normalize(path)) ?? [])].map(([name, kind]) => ({ name, kind }))),
    readText: (path) => Promise.resolve(texts.get(normalize(path))),
  };
}
