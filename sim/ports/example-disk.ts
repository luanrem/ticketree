// The example workspace as a DiskPort: the Stories folder of fixtures/workspace/z-tickets.

import files from 'virtual:example-workspace';
import type { DiskPort } from '../../src/core/ports.ts';
import { createMemoryDisk } from './memory-disk.ts';

/** The example Stories folder, as if the workspace root were `workspaceRoot`. */
export function createExampleDisk(workspaceRoot: string, extraFiles: Record<string, string> = {}): DiskPort {
  const root = workspaceRoot.replace(/\/+$/, '');
  const placed = Object.fromEntries(Object.entries(files).map(([path, text]) => [`${root}/${path}`, text]));
  return createMemoryDisk({ ...placed, ...extraFiles });
}
