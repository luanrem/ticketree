import { describe, expect, it } from 'vitest';
import { NO_OPEN_REQUESTS, planOpenRequests, openRequestFailed, type OpenRequests } from './git-open-requests.ts';

const A = '/workspace/z-tickets/ACME-1/ACME-2/web-app';
const B = '/workspace/z-tickets/ACME-1/ACME-3/billing-api';
const C = '/workspace/z-tickets/ACME-4/ACME-5/shared-types';

/** Asks the rule for each list in turn, as the readings of the tree do, and gives what it asked for after each one. */
function readings(...lists: string[][]): string[][] {
  let state: OpenRequests = NO_OPEN_REQUESTS;
  return lists.map((list) => {
    const plan = planOpenRequests(list, state);
    state = plan.state;
    return plan.paths;
  });
}

describe('the worktrees to ask the VS Code Git to open', () => {
  it('asks for every worktree of the first reading, in the order of the list', () => {
    expect(readings([A, B, C])).toEqual([[A, B, C]]);
  });

  it('asks for nothing when the first reading has no worktree', () => {
    expect(readings([])).toEqual([[]]);
  });

  it('does not ask again for the same worktrees', () => {
    expect(readings([A, B], [A, B], [B, A])).toEqual([[A, B], [], []]);
  });

  it('asks only for the worktree that is new in the list', () => {
    expect(readings([A], [A, B], [A, B, C])).toEqual([[A], [B], [C]]);
  });

  it('asks for nothing when a worktree leaves the list', () => {
    expect(readings([A, B], [A])).toEqual([[A, B], []]);
  });

  it('asks again for a worktree that left the list and came back in the same folder', () => {
    expect(readings([A, B], [A], [A, B])).toEqual([[A, B], [], [B]]);
  });

  it('asks again for a worktree that left the list and came back, as often as it does', () => {
    expect(readings([A], [], [A], [], [A])).toEqual([[A], [], [A], [], [A]]);
  });

  it('asks for as many worktrees as the list has', () => {
    const many = Array.from({ length: 200 }, (_, index) => `/workspace/z-tickets/ACME-1/ACME-${index}/web-app`);
    expect(readings(many)[0]).toEqual(many);
  });

  it('does not ask for a worktree whose request failed, in the same list or in a later one', () => {
    const first = planOpenRequests([A, B], NO_OPEN_REQUESTS);
    const failed = openRequestFailed(first.state, A);
    expect(planOpenRequests([A, B, C], failed).paths).toEqual([C]);
  });

  it('does not ask again for a worktree whose request failed, even after it left the list and came back', () => {
    const first = planOpenRequests([A, B], NO_OPEN_REQUESTS);
    let state = openRequestFailed(first.state, A);
    state = planOpenRequests([B], state).state;
    expect(planOpenRequests([A, B], state).paths).toEqual([]);
  });

  it('remembers a failure that comes after the worktree left the list', () => {
    const first = planOpenRequests([A, B], NO_OPEN_REQUESTS);
    const left = planOpenRequests([B], first.state).state;
    const failed = openRequestFailed(left, A);
    expect(planOpenRequests([A, B], failed).paths).toEqual([]);
  });

  it('keeps asking for the worktrees whose request did not fail', () => {
    const first = planOpenRequests([A, B], NO_OPEN_REQUESTS);
    const failed = openRequestFailed(first.state, A);
    const left = planOpenRequests([A], failed).state;
    expect(planOpenRequests([A, B], left).paths).toEqual([B]);
  });
});
