import { describe, expect, it } from 'vitest';
import { createMemoryGit } from './memory-git.ts';
import { fetchedAt, recordingFetches } from './fetched-at.ts';
import { createManualClock, EXAMPLE_NOW } from './manual-clock.ts';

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

describe('a git that keeps the time of each fetch by the clock', () => {
  const clone = { kind: 'repo', branch: { kind: 'branch', name: 'main' }, defaultBranch: 'main', localChanges: false, localCommits: 0, shallow: false } as const;
  const inner = createMemoryGit({}, { '/a': clone, '/b': clone }, {}, {}, {}, { '/b': { kind: 'failed', detail: 'fatal: no access', output: 'fatal: no access' } });

  it('says what it was given before the first fetch of a folder, and the time of the clock after it, with or without a slash at the end', async () => {
    const clock = createManualClock(1000);
    const git = recordingFetches(inner, clock, { kind: 'never' });
    expect(await git.readLastFetch('/a')).toEqual({ kind: 'never' });
    await clock.advance(500);
    await git.fetch('/a/');
    expect(await git.readLastFetch('/a')).toEqual({ kind: 'fetched', time: 1500 });
    expect(await git.readLastFetch('/b')).toEqual({ kind: 'never' });
  });

  it('writes the time of a fetch that failed as failed, as an empty FETCH_HEAD, and the time of the example clock is the first reading when none is given', async () => {
    const clock = createManualClock(1000);
    const git = recordingFetches(inner, clock);
    expect(await git.readLastFetch('/b')).toEqual({ kind: 'fetched', time: EXAMPLE_NOW });
    await git.fetch('/b');
    expect(await git.readLastFetch('/b')).toEqual({ kind: 'failed', time: 1000 });
  });
});
