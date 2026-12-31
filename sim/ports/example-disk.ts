// The example workspace as a DiskPort: the Stories folder of fixtures/workspace/z-tickets, the folders of the worktrees that the sandbox adds to it, and the files of the sandbox that have content.

import files from 'virtual:example-workspace';
import type { DiskPort } from '../../src/core/ports.ts';
import { EXAMPLE_FILES } from './example-files.ts';
import { EXAMPLE_WORKTREES } from './example-worktrees.ts';
import { createMemoryDisk } from './memory-disk.ts';

/**
 * The example Stories folder, as if the workspace root were `workspaceRoot`. `without` lists folders, relative to the workspace root, whose example files are left out, as if
 * the folder were not there; `extraFiles` are added after that.
 */
export function createExampleDisk(workspaceRoot: string, extraFiles: Record<string, string | Uint8Array> = {}, without: string[] = []): DiskPort {
  const root = workspaceRoot.replace(/\/+$/, '');
  const placed = Object.fromEntries(Object.entries(files).map(([path, text]) => [`${root}/${path}`, text]));
  // The Stories tree does not read inside a worktree; one file in each tells the files from the folders for the badges.
  const worktrees = Object.fromEntries(EXAMPLE_WORKTREES.map(({ path, file }) => [`${root}/${path}/${file}`, '']));
  // The files with content come after the empty ones, which stand in for the other files of a worktree.
  const withContent = Object.fromEntries(Object.entries(EXAMPLE_FILES).map(([path, text]) => [`${root}/${path}`, text]));
  const left = without.map((folder) => `${root}/${folder.replace(/\/+$/, '')}/`);
  const example = Object.entries({ ...placed, ...worktrees, ...withContent }).filter(([path]) => !left.some((folder) => path.startsWith(folder)));
  // What the worktrees that have a size of the example take; the others are measured by their files, which are few.
  const sizes = Object.fromEntries(EXAMPLE_WORKTREES.flatMap(({ path, bytes }) => (bytes === undefined ? [] : [[`${root}/${path}`, bytes]])));
  return createMemoryDisk({ ...Object.fromEntries(example), ...extraFiles }, {}, sizes);
}
