import { describe, expect, it } from 'vitest';
import { createMemoryClaudeCli } from './memory-claude-cli.ts';

describe('the in-memory Claude CLI', () => {
  it('is found by default, and not when it is told so', async () => {
    expect(await createMemoryClaudeCli().isFound()).toBe(true);
    expect(await createMemoryClaudeCli(false).isFound()).toBe(false);
  });
});
