import { beforeEach, describe, expect, it } from 'vitest';
import { EXAMPLE_WORKTREES } from '../../sim/ports/example-worktrees.ts';
import { host } from '../../sim/vscode/host.ts';
import type { WorktreeState } from '../core/worktree-state.ts';
import { guardsOf, type GuardWindow } from './click-guards.ts';
import { createNoAccessStates } from './no-access.ts';
import { createRunningStates } from './running.ts';
import { createUnshallowingStates } from './unshallowing.ts';

const TARGET = { worktree: '/workspace/z-tickets/ACME-200/ACME-201/web-app', repo: 'web-app' };
const OTHER = { worktree: '/workspace/z-tickets/ACME-200/ACME-202/web-app', repo: 'web-app' };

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
  it('takes the worktree for a click, refuses a second one of the same button on it until the first is released, and takes no other worktree', () => {
    const clicks = new Set<string>();
    const first = guardsOf(window, TARGET, 'commit', clicks);
    expect([first.claim(), guardsOf(window, TARGET, 'commit', clicks).claim(), guardsOf(window, OTHER, 'commit', clicks).claim()]).toEqual([true, false, true]);
    first.release();
    expect(guardsOf(window, TARGET, 'commit', clicks).claim()).toBe(true);
  });

  it('lets two buttons, each with its own clicks, hold the same worktree', () => {
    expect([guardsOf(window, TARGET, 'commit', new Set()).claim(), guardsOf(window, TARGET, 'push', new Set()).claim()]).toEqual([true, true]);
  });

  it('is not busy with nothing running, is busy with an action running on the worktree, and is busy with the repo in unshallowing', () => {
    const guards = guardsOf(window, TARGET, 'push', new Set());
    expect(guards.busy()).toBe(false);
    window.running.start(TARGET.worktree, 'pull');
    expect(guards.busy()).toBe(true);
    window.running.finish(TARGET.worktree);
    expect(guards.busy()).toBe(false);
    window.unshallowing.start(TARGET.repo);
    expect(guards.busy()).toBe(true);
  });

  it('is not busy for an action that runs on another worktree of another repo', () => {
    window.running.start('/workspace/z-tickets/ACME-200/ACME-202/api', 'pull');
    expect(guardsOf(window, TARGET, 'push', new Set()).busy()).toBe(false);
  });

  it('puts the worktree in running with the action of the button, keeping the reading and the no access of its repo, and takes it out at the finish', () => {
    window.noAccess.fetched({ name: TARGET.repo, folder: '/workspace/web-app' }, { kind: 'failed', detail: 'denied', output: 'denied' });
    const state = readState();
    const guards = guardsOf(window, TARGET, 'push', new Set());
    expect(guards.start(state)).toBe(true);
    expect(window.running.all().get(TARGET.worktree)).toBe('push');
    expect(window.running.held().get(TARGET.worktree)).toEqual({ state, noAccess: { folder: '/workspace/web-app', detail: 'denied', output: 'denied' } });
    guards.finish();
    expect([window.running.all().has(TARGET.worktree), window.running.held().has(TARGET.worktree)]).toEqual([false, false]);
  });

  it('does not start on a worktree where an action already runs, and keeps that action', () => {
    window.running.start(TARGET.worktree, 'pull');
    expect(guardsOf(window, TARGET, 'commit', new Set()).start(readState())).toBe(false);
    expect(window.running.all().get(TARGET.worktree)).toBe('pull');
  });

  it('starts with no reading, and then keeps nothing for the file item', () => {
    expect(guardsOf(window, TARGET, 'update', new Set()).start(undefined)).toBe(true);
    expect([window.running.all().get(TARGET.worktree), window.running.held().has(TARGET.worktree)]).toEqual(['update', false]);
  });
});
