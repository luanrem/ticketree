import { describe, expect, it } from 'vitest';
import { hasKey, keyBranches } from './key-branch.ts';

describe('hasKey, whether a branch of the remote has the key of a Sub-task', () => {
  it.each([
    ['ACME-10-fix', true],
    ['feature/acme-10-fix', true],
    ['ACME-10', true],
    ['ACME-101-late-fee', false],
    ['ACME-1-fix', false],
    ['main', false],
    ['fix/Acme-10_typo', true],
    ['ACME-101-then-ACME-10-fix', true],
    ['ACME-100', false],
  ])('for the key ACME-10, %s is %s', (branch, has) => {
    expect(hasKey(branch, 'ACME-10')).toBe(has);
  });
});

describe('keyBranches, the branches of the remote that have the key, in order', () => {
  it('keeps only the branches with the key, in alphabetical order: ACME-301-export-csv before ACME-301-export-csv-v2', () => {
    expect(keyBranches(['main', 'ACME-301-export-csv-v2', 'ACME-3010-other', 'ACME-301-export-csv', 'ACME-101-late-fee'], 'ACME-301')).toEqual(['ACME-301-export-csv', 'ACME-301-export-csv-v2']);
  });

  it('orders the names as the Explorer does, with no regard to case', () => {
    expect(keyBranches(['fix/ACME-301-b', 'ACME-301-c', 'acme-301-a'], 'ACME-301')).toEqual(['acme-301-a', 'ACME-301-c', 'fix/ACME-301-b']);
  });

  it('gives none for a remote with no branch with the key', () => {
    expect(keyBranches(['main', 'ACME-101-late-fee'], 'ACME-301')).toEqual([]);
  });
});
