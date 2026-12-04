import { describe, expect, it } from 'vitest';
import { NO_OPEN_REQUESTS, openFailureLine, planOpenRequests, openRequestFailed, type OpenRequests } from './git-open-requests.ts';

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
    const failed = openRequestFailed(first.state, A).state;
    expect(planOpenRequests([A, B, C], failed).paths).toEqual([C]);
  });

  it('does not ask again for a worktree whose request failed, even after it left the list and came back', () => {
    const first = planOpenRequests([A, B], NO_OPEN_REQUESTS);
    let state = openRequestFailed(first.state, A).state;
    state = planOpenRequests([B], state).state;
    expect(planOpenRequests([A, B], state).paths).toEqual([]);
  });

  it('remembers a failure that comes after the worktree left the list', () => {
    const first = planOpenRequests([A, B], NO_OPEN_REQUESTS);
    const left = planOpenRequests([B], first.state).state;
    const failed = openRequestFailed(left, A).state;
    expect(planOpenRequests([A, B], failed).paths).toEqual([]);
  });

  it('keeps asking for the worktrees whose request did not fail', () => {
    const first = planOpenRequests([A, B], NO_OPEN_REQUESTS);
    const failed = openRequestFailed(first.state, A).state;
    const left = planOpenRequests([A], failed).state;
    expect(planOpenRequests([A, B], left).paths).toEqual([B]);
  });
});

describe('a request that failed', () => {
  it('is new the first time a worktree fails', () => {
    const first = planOpenRequests([A], NO_OPEN_REQUESTS);
    expect(openRequestFailed(first.state, A).isNew).toBe(true);
  });

  it('is not new when the worktree had already failed, so that the line is written once', () => {
    const first = planOpenRequests([A], NO_OPEN_REQUESTS);
    const once = openRequestFailed(first.state, A);
    expect(openRequestFailed(once.state, A).isNew).toBe(false);
  });

  it('keeps the worktree among the failures when it fails again', () => {
    const first = planOpenRequests([A], NO_OPEN_REQUESTS);
    const again = openRequestFailed(openRequestFailed(first.state, A).state, A).state;
    expect(planOpenRequests([A], again).paths).toEqual([]);
  });
});

describe('the line of the output channel for a request that failed', () => {
  it('says the Git extension is off when the extension is not there or is not enabled', () => {
    expect(openFailureLine(A, { kind: 'off' })).toBe(`Could not open ${A} in the Git of VS Code: the Git extension is off`);
  });

  it('says it did not open the repository when it answered with no repository', () => {
    expect(openFailureLine(B, { kind: 'not-opened' })).toBe(`Could not open ${B} in the Git of VS Code: it did not open the repository`);
  });

  it('gives the first line of the error when something threw', () => {
    expect(openFailureLine(C, { kind: 'error', error: new Error('Cannot open it.\n    at somewhere\nsecond line') })).toBe(
      `Could not open ${C} in the Git of VS Code: Cannot open it.`,
    );
  });

  it('gives the first line with text of the error, with no space at its ends', () => {
    expect(openFailureLine(C, { kind: 'error', error: new Error('\r\n  Cannot open it. \r\nsecond line') })).toBe(`Could not open ${C} in the Git of VS Code: Cannot open it.`);
  });

  it('gives the text of an error that is not an Error, and its first line', () => {
    expect(openFailureLine(A, { kind: 'error', error: 'plain text\nmore' })).toBe(`Could not open ${A} in the Git of VS Code: plain text`);
  });

  it('does not end the line with a period of its own', () => {
    for (const failure of [{ kind: 'off' }, { kind: 'not-opened' }] as const) expect(openFailureLine(A, failure).endsWith('.')).toBe(false);
  });
});
