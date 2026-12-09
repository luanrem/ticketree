import { describe, expect, it } from 'vitest';
import { createManualClock } from '../../sim/ports/manual-clock.ts';
import { createLastFetchWatch, type LastFetchState } from './last-fetch-watch.ts';
import type { LastFetchReading } from './ports.ts';
import type { SyncRepo } from './sync-repos.ts';

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const T0 = Date.UTC(2026, 11, 3, 12, 0, 0);
const NAMES = ['admin-tools', 'billing-api', 'docs-site', 'legacy-reports', 'shared-types', 'web-app'];

/** An error of two lines, as git writes it: the address of the first has a user and a token, and the second is advice. */
const TWO_LINE_ERROR = "fatal: unable to access 'https://user:token@example.test/web-app.git/'\nhint: check the address";
const TWO_LINE_LOG = "fatal: unable to access 'https://example.test/web-app.git/'";

const repoOf = (name: string): SyncRepo => ({ name, folder: `/workspace/${name}`, advance: true });

/** A window with the six repos, each last fetched at the time `fetched` says (milliseconds since 1970); a repo it does not list was never fetched. */
function open(fetched: Record<string, LastFetchReading> = {}, options: { noAccess?: string[]; repos?: string[]; failing?: boolean; failure?: Error; stored?: number } = {}) {
  const clock = createManualClock(T0);
  const states: LastFetchState[] = [];
  const reads: string[] = [];
  const logged: string[] = [];
  const failures: number[] = [];
  const stores: (number | undefined)[] = [];
  const world = { fetched, repos: options.repos ?? NAMES, noAccess: options.noAccess ?? [], failing: options.failing ?? false, busy: false };
  const watch = createLastFetchWatch({
    clock,
    git: {
      readLastFetch: (folder) => {
        reads.push(folder);
        return Promise.resolve(world.fetched[folder.split('/').at(-1) ?? ''] ?? { kind: 'never' });
      },
    },
    repos: () => (world.failing ? Promise.reject(options.failure ?? new Error('the folder is gone')) : Promise.resolve(world.repos.map(repoOf))),
    noAccess: () => new Set(world.noAccess),
    busy: () => world.busy,
    stored: options.stored,
    store: (time) => void stores.push(time),
    changed: (state) => states.push(state),
    failed: () => void failures.push(clock.now()),
    log: (line) => logged.push(line),
  });
  return { clock, watch, states, reads, logged, failures, stores, world, last: () => states.at(-1) };
}

/** Every repo last fetched `minutes` before T0. */
const allFetched = (minutes: number, seconds = 0): Record<string, LastFetchReading> => Object.fromEntries(NAMES.map((name) => [name, { kind: 'fetched', time: T0 - minutes * MINUTE - seconds * SECOND }]));

describe('the reading of the last fetch of the repos', () => {
  it('reads the repos when it is turned on, and says how many there are and the time that counts', async () => {
    const { clock, last, reads } = open(allFetched(4));
    await clock.advance(0);
    expect(last()).toEqual({ repos: 6, lastFetch: { kind: 'fetched', time: T0 - 4 * MINUTE } });
    expect(reads).toHaveLength(6);
  });

  it('says never fetched when a repo that counts was never fetched', async () => {
    const { clock, last } = open({ ...allFetched(4), 'web-app': { kind: 'never' } });
    await clock.advance(0);
    expect(last()?.lastFetch).toEqual({ kind: 'never' });
  });

  it('leaves out a repo that has no access, from the time', async () => {
    const { clock, last } = open({ ...allFetched(4), 'legacy-reports': { kind: 'fetched', time: T0 - 90 * MINUTE } }, { noAccess: ['legacy-reports'] });
    await clock.advance(0);
    expect(last()?.lastFetch).toEqual({ kind: 'fetched', time: T0 - 4 * MINUTE });
  });

  it('reads again every minute, and not before', async () => {
    const { clock, reads } = open(allFetched(4));
    await clock.advance(0);
    expect(reads).toHaveLength(6);
    await clock.advance(MINUTE - 1);
    expect(reads).toHaveLength(6);
    await clock.advance(1);
    expect(reads).toHaveLength(12);
    await clock.advance(MINUTE);
    expect(reads).toHaveLength(18);
  });

  it('tells the change at the turn of the minute of the age: a fetch 4 min 30 s old is told again 30 s later, when it is 5 min old, and then every minute', async () => {
    const { clock, states } = open(allFetched(4, 30));
    await clock.advance(0);
    expect(states).toHaveLength(1);
    await clock.advance(30 * SECOND - 1);
    expect(states).toHaveLength(1);
    await clock.advance(1);
    expect(states).toHaveLength(2);
    expect(clock.now() - T0 + 4 * MINUTE + 30 * SECOND).toBe(5 * MINUTE);
    await clock.advance(MINUTE);
    expect(states).toHaveLength(3);
  });

  it('is told again every minute while there is no time to count', async () => {
    const { clock, states } = open();
    await clock.advance(0);
    await clock.advance(MINUTE);
    await clock.advance(MINUTE);
    expect(states).toHaveLength(3);
  });

  it('reads at once when asked, as at the end of a round, and gives the time that changed', async () => {
    const { clock, watch, last, world } = open(allFetched(4));
    await clock.advance(0);
    world.fetched = allFetched(0);
    await watch.reread();
    expect(last()?.lastFetch).toEqual({ kind: 'fetched', time: T0 });
  });

  it('does not read twice for one turn of the minute when it was asked in the middle of it: the next reading is at the turn of the age, 40 s after one asked at 20 s', async () => {
    const { clock, watch, reads } = open(allFetched(4));
    await clock.advance(20 * SECOND);
    await watch.reread();
    const before = reads.length;
    await clock.advance(40 * SECOND - 1);
    expect(reads.length).toBe(before);
    await clock.advance(1);
    expect(reads.length).toBe(before + 6);
    expect(clock.pending()).toBe(1);
  });

  it('follows the repos that the Sync of all repos fetches: a repo that enters the list is read, and with none it says 0 repos', async () => {
    const { clock, watch, last, world } = open(allFetched(4), { repos: [] });
    await clock.advance(0);
    expect(last()).toEqual({ repos: 0, lastFetch: { kind: 'noRepoCounts' } });
    world.repos = ['billing-api'];
    await watch.reread();
    expect(last()).toEqual({ repos: 1, lastFetch: { kind: 'fetched', time: T0 - 4 * MINUTE } });
  });

  it('keeps only the newest answer when two readings overlap, so that an old one never overwrites a newer', async () => {
    const { clock, watch, states, world } = open(allFetched(4));
    await clock.advance(0);
    states.length = 0;
    world.fetched = allFetched(0);
    const first = watch.reread();
    const second = watch.reread();
    await Promise.all([first, second]);
    expect(states).toEqual([{ repos: 6, lastFetch: { kind: 'fetched', time: T0 } }]);
  });

  it('writes the error to the log, and reads again the next minute, when it cannot say which repos there are', async () => {
    const { clock, last, logged, world } = open(allFetched(4), { failing: true });
    await clock.advance(0);
    expect(logged).toEqual(['the folder is gone']);
    expect(last()).toBeUndefined();
    world.failing = false;
    await clock.advance(MINUTE);
    expect(last()?.repos).toBe(6);
  });

  it('writes only the first line of the error, with no user and no password in the address, when it cannot say which repos there are', async () => {
    const { clock, logged } = open(allFetched(4), { failing: true, failure: new Error(TWO_LINE_ERROR) });
    await clock.advance(0);
    expect(logged).toEqual([TWO_LINE_LOG]);
  });

  it('writes the folder and the error of a repo that cannot be read to the log, at every reading while it lasts, and keeps it out of the time', async () => {
    const { clock, last, logged, world } = open({ ...allFetched(4), 'web-app': { kind: 'unreadable', detail: 'EACCES: permission denied' } });
    await clock.advance(0);
    expect(logged).toEqual(['/workspace/web-app: EACCES: permission denied']);
    expect(last()?.lastFetch).toEqual({ kind: 'fetched', time: T0 - 4 * MINUTE });
    await clock.advance(MINUTE);
    expect(logged).toEqual(['/workspace/web-app: EACCES: permission denied', '/workspace/web-app: EACCES: permission denied']);
    world.fetched = allFetched(4);
    await clock.advance(MINUTE);
    expect(logged).toHaveLength(2);
  });

  it('tells that a reading failed, once, when nothing newer overtook it, and tells no state for it', async () => {
    const { clock, world, states, failures, logged } = open(allFetched(4));
    await clock.advance(0);
    states.length = 0;
    world.failing = true;
    await clock.advance(MINUTE);
    expect([failures, states, logged]).toEqual([[T0 + MINUTE], [], ['the folder is gone']]);
  });

  it('tells no failure for a reading that a newer one overtook', async () => {
    const { clock, watch, world, failures } = open(allFetched(4));
    await clock.advance(0);
    world.failing = true;
    const failing = watch.reread();
    world.failing = false;
    await watch.reread();
    await failing;
    expect(failures).toEqual([]);
  });

  it('stops for good when it is disposed: no timer left, and a reading still going tells nothing', async () => {
    const { clock, watch, states, reads } = open(allFetched(4));
    await clock.advance(0);
    const inFlight = watch.reread();
    watch.dispose();
    await inFlight;
    states.length = 0;
    const read = reads.length;
    expect(clock.pending()).toBe(0);
    await clock.advance(10 * MINUTE);
    expect(states).toEqual([]);
    expect(reads.length).toBe(read);
  });

  describe('with the stored time', () => {
    const STORED = T0 - 3 * HOUR;

    it('asks to store the time that counts when it is turned on, and not again while it is the same', async () => {
      const { clock, stores } = open(allFetched(4));
      await clock.advance(0);
      expect(stores).toEqual([T0 - 4 * MINUTE]);
      await clock.advance(5 * MINUTE);
      expect(stores).toEqual([T0 - 4 * MINUTE]);
    });

    it('asks to store the new time when the time that counts changes, as after a round', async () => {
      const { clock, watch, stores, world } = open(allFetched(4));
      await clock.advance(0);
      world.fetched = allFetched(0);
      await watch.reread();
      expect(stores).toEqual([T0 - 4 * MINUTE, T0]);
    });

    it('does not ask to store the time read while a round goes on, and asks at the reading that ends it', async () => {
      const { clock, watch, stores, world, last } = open(allFetched(4));
      await clock.advance(0);
      world.busy = true;
      world.fetched = allFetched(0);
      await watch.reread();
      expect(last()).toEqual({ repos: 6, lastFetch: { kind: 'fetched', time: T0 } });
      expect(stores).toEqual([T0 - 4 * MINUTE]);
      world.busy = false;
      await watch.reread();
      expect(stores).toEqual([T0 - 4 * MINUTE, T0]);
    });

    it('asks to clear the stored time when a repo that counts was never fetched, and not again while it stays so', async () => {
      const { clock, last, stores, world } = open(allFetched(4), { stored: STORED });
      world.fetched = { ...allFetched(4), 'docs-site': { kind: 'never' } };
      await clock.advance(0);
      expect(last()?.lastFetch).toEqual({ kind: 'never' });
      expect(stores).toEqual([undefined]);
      await clock.advance(5 * MINUTE);
      expect(stores).toEqual([undefined]);
    });

    it('does not ask to clear when nothing is stored', async () => {
      const { clock, stores } = open({ ...allFetched(4), 'docs-site': { kind: 'never' } });
      await clock.advance(0);
      expect(stores).toEqual([]);
    });

    it('does not ask to clear the time read while a round goes on, and asks at the reading that ends it', async () => {
      const { clock, watch, stores, world } = open(allFetched(4), { stored: STORED });
      await clock.advance(0);
      expect(stores).toEqual([T0 - 4 * MINUTE]);
      world.busy = true;
      world.fetched = { ...allFetched(4), 'docs-site': { kind: 'never' } };
      await watch.reread();
      expect(stores).toEqual([T0 - 4 * MINUTE]);
      world.busy = false;
      await watch.reread();
      expect(stores).toEqual([T0 - 4 * MINUTE, undefined]);
    });

    it('does not bring the old time back when every repo then fails: minute 0 stored, docs-site never at minute 20, then all failing is not fetched yet', async () => {
      const { clock, last, stores, world } = open(allFetched(0));
      await clock.advance(0);
      expect(stores).toEqual([T0]);
      world.fetched = { ...allFetched(0), 'docs-site': { kind: 'never' } };
      await clock.advance(20 * MINUTE);
      expect(last()?.lastFetch).toEqual({ kind: 'never' });
      expect(stores).toEqual([T0, undefined]);
      world.fetched = Object.fromEntries(NAMES.map((name) => [name, { kind: 'failed', time: T0 + 21 * MINUTE } satisfies LastFetchReading]));
      await clock.advance(MINUTE);
      expect(last()).toEqual({ repos: 6, lastFetch: { kind: 'noRepoCounts' } });
    });

    it('stores a time again as soon as one counts after the clear', async () => {
      const { clock, watch, stores, world } = open({ ...allFetched(4), 'docs-site': { kind: 'never' } }, { stored: STORED });
      await clock.advance(0);
      world.fetched = allFetched(0);
      await watch.reread();
      expect(stores).toEqual([undefined, T0]);
    });

    it('does not ask to store what is stored already', async () => {
      const { clock, stores } = open(allFetched(4), { stored: T0 - 4 * MINUTE });
      await clock.advance(0);
      expect(stores).toEqual([]);
    });

    it('gives the stored time when no repo counts, and stores nothing', async () => {
      const failed = Object.fromEntries(NAMES.map((name) => [name, { kind: 'failed', time: T0 } satisfies LastFetchReading]));
      const { clock, last, stores } = open(failed, { stored: STORED });
      await clock.advance(0);
      expect(last()).toEqual({ repos: 6, lastFetch: { kind: 'noRepoCounts', stored: STORED } });
      expect(stores).toEqual([]);
    });

    it('goes on from the time that it stored: the repos count at minute 0, then fail, and the time is still minute 0', async () => {
      const { clock, last, world } = open(allFetched(0));
      await clock.advance(0);
      world.fetched = { ...allFetched(0), 'billing-api': { kind: 'fetched', time: T0 + 14 * MINUTE } };
      await clock.advance(14 * MINUTE);
      world.fetched = Object.fromEntries(NAMES.map((name) => [name, { kind: 'failed', time: T0 + 15 * MINUTE } satisfies LastFetchReading]));
      await clock.advance(MINUTE);
      expect(last()).toEqual({ repos: 6, lastFetch: { kind: 'noRepoCounts', stored: T0 } });
    });

    it('is told again at the turn of the minute of the stored time, as for a time that counts', async () => {
      const failed = Object.fromEntries(NAMES.map((name) => [name, { kind: 'failed', time: T0 } satisfies LastFetchReading]));
      const { clock, states } = open(failed, { stored: T0 - 4 * MINUTE - 30 * SECOND });
      await clock.advance(0);
      expect(states).toHaveLength(1);
      await clock.advance(30 * SECOND - 1);
      expect(states).toHaveLength(1);
      await clock.advance(1);
      expect(states).toHaveLength(2);
    });
  });
});
