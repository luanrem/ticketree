// The example workspace as a DiskPort: the Stories folder of fixtures/workspace/z-tickets, and the folders of the worktrees that the sandbox adds to it.

import files from 'virtual:example-workspace';
import type { DiskPort } from '../../src/core/ports.ts';
import { EXAMPLE_WORKTREES } from './example-worktrees.ts';
import { createMemoryDisk } from './memory-disk.ts';

/** The example Stories folder, as if the workspace root were `workspaceRoot`. */
export function createExampleDisk(workspaceRoot: string, extraFiles: Record<string, string> = {}): DiskPort {
  const root = workspaceRoot.replace(/\/+$/, '');
  const placed = Object.fromEntries(Object.entries(files).map(([path, text]) => [`${root}/${path}`, text]));
  // A path that ends with `/` is an empty folder: the worktrees, whose files the Stories tree does not read.
  const worktrees = Object.fromEntries(EXAMPLE_WORKTREES.map(({ path }) => [`${root}/${path}/`, '']));
  return createMemoryDisk({ ...placed, ...worktrees, ...extraFiles });
}
