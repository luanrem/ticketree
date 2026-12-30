import { describe, expect, it } from 'vitest';
import { plural } from './plural.ts';

describe('the count with its noun', () => {
  it('gives the singular for one', () => {
    expect(plural(1, 'commit', 'commits')).toBe('1 commit');
  });

  it('gives the plural for more than one', () => {
    expect(plural(3, 'commit', 'commits')).toBe('3 commits');
  });

  it('gives the plural for zero', () => {
    expect(plural(0, 'file', 'files')).toBe('0 files');
  });

  it('gives the words it is given, not a rule of its own, for a noun that does not end in s', () => {
    expect(plural(2, 'copy', 'copies')).toBe('2 copies');
  });
});
