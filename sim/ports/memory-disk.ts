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

  const addPath = (path: string, emptyFolder: boolean): void => {
    const parts = normalize(path).split('/');
    parts.forEach((name, index) => {
      const parent = parts.slice(0, index).join('/');
      const entries = children.get(parent) ?? new Map<string, DiskEntry['kind']>();
      entries.set(name, index === parts.length - 1 && !emptyFolder ? 'file' : 'directory');
      children.set(parent, entries);
    });
  };

  for (const [path, text] of Object.entries(files)) {
    const emptyFolder = path.endsWith('/');
    if (!emptyFolder) texts.set(normalize(path), text);
    addPath(path, emptyFolder);
  }

  const isFolder = (path: string): boolean => {
    const parts = normalize(path).split('/');
    return children.get(parts.slice(0, -1).join('/'))?.get(parts[parts.length - 1] ?? '') === 'directory';
  };

  return {
    list: (path) => Promise.resolve([...(children.get(normalize(path)) ?? [])].map(([name, kind]) => ({ name, kind }))),
    isDirectory: (path) => Promise.resolve(isFolder(path)),
    readText: (path) => Promise.resolve(texts.get(normalize(path))),
    tryReadText(path) {
      const text = texts.get(normalize(path));
      if (text !== undefined) return Promise.resolve({ kind: 'text', text });
      // What is there and is not a file is a folder; the real disk cannot read a folder as text either.
      return Promise.resolve(isFolder(path) ? { kind: 'failed', detail: 'EISDIR: illegal operation on a directory, read' } : { kind: 'missing' });
    },
    writeText(path, text) {
      const key = normalize(path);
      if (isFolder(path)) return Promise.reject(new Error(`EISDIR: illegal operation on a directory, open '${path}'`));
      texts.set(key, text);
      addPath(path, false);
      return Promise.resolve();
    },
  };
}
