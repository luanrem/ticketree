import { describe, expect, it } from 'vitest';
import { createAwaitingPr } from './awaiting-pr.ts';

describe('the worktrees awaiting the pull request they opened the page for', () => {
  it('asks about nothing when no page was opened', () => {
    expect(createAwaitingPr().windowReturned()).toEqual([]);
  });

  it('asks about the one worktree whose page was opened', () => {
    const awaiting = createAwaitingPr();
    awaiting.pageOpened('/workspace/ACME-202/shared-types');
    expect(awaiting.windowReturned()).toEqual(['/workspace/ACME-202/shared-types']);
  });

  it('asks about the two worktrees whose pages were opened before the window came back, in the order of the clicks', () => {
    const awaiting = createAwaitingPr();
    awaiting.pageOpened('/workspace/ACME-202/shared-types');
    awaiting.pageOpened('/workspace/ACME-201/web-app');
    expect(awaiting.windowReturned()).toEqual(['/workspace/ACME-202/shared-types', '/workspace/ACME-201/web-app']);
  });

  it('asks once about a worktree whose page was opened twice', () => {
    const awaiting = createAwaitingPr();
    awaiting.pageOpened('/workspace/ACME-202/shared-types');
    awaiting.pageOpened('/workspace/ACME-202/shared-types');
    expect(awaiting.windowReturned()).toEqual(['/workspace/ACME-202/shared-types']);
  });

  it('asks about nothing the second time the window comes back', () => {
    const awaiting = createAwaitingPr();
    awaiting.pageOpened('/workspace/ACME-202/shared-types');
    awaiting.windowReturned();
    expect(awaiting.windowReturned()).toEqual([]);
  });

  it('asks again about a worktree whose page was opened again after the window came back', () => {
    const awaiting = createAwaitingPr();
    awaiting.pageOpened('/workspace/ACME-202/shared-types');
    awaiting.windowReturned();
    awaiting.pageOpened('/workspace/ACME-202/shared-types');
    expect(awaiting.windowReturned()).toEqual(['/workspace/ACME-202/shared-types']);
  });
});
