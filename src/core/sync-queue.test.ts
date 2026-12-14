import { describe, expect, it } from 'vitest';
import type { AdvanceResult, FetchResult, ReferenceReading, UnshallowResult } from './ports.ts';
import { createSyncQueue, syncingText, type SyncOutcome, type SyncProgress, type SyncQueue, type UnshallowOutcome } from './sync-queue.ts';
import type { SyncRepo } from './sync-repos.ts';

const SIX = ['admin-tools', 'billing-api', 'docs-site', 'legacy-reports', 'shared-types', 'web-app'];
const FETCHED: FetchResult = { kind: 'fetched' };
const UNSHALLOWED: UnshallowResult = { kind: 'unshallowed' };
const UP_TO_DATE: ReferenceReading = { kind: 'repo', branch: { kind: 'branch', name: 'main' }, defaultBranch: 'main', localChanges: false, localCommits: 0, shallow: false };

/** An error of two lines, as git writes it: the address of the first has a user and a token, and the second is advice. */
const TWO_LINE_ERROR = "fatal: unable to access 'https://user:token@example.test/web-app.git/'\nhint: check the address";
const TWO_LINE_LOG = "fatal: unable to access 'https://example.test/web-app.git/'";

const repo = (name: string, advance = true): SyncRepo => ({ name, folder: `/ws/${name}`, advance });
const nameOf = (folder: string): string => folder.replace('/ws/', '');

/** Lets the queue run as far as it can with what is held. */
const settle = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));

/** A promise that the test settles when it wants, to hold a step in the middle. */
function gate(): { promise: Promise<void>; open: () => void } {
  let open = (): void => undefined;
  const promise = new Promise<void>((resolve) => {
    open = resolve;
  });
  return { promise, open };
}

interface Harness {
  queue: SyncQueue;
  /** What happened, in order: `fetch:name`, `fetched:name`, `read:name`, `advance:name`, `repo done:name` and `reread:name`. */
  events: string[];
  progress: (SyncProgress | undefined)[];
  /** How many times the progress had been told when each click entered the round, in order. */
  clicks: number[];
  /** How many events had happened when each click entered the round, in order. */
  clickEvents: number[];
  log: string[];
  outcomes: Map<string, SyncOutcome>;
  /** Whether a click asked for the repo in its round, as its step was told over, by name. */
  byClick: Map<string, boolean>;
  /** The repos, by name, that a click asked for after their step was over in the round, in order. */
  clickedDone: string[];
  /** How many calls of git that reach the remote, fetches and Unshallows, were open at the most. */
  maxOpen: () => number;
  /** Asks the queue for the Unshallow of the repo, by name, with a function of end that writes `unshallow done:name` and, after `holdUnshallowDone`, `unshallow reread:name`. */
  unshallow: (name: string) => Promise<void>;
  /** What each Unshallow handed to its function of end, by name. */
  unshallowOutcomes: Map<string, UnshallowOutcome>;
}

interface Behavior {
  /** Held until the test opens the gate of the repo, by name. */
  holdFetch?: Record<string, Promise<void>>;
  /** Held in the reading again of the repo, by name. */
  holdReread?: Record<string, Promise<void>>;
  /** What the fetch says, given the repo and how many times it was fetched in this test, from 1. */
  fetchResult?: (name: string, attempt: number) => FetchResult;
  reading?: (name: string) => ReferenceReading;
  advanceResult?: (name: string) => AdvanceResult;
  failReread?: string;
  /** What the reading again that fails throws; an error that says it could not read the repo when it is not given. */
  failRereadWith?: Error;
  /** Held in the wait before the second try of a fetch that found the lock. */
  holdWait?: Promise<void>;
  /** Held until the test opens the gate of the Unshallow of the repo, by name. */
  holdUnshallow?: Record<string, Promise<void>>;
  /** What the Unshallow says, given the repo and how many times it was asked of git in this test, from 1. */
  unshallowResult?: (name: string, attempt: number) => UnshallowResult;
  /** What the Unshallow of git throws, as a port that broke its word. */
  throwUnshallow?: Error;
  /** Held in the function of end of the Unshallow of the repo, by name. */
  holdUnshallowDone?: Record<string, Promise<void>>;
  /** What the function of end of every Unshallow throws. */
  failUnshallowDone?: Error;
  /** What the telling of the progress throws, given what it tells, after it is written down; nothing when it gives nothing. */
  failProgress?: (progress: SyncProgress | undefined) => Error | undefined;
  /** What the telling of the click throws, after it is written down. */
  failClicked?: Error;
}

function harness(behavior: Behavior = {}): Harness {
  const events: string[] = [];
  const progress: (SyncProgress | undefined)[] = [];
  const clicks: number[] = [];
  const clickEvents: number[] = [];
  const log: string[] = [];
  const outcomes = new Map<string, SyncOutcome>();
  const byClick = new Map<string, boolean>();
  const clickedDone: string[] = [];
  let open = 0;
  let most = 0;
  const attempts = new Map<string, number>();
  const unshallowAttempts = new Map<string, number>();
  const unshallowOutcomes = new Map<string, UnshallowOutcome>();
  const queue = createSyncQueue({
    git: {
      async unshallow(folder) {
        const name = nameOf(folder);
        events.push(`unshallow:${name}`);
        open++;
        most = Math.max(most, open);
        await behavior.holdUnshallow?.[name];
        open--;
        events.push(`unshallowed:${name}`);
        if (behavior.throwUnshallow) throw behavior.throwUnshallow;
        const attempt = (unshallowAttempts.get(name) ?? 0) + 1;
        unshallowAttempts.set(name, attempt);
        return behavior.unshallowResult?.(name, attempt) ?? UNSHALLOWED;
      },
      async fetch(folder) {
        const name = nameOf(folder);
        events.push(`fetch:${name}`);
        open++;
        most = Math.max(most, open);
        await behavior.holdFetch?.[name];
        open--;
        events.push(`fetched:${name}`);
        const attempt = (attempts.get(name) ?? 0) + 1;
        attempts.set(name, attempt);
        return behavior.fetchResult?.(name, attempt) ?? FETCHED;
      },
      readReference(folder) {
        events.push(`read:${nameOf(folder)}`);
        return Promise.resolve(behavior.reading?.(nameOf(folder)) ?? UP_TO_DATE);
      },
      advanceReference(folder, defaultBranch) {
        events.push(`advance:${nameOf(folder)}:${defaultBranch}`);
        return Promise.resolve(behavior.advanceResult?.(nameOf(folder)) ?? { kind: 'advanced' });
      },
    },
    async repoDone(done, outcome, askedByClick) {
      events.push(`repo done:${done.name}`);
      outcomes.set(done.name, outcome);
      byClick.set(done.name, askedByClick);
      if (behavior.failReread !== undefined && behavior.failReread === done.name) throw behavior.failRereadWith ?? new Error(`could not read ${done.name}`);
      await behavior.holdReread?.[done.name];
      events.push(`reread:${done.name}`);
    },
    progress(value) {
      progress.push(value);
      const error = behavior.failProgress?.(value);
      if (error) throw error;
    },
    clicked() {
      clicks.push(progress.length);
      clickEvents.push(events.length);
      if (behavior.failClicked) throw behavior.failClicked;
    },
    clickedDone: (done) => (clickedDone.push(done.name), Promise.resolve()),
    log: (line) => log.push(line),
    wait(milliseconds) {
      events.push(`wait:${milliseconds}`);
      return behavior.holdWait ?? Promise.resolve();
    },
  });
  const unshallow = (name: string): Promise<void> =>
    queue.requestUnshallow(repo(name), async (outcome) => {
      events.push(`unshallow done:${name}`);
      unshallowOutcomes.set(name, outcome);
      if (behavior.failUnshallowDone) throw behavior.failUnshallowDone;
      await behavior.holdUnshallowDone?.[name];
      events.push(`unshallow reread:${name}`);
    });
  return { queue, events, progress, clicks, clickEvents, log, outcomes, byClick, clickedDone, maxOpen: () => most, unshallow, unshallowOutcomes };
}

const fetched = (events: string[]): string[] => events.filter((event) => event.startsWith('fetch:')).map((event) => event.slice('fetch:'.length));

describe('the Sync queue', () => {
  it('fetches each of six repos exactly once, and never has two fetches open at the same time', async () => {
    const { queue, events, maxOpen } = harness();
    await queue.request(SIX.map((name) => repo(name)));
    expect(fetched(events)).toEqual(SIX);
    expect(maxOpen()).toBe(1);
  });

  it('puts the repos of a request in alphabetical order, ignoring case', async () => {
    const { queue, events } = harness();
    await queue.request([repo('web-app'), repo('Billing-api'), repo('admin-tools'), repo('billing-ui')]);
    expect(fetched(events)).toEqual(['admin-tools', 'Billing-api', 'billing-ui', 'web-app']);
  });

  it('puts a request at the end of the queue, with its repos in alphabetical order, after those of the request before', async () => {
    const hold = gate();
    const { queue, events } = harness({ holdFetch: { 'web-app': hold.promise } });
    const first = queue.request([repo('web-app'), repo('shared-types')]);
    await settle();
    const second = queue.request([repo('billing-api'), repo('admin-tools')]);
    hold.open();
    await Promise.all([first, second]);
    expect(fetched(events)).toEqual(['shared-types', 'web-app', 'admin-tools', 'billing-api']);
  });

  it('fetches six repos, not twelve, for two requests of the same six in a row without waiting for the first', async () => {
    const { queue, events } = harness();
    const first = queue.request(SIX.map((name) => repo(name)));
    const second = queue.request(SIX.map((name) => repo(name)));
    await Promise.all([first, second]);
    expect(fetched(events)).toEqual(SIX);
  });

  it('does not put a repo in again while it is being fetched, and takes it again in the next round', async () => {
    const hold = gate();
    const { queue, events } = harness({ holdFetch: { 'web-app': hold.promise } });
    const running = queue.request([repo('web-app')]);
    await settle();
    const again = queue.request([repo('web-app')]);
    hold.open();
    await Promise.all([running, again]);
    expect(fetched(events)).toEqual(['web-app']);
    await queue.request([repo('web-app')]);
    expect(fetched(events)).toEqual(['web-app', 'web-app']);
  });

  it('does not take again, in the same round, a repo whose step is over, and does not count it twice in the total', async () => {
    const hold = gate();
    const { queue, events, progress } = harness({ holdFetch: { 'web-app': hold.promise } });
    const first = queue.request(SIX.map((name) => repo(name)));
    await settle();
    // Five repos are over and web-app is being fetched: a request of all six adds nothing to the round.
    const second = queue.request(SIX.map((name) => repo(name)));
    hold.open();
    await Promise.all([first, second]);
    expect(fetched(events)).toEqual(SIX);
    expect(progress.filter((value) => value !== undefined).every((value) => value?.total === 6)).toBe(true);
  });

  it('goes on with the other repos when the fetch of one fails, and tells the step of the failed one', async () => {
    const failure: FetchResult = { kind: 'failed', detail: 'fatal: no such remote', output: 'fatal: no such remote\nmore' };
    const { queue, events, outcomes } = harness({ fetchResult: (name) => (name === 'legacy-reports' ? failure : FETCHED) });
    await queue.request(SIX.map((name) => repo(name)));
    expect(fetched(events)).toEqual(SIX);
    expect(outcomes.get('legacy-reports')).toEqual({ fetch: failure, advance: undefined });
    expect(outcomes.get('web-app')?.fetch).toEqual(FETCHED);
    expect(events).not.toContain('read:legacy-reports');
  });

  it('writes the folder and the first line of the error in the log for each fetch that fails, and for no other', async () => {
    const failure: FetchResult = { kind: 'failed', detail: 'fatal: no such remote', output: 'fatal: no such remote\nmore' };
    const { queue, log } = harness({ fetchResult: (name) => (name === 'legacy-reports' ? failure : FETCHED) });
    await queue.request(SIX.map((name) => repo(name)));
    expect(log).toEqual(['/ws/legacy-reports: fatal: no such remote']);
  });

  it('takes the user and the password of an address out of the error, in the log and in the outcome, the first line and all of it', async () => {
    const secret = "fatal: unable to access 'https://x:segredo@host/r.git/': Could not resolve host: host";
    const { queue, log, outcomes } = harness({ fetchResult: () => ({ kind: 'failed', detail: secret, output: `${secret}\nhint: try https://x:segredo@host/r.git` }) });
    await queue.request([repo('legacy-reports')]);
    expect(log).toEqual(["/ws/legacy-reports: fatal: unable to access 'https://host/r.git/': Could not resolve host: host"]);
    expect(outcomes.get('legacy-reports')?.fetch).toEqual({
      kind: 'failed',
      detail: "fatal: unable to access 'https://host/r.git/': Could not resolve host: host",
      output: "fatal: unable to access 'https://host/r.git/': Could not resolve host: host\nhint: try https://host/r.git",
    });
    expect(JSON.stringify([log, [...outcomes.values()]])).not.toContain('segredo');
  });

  it('takes the secret out of the error of an advance that failed, in the log and in the outcome', async () => {
    const refusal: AdvanceResult = { kind: 'failed', output: 'fatal: refused by https://x:segredo@host/r.git' };
    const { queue, log, outcomes } = harness({ advanceResult: () => refusal });
    await queue.request([repo('billing-api')]);
    expect(log).toEqual(['/ws/billing-api: fatal: refused by https://host/r.git']);
    expect(outcomes.get('billing-api')?.advance).toEqual({ kind: 'failed', output: 'fatal: refused by https://host/r.git' });
  });

  describe('a fetch that finds the lock of another fetch in the same repo', () => {
    const locked: FetchResult = { kind: 'locked', detail: "error: cannot lock ref 'refs/remotes/origin/main': Unable to create 'x/main.lock': File exists.", output: 'more' };

    it('is tried again once, after 5 seconds, and is a fetch that worked when the second try works, with nothing in the log', async () => {
      const { queue, events, log, outcomes } = harness({ fetchResult: (_name, attempt) => (attempt === 1 ? locked : FETCHED) });
      await queue.request([repo('billing-api')]);
      expect(events).toEqual(['fetch:billing-api', 'fetched:billing-api', 'wait:5000', 'fetch:billing-api', 'fetched:billing-api', 'read:billing-api', 'advance:billing-api:main', 'repo done:billing-api', 'reread:billing-api']);
      expect(outcomes.get('billing-api')).toEqual({ fetch: FETCHED, advance: { kind: 'advanced' } });
      expect(log).toEqual([]);
    });

    it('does not become no access when the second try finds the lock again: it writes the line in the log, tries no third time, and leaves the Reference alone', async () => {
      const { queue, events, log, outcomes } = harness({ fetchResult: () => locked });
      await queue.request([repo('billing-api')]);
      expect(fetched(events)).toEqual(['billing-api', 'billing-api']);
      expect(events.filter((event) => event.startsWith('wait:'))).toEqual(['wait:5000']);
      expect(events.some((event) => event.startsWith('read:') || event.startsWith('advance:'))).toBe(false);
      expect(log).toEqual([`/ws/billing-api: ${locked.detail}`]);
      expect(outcomes.get('billing-api')).toEqual({ fetch: locked, advance: undefined });
    });

    it('keeps the queue to one fetch at a time while it waits, and goes on with the next repo after the second try', async () => {
      const hold = gate();
      const { queue, events } = harness({ fetchResult: (name, attempt) => (name === 'billing-api' && attempt === 1 ? locked : FETCHED), holdWait: hold.promise });
      const done = queue.request([repo('billing-api'), repo('web-app')]);
      await settle();
      expect(fetched(events)).toEqual(['billing-api']);
      hold.open();
      await done;
      expect(fetched(events)).toEqual(['billing-api', 'billing-api', 'web-app']);
    });

    it('is a failure, with its line in the log, when the second try fails in another way', async () => {
      const failure: FetchResult = { kind: 'failed', detail: 'fatal: no such remote', output: 'fatal: no such remote' };
      const { queue, log, outcomes } = harness({ fetchResult: (_name, attempt) => (attempt === 1 ? locked : failure) });
      await queue.request([repo('legacy-reports')]);
      expect(outcomes.get('legacy-reports')?.fetch).toEqual(failure);
      expect(log).toEqual(['/ws/legacy-reports: fatal: no such remote']);
    });

    it('is not tried again when the fetch failed in another way', async () => {
      const { queue, events } = harness({ fetchResult: () => ({ kind: 'failed', detail: 'fatal: x', output: 'fatal: x' }) });
      await queue.request([repo('legacy-reports')]);
      expect(fetched(events)).toEqual(['legacy-reports']);
      expect(events.some((event) => event.startsWith('wait:'))).toBe(false);
    });
  });

  it('ends the step of a repo after the Reference and the worktrees are read again, and before the next fetch', async () => {
    const reread = gate();
    const { queue, events } = harness({ holdReread: { 'admin-tools': reread.promise } });
    const done = queue.request([repo('admin-tools'), repo('billing-api')]);
    await settle();
    expect(events).not.toContain('fetch:billing-api');
    reread.open();
    await done;
    expect(events.indexOf('reread:admin-tools')).toBeLessThan(events.indexOf('fetch:billing-api'));
  });

  it('goes on with the next repo when the reading again of one throws, and says so in the log', async () => {
    const { queue, events, log } = harness({ failReread: 'admin-tools' });
    await queue.request([repo('admin-tools'), repo('billing-api')]);
    expect(fetched(events)).toEqual(['admin-tools', 'billing-api']);
    expect(log).toEqual(['/ws/admin-tools: could not read admin-tools']);
  });

  it('writes only the first line of the error that escapes, with no user and no password in the address, and nothing of the second line', async () => {
    const { queue, log } = harness({ failReread: 'admin-tools', failRereadWith: new Error(TWO_LINE_ERROR) });
    await queue.request([repo('admin-tools')]);
    expect(log).toEqual([`/ws/admin-tools: ${TWO_LINE_LOG}`]);
  });

  it('counts the position of the repo of the step, from 1 to 6 of 6, and ends the round with no progress', async () => {
    const { queue, progress } = harness();
    await queue.request(SIX.map((name) => repo(name)));
    expect(progress).toEqual([
      { position: 1, total: 6 },
      { position: 2, total: 6 },
      { position: 3, total: 6 },
      { position: 4, total: 6 },
      { position: 5, total: 6 },
      { position: 6, total: 6 },
      undefined,
    ]);
  });

  it('grows the total of the round with a request in the middle, from 1 of 2 to 1 of 6 and on to 6 of 6', async () => {
    const hold = gate();
    const { queue, progress } = harness({ holdFetch: { 'shared-types': hold.promise } });
    const first = queue.request([repo('shared-types'), repo('web-app')]);
    await settle();
    const second = queue.request(SIX.map((name) => repo(name)));
    hold.open();
    await Promise.all([first, second]);
    expect(progress.slice(0, 2)).toEqual([
      { position: 1, total: 2 },
      { position: 1, total: 6 },
    ]);
    expect(progress.at(-2)).toEqual({ position: 6, total: 6 });
    expect(progress.at(-1)).toBeUndefined();
  });

  it('starts the next round at 1 again', async () => {
    const { queue, progress } = harness();
    await queue.request([repo('admin-tools'), repo('billing-api')]);
    await queue.request([repo('web-app')]);
    expect(progress).toEqual([{ position: 1, total: 2 }, { position: 2, total: 2 }, undefined, { position: 1, total: 1 }, undefined]);
  });

  it('resolves a request that brings nothing new when the queue is empty, at once', async () => {
    const { queue, progress } = harness();
    await queue.request([]);
    expect(progress).toEqual([]);
  });

  describe('the origin of a request', () => {
    it('says no click for a round that only the clock asked for, and tells no click', async () => {
      const hold = gate();
      const { queue, clicks } = harness({ holdFetch: { 'web-app': hold.promise } });
      const round = queue.request(SIX.map((name) => repo(name)), 'clock');
      await settle();
      expect(queue.clicked).toBe(false);
      hold.open();
      await round;
      expect(clicks).toEqual([]);
    });

    it('tells the click once, before the first fetch and the first progress, for a round that a click started, which has it until the end', async () => {
      const hold = gate();
      const { queue, clicks, clickEvents } = harness({ holdFetch: { 'admin-tools': hold.promise } });
      const round = queue.request(SIX.map((name) => repo(name)), 'click');
      await settle();
      expect([queue.clicked, clicks, clickEvents]).toEqual([true, [0], [0]]);
      hold.open();
      await round;
      expect([queue.clicked, clicks]).toEqual([false, [0]]);
    });

    it('takes a request with no origin as a click', async () => {
      const { queue, clicks } = harness();
      await queue.request([repo('web-app')]);
      expect(clicks).toEqual([0]);
    });

    it('tells the first click that enters a round of the clock, with the position of that moment, and only that one', async () => {
      const hold = gate();
      const { queue, progress, clicks } = harness({ holdFetch: { 'docs-site': hold.promise } });
      const round = queue.request(SIX.map((name) => repo(name)), 'clock');
      await settle();
      expect(progress.at(-1)).toEqual({ position: 3, total: 6 });
      void queue.request([repo('web-app')], 'click');
      void queue.request([repo('shared-types')], 'click');
      expect([queue.clicked, clicks]).toEqual([true, [progress.length]]);
      hold.open();
      await round;
      expect(clicks).toHaveLength(1);
    });

    it('tells the click of a request whose repos are all in the round already, as the click on the item does for a cycle', async () => {
      const hold = gate();
      const { queue, clicks } = harness({ holdFetch: { 'docs-site': hold.promise } });
      const round = queue.request(SIX.map((name) => repo(name)), 'clock');
      await settle();
      const click = queue.request(SIX.map((name) => repo(name)), 'click');
      expect([queue.clicked, clicks.length]).toEqual([true, 1]);
      hold.open();
      await Promise.all([round, click]);
    });

    it('does not take a request for no repo as a click, in a round or out of it', async () => {
      const hold = gate();
      const { queue, clicks } = harness({ holdFetch: { 'web-app': hold.promise } });
      await queue.request([], 'click');
      const round = queue.request([repo('web-app')], 'clock');
      await settle();
      void queue.request([], 'click');
      expect([queue.clicked, clicks]).toEqual([false, []]);
      hold.open();
      await round;
    });

    it('does not take a request of the clock in a round of a click as a new click, and does not tell it again', async () => {
      const hold = gate();
      const { queue, clicks } = harness({ holdFetch: { 'admin-tools': hold.promise } });
      const round = queue.request([repo('admin-tools')], 'click');
      await settle();
      void queue.request([repo('web-app')], 'clock');
      expect(clicks).toEqual([0]);
      hold.open();
      await round;
    });

    it('starts the next round with no click, so that a round of the clock after a round of a click has none', async () => {
      const { queue, clicks } = harness();
      await queue.request([repo('web-app')], 'click');
      const next = queue.request([repo('billing-api')], 'clock');
      expect(queue.clicked).toBe(false);
      await next;
      expect(clicks).toEqual([0]);
    });
  });

  describe('who asked for each repo', () => {
    it('says a click asked for every repo of a round that only a click started', async () => {
      const { queue, byClick, clickedDone } = harness();
      await queue.request([repo('web-app'), repo('billing-api')], 'click');
      expect([...byClick]).toEqual([
        ['billing-api', true],
        ['web-app', true],
      ]);
      expect(clickedDone).toEqual([]);
    });

    it('says no click asked for any repo of a round that only the clock started', async () => {
      const { queue, byClick, clickedDone } = harness();
      await queue.request([repo('web-app'), repo('billing-api')], 'clock');
      expect([...byClick]).toEqual([
        ['billing-api', false],
        ['web-app', false],
      ]);
      expect(clickedDone).toEqual([]);
    });

    it('says a click asked for the repos it asked for in a round of the clock, whether they waited or were being fetched, and for no other', async () => {
      const hold = gate();
      const { queue, byClick } = harness({ holdFetch: { 'docs-site': hold.promise } });
      const round = queue.request(SIX.map((name) => repo(name)), 'clock');
      await settle();
      // docs-site is being fetched and web-app waits.
      void queue.request([repo('docs-site'), repo('web-app')], 'click');
      hold.open();
      await round;
      expect([...byClick]).toEqual([
        ['admin-tools', false],
        ['billing-api', false],
        ['docs-site', true],
        ['legacy-reports', false],
        ['shared-types', false],
        ['web-app', true],
      ]);
    });

    it('says a click asked for a repo it added to a round of the clock', async () => {
      const hold = gate();
      const { queue, byClick } = harness({ holdFetch: { 'admin-tools': hold.promise } });
      const round = queue.request([repo('admin-tools')], 'clock');
      await settle();
      void queue.request([repo('web-app')], 'click');
      hold.open();
      await round;
      expect([...byClick]).toEqual([
        ['admin-tools', false],
        ['web-app', true],
      ]);
    });

    it('tells at once a click that asks for a repo whose step is over in the round, which is not fetched again, and tells the others with their step', async () => {
      const hold = gate();
      const { queue, events, clickedDone, byClick } = harness({ holdFetch: { 'docs-site': hold.promise } });
      const round = queue.request(SIX.map((name) => repo(name)), 'clock');
      await settle();
      // admin-tools and billing-api are over, docs-site is being fetched.
      void queue.request([repo('billing-api'), repo('docs-site'), repo('admin-tools')], 'click');
      expect(clickedDone).toEqual(['admin-tools', 'billing-api']);
      hold.open();
      await round;
      expect(fetched(events)).toEqual(SIX);
      expect(clickedDone).toEqual(['admin-tools', 'billing-api']);
      expect(byClick.get('docs-site')).toBe(true);
      expect(byClick.get('billing-api')).toBe(false);
    });

    it('tells at once a click that asks for a repo of a round of the clock while it is being read again, after its fetch', async () => {
      const hold = gate();
      const { queue, events, clickedDone, byClick } = harness({ holdReread: { 'billing-api': hold.promise } });
      const round = queue.request([repo('billing-api'), repo('web-app')], 'clock');
      await settle();
      expect(events.at(-1)).toBe('repo done:billing-api');
      void queue.request([repo('billing-api')], 'click');
      expect(clickedDone).toEqual(['billing-api']);
      hold.open();
      await round;
      expect(fetched(events)).toEqual(['billing-api', 'web-app']);
      expect(byClick.get('billing-api')).toBe(false);
      expect(clickedDone).toEqual(['billing-api']);
    });

    it('logs the failure of telling a click for a repo whose fetch is over, with the folder of the fetch, and goes on', async () => {
      const hold = gate();
      const log: string[] = [];
      const queue = createSyncQueue({
        git: {
          fetch: async (folder) => (folder === '/ws/web-app' ? hold.promise.then(() => FETCHED) : FETCHED),
          readReference: () => Promise.resolve(UP_TO_DATE),
          advanceReference: () => Promise.resolve({ kind: 'advanced' }),
          unshallow: () => Promise.resolve(UNSHALLOWED),
        },
        repoDone: () => Promise.resolve(),
        clickedDone: (done) => Promise.reject(new Error(done.name === 'admin-tools' ? TWO_LINE_ERROR : 'unexpected')),
        log: (line) => log.push(line),
        wait: () => Promise.resolve(),
      });
      const round = queue.request([repo('admin-tools'), repo('web-app')], 'clock');
      await settle();
      void queue.request([repo('admin-tools')], 'click');
      await settle();
      expect(log).toEqual([`/ws/admin-tools: ${TWO_LINE_LOG}`]);
      hold.open();
      await round;
      expect(log).toEqual([`/ws/admin-tools: ${TWO_LINE_LOG}`]);
    });

    it('tells a click for a repo that a click already asked for and whose step is over', async () => {
      const hold = gate();
      const { queue, clickedDone } = harness({ holdFetch: { 'web-app': hold.promise } });
      const round = queue.request([repo('admin-tools'), repo('web-app')], 'click');
      await settle();
      void queue.request([repo('admin-tools')], 'click');
      expect(clickedDone).toEqual(['admin-tools']);
      hold.open();
      await round;
    });

    it('does not tell a request of the clock for a repo whose step is over', async () => {
      const hold = gate();
      const { queue, clickedDone } = harness({ holdFetch: { 'web-app': hold.promise } });
      const round = queue.request([repo('admin-tools'), repo('web-app')], 'clock');
      await settle();
      void queue.request([repo('admin-tools')], 'clock');
      hold.open();
      await round;
      expect(clickedDone).toEqual([]);
    });

    it('starts the next round with no repo asked for by a click', async () => {
      const { queue, byClick, clickedDone } = harness();
      await queue.request([repo('web-app')], 'click');
      await queue.request([repo('web-app')], 'clock');
      expect(byClick.get('web-app')).toBe(false);
      expect(clickedDone).toEqual([]);
    });
  });

  describe('advancing the Reference', () => {
    it('reads the Reference again after the fetch and takes it forward to the default branch when it is up to date', async () => {
      const { queue, events, outcomes } = harness();
      await queue.request([repo('billing-api')]);
      expect(events).toEqual(['fetch:billing-api', 'fetched:billing-api', 'read:billing-api', 'advance:billing-api:main', 'repo done:billing-api', 'reread:billing-api']);
      expect(outcomes.get('billing-api')).toEqual({ fetch: FETCHED, advance: { kind: 'advanced' } });
    });

    it('advances a shallow Reference as well, because a shallow clone is no alert', async () => {
      const { queue, events } = harness({ reading: () => ({ ...UP_TO_DATE, shallow: true }) });
      await queue.request([repo('docs-site')]);
      expect(events).toContain('advance:docs-site:main');
    });

    it.each([
      ['has a file changed', { localChanges: true }],
      ['has a commit of its own', { localCommits: 1 }],
      ['is on a branch other than the default', { branch: { kind: 'branch', name: 'ACME-104-audit-log' } }],
      ['is on no branch', { branch: { kind: 'detachedHead' } }],
      ['does not know its default branch', { defaultBranch: undefined }],
    ] as const)('does not touch a Reference that %s', async (_name, change) => {
      const { queue, events, outcomes } = harness({ reading: () => ({ ...UP_TO_DATE, ...change }) });
      await queue.request([repo('admin-tools')]);
      expect(events.some((event) => event.startsWith('advance:'))).toBe(false);
      expect(outcomes.get('admin-tools')).toEqual({ fetch: FETCHED, advance: undefined });
    });

    it('does not touch a Reference that git could not read', async () => {
      const { queue, events } = harness({ reading: () => ({ kind: 'failed', detail: 'fatal: index file smaller than expected' }) });
      await queue.request([repo('admin-tools')]);
      expect(events.some((event) => event.startsWith('advance:'))).toBe(false);
    });

    it('neither reads nor advances a repo that was fetched through a worktree, which has no Reference', async () => {
      const { queue, events } = harness();
      await queue.request([repo('extra-lib', false)]);
      expect(events).toEqual(['fetch:extra-lib', 'fetched:extra-lib', 'repo done:extra-lib', 'reread:extra-lib']);
    });

    it('writes the folder and the first line of the error in the log when the advance fails, and goes on', async () => {
      const refusal: AdvanceResult = { kind: 'failed', output: 'fatal: Not possible to fast-forward, aborting.' };
      const { queue, events, log, outcomes } = harness({ advanceResult: (name) => (name === 'billing-api' ? refusal : { kind: 'advanced' }) });
      await queue.request([repo('billing-api'), repo('web-app')]);
      expect(log).toEqual(['/ws/billing-api: fatal: Not possible to fast-forward, aborting.']);
      expect(outcomes.get('billing-api')?.advance).toEqual(refusal);
      expect(events).toContain('advance:web-app:main');
    });

    it('writes the folder and timed out after 2 minutes in the log when the advance of the first repo is stopped by the limit of time, ends its step, rereads the Reference and fetches the next repo', async () => {
      const timedOut: AdvanceResult = { kind: 'failed', output: 'timed out after 2 minutes' };
      const { queue, events, log, outcomes } = harness({ advanceResult: (name) => (name === 'billing-api' ? timedOut : { kind: 'advanced' }) });
      await queue.request([repo('billing-api'), repo('web-app')]);
      expect(log).toEqual(['/ws/billing-api: timed out after 2 minutes']);
      expect(outcomes.get('billing-api')?.advance).toEqual(timedOut);
      expect(events.slice(events.indexOf('advance:billing-api:main'), events.indexOf('fetch:web-app'))).toEqual(['advance:billing-api:main', 'repo done:billing-api', 'reread:billing-api']);
      expect(events).toContain('advance:web-app:main');
    });

    it('writes the first line that is not a hint in the log when git put its advice before the error of the advance', async () => {
      const output = "hint: Diverging branches can't be fast-forwarded, you need to either:\nhint:\nhint: \tgit merge --no-ff\nhint:\nfatal: Not possible to fast-forward, aborting.";
      const { queue, log, outcomes } = harness({ advanceResult: () => ({ kind: 'failed', output }) });
      await queue.request([repo('billing-api')]);
      expect(log).toEqual(['/ws/billing-api: fatal: Not possible to fast-forward, aborting.']);
      expect(outcomes.get('billing-api')?.advance).toEqual({ kind: 'failed', output });
    });

    it.each([
      ['nothing but hints', 'hint: one\nhint:\nhint: two'],
      ['nothing at all', ''],
    ])('writes git failed in the log when the whole error of the advance is %s', async (_name, output) => {
      const { queue, log } = harness({ advanceResult: () => ({ kind: 'failed', output }) });
      await queue.request([repo('billing-api')]);
      expect(log).toEqual(['/ws/billing-api: git failed']);
    });

    it('never advances a Reference when its fetch failed', async () => {
      const { queue, events } = harness({ fetchResult: () => ({ kind: 'failed', detail: 'fatal: x', output: 'fatal: x' }) });
      await queue.request([repo('billing-api')]);
      expect(events.some((event) => event.startsWith('read:') || event.startsWith('advance:'))).toBe(false);
    });
  });
});

describe('an Unshallow in the Sync queue', () => {
  const unshallowEvents = (events: string[]): string[] => events.filter((event) => event.startsWith('unshallow'));

  it('completes the clone in the folder of the repo and ends its step after its function of end, which gets the result', async () => {
    const { events, unshallow, unshallowOutcomes } = harness();
    await unshallow('docs-site');
    expect(events).toEqual(['unshallow:docs-site', 'unshallowed:docs-site', 'unshallow done:docs-site', 'unshallow reread:docs-site']);
    expect(unshallowOutcomes.get('docs-site')).toEqual(UNSHALLOWED);
  });

  it('starts only when the fetch of the Sync in the same repo is over, its reading again included, and never runs with it', async () => {
    const hold = gate();
    const { queue, events, unshallow, maxOpen } = harness({ holdFetch: { 'docs-site': hold.promise } });
    const round = queue.request([repo('docs-site')]);
    await settle();
    const unshallowed = unshallow('docs-site');
    await settle();
    expect(unshallowEvents(events)).toEqual([]);
    hold.open();
    await Promise.all([round, unshallowed]);
    expect(events.indexOf('reread:docs-site')).toBeLessThan(events.indexOf('unshallow:docs-site'));
    expect(maxOpen()).toBe(1);
  });

  it('enters after every repo that waited in the round when it was asked for, and a Sync asked for after it waits for its end, its function of end included', async () => {
    const fetchHold = gate();
    const doneHold = gate();
    const { queue, events, unshallow } = harness({ holdFetch: { 'admin-tools': fetchHold.promise }, holdUnshallowDone: { 'docs-site': doneHold.promise } });
    const round = queue.request([repo('admin-tools'), repo('billing-api'), repo('web-app')]);
    await settle();
    const unshallowed = unshallow('docs-site');
    const after = queue.request([repo('shared-types')]);
    fetchHold.open();
    await settle();
    expect(events).not.toContain('fetch:shared-types');
    doneHold.open();
    await Promise.all([round, unshallowed, after]);
    expect(events.filter((event) => event.startsWith('fetch:') || event.startsWith('unshallow:') || event === 'unshallow reread:docs-site')).toEqual([
      'fetch:admin-tools',
      'fetch:billing-api',
      'fetch:web-app',
      'unshallow:docs-site',
      'unshallow reread:docs-site',
      'fetch:shared-types',
    ]);
  });

  it('waits for a Sync that was asked for before it, also when the queue had no round, and a Sync asked for after it waits for it', async () => {
    const hold = gate();
    const { queue, events, unshallow } = harness({ holdUnshallow: { 'docs-site': hold.promise } });
    const unshallowed = unshallow('docs-site');
    const after = queue.request([repo('web-app')]);
    await settle();
    expect(fetched(events)).toEqual([]);
    hold.open();
    await Promise.all([unshallowed, after]);
    expect(events.indexOf('unshallow reread:docs-site')).toBeLessThan(events.indexOf('fetch:web-app'));
  });

  it('opens no round by itself: no progress, no click, and the queue is not busy', async () => {
    const hold = gate();
    const { queue, progress, clicks, unshallow } = harness({ holdUnshallow: { 'docs-site': hold.promise } });
    const unshallowed = unshallow('docs-site');
    await settle();
    expect([queue.busy, queue.clicked]).toEqual([false, false]);
    hold.open();
    await unshallowed;
    expect(progress).toEqual([]);
    expect(clicks).toEqual([]);
  });

  it('leaves the position and the total of a round as they would be without it, and is not a repo of the round', async () => {
    const hold = gate();
    const { queue, events, progress, unshallow } = harness({ holdFetch: { 'admin-tools': hold.promise } });
    const round = queue.request([repo('admin-tools'), repo('billing-api')]);
    await settle();
    const unshallowed = unshallow('docs-site');
    // docs-site is no repo of the round: a Sync of it after the Unshallow is fetched, and counts.
    const more = queue.request([repo('docs-site')]);
    hold.open();
    await Promise.all([round, unshallowed, more]);
    expect(progress).toEqual([{ position: 1, total: 2 }, { position: 1, total: 3 }, { position: 2, total: 3 }, { position: 3, total: 3 }, undefined]);
    expect(fetched(events)).toEqual(['admin-tools', 'billing-api', 'docs-site']);
  });

  it('ends the round with its last fetch, while an Unshallow still waits', async () => {
    const fetchHold = gate();
    const unshallowHold = gate();
    const { queue, events, progress, unshallow } = harness({ holdFetch: { 'admin-tools': fetchHold.promise }, holdUnshallow: { 'docs-site': unshallowHold.promise } });
    const round = queue.request([repo('admin-tools'), repo('billing-api')]);
    await settle();
    const unshallowed = unshallow('docs-site');
    fetchHold.open();
    await round;
    expect([queue.busy, progress.at(-1)]).toEqual([false, undefined]);
    expect(events).not.toContain('unshallowed:docs-site');
    unshallowHold.open();
    await unshallowed;
    expect(progress.filter((value) => value === undefined)).toHaveLength(1);
  });

  it('starts a new round, from 1, for a Sync asked for while an Unshallow runs alone, and tells its click at once', async () => {
    const hold = gate();
    const { queue, progress, clicks, unshallow } = harness({ holdUnshallow: { 'docs-site': hold.promise } });
    const unshallowed = unshallow('docs-site');
    await settle();
    const round = queue.request([repo('web-app'), repo('billing-api')]);
    expect([queue.busy, queue.clicked, clicks, progress]).toEqual([true, true, [0], [{ position: 1, total: 2 }]]);
    hold.open();
    await Promise.all([unshallowed, round]);
    expect(progress).toEqual([{ position: 1, total: 2 }, { position: 2, total: 2 }, undefined]);
  });

  describe('that finds the lock of another fetch', () => {
    const lock = "error: cannot lock ref 'refs/remotes/origin/main': Unable to create '/ws/docs-site/.git/refs/remotes/origin/main.lock': File exists.";
    const locked: UnshallowResult = { kind: 'locked', detail: lock, output: `${lock}\n\nAnother git process seems to be running in this repository.` };

    it('is tried again once, after 5 seconds, and worked when the second try works', async () => {
      const { events, unshallow, unshallowOutcomes } = harness({ unshallowResult: (_name, attempt) => (attempt === 1 ? locked : UNSHALLOWED) });
      await unshallow('docs-site');
      expect(events).toEqual(['unshallow:docs-site', 'unshallowed:docs-site', 'wait:5000', 'unshallow:docs-site', 'unshallowed:docs-site', 'unshallow done:docs-site', 'unshallow reread:docs-site']);
      expect(unshallowOutcomes.get('docs-site')).toEqual(UNSHALLOWED);
    });

    it('failed, with the first line of the lock, when the second try finds the lock again, and is tried no third time', async () => {
      const { events, unshallow, unshallowOutcomes } = harness({ unshallowResult: () => locked });
      await unshallow('docs-site');
      expect(events.filter((event) => event === 'unshallow:docs-site')).toHaveLength(2);
      expect(events.filter((event) => event.startsWith('wait:'))).toEqual(['wait:5000']);
      expect(unshallowOutcomes.get('docs-site')).toEqual({ kind: 'failed', detail: lock, output: locked.output });
    });

    it('keeps the queue to one git at a time while it waits', async () => {
      const hold = gate();
      const { queue, events, unshallow } = harness({ unshallowResult: (_name, attempt) => (attempt === 1 ? locked : UNSHALLOWED), holdWait: hold.promise });
      const unshallowed = unshallow('docs-site');
      const round = queue.request([repo('web-app')]);
      await settle();
      expect(fetched(events)).toEqual([]);
      hold.open();
      await Promise.all([unshallowed, round]);
      expect(fetched(events)).toEqual(['web-app']);
    });

    it('is not tried again when it failed in another way', async () => {
      const { events, unshallow } = harness({ unshallowResult: () => ({ kind: 'failed', detail: 'fatal: x', output: 'fatal: x' }) });
      await unshallow('docs-site');
      expect(events.filter((event) => event === 'unshallow:docs-site')).toHaveLength(1);
      expect(events.some((event) => event.startsWith('wait:'))).toBe(false);
    });
  });

  it('hands over the error with no user and no password in an address, the first line and all of it, and writes nothing in the log', async () => {
    const secret = "fatal: unable to access 'https://x:segredo@host/r.git/': Could not resolve host: host";
    const { log, unshallow, unshallowOutcomes } = harness({ unshallowResult: () => ({ kind: 'failed', detail: secret, output: `${secret}\nhint: try https://x:segredo@host/r.git` }) });
    await unshallow('docs-site');
    expect(unshallowOutcomes.get('docs-site')).toEqual({
      kind: 'failed',
      detail: "fatal: unable to access 'https://host/r.git/': Could not resolve host: host",
      output: "fatal: unable to access 'https://host/r.git/': Could not resolve host: host\nhint: try https://host/r.git",
    });
    expect(log).toEqual([]);
  });

  it('writes the folder and the first line of an error that escapes the port in the log, with no secret, and goes on with the queue', async () => {
    const { queue, events, log, unshallow } = harness({ throwUnshallow: new Error(TWO_LINE_ERROR) });
    const unshallowed = unshallow('docs-site');
    const round = queue.request([repo('web-app')]);
    await Promise.all([unshallowed, round]);
    expect(log).toEqual([`/ws/docs-site: ${TWO_LINE_LOG}`]);
    expect(events).not.toContain('unshallow done:docs-site');
    expect(fetched(events)).toEqual(['web-app']);
  });

  it('writes the folder and the first line of an error that escapes its function of end in the log, and goes on with the queue', async () => {
    const { queue, events, log, unshallow } = harness({ failUnshallowDone: new Error('could not read docs-site') });
    const unshallowed = unshallow('docs-site');
    const round = queue.request([repo('web-app')]);
    await Promise.all([unshallowed, round]);
    expect(log).toEqual(['/ws/docs-site: could not read docs-site']);
    expect(fetched(events)).toEqual(['web-app']);
  });
});

describe('whether the queue is busy', () => {
  it('is not busy before any request, is busy from the request to the end of the round, and is not busy after it', async () => {
    const hold = gate();
    const { queue } = harness({ holdFetch: { 'web-app': hold.promise } });
    expect(queue.busy).toBe(false);
    const running = queue.request([repo('web-app')]);
    expect(queue.busy).toBe(true);
    await settle();
    expect(queue.busy).toBe(true);
    hold.open();
    await running;
    expect(queue.busy).toBe(false);
  });

  it('is not busy when the round is told over, so that whoever hears it can ask for the next round', async () => {
    const busyWhenTold: boolean[] = [];
    const queue: SyncQueue = createSyncQueue({
      git: { fetch: () => Promise.resolve(FETCHED), readReference: () => Promise.resolve(UP_TO_DATE), advanceReference: () => Promise.resolve({ kind: 'advanced' } as AdvanceResult), unshallow: () => Promise.resolve(UNSHALLOWED) },
      repoDone: () => Promise.resolve(),
      progress: (progress) => progress === undefined && busyWhenTold.push(queue.busy),
      log: () => undefined,
      wait: () => Promise.resolve(),
    });
    await queue.request([repo('web-app')]);
    expect(busyWhenTold).toEqual([false]);
  });

  it('is not busy for a request that adds nothing', () => {
    const { queue } = harness();
    void queue.request([]);
    expect(queue.busy).toBe(false);
  });
});

// A queue that stops here hangs: the limit of time makes it a failure.
describe('a telling to the screen that throws', { timeout: 2000 }, () => {
  const LINE = 'Could not show the progress of the Sync: the item is gone';
  const failing = new Error('the item is gone');

  it('does not stop the round when the position fails at the start of the second fetch of six', async () => {
    const { queue, events, progress, log } = harness({ failProgress: (value) => (value?.position === 2 ? failing : undefined) });
    await queue.request(SIX.map((name) => repo(name)));
    expect(fetched(events)).toEqual(SIX);
    expect(events.filter((event) => event.startsWith('reread:'))).toEqual(SIX.map((name) => `reread:${name}`));
    expect(progress.at(-1)).toBeUndefined();
    expect(queue.busy).toBe(false);
    expect(log).toEqual([LINE]);
  });

  it('puts the repos in and fetches them when the position fails at the request, and the request resolves', async () => {
    const { queue, events, log } = harness({ failProgress: (value) => (value?.position === 1 ? failing : undefined) });
    await queue.request([repo('admin-tools'), repo('billing-api')]);
    expect(fetched(events)).toEqual(['admin-tools', 'billing-api']);
    expect(log).toEqual([LINE]);
  });

  it('ends the round, runs the Unshallow that waited after it, and starts the next round at 1, when the end of the round fails', async () => {
    const hold = gate();
    let ends = 0;
    const { queue, events, progress, log, unshallow } = harness({ holdFetch: { 'admin-tools': hold.promise }, failProgress: (value) => (value === undefined && ++ends === 1 ? failing : undefined) });
    const round = queue.request([repo('admin-tools'), repo('billing-api')]);
    await settle();
    const unshallowed = unshallow('docs-site');
    hold.open();
    await round;
    expect(queue.busy).toBe(false);
    await unshallowed;
    expect(events).toContain('unshallow reread:docs-site');
    await queue.request([repo('web-app')]);
    expect(progress.slice(-2)).toEqual([{ position: 1, total: 1 }, undefined]);
    expect(log).toEqual([LINE]);
  });

  it('goes on with the round when the click fails, which has its click and does not tell it again', async () => {
    const hold = gate();
    const { queue, events, clicks, log } = harness({ holdFetch: { 'admin-tools': hold.promise }, failClicked: failing });
    const round = queue.request([repo('admin-tools'), repo('billing-api')]);
    await settle();
    expect(queue.clicked).toBe(true);
    const again = queue.request([repo('web-app')]);
    hold.open();
    await Promise.all([round, again]);
    expect(clicks).toHaveLength(1);
    expect(fetched(events)).toEqual(['admin-tools', 'billing-api', 'web-app']);
    expect(log).toEqual([LINE]);
  });

  it('writes one line for each telling that fails, and the round ends', async () => {
    const { queue, events, progress, log } = harness({ failProgress: () => failing });
    await queue.request([repo('admin-tools'), repo('billing-api')]);
    expect(fetched(events)).toEqual(['admin-tools', 'billing-api']);
    expect(progress).toEqual([{ position: 1, total: 2 }, { position: 2, total: 2 }, undefined]);
    expect(log).toEqual([LINE, LINE, LINE]);
  });

  it('writes only the first line of the error, with no user and no password in an address', async () => {
    const { queue, log } = harness({ failProgress: (value) => (value === undefined ? new Error(TWO_LINE_ERROR) : undefined) });
    await queue.request([repo('admin-tools')]);
    expect(log).toEqual([`Could not show the progress of the Sync: ${TWO_LINE_LOG}`]);
  });
});

describe('the text of the fetch item during a round', () => {
  it('is the spinning icon, Syncing, the position and the total', () => {
    expect(syncingText({ position: 2, total: 6 })).toBe('$(sync~spin) Syncing 2 of 6');
  });

  it('follows the position of each repo of the round, from 1 of 6 to 6 of 6', async () => {
    const texts: string[] = [];
    const queue = createSyncQueue({
      git: { fetch: () => Promise.resolve(FETCHED), readReference: () => Promise.resolve(UP_TO_DATE), advanceReference: () => Promise.resolve({ kind: 'advanced' } as AdvanceResult), unshallow: () => Promise.resolve(UNSHALLOWED) },
      repoDone: () => Promise.resolve(),
      progress: (progress) => texts.push(progress ? syncingText(progress) : 'gone'),
      log: () => undefined,
      wait: () => Promise.resolve(),
    });
    await queue.request(SIX.map((name) => repo(name)));
    expect(texts).toEqual([1, 2, 3, 4, 5, 6].map((position) => `$(sync~spin) Syncing ${position} of 6`).concat('gone'));
  });
});
