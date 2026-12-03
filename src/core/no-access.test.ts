import { describe, expect, it } from 'vitest';
import { noAccessAfterFetch, withoutSecret, type NoAccess } from './no-access.ts';
import type { FetchResult } from './ports.ts';

describe('the text of a git error with no secret in it', () => {
  it('takes the user and the password out of an address', () => {
    expect(withoutSecret('https://x:segredo@host/r.git')).toBe('https://host/r.git');
  });

  it('takes a user with no password out of an address', () => {
    expect(withoutSecret('https://token@host/r.git')).toBe('https://host/r.git');
  });

  it('takes the secret out of an address inside a sentence, and leaves the rest of it as it was', () => {
    expect(withoutSecret("fatal: unable to access 'https://x:segredo@host/r.git/': Could not resolve host: host")).toBe(
      "fatal: unable to access 'https://host/r.git/': Could not resolve host: host",
    );
  });

  it('takes the secret out of every address of the text, one on each line', () => {
    expect(withoutSecret('a https://u:p@one.test/x\nb ssh://git@two.test/y')).toBe('a https://one.test/x\nb ssh://two.test/y');
  });

  it('takes out a password that has an @ in it', () => {
    expect(withoutSecret('https://x:se@gredo@host/r.git')).toBe('https://host/r.git');
  });

  it('leaves the text alone when it has no address', () => {
    expect(withoutSecret("fatal: '/sandbox/remotes/missing.git' does not appear to be a git repository")).toBe(
      "fatal: '/sandbox/remotes/missing.git' does not appear to be a git repository",
    );
  });

  it('leaves an address with no user and no password alone, and an e-mail address too', () => {
    expect(withoutSecret('https://host:8080/r.git, write to ana@example.test')).toBe('https://host:8080/r.git, write to ana@example.test');
  });

  it('does not run on to an @ that comes after the end of the address', () => {
    expect(withoutSecret('https://host/r.git is owned by ana@example.test')).toBe('https://host/r.git is owned by ana@example.test');
  });
});

describe('what the last fetch of a repo says about its access', () => {
  const repo = { name: 'legacy-reports', folder: '/ws/legacy-reports' };
  const failed: FetchResult = { kind: 'failed', detail: 'fatal: no such remote', output: 'fatal: no such remote\nmore' };
  const lost: NoAccess = { folder: '/ws/legacy-reports', detail: 'fatal: no such remote', output: 'fatal: no such remote\nmore' };

  it('puts the repo out of access, with the folder of the fetch and both texts of the error, when the fetch failed', () => {
    expect(noAccessAfterFetch(new Map(), repo, failed)).toEqual(new Map([['legacy-reports', lost]]));
  });

  it('replaces what it knew of the repo with the error of the last fetch, and keeps the other repos', () => {
    const other: NoAccess = { folder: '/ws/web-app', detail: 'fatal: other', output: 'fatal: other' };
    const known = new Map([
      ['legacy-reports', { ...lost, detail: 'fatal: old', output: 'fatal: old' }],
      ['web-app', other],
    ]);
    expect(noAccessAfterFetch(known, repo, failed)).toEqual(new Map([['legacy-reports', lost], ['web-app', other]]));
  });

  it('gives the repo access back when the fetch worked, and keeps the other repos as they are', () => {
    const other: NoAccess = { folder: '/ws/web-app', detail: 'fatal: other', output: 'fatal: other' };
    expect(noAccessAfterFetch(new Map([['legacy-reports', lost], ['web-app', other]]), repo, { kind: 'fetched' })).toEqual(new Map([['web-app', other]]));
  });

  it('leaves a repo as it was when its fetch found the lock of another fetch, whether it was out of access or not', () => {
    const locked: FetchResult = { kind: 'locked', detail: 'error: cannot lock ref', output: 'error: cannot lock ref' };
    expect(noAccessAfterFetch(new Map([['legacy-reports', lost]]), repo, locked)).toEqual(new Map([['legacy-reports', lost]]));
    expect(noAccessAfterFetch(new Map(), repo, locked)).toEqual(new Map());
  });

  it('does not change what it was given', () => {
    const known = new Map([['legacy-reports', lost]]);
    noAccessAfterFetch(known, repo, { kind: 'fetched' });
    noAccessAfterFetch(new Map(), repo, failed);
    expect([...known.keys()]).toEqual(['legacy-reports']);
  });

  it('gives back the very map it was given when nothing changes, so that whoever listens can tell that nothing did', () => {
    const known = new Map([['legacy-reports', lost]]);
    expect(noAccessAfterFetch(known, repo, failed)).toBe(known);
    expect(noAccessAfterFetch(known, { name: 'web-app', folder: '/ws/web-app' }, { kind: 'fetched' })).toBe(known);
  });
});
