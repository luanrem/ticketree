import { describe, expect, it } from 'vitest';
import { UPDATE_POINTS_KEY, updatePointsOf, withUpdatePoint, type UpdatePoint } from './update-point.ts';

const ACME_101 = '/workspace/z-tickets/ACME-100/ACME-101/billing-api';
const ACME_201 = '/workspace/z-tickets/ACME-200/ACME-201/web-app';
const DONE = { branch: 'ACME-101-late-fee', before: '4a1d9c2e7b3f5a8d0c6e2b4f9a1d3c5e7b9f0a11', merge: '9c3e5a7b1d2f4a6c8e0b2d4f6a8c0e2b4d6f8a10' };
const WAITING = { branch: 'ACME-201-invoice-filters', before: '2b9c4e7a1d3f5b8c0e2a4d6f8b1c3e5a7d9f0b21', merge: undefined };

describe('the Update points the workspaceState keeps', () => {
  it('are kept under one key of the extension', () => {
    expect(UPDATE_POINTS_KEY).toBe('ticketree.updatePoints');
  });

  it('are read by the path of the worktree: the branch, the commit of before and, once the Update is over, the commit of the merge', () => {
    expect(updatePointsOf({ [ACME_101]: DONE, [ACME_201]: { branch: WAITING.branch, before: WAITING.before } })).toEqual(
      new Map<string, UpdatePoint>([
        [ACME_101, DONE],
        [ACME_201, WAITING],
      ]),
    );
  });

  it.each<[string, unknown]>([
    ['nothing kept', undefined],
    ['a value that is not an object', 'ticketree'],
    ['a list', [DONE]],
  ])('are none for %s', (_name, stored) => {
    expect(updatePointsOf(stored)).toEqual(new Map());
  });

  it('leave out an entry that is not a point, and keep the others', () => {
    const stored = { [ACME_101]: DONE, a: 'point', b: { branch: 'x' }, c: { branch: 'x', before: 1 }, d: { branch: 'x', before: 'y', merge: 2 }, e: null };
    expect(updatePointsOf(stored)).toEqual(new Map([[ACME_101, DONE]]));
  });

  it('give what to keep with the point of a worktree put in, or changed, and the others as they were', () => {
    const before = { [ACME_101]: DONE };
    expect(withUpdatePoint(before, ACME_201, WAITING)).toEqual({ [ACME_101]: DONE, [ACME_201]: { branch: WAITING.branch, before: WAITING.before } });
    expect(withUpdatePoint({ [ACME_201]: WAITING }, ACME_201, { ...WAITING, merge: DONE.merge })).toEqual({ [ACME_201]: { ...WAITING, merge: DONE.merge } });
    expect(before).toEqual({ [ACME_101]: DONE });
  });

  it('give what to keep with the point of a worktree taken out, and nothing at all when it was the last', () => {
    expect(withUpdatePoint({ [ACME_101]: DONE, [ACME_201]: WAITING }, ACME_201, undefined)).toEqual({ [ACME_101]: DONE });
    expect(withUpdatePoint({ [ACME_101]: DONE }, ACME_101, undefined)).toBeUndefined();
  });

  it('drop what is not a point from what they give to keep', () => {
    expect(withUpdatePoint({ [ACME_101]: 'point' }, ACME_201, WAITING)).toEqual({ [ACME_201]: { branch: WAITING.branch, before: WAITING.before } });
  });
});
