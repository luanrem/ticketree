import { describe, expect, it } from 'vitest';
import { createMemoryGit } from './memory-git.ts';
import { fetchedAt } from './fetched-at.ts';
import { EXAMPLE_NOW } from './manual-clock.ts';

describe('a git that says every repo was fetched at one time', () => {
  it('reads every folder as fetched at the time of the example clock, or at the time it is given, even one that was never fetched or is no repo', async () => {
    const never = createMemoryGit({ '/a': { kind: 'branch', name: 'main' } }, {}, {}, {}, {}, {}, { '/a': { kind: 'never' } });
    expect(await never.readLastFetch('/a')).toEqual({ kind: 'never' });
    expect(await fetchedAt(never).readLastFetch('/a')).toEqual({ kind: 'fetched', time: EXAMPLE_NOW });
    expect(await fetchedAt(never, 5).readLastFetch('/nowhere')).toEqual({ kind: 'fetched', time: 5 });
  });

  it('leaves everything else to the git it wraps', async () => {
    const inner = createMemoryGit({ '/w': { kind: 'branch', name: 'main' } });
    expect(await fetchedAt(inner).currentBranch('/w')).toEqual({ kind: 'branch', name: 'main' });
  });
});
