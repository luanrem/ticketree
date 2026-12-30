import { describe, expect, it } from 'vitest';
import { GIT_FAILED } from './git-failed.ts';
import type { Credential } from './call-environment.ts';
import { diagnoseBlock, noAccessAfterFetch, noAccessAfterUnshallow, withoutSecret, type NoAccess } from './no-access.ts';
import type { FetchResult, UnshallowResult } from './ports.ts';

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
  const failed: FetchResult = { kind: 'failed', detail: 'fatal: no such remote', output: 'fatal: no such remote\nmore', credential: 'environmentToken' };
  const lost: NoAccess = { folder: '/ws/legacy-reports', credential: 'environmentToken', detail: 'fatal: no such remote', output: 'fatal: no such remote\nmore' };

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

  it('keeps the credential that the failed fetch ran with, and takes it for a change when the folder and the error are the same but the credential is not', () => {
    const known = new Map([['legacy-reports', lost]]);
    const again: FetchResult = { ...failed, credential: 'ownGhLogin' };
    const next = noAccessAfterFetch(known, repo, again);
    expect(next).not.toBe(known);
    expect(next.get('legacy-reports')).toEqual({ ...lost, credential: 'ownGhLogin' });
    expect(noAccessAfterFetch(next, repo, again)).toBe(next);
  });

  it('keeps no credential for a fetch that failed with none to tell', () => {
    const { credential: _credential, ...bare } = failed;
    expect(noAccessAfterFetch(new Map(), repo, bare).get('legacy-reports')).toEqual({ folder: '/ws/legacy-reports', detail: 'fatal: no such remote', output: 'fatal: no such remote\nmore' });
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

describe('what an Unshallow of a repo says about its access', () => {
  const lost: NoAccess = { folder: '/ws/docs-site', detail: 'fatal: no access', output: 'fatal: no access' };
  const other: NoAccess = { folder: '/ws/web-app', detail: 'fatal: other', output: 'fatal: other' };

  it('gives the repo access back when the Unshallow worked, as a fetch that worked, and keeps the other repos', () => {
    expect(noAccessAfterUnshallow(new Map([['docs-site', lost], ['web-app', other]]), 'docs-site', { kind: 'unshallowed' })).toEqual(new Map([['web-app', other]]));
  });

  it.each<[string, UnshallowResult]>([
    ['failed', { kind: 'failed', detail: 'fatal: no such remote', output: 'fatal: no such remote' }],
    ['found the lock of another fetch', { kind: 'locked', detail: 'error: cannot lock ref', output: 'error: cannot lock ref' }],
  ])('neither puts the repo out of access nor gives it back when the Unshallow %s', (_name, result) => {
    const known = new Map([['web-app', other]]);
    expect(noAccessAfterUnshallow(known, 'docs-site', result)).toBe(known);
    const without = new Map([['docs-site', lost]]);
    expect(noAccessAfterUnshallow(without, 'docs-site', result)).toBe(without);
  });

  it('gives back the very map it was given when the Unshallow worked in a repo that had access', () => {
    const known = new Map([['web-app', other]]);
    expect(noAccessAfterUnshallow(known, 'docs-site', { kind: 'unshallowed' })).toBe(known);
  });

  it('does not change what it was given', () => {
    const known = new Map([['docs-site', lost]]);
    noAccessAfterUnshallow(known, 'docs-site', { kind: 'unshallowed' });
    expect([...known.keys()]).toEqual(['docs-site']);
  });
});

describe('the Diagnose block of a repo with no access', () => {
  const missing = "fatal: '/sandbox/remotes/missing.git' does not appear to be a git repository";
  const lost: NoAccess = { folder: '/ws/legacy-reports', credential: 'environmentToken', detail: missing, output: `${missing}\nfatal: Could not read from remote repository.\n\nPlease make sure you have the correct access rights\nand the repository exists.` };

  it('is the repo, the folder where the fetch ran, the command, and the whole error, one line for each line of the error', () => {
    expect(diagnoseBlock('legacy-reports', lost)).toEqual([
      'Diagnose legacy-reports',
      'Folder: /ws/legacy-reports',
      'Command: git fetch --prune origin',
      'Credentials: environment token',
      missing,
      'fatal: Could not read from remote repository.',
      '',
      'Please make sure you have the correct access rights',
      'and the repository exists.',
    ]);
  });

  it('is the same for a repo fetched through a worktree: the folder is the one where the fetch ran', () => {
    expect(diagnoseBlock('web-app', { ...lost, folder: '/ws/z-tickets/ACME-200/ACME-201/web-app' }).slice(0, 2)).toEqual(['Diagnose web-app', 'Folder: /ws/z-tickets/ACME-200/ACME-201/web-app']);
  });

  it('leaves out the empty lines that end the error, and the carriage returns of its lines', () => {
    expect(diagnoseBlock('legacy-reports', { ...lost, output: 'fatal: one\r\nfatal: two\r\n\n' }).slice(4)).toEqual(['fatal: one', 'fatal: two']);
  });

  it('shows no user, password or token of any address, even in an error that still has one', () => {
    const block = diagnoseBlock('legacy-reports', { ...lost, output: "fatal: unable to access 'https://x-token:ghp_segredo@host.test/r.git/': 403\nremote: see https://oauth2:outro@other.test/a and ssh://git@third.test/b" }).join('\n');
    expect(block).toContain("fatal: unable to access 'https://host.test/r.git/': 403");
    expect(block).toContain('remote: see https://other.test/a and ssh://third.test/b');
    expect(block).not.toMatch(/ghp_segredo|outro@|x-token|git@/);
  });

  it.each([
    ['empty', ''],
    ['only space', ' \n\t\r\n'],
  ])('ends with the line git failed, after the command, when the error is %s, because git said nothing', (_case, output) => {
    expect(diagnoseBlock('legacy-reports', { ...lost, output })).toEqual(['Diagnose legacy-reports', 'Folder: /ws/legacy-reports', 'Command: git fetch --prune origin', 'Credentials: environment token', GIT_FAILED]);
  });

  it.each<[string, Credential, string]>([
    ['the login of gh', 'ownGhLogin', 'Credentials: your gh login'],
    ['the token of the environment', 'environmentToken', 'Credentials: environment token'],
  ])('says, right after the command, that the fetch ran with %s, and changes nothing else in the block', (_name, credential, line) => {
    const block = diagnoseBlock('legacy-reports', { ...lost, credential });
    expect(block.slice(0, 4)).toEqual(['Diagnose legacy-reports', 'Folder: /ws/legacy-reports', 'Command: git fetch --prune origin', line]);
    expect(block.slice(4)).toEqual(diagnoseBlock('legacy-reports', lost).slice(4));
  });

  it('has no line of credentials when the fetch failed with no credential to tell, because git did not run', () => {
    const { credential: _credential, ...unknown } = lost;
    expect(diagnoseBlock('legacy-reports', unknown).slice(0, 4)).toEqual(['Diagnose legacy-reports', 'Folder: /ws/legacy-reports', 'Command: git fetch --prune origin', missing]);
  });
});
