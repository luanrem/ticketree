// A ClaudeCliPort that lives in memory, for the tests of the thin layer and for the simulator.

import type { ClaudeCliPort } from '../../src/core/ports.ts';

/** A Claude CLI that is found, unless `found` is false. */
export function createMemoryClaudeCli(found = true): ClaudeCliPort {
  return { isFound: () => Promise.resolve(found) };
}
