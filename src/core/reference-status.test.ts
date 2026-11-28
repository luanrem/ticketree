import { describe, expect, it } from 'vitest';
import type { ReferenceReading } from './ports.ts';
import { referenceStatus } from './reference-status.ts';

function repo(branch: string | undefined, defaultBranch: string, shallow = false): ReferenceReading {
  return { kind: 'repo', branch: branch === undefined ? { kind: 'detachedHead' } : { kind: 'branch', name: branch }, defaultBranch, shallow };
}

describe('the status of a Reference', () => {
  it('is up to date on the default branch', () => {
    expect(referenceStatus(repo('main', 'main'))).toEqual({ kind: 'upToDate', defaultBranch: 'main', shallow: false });
  });

  it('is up to date on the default branch of a shallow clone, which only says shallow', () => {
    expect(referenceStatus(repo('main', 'main', true))).toEqual({ kind: 'upToDate', defaultBranch: 'main', shallow: true });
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
});
