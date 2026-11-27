// What the core needs from the outside world. Paths are text, with `/` as the separator.

export interface DiskEntry {
  name: string;
  kind: 'directory' | 'file';
}

/** The disk, as the core sees it. */
export interface DiskPort {
  /** The entries of a folder. A folder that does not exist gives an empty list. */
  list(path: string): Promise<DiskEntry[]>;
  /** The text of a file. A file that is missing or cannot be read gives undefined. */
  readText(path: string): Promise<string | undefined>;
}
