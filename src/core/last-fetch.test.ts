import { describe, expect, it } from 'vitest';
import { lastFetchOf, type RepoLastFetch } from './last-fetch.ts';
import type { LastFetchReading } from './ports.ts';

const MINUTE = 60_000;
const T0 = Date.UTC(2026, 11, 3, 12, 0, 0);
const NAMES = ['admin-tools', 'billing-api', 'docs-site', 'legacy-reports', 'shared-types', 'web-app'];

const at = (minutes: number): LastFetchReading => ({ kind: 'fetched', time: T0 + minutes * MINUTE });

/** The six repos of the sandbox, each fetched at the minute that `readings` says, and at minute 0 when it says nothing. */
function repos(readings: Record<string, LastFetchReading> = {}, noAccess: string[] = []): RepoLastFetch[] {
  return NAMES.map((name) => ({ name, reading: readings[name] ?? at(0), noAccess: noAccess.includes(name) }));
}

describe('the last fetch of the repos', () => {
  it('is the oldest time among the repos, so that the text says how stale the most behind repo can be', () => {
    expect(lastFetchOf(repos({ 'admin-tools': at(10), 'billing-api': at(14), 'docs-site': at(5), 'legacy-reports': at(10), 'shared-types': at(10), 'web-app': at(10) }))).toEqual({ kind: 'fetched', time: T0 + 5 * MINUTE });
  });

  it('leaves out a repo with no access: the time is the oldest of the other five', () => {
    const readings = { 'legacy-reports': at(0), 'admin-tools': at(3), 'billing-api': at(4), 'docs-site': at(5), 'shared-types': at(6), 'web-app': at(7) };
    expect(lastFetchOf(repos(readings, ['legacy-reports']))).toEqual({ kind: 'fetched', time: T0 + 3 * MINUTE });
  });

  it('leaves out a repo whose last fetch failed, even when the window forgot it had no access', () => {
    const readings: Record<string, LastFetchReading> = { 'legacy-reports': { kind: 'failed', time: T0 }, 'admin-tools': at(3), 'billing-api': at(4), 'docs-site': at(5), 'shared-types': at(6), 'web-app': at(7) };
    expect(lastFetchOf(repos(readings))).toEqual({ kind: 'fetched', time: T0 + 3 * MINUTE });
  });

  it('leaves out a repo whose reading was unreadable', () => {
    const readings: Record<string, LastFetchReading> = { 'legacy-reports': { kind: 'unreadable', detail: 'fatal: not a git repository' }, 'admin-tools': at(3), 'billing-api': at(4), 'docs-site': at(5), 'shared-types': at(6), 'web-app': at(7) };
    expect(lastFetchOf(repos(readings))).toEqual({ kind: 'fetched', time: T0 + 3 * MINUTE });
  });

  it('is never fetched when a repo that counts was never fetched, whatever the others say', () => {
    expect(lastFetchOf(repos({ 'web-app': { kind: 'never' } }))).toEqual({ kind: 'never' });
  });

  it('does not count a repo that was never fetched but has no access', () => {
    expect(lastFetchOf(repos({ 'legacy-reports': { kind: 'never' } }, ['legacy-reports']))).toEqual({ kind: 'fetched', time: T0 });
  });

  it('counts a repo outside the Reference list like the others: fetched at minute 0 with the list at minute 10, the time is minute 0', () => {
    const readings = { 'admin-tools': at(10), 'billing-api': at(10), 'docs-site': at(10), 'legacy-reports': at(10), 'shared-types': at(10), 'web-app': at(10), 'outside-repo': at(0) };
    const all = [...repos(readings), { name: 'outside-repo', reading: readings['outside-repo'], noAccess: false }];
    expect(lastFetchOf(all)).toEqual({ kind: 'fetched', time: T0 });
  });

  it('tells apart a time that no repo gives from a repo never fetched: when no repo counts, it says so', () => {
    const everyoneOut = repos({}, NAMES);
    expect(lastFetchOf(everyoneOut)).toEqual({ kind: 'noRepoCounts' });
    expect(lastFetchOf([])).toEqual({ kind: 'noRepoCounts' });
  });
});
