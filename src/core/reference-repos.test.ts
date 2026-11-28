import { describe, expect, it } from 'vitest';
import { referenceRepos } from './reference-repos.ts';

describe('the list of Reference repos', () => {
  it('gives the names as they are written', () => {
    expect(referenceRepos(['billing-api', 'web-app'])).toEqual(['billing-api', 'web-app']);
  });

  it('ignores the spaces at the ends of a name', () => {
    expect(referenceRepos([' billing-api', 'web-app  ', '\tdocs-site\n'])).toEqual(['billing-api', 'web-app', 'docs-site']);
  });

  it('ignores an empty name and a name of spaces only', () => {
    expect(referenceRepos(['', 'billing-api', '   '])).toEqual(['billing-api']);
  });

  it('counts a repeated name once, in the place of its first appearance, even when it differs only in the spaces at the ends', () => {
    expect(referenceRepos([' billing-api', 'web-app', 'billing-api', 'billing-api '])).toEqual(['billing-api', 'web-app']);
  });

  it('keeps two names that differ in letter case, because folders may', () => {
    expect(referenceRepos(['Billing-api', 'billing-api'])).toEqual(['Billing-api', 'billing-api']);
  });

  it('ignores an item that is not text', () => {
    expect(referenceRepos(['billing-api', 7, null, undefined, { name: 'web-app' }, ['docs-site'], true])).toEqual(['billing-api']);
  });

  it('takes a value that is not a list for an empty list', () => {
    expect(referenceRepos('billing-api')).toEqual([]);
    expect(referenceRepos({ 0: 'billing-api' })).toEqual([]);
    expect(referenceRepos(null)).toEqual([]);
    expect(referenceRepos(undefined)).toEqual([]);
    expect(referenceRepos(3)).toEqual([]);
  });
});
