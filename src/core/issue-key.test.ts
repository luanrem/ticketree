import { describe, expect, it } from 'vitest';
import { compareNames, hasIssueKey, parseIssueKey } from './issue-key.ts';

describe('parseIssueKey', () => {
  it('splits an issue key into its short key and number', () => {
    expect(parseIssueKey('ACME-100')).toEqual({ key: 'ACME-100', prefix: 'ACME', number: 100, shortKey: '100' });
  });

  it('accepts digits in the project part', () => {
    expect(parseIssueKey('B2B-7')).toMatchObject({ prefix: 'B2B', number: 7, shortKey: '7' });
  });

  it.each(['_retro', 'scratch', 'acme-100', 'ACME100', 'ACME-', '-100', 'ACME-1a', 'ACME-100 old', '1ACME-100', ''])(
    'does not take %j for an issue key',
    (name) => {
      expect(parseIssueKey(name)).toBeUndefined();
    },
  );
});

describe('compareNames', () => {
  const sorted = (names: string[]): string[] => [...names].sort(compareNames);

  it('puts punctuation before letters and ignores case', () => {
    expect(sorted(['scratch', 'OPS-7', '_retro'])).toEqual(['_retro', 'OPS-7', 'scratch']);
  });

  it('compares numbers by value', () => {
    expect(sorted(['ACME-100', 'ACME-20', 'ACME-3'])).toEqual(['ACME-3', 'ACME-20', 'ACME-100']);
  });
});

describe('hasIssueKey', () => {
  it.each(['ACME-104-audit-log', 'feature/ACME-7-fix', 'B2B-7', 'ACME-100'])('finds an issue key in %j', (text) => {
    expect(hasIssueKey(text)).toBe(true);
  });

  it.each(['main', 'master', 'develop', 'acme-104-audit-log', 'release-2', 'ACME-', 'ACME100', ''])('finds no issue key in %j', (text) => {
    expect(hasIssueKey(text)).toBe(false);
  });
});
