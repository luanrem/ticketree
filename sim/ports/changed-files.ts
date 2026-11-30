// Changed files for the tests and the examples that only care how many there are.
import type { ChangedFile } from '../../src/core/ports.ts';

/** `count` files changed and not staged, named `file-1.ts`, `file-2.ts` and so on. */
export function changedFiles(count: number): ChangedFile[] {
  return Array.from({ length: count }, (_, index) => ({ path: `file-${index + 1}.ts`, oldPath: undefined, code: ' M' }));
}
