import { describe, expect, it } from 'vitest';
import type { ReferenceReading } from './ports.ts';
import { referenceStatus } from './reference-status.ts';

function repo(branch: string | undefined, defaultBranch: string | undefined, options: { shallow?: boolean; localChanges?: boolean; localCommits?: number } = {}): ReferenceReading {
  return {
    kind: 'repo',
    branch: branch === undefined ? { kind: 'detachedHead' } : { kind: 'branch', name: branch },
    defaultBranch,
    localChanges: options.localChanges ?? false,
    localCommits: options.localCommits ?? 0,
    shallow: options.shallow ?? false,
  };
}

describe('the status of a Reference', () => {
  it('is up to date on the default branch', () => {
    expect(referenceStatus(repo('main', 'main'))).toEqual({ kind: 'upToDate', defaultBranch: 'main', shallow: false });
  });

  it('is up to date on the default branch of a shallow clone, which only says shallow', () => {
    expect(referenceStatus(repo('main', 'main', { shallow: true }))).toEqual({ kind: 'upToDate', defaultBranch: 'main', shallow: true });
  });

  it('is up to date on a default branch that is not main, because the default is the one the clone says', () => {
    expect(referenceStatus(repo('master', 'master'))).toEqual({ kind: 'upToDate', defaultBranch: 'master', shallow: false });
  });

  it('is an alert on a Sub-task branch when the name of the branch has an issue key', () => {
    expect(referenceStatus(repo('ACME-104-audit-log', 'master'))).toEqual({ kind: 'alert', reasons: ['onSubtaskBranch'], defaultBranch: 'master' });
  });

  it('is an alert on a Sub-task branch when the issue key is in the middle of the name', () => {
    expect(referenceStatus(repo('feature/ACME-7-fix', 'main'))).toEqual({ kind: 'alert', reasons: ['onSubtaskBranch'], defaultBranch: 'main' });
  });

  it('is an alert of not being on the default on a branch with no issue key', () => {
    expect(referenceStatus(repo('develop', 'main'))).toEqual({ kind: 'alert', reasons: ['notOnDefault'], defaultBranch: 'main' });
  });

  it('is an alert of not being on the default on main when the default is master', () => {
    expect(referenceStatus(repo('main', 'master'))).toEqual({ kind: 'alert', reasons: ['notOnDefault'], defaultBranch: 'master' });
  });

  it('is an alert of not being on the default when HEAD is detached', () => {
    expect(referenceStatus(repo(undefined, 'main'))).toEqual({ kind: 'alert', reasons: ['notOnDefault'], defaultBranch: 'main' });
  });

  it('is an alert of not being a git repo for a folder that is not the root of a clone', () => {
    expect(referenceStatus({ kind: 'notARepo' })).toEqual({ kind: 'alert', reasons: ['notAGitRepo'], defaultBranch: undefined });
  });

  it('is an alert of local changes on the default branch with a file changed', () => {
    expect(referenceStatus(repo('main', 'main', { localChanges: true }))).toEqual({ kind: 'alert', reasons: ['localChanges'], defaultBranch: 'main' });
  });

  it('is an alert of local commits on the default branch with a commit that the remote does not have', () => {
    expect(referenceStatus(repo('main', 'main', { localCommits: 1 }))).toEqual({ kind: 'alert', reasons: ['localCommits'], defaultBranch: 'main' });
    expect(referenceStatus(repo('master', 'master', { shallow: true, localCommits: 3 }))).toEqual({ kind: 'alert', reasons: ['localCommits'], defaultBranch: 'master' });
  });

  it('gives local changes before local commits, the order of DESIGN.md C4, when the Reference has both', () => {
    expect(referenceStatus(repo('main', 'main', { localChanges: true, localCommits: 2 }))).toEqual({
      kind: 'alert',
      reasons: ['localChanges', 'localCommits'],
      defaultBranch: 'main',
    });
  });

  it('has no local commits reason off the default branch or with no default known, whatever the count says', () => {
    expect(referenceStatus(repo('develop', 'main', { localCommits: 2 }))).toEqual({ kind: 'alert', reasons: ['notOnDefault'], defaultBranch: 'main' });
    expect(referenceStatus(repo('ACME-104-audit-log', 'master', { localCommits: 2 }))).toEqual({ kind: 'alert', reasons: ['onSubtaskBranch'], defaultBranch: 'master' });
    expect(referenceStatus(repo(undefined, 'main', { localCommits: 2 }))).toEqual({ kind: 'alert', reasons: ['notOnDefault'], defaultBranch: 'main' });
    expect(referenceStatus(repo('main', undefined, { localCommits: 2 }))).toEqual({ kind: 'alert', reasons: ['defaultBranchUnknown'], defaultBranch: undefined });
  });

  it('is up to date again once the commits are gone', () => {
    expect(referenceStatus(repo('main', 'main', { localCommits: 0 }))).toEqual({ kind: 'upToDate', defaultBranch: 'main', shallow: false });
  });

  it('is an alert of local changes on a shallow clone, which is no reason in itself', () => {
    expect(referenceStatus(repo('main', 'main', { shallow: true, localChanges: true }))).toEqual({ kind: 'alert', reasons: ['localChanges'], defaultBranch: 'main' });
  });

  it('gives the branch and the local changes together, the branch first, when the Reference is off the default and has local changes', () => {
    expect(referenceStatus(repo('develop', 'main', { localChanges: true }))).toEqual({ kind: 'alert', reasons: ['notOnDefault', 'localChanges'], defaultBranch: 'main' });
    expect(referenceStatus(repo('ACME-104-audit-log', 'master', { localChanges: true }))).toEqual({
      kind: 'alert',
      reasons: ['onSubtaskBranch', 'localChanges'],
      defaultBranch: 'master',
    });
  });

  it('is an alert of default branch unknown when the clone does not say its default, whatever branch it is on', () => {
    expect(referenceStatus(repo('main', undefined))).toEqual({ kind: 'alert', reasons: ['defaultBranchUnknown'], defaultBranch: undefined });
    expect(referenceStatus(repo('develop', undefined))).toEqual({ kind: 'alert', reasons: ['defaultBranchUnknown'], defaultBranch: undefined });
    expect(referenceStatus(repo(undefined, undefined))).toEqual({ kind: 'alert', reasons: ['defaultBranchUnknown'], defaultBranch: undefined });
  });

  it('keeps on a Sub-task branch with no default known, and has no not on default, which would have no name to say', () => {
    expect(referenceStatus(repo('ACME-104-audit-log', undefined))).toEqual({
      kind: 'alert',
      reasons: ['defaultBranchUnknown', 'onSubtaskBranch'],
      defaultBranch: undefined,
    });
  });

  it('gives default branch unknown first and local changes last, with no default known', () => {
    expect(referenceStatus(repo('ACME-104-audit-log', undefined, { localChanges: true }))).toEqual({
      kind: 'alert',
      reasons: ['defaultBranchUnknown', 'onSubtaskBranch', 'localChanges'],
      defaultBranch: undefined,
    });
    expect(referenceStatus(repo('develop', undefined, { localChanges: true }))).toEqual({
      kind: 'alert',
      reasons: ['defaultBranchUnknown', 'localChanges'],
      defaultBranch: undefined,
    });
  });

  it('is an alert of not being a git repo, alone, with the first line of the error, when git failed to read the clone', () => {
    expect(referenceStatus({ kind: 'failed', detail: 'fatal: bad object HEAD' })).toEqual({
      kind: 'alert',
      reasons: ['notAGitRepo'],
      defaultBranch: undefined,
      detail: 'fatal: bad object HEAD',
    });
  });

  describe('with the repo out of access, because its last fetch failed', () => {
    const noAccess = { detail: "fatal: '/sandbox/remotes/missing.git' does not appear to be a git repository" };

    it('is an alert of no access, alone, for a Reference that was up to date, with the first line of the error', () => {
      expect(referenceStatus(repo('main', 'main'), noAccess)).toEqual({ kind: 'alert', reasons: ['noAccess'], defaultBranch: 'main', detail: noAccess.detail });
    });

    it('is an alert of no access also for a shallow clone, which is no reason in itself', () => {
      expect(referenceStatus(repo('main', 'main', { shallow: true }), noAccess)).toMatchObject({ kind: 'alert', reasons: ['noAccess'] });
    });

    it('puts no access after the branch, which is not the first reason, so that the row still says the branch', () => {
      expect(referenceStatus(repo('ACME-104-audit-log', 'master'), noAccess)).toEqual({
        kind: 'alert',
        reasons: ['onSubtaskBranch', 'noAccess'],
        defaultBranch: 'master',
        detail: noAccess.detail,
      });
    });

    it('puts no access last, after the local changes and the local commits, the order of DESIGN.md C4', () => {
      expect(referenceStatus(repo('main', 'main', { localChanges: true, localCommits: 1 }), noAccess)).toMatchObject({ reasons: ['localChanges', 'localCommits', 'noAccess'] });
      expect(referenceStatus(repo('main', undefined), noAccess)).toMatchObject({ reasons: ['defaultBranchUnknown', 'noAccess'] });
    });

    it('does not add no access to a folder that is not a clone, which is only not a git repo', () => {
      expect(referenceStatus({ kind: 'notARepo' }, noAccess)).toEqual({ kind: 'alert', reasons: ['notAGitRepo'], defaultBranch: undefined });
    });

    it('does not add no access to a clone that git could not read, which says its own error', () => {
      expect(referenceStatus({ kind: 'failed', detail: 'fatal: bad object HEAD' }, noAccess)).toEqual({
        kind: 'alert',
        reasons: ['notAGitRepo'],
        defaultBranch: undefined,
        detail: 'fatal: bad object HEAD',
      });
    });
  });
});
