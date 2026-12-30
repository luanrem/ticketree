import { beforeEach, describe, expect, it } from 'vitest';
import { EXAMPLE_WORKTREES } from '../../sim/ports/example-worktrees.ts';
import { host } from '../../sim/vscode/host.ts';
import type { WorktreeState } from '../core/worktree-state.ts';
import { guardsOf, type GuardWindow } from './click-guards.ts';
import { createNoAccessStates } from './no-access.ts';
import { createRunningStates } from './running.ts';
import { createUnshallowingStates } from './unshallowing.ts';

const TARGET = { worktree: '/workspace/z-tickets/ACME-200/ACME-201/web-app', repo: 'web-app' };
const OTHER = { worktree: '/workspace/z-tickets/ACME-100/ACME-101/billing-api', repo: 'billing-api' };
const OTHER_REPO = { worktree: '/workspace/z-tickets/ACME-200/ACME-202/shared-types', repo: 'shared-types' };

let window: GuardWindow;

beforeEach(() => {
  host.reset();
  const context = host.createContext();
  window = { running: createRunningStates(context), noAccess: createNoAccessStates(context), unshallowing: createUnshallowingStates(context) };
});

const readState = (): WorktreeState => {
  const status = EXAMPLE_WORKTREES[0]?.status;
  if (status === undefined) throw new Error('no example worktree');
  return { status, preview: undefined };
};

describe('the guards of a button that runs an action on a worktree', () => {
  it('takes the worktree for the click of a button', () => {
    expect(guardsOf(window, TARGET, 'commit', new Set()).claim()).toBe(true);
  });

  it('refuses a second click of the same button on the worktree until the first is released', () => {
    const clicks = new Set<string>();
    guardsOf(window, TARGET, 'commit', clicks).claim();
    expect(guardsOf(window, TARGET, 'commit', clicks).claim()).toBe(false);
  });

  it('takes the worktree again once the click is released', () => {
    const clicks = new Set<string>();
    const first = guardsOf(window, TARGET, 'commit', clicks);
    first.claim();
    first.release();
    expect(guardsOf(window, TARGET, 'commit', clicks).claim()).toBe(true);
  });

  it('takes another worktree while the first is held by the same button', () => {
    const clicks = new Set<string>();
    guardsOf(window, TARGET, 'commit', clicks).claim();
    expect(guardsOf(window, OTHER, 'commit', clicks).claim()).toBe(true);
  });

  it('lets two buttons, each with its own clicks, hold the same worktree', () => {
    expect([guardsOf(window, TARGET, 'commit', new Set()).claim(), guardsOf(window, TARGET, 'push', new Set()).claim()]).toEqual([true, true]);
  });

  it('is not busy with nothing running', () => {
    expect(guardsOf(window, TARGET, 'push', new Set()).busy()).toBe(false);
  });

  it('is busy with an action running on the worktree', () => {
    window.running.start(TARGET.worktree, 'pull');
    expect(guardsOf(window, TARGET, 'push', new Set()).busy()).toBe(true);
  });

  it('is not busy again once the action running on the worktree finishes', () => {
    window.running.start(TARGET.worktree, 'pull');
    window.running.finish(TARGET.worktree);
    expect(guardsOf(window, TARGET, 'push', new Set()).busy()).toBe(false);
  });

  it('is busy with the repo in unshallowing', () => {
    window.unshallowing.start(TARGET.repo);
    expect(guardsOf(window, TARGET, 'push', new Set()).busy()).toBe(true);
  });

  it('is not busy for an action that runs on a worktree of another repo', () => {
    window.running.start(OTHER_REPO.worktree, 'pull');
    expect(guardsOf(window, TARGET, 'push', new Set()).busy()).toBe(false);
  });

  it('puts the worktree in running with the action of the button', () => {
    const guards = guardsOf(window, TARGET, 'push', new Set());
    expect(guards.start(readState())).toBe(true);
    expect(window.running.all().get(TARGET.worktree)).toBe('push');
  });

  it('keeps the reading and the no access of its repo while the worktree runs', () => {
    window.noAccess.fetched({ name: TARGET.repo, folder: '/workspace/web-app' }, { kind: 'failed', detail: 'denied', output: 'denied' });
    const state = readState();
    guardsOf(window, TARGET, 'push', new Set()).start(state);
    expect(window.running.held().get(TARGET.worktree)).toEqual({ state, noAccess: { folder: '/workspace/web-app', detail: 'denied', output: 'denied' } });
  });

  it('takes the worktree out of running at the finish', () => {
    const guards = guardsOf(window, TARGET, 'push', new Set());
    guards.start(readState());
    guards.finish();
    expect(window.running.all().has(TARGET.worktree)).toBe(false);
  });

  it('drops what it kept of the worktree at the finish', () => {
    const guards = guardsOf(window, TARGET, 'push', new Set());
    guards.start(readState());
    guards.finish();
    expect(window.running.held().has(TARGET.worktree)).toBe(false);
  });

  it('does not start on a worktree where an action already runs', () => {
    window.running.start(TARGET.worktree, 'pull');
    expect(guardsOf(window, TARGET, 'commit', new Set()).start(readState())).toBe(false);
  });

  it('keeps the action that already runs when it does not start', () => {
    window.running.start(TARGET.worktree, 'pull');
    guardsOf(window, TARGET, 'commit', new Set()).start(readState());
    expect(window.running.all().get(TARGET.worktree)).toBe('pull');
  });

  it('starts with no reading', () => {
    expect(guardsOf(window, TARGET, 'update', new Set()).start(undefined)).toBe(true);
    expect(window.running.all().get(TARGET.worktree)).toBe('update');
  });

  it('keeps nothing for the file item when it starts with no reading', () => {
    guardsOf(window, TARGET, 'update', new Set()).start(undefined);
    expect(window.running.held().has(TARGET.worktree)).toBe(false);
  });
});
