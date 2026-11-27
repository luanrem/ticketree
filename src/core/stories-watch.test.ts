import { describe, expect, it } from 'vitest';
import { globMatches } from '../../sim/vscode/glob.ts';
import { DEFAULT_STORIES_SETTINGS } from './settings.ts';
import { storiesWatchPattern } from './stories-watch.ts';

const watches = (path: string, settings = DEFAULT_STORIES_SETTINGS): boolean => globMatches(storiesWatchPattern(settings), path);

describe('the pattern of the Stories folder watcher', () => {
  it.each([
    ['a Story folder', 'z-tickets/ACME-100'],
    ['the issue file of a Story', 'z-tickets/ACME-100/ticket.md'],
    ['a Sub-task folder', 'z-tickets/ACME-100/ACME-101'],
    ['the issue file of a Sub-task', 'z-tickets/ACME-100/ACME-101/ticket.md'],
    ['a folder inside a Sub-task, where a worktree goes', 'z-tickets/ACME-100/ACME-101/billing-api'],
    ['the .git entry of a worktree', 'z-tickets/ACME-100/ACME-101/billing-api/.git'],
    ['the plan folder of a Sub-task', 'z-tickets/ACME-100/ACME-101/tickets'],
    ['a plan ticket of a Sub-task', 'z-tickets/ACME-100/ACME-101/tickets/01-late-fee.md'],
    ['a plan ticket of a Story', 'z-tickets/ACME-100/tickets/01-late-fee.md'],
    ['a folder that is not a Story, which Other folders lists', 'z-tickets/scratch'],
  ])('covers %s', (_what, path) => {
    expect(watches(path)).toBe(true);
  });

  it.each([
    ['a code file in a worktree', 'z-tickets/ACME-100/ACME-101/billing-api/src/index.ts'],
    ['a file at the top of a worktree other than .git', 'z-tickets/ACME-100/ACME-101/billing-api/package.json'],
    ['the inside of the .git folder of a worktree', 'z-tickets/ACME-100/ACME-101/billing-api/.git/index'],
    ['a file next to the Stories folder', 'src/index.ts'],
    ['a folder with a name that starts like the Stories folder', 'z-tickets-old/ACME-100'],
  ])('leaves out %s', (_what, path) => {
    expect(watches(path)).toBe(false);
  });

  it('follows the Stories folder and the plan folder of the settings', () => {
    const settings = { ...DEFAULT_STORIES_SETTINGS, storiesFolder: 'work/stories', planFolder: 'plan' };
    expect(watches('work/stories/ACME-100/ACME-101/plan/01-late-fee.md', settings)).toBe(true);
    expect(watches('work/stories/ACME-100/ACME-101/tickets/01-late-fee.md', settings)).toBe(false);
    expect(watches('z-tickets/ACME-100', settings)).toBe(false);
  });
});
