// A DiskPort for the tests of the thin layer, over a record of files that the test changes while the extension runs.

import type { DiskPort } from '../../src/core/ports.ts';
import { createExampleDisk } from './example-disk.ts';

/** The failures of a live disk. The object is read at each call, so a test sets one after it has opened the extension. */
export interface LiveDiskFailures {
  /** Every folder that is created fails with it. */
  create?: Error;
  /** The listing of this path fails with it. */
  list?: { path: string; error: Error };
  /** The writing of this path fails with it, and the record does not change. */
  write?: { path: string; error: Error };
}

export interface LiveDiskOptions {
  /** The disk that is made over the record at each reading; the example workspace at `/workspace` when it is not given. */
  base?: (files: Record<string, string>) => DiskPort;
  failures?: LiveDiskFailures;
}

/**
 * A disk over `files`, the record that the test keeps and changes: each reading makes the disk of `options.base` over it again, so a file the test adds is seen at once, and what the
 * extension writes and the folders it creates land in the record (a folder as a path that ends with `/`). A folder is created on the base disk first, with the same options,
 * so that it fails as that disk does. The product does not import it.
 */
export function createLiveDisk(files: Record<string, string>, options: LiveDiskOptions = {}): DiskPort {
  const { base = (record: Record<string, string>): DiskPort => createExampleDisk('/workspace', record), failures = {} } = options;
  const now = (): DiskPort => base(files);
  return {
    list: (path) => (path === failures.list?.path ? Promise.reject(failures.list.error) : now().list(path)),
    isDirectory: (path) => now().isDirectory(path),
    readText: (path) => now().readText(path),
    tryReadText: (path) => now().tryReadText(path),
    tryReadBytes: (path) => now().tryReadBytes(path),
    sizeOf: (path) => now().sizeOf(path),
    writeText: (path, text) => {
      if (path === failures.write?.path) return Promise.reject(failures.write.error);
      files[path] = text;
      return Promise.resolve();
    },
    createFolder: (path, folderOptions) => {
      if (failures.create) return Promise.reject(failures.create);
      return now()
        .createFolder(path, folderOptions)
        .then(() => {
          files[`${path}/`] = '';
        });
    },
  };
}
