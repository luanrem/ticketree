import { describe, expect, it } from 'vitest';
import { globMatches } from '../../sim/vscode/glob.ts';
import { referenceWatchPattern } from './reference-watch.ts';

const NAMES = ['billing-api', 'web-app'];

const watches = (path: string, names: string[] = NAMES): boolean => {
  const pattern = referenceWatchPattern(names);
  return pattern !== undefined && globMatches(pattern, path);
};

describe('the pattern of the Reference watcher', () => {
  it.each([
    ['a file deep inside the first Reference', 'billing-api/src/rules/late-fee.ts'],
    ['a file deep inside the other Reference', 'web-app/src/components/Invoice/index.tsx'],
    ['a file at the top of a Reference', 'billing-api/package.json'],
    ['the HEAD inside .git, which a branch switch writes', 'billing-api/.git/HEAD'],
    ['the index inside .git, which a change of a file writes', 'web-app/.git/index'],
  ])('covers %s', (_what, path) => {
    expect(watches(path)).toBe(true);
  });

  it.each([
    ['a file deep inside a folder that is not on the list', 'docs-site/src/index.md'],
    ['a file inside the Stories folder', 'z-tickets/ACME-100/ACME-101/billing-api/src/late-fee.ts'],
    ['a file at the top of the workspace root', 'package.json'],
    ['a folder with a name that starts like a Reference', 'billing-api-old/src/index.ts'],
    ['a folder with a Reference name inside another folder', 'z-tickets/billing-api/HEAD'],
  ])('leaves out %s', (_what, path) => {
    expect(watches(path)).toBe(false);
  });

  it('covers one Reference only when the list has one name', () => {
    expect(watches('billing-api/.git/HEAD', ['billing-api'])).toBe(true);
    expect(watches('web-app/.git/HEAD', ['billing-api'])).toBe(false);
  });

  it('follows the list: a name that left it is not covered', () => {
    expect(watches('web-app/src/index.ts', ['billing-api'])).toBe(false);
  });

  it('has no pattern for an empty list, which has nothing to watch', () => {
    expect(referenceWatchPattern([])).toBeUndefined();
  });

  it('leaves out a name that is not a folder of the workspace root, which the reading does not look at either', () => {
    expect(referenceWatchPattern(['../elsewhere', 'a/b'])).toBeUndefined();
    expect(watches('billing-api/src/index.ts', ['../elsewhere', 'billing-api'])).toBe(true);
    expect(watches('elsewhere/src/index.ts', ['../elsewhere', 'billing-api'])).toBe(false);
  });

  it('leaves out a name with a character a glob reads as its own, so that it cannot change what the others cover', () => {
    expect(referenceWatchPattern(['a,b', 'c*', 'd{e}'])).toBeUndefined();
    expect(watches('billing-api/src/index.ts', ['a,b', 'billing-api'])).toBe(true);
    expect(watches('b/src/index.ts', ['a,b', 'billing-api'])).toBe(false);
  });
});
