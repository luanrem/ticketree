import { describe, expect, it } from 'vitest';
import { fetchItemOf, untilFetchTextChanges, type FetchItem } from './fetch-item.ts';
import type { LastFetch } from './last-fetch.ts';

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const NOW = Date.UTC(2026, 12 - 1, 3, 12, 0, 0);

/** The item of a window with six repos to fetch and no round going on, whose last fetch was `age` milliseconds before `NOW`. */
function resting(age: number): FetchItem {
  return fetchItemOf({ repos: 6, progress: undefined, lastFetch: { kind: 'fetched', time: NOW - age } }, NOW);
}

describe('the item Busca', () => {
  it.each([
    ['0 s', 0, 'fetched just now'],
    ['59 s', 59 * SECOND, 'fetched just now'],
    ['1 min', MINUTE, 'fetched 1 min ago'],
    ['4 min 50 s', 4 * MINUTE + 50 * SECOND, 'fetched 4 min ago'],
    ['59 min 59 s', 59 * MINUTE + 59 * SECOND, 'fetched 59 min ago'],
    ['60 min', 60 * MINUTE, 'fetched 1 h ago'],
    ['90 min', 90 * MINUTE, 'fetched 1 h ago'],
    ['26 h', 26 * HOUR, 'fetched 26 h ago'],
    ['50 h, with no days', 50 * HOUR, 'fetched 50 h ago'],
  ])('says %s since the last fetch as the text of rest, rounded down', (_age, age, text) => {
    expect(resting(age)).toEqual({ kind: 'resting', text, tooltip: 'Sync all repos' });
  });

  it('says fetched just now for a time in the future, as when the clock of the machine was set back', () => {
    expect(resting(-5 * MINUTE)).toEqual({ kind: 'resting', text: 'fetched just now', tooltip: 'Sync all repos' });
  });

  it.each<[string, LastFetch]>([
    ['never fetched', { kind: 'never' }],
    ['no repo that counts', { kind: 'noRepoCounts' }],
  ])('says not fetched yet, with the tooltip Sync all repos, when the last fetch is %s', (_name, lastFetch) => {
    expect(fetchItemOf({ repos: 6, progress: undefined, lastFetch }, NOW)).toEqual({ kind: 'resting', text: 'not fetched yet', tooltip: 'Sync all repos' });
  });

  it('shows the stored time of the last fetch that worked, in the usual text, when no repo counts', () => {
    expect(fetchItemOf({ repos: 6, progress: undefined, lastFetch: { kind: 'noRepoCounts', stored: NOW - 3 * HOUR } }, NOW)).toEqual({ kind: 'resting', text: 'fetched 3 h ago', tooltip: 'Sync all repos' });
    expect(fetchItemOf({ repos: 6, progress: undefined, lastFetch: { kind: 'noRepoCounts', stored: NOW - 3 * HOUR } }, NOW + 30 * MINUTE)).toEqual({ kind: 'resting', text: 'fetched 3 h ago', tooltip: 'Sync all repos' });
    expect(fetchItemOf({ repos: 6, progress: undefined, lastFetch: { kind: 'noRepoCounts', stored: NOW - 3 * HOUR } }, NOW + HOUR)).toEqual({ kind: 'resting', text: 'fetched 4 h ago', tooltip: 'Sync all repos' });
  });

  it('shows the position and the total of the round, with the spinning icon and no tooltip, while a round goes on', () => {
    expect(fetchItemOf({ repos: 6, progress: { position: 2, total: 6 }, lastFetch: { kind: 'fetched', time: NOW } }, NOW)).toEqual({ kind: 'syncing', text: '$(sync~spin) Syncing 2 of 6' });
  });

  it('shows the round even when the last fetch was never', () => {
    expect(fetchItemOf({ repos: 6, progress: { position: 1, total: 3 }, lastFetch: { kind: 'never' } }, NOW)).toEqual({ kind: 'syncing', text: '$(sync~spin) Syncing 1 of 3' });
  });

  it.each([
    ['no repo to fetch and a round at 1 of 6', 0, { position: 1, total: 6 }, { kind: 'syncing', text: '$(sync~spin) Syncing 1 of 6' }],
    ['a repo to fetch and a round at 1 of 6', 6, { position: 1, total: 6 }, { kind: 'syncing', text: '$(sync~spin) Syncing 1 of 6' }],
    ['no repo to fetch and no round', 0, undefined, { kind: 'hidden' }],
  ] as const)('with %s, shows what the round says, and is hidden only with no round', (_name, repos, progress, expected) => {
    expect(fetchItemOf({ repos, progress, lastFetch: { kind: 'noRepoCounts' } }, NOW)).toEqual(expected);
  });

  it('is hidden when the Sync of all repos would fetch no repo and no round goes on, whatever else the state says', () => {
    expect(fetchItemOf({ repos: 0, progress: undefined, lastFetch: { kind: 'never' } }, NOW)).toEqual({ kind: 'hidden' });
    expect(fetchItemOf({ repos: 0, progress: undefined, lastFetch: { kind: 'fetched', time: NOW } }, NOW)).toEqual({ kind: 'hidden' });
  });

  describe('the wait until the text can change', () => {
    const textAt = (age: number, later: number): string => {
      const item = fetchItemOf({ repos: 6, progress: undefined, lastFetch: { kind: 'fetched', time: NOW - age } }, NOW + later);
      return item.kind === 'resting' ? item.text : '';
    };

    it.each([
      ['0 s', 0],
      ['59 s', 59 * SECOND],
      ['4 min 50 s', 4 * MINUTE + 50 * SECOND],
      ['59 min 59 s', 59 * MINUTE + 59 * SECOND],
      ['90 min', 90 * MINUTE],
      ['26 h', 26 * HOUR],
    ])('keeps the text of a fetch %s old until the end of the wait, and the wait is never longer than a minute', (_name, age) => {
      const wait = untilFetchTextChanges({ kind: 'fetched', time: NOW - age }, NOW);
      expect(wait).toBeGreaterThan(0);
      expect(wait).toBeLessThanOrEqual(MINUTE);
      expect(textAt(age, wait - 1)).toBe(textAt(age, 0));
    });

    it.each([
      ['0 s', 0],
      ['59 s', 59 * SECOND],
      ['4 min 50 s', 4 * MINUTE + 50 * SECOND],
      ['59 min 59 s', 59 * MINUTE + 59 * SECOND],
    ])('changes the text of a fetch %s old, below an hour, at the end of the wait', (_name, age) => {
      const wait = untilFetchTextChanges({ kind: 'fetched', time: NOW - age }, NOW);
      expect(textAt(age, wait)).not.toBe(textAt(age, 0));
    });

    it.each<[string, LastFetch]>([
      ['no time was read', { kind: 'never' }],
      ['no repo counts and none is stored', { kind: 'noRepoCounts' }],
      ['the time is in the future', { kind: 'fetched', time: NOW + 5 * MINUTE }],
    ])('is a minute when %s', (_name, lastFetch) => {
      expect(untilFetchTextChanges(lastFetch, NOW)).toBe(MINUTE);
    });
  });
});
