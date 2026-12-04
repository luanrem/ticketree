import { describe, expect, it } from 'vitest';
import { lastFetchOf, lastFetchTime, type LastFetch, type RepoLastFetch } from './last-fetch.ts';
import type { LastFetchReading } from './ports.ts';

const MINUTE = 60_000;
const T0 = Date.UTC(2026, 11, 3, 12, 0, 0);
const NAMES = ['admin-tools', 'billing-api', 'docs-site', 'legacy-reports', 'shared-types', 'web-app'];

const at = (minutes: number): LastFetchReading => ({ kind: 'fetched', time: T0 + minutes * MINUTE });

/** The six repos of the sandbox, each fetched at the minute that `readings` says, and at minute 0 when it says nothing. */
function repos(readings: Record<string, LastFetchReading> = {}, noAccess: string[] = []): RepoLastFetch[] {
  return NAMES.map((name) => ({ name, reading: readings[name] ?? at(0), noAccess: noAccess.includes(name) }));
}

/** What the repos say, with no time stored: the time that counts, as the item shows it. */
const timeOf = (readings: readonly RepoLastFetch[]): LastFetch => lastFetchOf(readings, undefined).lastFetch;

describe('the last fetch of the repos', () => {
  it('is the oldest time among the repos, so that the text says how stale the most behind repo can be', () => {
    expect(timeOf(repos({ 'admin-tools': at(10), 'billing-api': at(14), 'docs-site': at(5), 'legacy-reports': at(10), 'shared-types': at(10), 'web-app': at(10) }))).toEqual({ kind: 'fetched', time: T0 + 5 * MINUTE });
  });

  it('leaves out a repo with no access: the time is the oldest of the other five', () => {
    const readings = { 'legacy-reports': at(0), 'admin-tools': at(3), 'billing-api': at(4), 'docs-site': at(5), 'shared-types': at(6), 'web-app': at(7) };
    expect(timeOf(repos(readings, ['legacy-reports']))).toEqual({ kind: 'fetched', time: T0 + 3 * MINUTE });
  });

  it('leaves out a repo whose last fetch failed, even when the window forgot it had no access', () => {
    const readings: Record<string, LastFetchReading> = { 'legacy-reports': { kind: 'failed', time: T0 }, 'admin-tools': at(3), 'billing-api': at(4), 'docs-site': at(5), 'shared-types': at(6), 'web-app': at(7) };
    expect(timeOf(repos(readings))).toEqual({ kind: 'fetched', time: T0 + 3 * MINUTE });
  });

  it('leaves out a repo whose reading was unreadable', () => {
    const readings: Record<string, LastFetchReading> = { 'legacy-reports': { kind: 'unreadable', detail: 'fatal: not a git repository' }, 'admin-tools': at(3), 'billing-api': at(4), 'docs-site': at(5), 'shared-types': at(6), 'web-app': at(7) };
    expect(timeOf(repos(readings))).toEqual({ kind: 'fetched', time: T0 + 3 * MINUTE });
  });

  it('is never fetched when a repo that counts was never fetched, whatever the others say', () => {
    expect(timeOf(repos({ 'web-app': { kind: 'never' } }))).toEqual({ kind: 'never' });
  });

  it('does not count a repo that was never fetched but has no access', () => {
    expect(timeOf(repos({ 'legacy-reports': { kind: 'never' } }, ['legacy-reports']))).toEqual({ kind: 'fetched', time: T0 });
  });

  it('counts a repo outside the Reference list like the others: fetched at minute 0 with the list at minute 10, the time is minute 0', () => {
    const readings = { 'admin-tools': at(10), 'billing-api': at(10), 'docs-site': at(10), 'legacy-reports': at(10), 'shared-types': at(10), 'web-app': at(10), 'outside-repo': at(0) };
    const all = [...repos(readings), { name: 'outside-repo', reading: readings['outside-repo'], noAccess: false }];
    expect(timeOf(all)).toEqual({ kind: 'fetched', time: T0 });
  });

  it('tells apart a time that no repo gives from a repo never fetched: when no repo counts, it says so', () => {
    const everyoneOut = repos({}, NAMES);
    expect(timeOf(everyoneOut)).toEqual({ kind: 'noRepoCounts' });
    expect(timeOf([])).toEqual({ kind: 'noRepoCounts' });
  });

  describe('with the time that was stored', () => {
    const STORED = T0 - 3 * 60 * MINUTE;

    it('says to store the time that counts, whenever there is one, whatever was stored before', () => {
      expect(lastFetchOf(repos(), undefined)).toEqual({ lastFetch: { kind: 'fetched', time: T0 }, store: { kind: 'save', time: T0 } });
      expect(lastFetchOf(repos(), STORED)).toEqual({ lastFetch: { kind: 'fetched', time: T0 }, store: { kind: 'save', time: T0 } });
      expect(lastFetchOf(repos(), T0 + 60 * MINUTE)).toEqual({ lastFetch: { kind: 'fetched', time: T0 }, store: { kind: 'save', time: T0 } });
    });

    it('is the stored time when no repo counts, and says to store nothing', () => {
      expect(lastFetchOf(repos({}, NAMES), STORED)).toEqual({ lastFetch: { kind: 'noRepoCounts', stored: STORED }, store: undefined });
      expect(lastFetchOf([], STORED)).toEqual({ lastFetch: { kind: 'noRepoCounts', stored: STORED }, store: undefined });
    });

    it('is the same when every repo failed its last attempt, with the window having forgotten the no access', () => {
      const failed = Object.fromEntries(NAMES.map((name) => [name, { kind: 'failed', time: T0 + 15 * MINUTE } satisfies LastFetchReading]));
      expect(lastFetchOf(repos(failed), STORED)).toEqual({ lastFetch: { kind: 'noRepoCounts', stored: STORED }, store: undefined });
    });

    it('is not fetched yet when no repo counts and nothing was stored', () => {
      expect(lastFetchOf(repos({}, NAMES), undefined)).toEqual({ lastFetch: { kind: 'noRepoCounts' }, store: undefined });
      expect(lastFetchTime({ kind: 'noRepoCounts' })).toBeUndefined();
    });

    it('is never fetched, and says to clear the stored time, when a repo that counts was never fetched', () => {
      expect(lastFetchOf(repos({ 'web-app': { kind: 'never' } }), STORED)).toEqual({ lastFetch: { kind: 'never' }, store: { kind: 'clear' } });
      expect(lastFetchOf(repos({ 'web-app': { kind: 'never' } }), undefined)).toEqual({ lastFetch: { kind: 'never' }, store: { kind: 'clear' } });
    });

    it('says to clear the stored time only when a repo that counts was never fetched: one that has no access, or failed, does not', () => {
      expect(lastFetchOf(repos({ 'docs-site': { kind: 'never' } }, ['docs-site']), STORED).store).toEqual({ kind: 'save', time: T0 });
      expect(lastFetchOf(repos({ 'docs-site': { kind: 'failed', time: T0 } }), STORED).store).toEqual({ kind: 'save', time: T0 });
    });

    it('gives the time that the item shows: the one that counts, the stored one when no repo counts, and none for never fetched', () => {
      expect(lastFetchTime({ kind: 'fetched', time: T0 })).toBe(T0);
      expect(lastFetchTime({ kind: 'noRepoCounts', stored: STORED })).toBe(STORED);
      expect(lastFetchTime({ kind: 'never' })).toBeUndefined();
    });
  });
});
