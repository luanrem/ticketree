// A DiskPort that lives in memory, for tests of the core and for the simulator.

import type { DiskEntry, DiskPort } from '../../src/core/ports.ts';

function normalize(path: string): string {
  return path
    .split('/')
    .filter((part) => part !== '')
    .join('/');
}

function textOf(content: string | Uint8Array | undefined): string | undefined {
  return content === undefined || typeof content === 'string' ? content : new TextDecoder().decode(content);
}

/** As many links in a row as the real disk follows before it gives up. */
const MOST_LINKS = 40;

/**
 * `files` maps a path to its text, or to its bytes for a file that is not text. The folders are the paths above the files.
 * A path that ends with `/` is an empty folder. `links` maps the path of a symbolic link to the path it points to, which can be
 * a folder, a file or nothing; the disk follows a link as the real one does. `sizes` maps the path of a folder to the bytes `sizeOf` says it takes, whatever is in it, as a made-up size
 * for a folder the example does not hold the files of; any other folder is the sum of the bytes of the files in it, as the real disk counts them.
 */
export function createMemoryDisk(files: Record<string, string | Uint8Array>, links: Record<string, string> = {}, sizes: Record<string, number> = {}): DiskPort {
  const children = new Map<string, Map<string, DiskEntry['kind']>>();
  const contents = new Map<string, string | Uint8Array>();
  const given = new Map(Object.entries(sizes).map(([path, bytes]) => [normalize(path), bytes]));
  const targets = new Map(Object.entries(links).map(([path, target]) => [normalize(path), normalize(target)]));

  /** The path with every link in it replaced by what it points to. */
  const resolve = (path: string): string => {
    let resolved = normalize(path);
    for (let followed = 0; followed < MOST_LINKS; followed += 1) {
      const parts = resolved.split('/');
      const at = parts.findIndex((_name, index) => targets.has(parts.slice(0, index + 1).join('/')));
      if (at === -1) return resolved;
      resolved = normalize(`${targets.get(parts.slice(0, at + 1).join('/')) ?? ''}/${parts.slice(at + 1).join('/')}`);
    }
    return resolved;
  };

  const addPath = (path: string, emptyFolder: boolean): void => {
    const parts = normalize(path).split('/');
    parts.forEach((name, index) => {
      const parent = parts.slice(0, index).join('/');
      const entries = children.get(parent) ?? new Map<string, DiskEntry['kind']>();
      entries.set(name, index === parts.length - 1 && !emptyFolder ? 'file' : 'directory');
      children.set(parent, entries);
    });
  };

  for (const [path, content] of Object.entries(files)) {
    const emptyFolder = path.endsWith('/');
    if (!emptyFolder) contents.set(normalize(path), content);
    addPath(path, emptyFolder);
  }

  // A link is listed in its folder; its kind is the one of what it points to, which `list` asks when it lists it.
  for (const path of targets.keys()) addPath(path, false);

  const isFolder = (path: string): boolean => {
    const parts = resolve(path).split('/');
    return children.get(parts.slice(0, -1).join('/'))?.get(parts[parts.length - 1] ?? '') === 'directory';
  };

  return {
    list(path) {
      const folder = resolve(path);
      return Promise.resolve(
        [...(children.get(folder) ?? [])].map(([name, kind]) => {
          const entry = folder === '' ? name : `${folder}/${name}`;
          return targets.has(entry) ? { name, kind: isFolder(entry) ? 'directory' : 'file', link: true } : { name, kind, link: false };
        }),
      );
    },
    isDirectory: (path) => Promise.resolve(isFolder(path)),
    readText: (path) => Promise.resolve(textOf(contents.get(resolve(path)))),
    tryReadText(path) {
      const text = textOf(contents.get(resolve(path)));
      if (text !== undefined) return Promise.resolve({ kind: 'text', text });
      // What is there and is not a file is a folder; the real disk cannot read a folder as text either.
      return Promise.resolve(isFolder(path) ? { kind: 'failed', detail: 'EISDIR: illegal operation on a directory, read' } : { kind: 'missing' });
    },
    tryReadBytes(path) {
      const content = contents.get(resolve(path));
      if (content !== undefined) return Promise.resolve({ kind: 'bytes', bytes: typeof content === 'string' ? new TextEncoder().encode(content) : content });
      return Promise.resolve(isFolder(path) ? { kind: 'failed', detail: 'EISDIR: illegal operation on a directory, read' } : { kind: 'missing' });
    },
    writeText(path, text) {
      const key = resolve(path);
      if (isFolder(path)) return Promise.reject(new Error(`EISDIR: illegal operation on a directory, open '${path}'`));
      contents.set(key, text);
      addPath(key, false);
      return Promise.resolve();
    },
    sizeOf(folder) {
      const path = resolve(folder);
      const bytes = given.get(path);
      if (bytes !== undefined) return Promise.resolve({ kind: 'size', bytes });
      // The messages of the real disk for a folder that is missing and for a file, which `readdir` fails on.
      if (!isFolder(path)) return Promise.resolve({ kind: 'failed', detail: contents.has(path) ? `ENOTDIR: not a directory, scandir '${folder}'` : `ENOENT: no such file or directory, scandir '${folder}'` });
      const inside = path === '' ? '' : `${path}/`;
      // A link is not in `contents`, so what it points to is not counted below the folder that has it.
      const total = [...contents].filter(([file]) => file.startsWith(inside)).reduce((sum, [, content]) => sum + (typeof content === 'string' ? new TextEncoder().encode(content).length : content.length), 0);
      return Promise.resolve({ kind: 'size', bytes: total });
    },
    createFolder(path, options) {
      const parts = resolve(path).split('/');
      // The real disk fails the same way: a name taken by a folder or a file, a folder above that is a file, and with no parents, a folder above that is missing.
      for (let index = 1; index <= parts.length; index += 1) {
        const kind = children.get(parts.slice(0, index - 1).join('/'))?.get(parts[index - 1] ?? '');
        if (index === parts.length && kind !== undefined) return Promise.reject(new Error(`EEXIST: file already exists, mkdir '${path}'`));
        if (kind === 'file') return Promise.reject(new Error(`ENOTDIR: not a directory, mkdir '${path}'`));
        if (index < parts.length && kind === undefined && options?.parents === false) return Promise.reject(new Error(`ENOENT: no such file or directory, mkdir '${path}'`));
      }
      addPath(parts.join('/'), true);
      return Promise.resolve();
    },
  };
}
