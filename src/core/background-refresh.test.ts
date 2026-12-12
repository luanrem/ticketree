import { describe, expect, it } from 'vitest';
import { createManualClock } from '../../sim/ports/manual-clock.ts';
import { createBackgroundRefresh } from './background-refresh.ts';
import { fetchItemOf, type FetchItemState } from './fetch-item.ts';
import type { FetchResult, LastFetchReading } from './ports.ts';
import { createSyncQueue } from './sync-queue.ts';
import type { SyncRepo } from './sync-repos.ts';

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const T0 = Date.UTC(2026, 11, 3, 12, 0, 0);
const NAMES = ['admin-tools', 'billing-api', 'docs-site', 'legacy-reports', 'shared-types', 'web-app'];
const STORY_200 = ['shared-types', 'web-app'];

/** An error of two lines, as git writes it: the address of the first has a user and a token, and the second is advice. */
const TWO_LINE_ERROR = "fatal: unable to access 'https://user:token@example.test/web-app.git/'\nhint: check the address";
const TWO_LINE_LOG = "fatal: unable to access 'https://example.test/web-app.git/'";

const repoOf = (name: string): SyncRepo => ({ name, folder: `/workspace/${name}`, advance: true });
const nameOf = (folder: string): string => folder.split('/').at(-1) ?? '';

/** A promise that the test settles when it wants, to hold a fetch in the middle. */
function gate(): { promise: Promise<void>; open: () => void } {
  let open = (): void => undefined;
  const promise = new Promise<void>((resolve) => {
    open = resolve;
  });
  return { promise, open };
}

interface Options {
  /** What each repo says for its last fetch when the window is turned on; the six at minute 0 when it is not given. */
  fetched?: Record<string, LastFetchReading>;
  /** How long each fetch takes, in the time of the test. */
  fetchMs?: number;
  /** The names of the repos that "Sync all repos" fetches; the six when it is not given. */
  repos?: string[];
  /** The names whose fetch fails, which writes a failed time, as git does. */
  failing?: string[];
  /** The time that the window before this one stored; none when it is not given. */
  stored?: number;
  /** The names whose fetch works but whose reading does not change, so they stay as the test set them: `never`, with a repo that leaves no `FETCH_HEAD`. */
  stuck?: string[];
}

/** A window with the real queue of the Sync and a git that keeps the time of each fetch by the clock of the test, as `FETCH_HEAD` does. */
function open(options: Options = {}) {
  const clock = createManualClock(T0);
  const world = {
    readings: new Map<string, LastFetchReading>(NAMES.map((name) => [name, { kind: 'fetched', time: T0 }])),
    repos: options.repos ?? NAMES,
    failing: new Set(options.failing ?? []),
    // The first fetch waits for this, when the test sets it.
    hold: undefined as Promise<void> | undefined,
    // The next reading of a last fetch waits for this, when the test sets it; and every reading fails while this is set.
    holdRead: undefined as Promise<void> | undefined,
    failReads: false,
    // What the first reading made after the end of the next round waits for, or does: set before the round, because a reading of the minute may fall at the end of it.
    holdAtEnd: undefined as Promise<void> | undefined,
    failAtEnd: false,
  };
  for (const [name, reading] of Object.entries(options.fetched ?? {})) world.readings.set(name, reading);
  const fetches: { name: string; at: number }[] = [];
  const states: FetchItemState[] = [];
  let reads = 0;
  const clicks: number[] = [];
  const stores: (number | undefined)[] = [];
  let running = 0;
  let most = 0;
  const wait = (milliseconds: number): Promise<void> => new Promise((resolve) => void clock.after(milliseconds, resolve));

  const queue = createSyncQueue({
    git: {
      async fetch(folder) {
        const name = nameOf(folder);
        fetches.push({ name, at: clock.now() });
        running++;
        most = Math.max(most, running);
        const held = world.hold;
        world.hold = undefined;
        await held;
        if ((options.fetchMs ?? 0) > 0) await wait(options.fetchMs ?? 0);
        running--;
        const failed = world.failing.has(name);
        if (!(options.stuck ?? []).includes(name)) world.readings.set(name, { kind: failed ? 'failed' : 'fetched', time: clock.now() });
        const result: FetchResult = failed ? { kind: 'failed', detail: 'fatal: no access', output: 'fatal: no access' } : { kind: 'fetched' };
        return result;
      },
      readReference: () => Promise.resolve({ kind: 'notARepo' }),
      advanceReference: () => Promise.resolve({ kind: 'advanced' }),
      unshallow: () => Promise.resolve({ kind: 'unshallowed' }),
    },
    repoDone: () => Promise.resolve(),
    progress(progress) {
      if (progress === undefined) {
        world.holdRead = world.holdAtEnd;
        world.holdAtEnd = undefined;
        world.failReads = world.failReads || world.failAtEnd;
      }
      refresh.progress(progress);
    },
    clicked: () => void clicks.push(clock.now()),
    log: () => undefined,
    wait,
  });

  const refresh = createBackgroundRefresh({
    clock,
    git: {
      async readLastFetch(folder) {
        reads++;
        const held = world.holdRead;
        world.holdRead = undefined;
        await held;
        if (world.failReads) throw new Error('cannot read FETCH_HEAD');
        return world.readings.get(nameOf(folder)) ?? { kind: 'never' };
      },
    },
    repos: () => Promise.resolve(world.repos.map(repoOf)),
    noAccess: () => new Set(),
    stored: options.stored,
    store: (time) => void stores.push(time),
    changed: (state) => states.push(state),
    log: () => undefined,
    queue,
  });

  /** What "Sync all repos" does when the user presses it. */
  const syncAll = (): Promise<void> => queue.request(NAMES.map(repoOf));
  const syncStory200 = (): Promise<void> => queue.request(STORY_200.map(repoOf));
  /** The minutes, from the start of the test, at which a fetch began, each with the names fetched then. */
  const startsOf = (): Record<number, string[]> => {
    const starts: Record<number, string[]> = {};
    for (const { name, at } of fetches) (starts[(at - T0) / MINUTE] ??= []).push(name);
    return starts;
  };
  /** What the fetch item shows now, at rest, from the newest state told. */
  const itemText = (): string | undefined => {
    const state = states.at(-1);
    const item = state && fetchItemOf(state, clock.now());
    return item?.kind === 'resting' ? item.text : undefined;
  };
  /** What the fetch item shows now, of any kind, from the newest state told. */
  const itemNow = (): string => {
    const state = states.at(-1);
    const item = state && fetchItemOf(state, clock.now());
    return item && item.kind !== 'hidden' ? item.text : 'hidden';
  };
  return { clock, queue, refresh, world, fetches, states, clicks, stores, itemText, itemNow, reads: () => reads, startsOf, syncAll, syncStory200, mostOpen: () => most };
}

const fetchedAt = (minutes: number): Record<string, LastFetchReading> => Object.fromEntries(NAMES.map((name) => [name, { kind: 'fetched', time: T0 + minutes * MINUTE }]));

describe('the automatic fetch', () => {
  describe('when a cycle starts', () => {
    it('fetches nothing before minute 15, and at minute 15 fetches each of the six repos once, one at a time', async () => {
      const { clock, fetches, mostOpen } = open({ fetchMs: 10 * SECOND });
      await clock.advance(15 * MINUTE - 1);
      expect(fetches).toEqual([]);
      await clock.advance(1);
      await clock.advance(MINUTE);
      expect(fetches.map(({ name }) => name)).toEqual(NAMES);
      expect(fetches.map(({ at }) => (at - T0) / SECOND)).toEqual([900, 910, 920, 930, 940, 950]);
      expect(mostOpen()).toBe(1);
    });

    it('asks the queue as the clock, so that the round it starts has no click, and a press in that round is the first click', async () => {
      const { clock, queue, clicks, syncAll } = open({ fetchMs: 10 * SECOND });
      await clock.advance(15 * MINUTE + 5 * SECOND);
      expect([queue.busy, queue.clicked, clicks]).toEqual([true, false, []]);
      void syncAll();
      expect([queue.clicked, clicks]).toEqual([true, [clock.now()]]);
      await clock.advance(MINUTE);
    });

    it('starts the second cycle 15 minutes after the first, with nothing in between', async () => {
      const { clock, startsOf } = open();
      await clock.advance(15 * MINUTE);
      await clock.advance(15 * MINUTE - 1);
      expect(Object.keys(startsOf())).toEqual(['15']);
      await clock.advance(1);
      expect(startsOf()).toEqual({ 15: NAMES, 30: NAMES });
    });

    it('starts the cycle as soon as it is turned on when the last fetch was 10 hours ago', async () => {
      const { clock, startsOf } = open({ fetched: Object.fromEntries(NAMES.map((name) => [name, { kind: 'fetched', time: T0 - 10 * HOUR }])) });
      await clock.advance(0);
      expect(startsOf()).toEqual({ 0: NAMES });
    });

    it('starts the cycle as soon as it is turned on when a repo was never fetched', async () => {
      const { clock, startsOf } = open({ fetched: { 'web-app': { kind: 'never' } } });
      await clock.advance(0);
      expect(startsOf()).toEqual({ 0: NAMES });
    });

    it('starts the first cycle at minute 15 when it is turned on 5 minutes after a fetch, and not at minute 10', async () => {
      const { clock, startsOf } = open({ fetched: Object.fromEntries(NAMES.map((name) => [name, { kind: 'fetched', time: T0 - 5 * MINUTE }])) });
      await clock.advance(10 * MINUTE - 1);
      expect(startsOf()).toEqual({});
      await clock.advance(1);
      expect(startsOf()).toEqual({ 10: NAMES });
    });

    it('is put off to minute 25 by a Sync all repos that ended at minute 10', async () => {
      const { clock, startsOf, syncAll } = open();
      await clock.advance(10 * MINUTE);
      await syncAll();
      expect(startsOf()).toEqual({ 10: NAMES });
      await clock.advance(25 * MINUTE - 1 - 10 * MINUTE);
      expect(startsOf()).toEqual({ 10: NAMES });
      await clock.advance(1);
      expect(startsOf()).toEqual({ 10: NAMES, 25: NAMES });
    });

    it('is not put off by a Sync this Story on the Story 200 at minute 10: it starts at minute 15, because the other repos are at minute 0', async () => {
      const { clock, startsOf, syncStory200 } = open();
      await clock.advance(10 * MINUTE);
      await syncStory200();
      await clock.advance(5 * MINUTE);
      expect(startsOf()).toEqual({ 10: STORY_200, 15: NAMES });
    });

    it('starts at minute 15 with billing-api fetched from outside at minute 14 and the others at minute 0', async () => {
      const { clock, world, refresh, itemText, startsOf } = open();
      await clock.advance(14 * MINUTE);
      world.readings.set('billing-api', { kind: 'fetched', time: clock.now() });
      await refresh.reread();
      // The mixed time: the oldest of the six is still minute 0, so the item goes on from it and does not start again from the fetch made outside.
      expect(itemText()).toBe('fetched 14 min ago');
      await clock.advance(MINUTE);
      expect(startsOf()).toEqual({ 15: NAMES });
    });

    it('starts later than minute 15 when the repo that was behind is fetched from outside at minute 14, and the others are fresh too', async () => {
      const { clock, world, startsOf } = open();
      await clock.advance(14 * MINUTE);
      for (const name of NAMES) world.readings.set(name, { kind: 'fetched', time: clock.now() });
      await clock.advance(MINUTE);
      expect(startsOf()).toEqual({});
      await clock.advance(14 * MINUTE);
      expect(startsOf()).toEqual({ 29: NAMES });
    });

    it('hands the queue the repos of the scope all as they are when the cycle starts, with a repo that is not on the Reference list and has a worktree', async () => {
      const { clock, world, fetches } = open({ repos: NAMES.filter((name) => name !== 'web-app') });
      // web-app is no clone of the list: it is fetched through its worktree, and has no advance.
      world.repos = [...world.repos, 'web-app'];
      await clock.advance(15 * MINUTE);
      expect(fetches.map(({ name }) => name)).toEqual(NAMES);
    });

    it('counts a repo that is not on the Reference list: fetched at minute 0 when the others are at minute 10, the time that counts is minute 0', async () => {
      const { clock, startsOf } = open({ fetched: { ...fetchedAt(10), 'web-app': { kind: 'fetched', time: T0 } } });
      await clock.advance(15 * MINUTE - 1);
      expect(startsOf()).toEqual({});
      await clock.advance(1);
      expect(startsOf()).toEqual({ 15: NAMES });
    });

    it('leaves out legacy-reports, whose last attempt failed, from the time that counts: the time is the oldest of the other five', async () => {
      const { clock, startsOf } = open({ fetched: { ...fetchedAt(5), 'legacy-reports': { kind: 'failed', time: T0 - 3 * HOUR } } });
      await clock.advance(20 * MINUTE - 1);
      expect(startsOf()).toEqual({});
      await clock.advance(1);
      expect(startsOf()).toEqual({ 20: NAMES });
    });

    it('starts no cycle for no repo to fetch, however old the time is', async () => {
      const { clock, fetches } = open({ repos: [], fetched: { 'web-app': { kind: 'never' } } });
      await clock.advance(HOUR);
      expect(fetches).toEqual([]);
    });
  });

  describe('with a round that goes on', () => {
    it('does not start a cycle at minute 15 nor at minute 16 for a Sync all repos pressed at minute 14 that ended at minute 16, and fetches each repo once', async () => {
      const { clock, world, fetches, startsOf, syncAll, mostOpen } = open();
      await clock.advance(14 * MINUTE);
      const hold = gate();
      world.hold = hold.promise;
      const round = syncAll();
      await clock.advance(MINUTE);
      await clock.advance(MINUTE - 1);
      hold.open();
      await clock.advance(1);
      await round;
      await clock.advance(MINUTE);
      // The first repo was held from minute 14 to minute 16, and the other five came right after it: no cycle fetched any of them again.
      expect(startsOf()).toEqual({ 14: ['admin-tools'], 16: NAMES.slice(1) });
      expect(fetches).toHaveLength(6);
      expect(mostOpen()).toBe(1);
    });

    it('starts the cycle at minute 16, when the queue empties, and not before, for a Sync this Story on the Story 200 from minute 14 to minute 16, with never two fetches open', async () => {
      const { clock, world, fetches, startsOf, syncStory200, mostOpen } = open();
      await clock.advance(14 * MINUTE);
      const hold = gate();
      world.hold = hold.promise;
      void syncStory200();
      await clock.advance(MINUTE);
      await clock.advance(MINUTE - 1);
      // The first repo of the Story is held; nothing else was asked, not even at minute 15.
      expect(startsOf()).toEqual({ 14: ['shared-types'] });
      hold.open();
      await clock.advance(1);
      // The second repo of the Story, and then the cycle: the six repos, all after the Story at minute 16.
      expect(startsOf()).toEqual({ 14: ['shared-types'], 16: [...STORY_200.slice(1), ...NAMES] });
      expect(fetches).toHaveLength(8);
      expect(mostOpen()).toBe(1);
    });

    it('writes only the first line of the error, with no user and no password in the address, when the round it started fails', async () => {
      const logged: string[] = [];
      const queue = { busy: false, request: () => Promise.reject(new Error(TWO_LINE_ERROR)) };
      const refresh = createBackgroundRefresh({
        clock: createManualClock(T0),
        git: { readLastFetch: () => Promise.resolve({ kind: 'never' }) },
        repos: () => Promise.resolve([repoOf('web-app')]),
        noAccess: () => new Set(),
        store: () => undefined,
        changed: () => undefined,
        log: (line) => logged.push(line),
        queue,
      });
      await new Promise((resolve) => setImmediate(resolve));
      expect(logged).toEqual([TWO_LINE_LOG]);
      refresh.dispose();
    });

    it('writes only the first line of the error, with no user and no password in the address, when it cannot read the repos to ask for', async () => {
      const logged: string[] = [];
      const queue = { busy: false, request: () => Promise.resolve() };
      let calls = 0;
      const refresh = createBackgroundRefresh({
        clock: createManualClock(T0),
        git: { readLastFetch: () => Promise.resolve({ kind: 'never' }) },
        // The first call is the reading of the time; the second, the cycle's.
        repos: () => (++calls === 2 ? Promise.reject(new Error(TWO_LINE_ERROR)) : Promise.resolve([repoOf('web-app')])),
        noAccess: () => new Set(),
        store: () => undefined,
        changed: () => undefined,
        log: (line) => logged.push(line),
        queue,
      });
      await new Promise((resolve) => setImmediate(resolve));
      expect(logged).toEqual([TWO_LINE_LOG]);
      refresh.dispose();
    });

    it('asks for nothing when a press started a round while it was reading the repos', async () => {
      // A queue that the test says is busy, and a list of repos that it can hold: the turn-on starts a cycle at once, since the repo was never fetched.
      const requests: string[][] = [];
      const queue = { busy: false, request: (repos: readonly SyncRepo[]) => (requests.push(repos.map(({ name }) => name)), Promise.resolve()) };
      const hold = gate();
      let calls = 0;
      const refresh = createBackgroundRefresh({
        clock: createManualClock(T0),
        git: { readLastFetch: () => Promise.resolve({ kind: 'never' }) },
        // The first call is the reading of the time; the second, the cycle's.
        repos: () => (++calls === 2 ? hold.promise.then(() => [repoOf('web-app')]) : Promise.resolve([repoOf('web-app')])),
        noAccess: () => new Set(),
        store: () => undefined,
        changed: () => undefined,
        log: () => undefined,
        queue,
      });
      await new Promise((resolve) => setImmediate(resolve));
      queue.busy = true;
      hold.open();
      await new Promise((resolve) => setImmediate(resolve));
      expect(requests).toEqual([]);
      refresh.dispose();
    });
  });

  describe('when no repo counts', () => {
    it('tries again 15 minutes after the end of the cycle in which all six failed, and not before', async () => {
      const { clock, startsOf } = open({ failing: NAMES, fetchMs: 10 * SECOND });
      await clock.advance(15 * MINUTE);
      await clock.advance(MINUTE);
      // The six fetches of the cycle of minute 15 ended at minute 16: the next try comes at minute 31.
      await clock.advance(15 * MINUTE - 1);
      expect(Object.keys(startsOf())).toHaveLength(6);
      await clock.advance(1);
      expect(Object.keys(startsOf())).toHaveLength(7);
      expect(startsOf()[31]).toEqual(['admin-tools']);
    });

    it('does not start a cycle after another while the six fail: one at 15, the next 15 minutes after its end, and so on', async () => {
      const { clock, fetches } = open({ failing: NAMES });
      await clock.advance(15 * MINUTE);
      expect(fetches).toHaveLength(6);
      await clock.advance(14 * MINUTE + 59 * SECOND);
      expect(fetches).toHaveLength(6);
      await clock.advance(SECOND);
      expect(fetches).toHaveLength(12);
    });

    it('tries at once when it is turned on in that state, with every repo having failed its last attempt', async () => {
      const { clock, startsOf } = open({ failing: NAMES, fetched: Object.fromEntries(NAMES.map((name) => [name, { kind: 'failed', time: T0 - 5 * MINUTE }])) });
      await clock.advance(0);
      expect(startsOf()).toEqual({ 0: NAMES });
    });
  });

  describe('after a cycle that leaves a repo never fetched', () => {
    const stuck = { fetched: { 'docs-site': { kind: 'never' } } as Record<string, LastFetchReading>, stuck: ['docs-site'], fetchMs: 10 * SECOND };
    const cyclesOf = (fetches: { name: string; at: number }[]): number[] => fetches.filter(({ name }) => name === 'admin-tools').map(({ at }) => (at - T0) / MINUTE);

    it('starts the cycle as soon as it is turned on, and the next one 15 minutes after the end of that one, and not before', async () => {
      const { clock, fetches } = open(stuck);
      await clock.advance(0);
      expect(cyclesOf(fetches)).toEqual([0]);
      // The six fetches of the cycle end at minute 1: nothing starts before minute 16.
      await clock.advance(16 * MINUTE - 1);
      expect(cyclesOf(fetches)).toEqual([0]);
      await clock.advance(1);
      expect(cyclesOf(fetches)).toEqual([0, 16]);
    });

    it('goes on with 15 minutes between the end of a cycle and the start of the next, cycle after cycle', async () => {
      const { clock, fetches } = open(stuck);
      await clock.advance(0);
      await clock.advance(47 * MINUTE);
      // Cycles start at minutes 0, 16 and 32, each ending a minute later.
      expect(cyclesOf(fetches)).toEqual([0, 16, 32]);
    });

    it('starts a cycle right after a Sync all repos pressed at minute 5 that ends with the repo still never fetched, and then waits 15 minutes after the end of that cycle', async () => {
      const { clock, fetches, syncAll } = open(stuck);
      await clock.advance(0);
      await clock.advance(5 * MINUTE);
      expect(cyclesOf(fetches)).toEqual([0]);
      void syncAll();
      // Lets the first fetch of the press begin and set its wait, as a timer must exist for the clock to move through.
      await clock.advance(0);
      await clock.advance(MINUTE);
      // The press fetched at minutes 5 to 6; the cycle of the clock came at once, as before, from minute 6 to 7.
      expect(cyclesOf(fetches)).toEqual([0, 5, 6]);
      await clock.advance(MINUTE + 15 * MINUTE - 1);
      expect(cyclesOf(fetches)).toEqual([0, 5, 6]);
      await clock.advance(1);
      expect(cyclesOf(fetches)).toEqual([0, 5, 6, 22]);
    });

    it('does not start a cycle at once after a round of the clock that a Sync all repos pressed at 30 seconds joined: the next one comes at minute 16', async () => {
      const { clock, queue, fetches, clicks, syncAll } = open(stuck);
      await clock.advance(0);
      await clock.advance(30 * SECOND);
      expect(queue.busy).toBe(true);
      expect(queue.clicked).toBe(false);
      void syncAll();
      await clock.advance(0);
      // The press entered the round that the clock started, and told it once, at 30 seconds.
      expect(queue.busy).toBe(true);
      expect(queue.clicked).toBe(true);
      expect(clicks).toEqual([T0 + 30 * SECOND]);
      await clock.advance(30 * SECOND);
      // The round ended at minute 1 with docs-site still never fetched; the press that joined it did not make it a round of a click, so no cycle follows at once, and no repo was fetched twice.
      expect(fetches.map(({ name }) => name).sort()).toEqual(NAMES);
      await clock.advance(15 * MINUTE - 1);
      expect(cyclesOf(fetches)).toEqual([0]);
      await clock.advance(1);
      expect(cyclesOf(fetches)).toEqual([0, 16]);
    });
  });

  describe('after a cycle that leaves the time 15 minutes old or more', () => {
    // docs-site was fetched 10 hours ago, and no fetch changes its reading: the time that counts stays 10 hours old after each cycle.
    const stale = { fetched: { 'docs-site': { kind: 'fetched', time: T0 - 10 * HOUR } } as Record<string, LastFetchReading>, stuck: ['docs-site'], fetchMs: 10 * SECOND };
    const cyclesOf = (fetches: { name: string; at: number }[]): number[] => fetches.filter(({ name }) => name === 'admin-tools').map(({ at }) => (at - T0) / SECOND);

    it('starts the next cycle 15 minutes after the end of a cycle of the clock, and not before', async () => {
      const { clock, fetches } = open(stale);
      await clock.advance(0);
      expect(cyclesOf(fetches)).toEqual([0]);
      // The six fetches of the cycle end at minute 1: nothing starts before minute 16.
      await clock.advance(16 * MINUTE - 1);
      expect(cyclesOf(fetches)).toEqual([0]);
      await clock.advance(1);
      expect(cyclesOf(fetches)).toEqual([0, 16 * 60]);
    });

    it('starts a cycle right after a Sync all repos pressed at minute 5 that ends with the time still 10 hours old, and then waits 15 minutes after the end of that cycle', async () => {
      const { clock, fetches, syncAll } = open(stale);
      await clock.advance(0);
      await clock.advance(5 * MINUTE);
      void syncAll();
      await clock.advance(0);
      await clock.advance(MINUTE);
      // The press fetched at minutes 5 to 6; the cycle of the clock came at once, from minute 6 to 7.
      expect(cyclesOf(fetches)).toEqual([0, 5 * 60, 6 * 60]);
      await clock.advance(MINUTE + 15 * MINUTE - 1);
      expect(cyclesOf(fetches)).toEqual([0, 5 * 60, 6 * 60]);
      await clock.advance(1);
      expect(cyclesOf(fetches)).toEqual([0, 5 * 60, 6 * 60, 22 * 60]);
    });

    it('starts the next cycle 15 minutes after the time read, at 15 minutes and 10 seconds and not at minute 16, when docs-site is fetched from outside at minute 5', async () => {
      const { clock, world, fetches } = open(stale);
      await clock.advance(0);
      await clock.advance(5 * MINUTE);
      world.readings.set('docs-site', { kind: 'fetched', time: T0 + 5 * MINUTE });
      // The reading of the next minute: the time that counts is now admin-tools, fetched at 10 seconds by the first cycle.
      await clock.advance(MINUTE);
      await clock.advance(15 * MINUTE + 10 * SECOND - 6 * MINUTE - 1);
      expect(cyclesOf(fetches)).toEqual([0]);
      await clock.advance(1);
      expect(cyclesOf(fetches)).toEqual([0, 15 * 60 + 10]);
    });
  });

  describe('when no repo counts and a time was stored', () => {
    it('shows fetched 15 min ago at the end of the cycle in which all six failed, and goes on from minute 0, not from the billing-api fetched outside at minute 14', async () => {
      const { clock, world, itemText } = open({ failing: NAMES });
      await clock.advance(0);
      await clock.advance(14 * MINUTE);
      expect(itemText()).toBe('fetched 14 min ago');
      // billing-api is fetched outside, in the terminal, at minute 14: the oldest of the six is still minute 0.
      world.readings.set('billing-api', { kind: 'fetched', time: clock.now() });
      await clock.advance(MINUTE);
      expect(itemText()).toBe('fetched 15 min ago');
      await clock.advance(MINUTE);
      expect(itemText()).toBe('fetched 16 min ago');
      await clock.advance(10 * MINUTE);
      expect(itemText()).toBe('fetched 26 min ago');
    });

    it('stores minute 0 and nothing after the cycle that failed', async () => {
      const { clock, world, stores } = open({ failing: NAMES });
      await clock.advance(14 * MINUTE);
      world.readings.set('billing-api', { kind: 'fetched', time: clock.now() });
      await clock.advance(2 * MINUTE);
      expect(stores).toEqual([T0]);
    });

    it('keeps minute 0, and goes on from it, when the repo fetched outside is the last of the order and the fetches take time', async () => {
      const { clock, world, stores, itemText } = open({ failing: NAMES, fetchMs: 90 * SECOND });
      await clock.advance(14 * MINUTE);
      expect(itemText()).toBe('fetched 14 min ago');
      // web-app is the last in the order: while the cycle goes on, the five before it leave the count one by one, and it is left alone with minute 14.
      world.readings.set('web-app', { kind: 'fetched', time: clock.now() });
      // The cycle of minute 15 ends at 24, the next at 48: at 52 the item is at rest again.
      await clock.advance(38 * MINUTE);
      expect(stores).toEqual([T0]);
      expect(itemText()).toBe('fetched 52 min ago');
    });

    it('tries again 15 minutes after the end of the cycle that failed, and not at once, though the time that the item shows is older than 15 minutes', async () => {
      const { clock, startsOf } = open({ failing: NAMES });
      await clock.advance(15 * MINUTE);
      expect(Object.keys(startsOf())).toEqual(['15']);
      await clock.advance(15 * MINUTE - 1);
      expect(Object.keys(startsOf())).toEqual(['15']);
      await clock.advance(1);
      expect(Object.keys(startsOf())).toEqual(['15', '30']);
    });

    it('shows the stored time, and not not fetched yet, when it is turned on with every repo failed, and tries at once', async () => {
      const failed = Object.fromEntries(NAMES.map((name) => [name, { kind: 'failed', time: T0 - 5 * MINUTE } as const]));
      const { clock, itemText, startsOf } = open({ failing: NAMES, fetched: failed, stored: T0 - 3 * HOUR });
      await clock.advance(0);
      expect(itemText()).toBe('fetched 3 h ago');
      expect(startsOf()).toEqual({ 0: NAMES });
    });

    it('shows not fetched yet when no time was ever stored', async () => {
      const failed = Object.fromEntries(NAMES.map((name) => [name, { kind: 'failed', time: T0 - 5 * MINUTE } as const]));
      const { clock, itemText } = open({ failing: NAMES, fetched: failed });
      await clock.advance(0);
      expect(itemText()).toBe('not fetched yet');
    });
  });

  describe('when a repo enters the list after a cycle', () => {
    it('starts a cycle at once for a repo that was never fetched, and not 15 minutes after the end of the last cycle', async () => {
      const { clock, world, refresh, startsOf } = open({ fetched: Object.fromEntries(NAMES.map((name) => [name, { kind: 'fetched', time: T0 - 20 * MINUTE }])) });
      await clock.advance(0);
      expect(startsOf()).toEqual({ 0: NAMES });
      await clock.advance(5 * MINUTE);
      // A clone put on the Reference after the cycle: the rule is the same, it was never fetched.
      world.repos = [...NAMES, 'new-repo'];
      world.readings.set('new-repo', { kind: 'never' });
      await refresh.reread();
      await clock.advance(0);
      expect(Object.keys(startsOf())).toEqual(['0', '5']);
    });
  });

  describe('the fetch item at the start and at the end of a round', () => {
    it('shows Syncing 1 of 6 for a round that starts before the first reading of the last fetch', () => {
      const { syncAll, itemNow } = open();
      void syncAll();
      expect(itemNow()).toBe('$(sync~spin) Syncing 1 of 6');
    });

    it('goes from Syncing 6 of 6 straight to the text of the reading made after the end of the round, with that reading held', async () => {
      const { clock, world, syncAll, itemNow } = open({ fetchMs: 10 * SECOND });
      await clock.advance(10 * MINUTE);
      expect(itemNow()).toBe('fetched 10 min ago');
      const held = gate();
      world.holdAtEnd = held.promise;
      void syncAll();
      await clock.advance(0);
      await clock.advance(55 * SECOND);
      expect(itemNow()).toBe('$(sync~spin) Syncing 6 of 6');
      await clock.advance(5 * SECOND);
      // The round is over, and its reading waits for the disk.
      expect(itemNow()).toBe('$(sync~spin) Syncing 6 of 6');
      held.open();
      await clock.advance(0);
      expect(itemNow()).toBe('fetched just now');
    });

    it('goes from Syncing 6 of 6 straight to fetched just now at the end of a cycle of the clock, with the reading held', async () => {
      const { clock, world, itemNow } = open({ fetchMs: 10 * SECOND });
      const held = gate();
      world.holdAtEnd = held.promise;
      await clock.advance(15 * MINUTE);
      await clock.advance(55 * SECOND);
      expect(itemNow()).toBe('$(sync~spin) Syncing 6 of 6');
      await clock.advance(5 * SECOND);
      expect(itemNow()).toBe('$(sync~spin) Syncing 6 of 6');
      held.open();
      await clock.advance(0);
      expect(itemNow()).toBe('fetched just now');
    });

    it('does not count a reading that a newer one overtook: the newer one ends the Syncing, and the older tells nothing', async () => {
      const { clock, world, refresh, states, syncAll, itemNow } = open({ fetchMs: 10 * SECOND });
      await clock.advance(10 * MINUTE);
      const held = gate();
      world.holdAtEnd = held.promise;
      void syncAll();
      await clock.advance(0);
      await clock.advance(60 * SECOND);
      expect(itemNow()).toBe('$(sync~spin) Syncing 6 of 6');
      // The list of repos changes after the round: a newer reading, which the older one's end does not wait for.
      await refresh.reread();
      expect(itemNow()).toBe('fetched just now');
      const told = states.length;
      held.open();
      await clock.advance(0);
      expect(states).toHaveLength(told);
    });

    it('leaves Syncing with the text of before the round when the reading of the end fails, and the reading of the next minute shows the new time', async () => {
      const { clock, world, syncAll, itemNow } = open({ fetchMs: 10 * SECOND });
      await clock.advance(10 * MINUTE);
      world.failAtEnd = true;
      void syncAll();
      await clock.advance(0);
      await clock.advance(55 * SECOND);
      expect(itemNow()).toBe('$(sync~spin) Syncing 6 of 6');
      await clock.advance(5 * SECOND);
      expect(itemNow()).toBe('fetched 11 min ago');
      world.failReads = false;
      await clock.advance(MINUTE);
      expect(itemNow()).toBe('fetched 1 min ago');
    });

    it('shows the round again for one that begins while the reading of the end of the one before is held, and the old reading does not end it', async () => {
      const { clock, world, syncAll, itemNow } = open({ fetchMs: 10 * SECOND });
      await clock.advance(10 * MINUTE);
      const held = gate();
      world.holdAtEnd = held.promise;
      void syncAll();
      await clock.advance(0);
      await clock.advance(60 * SECOND);
      expect(itemNow()).toBe('$(sync~spin) Syncing 6 of 6');
      void syncAll();
      expect(itemNow()).toBe('$(sync~spin) Syncing 1 of 6');
      held.open();
      await clock.advance(0);
      expect(itemNow()).toBe('$(sync~spin) Syncing 1 of 6');
      await clock.advance(MINUTE);
      expect(itemNow()).toBe('fetched just now');
    });
  });

  describe('when the list of repos changes', () => {
    it('reads nothing and counts nothing for a notice in the middle of a round, and reads once at the end of the round', async () => {
      const { clock, refresh, states, reads, itemNow } = open({ fetchMs: 10 * SECOND });
      await clock.advance(15 * MINUTE);
      await clock.advance(5 * SECOND);
      expect(itemNow()).toBe('$(sync~spin) Syncing 1 of 6');
      const [readsBefore, told] = [reads(), states.length];
      await refresh.reread();
      expect([reads(), states.length]).toEqual([readsBefore, told]);
      await clock.advance(55 * SECOND);
      expect(itemNow()).toBe('fetched just now');
      expect(reads()).toBeGreaterThan(readsBefore);
    });

    it('reads again for a notice out of a round', async () => {
      const { clock, refresh, reads } = open();
      await clock.advance(5 * MINUTE);
      const before = reads();
      await refresh.reread();
      expect(reads()).toBeGreaterThan(before);
    });
  });

  describe('when it is turned off', () => {
    it('leaves no timer of the clock, and starts no cycle', async () => {
      const { clock, refresh, fetches } = open();
      await clock.advance(MINUTE);
      refresh.dispose();
      expect(clock.pending()).toBe(0);
      await clock.advance(HOUR);
      expect(fetches).toEqual([]);
    });
  });
});
