import { describe, expect, it } from 'vitest';
import {
  copiesReadingFailureLine,
  decorationFailureLine,
  editorButtonsContextFailureLine,
  fileItemFailureLine,
  firstRunDoneStoringFailureLine,
  ownedEntriesFolderStoringFailureLine,
  folderDialogFailureLine,
  issueLinkContextFailureLine,
  lastFetchStoringFailureLine,
  noticeFailureLine,
  pathFailureLine,
  progressFailureLine,
  referenceReposReadingFailureLine,
  setupFailureLine,
  storiesFolderReadingFailureLine,
  syncProgressFailureLine,
  updatePickerUnreadableLine,
  workspaceRootReadingFailureLine,
  workspaceSettingsFailureLine,
  worktreeReadingFailureLine,
  worktreesReadingFailureLine,
  worktreesWatchingFailureLine,
} from './output-lines.ts';

const WORKTREE = '/work/z-tickets/ACME-100/ACME-101/billing-api';
const DENIED = 'EACCES: permission denied';

describe('the lines of failure of the output channel', () => {
  it('says the file item could not be shown', () => {
    expect(fileItemFailureLine(DENIED)).toBe('Could not show the file item: EACCES: permission denied');
  });

  it('says which file could not be decorated', () => {
    expect(decorationFailureLine(`${WORKTREE}/src/late-fee.ts`, DENIED)).toBe(
      'Could not decorate /work/z-tickets/ACME-100/ACME-101/billing-api/src/late-fee.ts: EACCES: permission denied',
    );
  });

  it('says the context of the buttons at the top of the editor could not be set', () => {
    expect(editorButtonsContextFailureLine('context refused')).toBe('Could not set the context of the buttons at the top of the editor: context refused');
  });

  it('says the copies of the active file could not be read', () => {
    expect(copiesReadingFailureLine(DENIED)).toBe('Could not read the copies of the active file: EACCES: permission denied');
  });

  it('says the context of Open in Jira could not be set', () => {
    expect(issueLinkContextFailureLine('context refused')).toBe('Could not set the context of Open in Jira: context refused');
  });

  it('says the worktrees could not be read', () => {
    expect(worktreesReadingFailureLine('fatal: not a git repository')).toBe('Could not read the worktrees: fatal: not a git repository');
  });

  it('says which Stories folder could not be read, as in Could not read z-tickets', () => {
    expect(storiesFolderReadingFailureLine('z-tickets', DENIED)).toBe('Could not read z-tickets: EACCES: permission denied');
  });

  it('says the First run, Run setup again or Choose repos… could not finish', () => {
    expect(setupFailureLine('spawn claude EACCES')).toBe('Could not finish the setup: spawn claude EACCES');
  });

  it('says the folder dialog could not be opened', () => {
    expect(folderDialogFailureLine('no dialogs here')).toBe('Could not open the folder dialog: no dialogs here');
  });

  it('says which workspace root could not be read, by its path', () => {
    expect(workspaceRootReadingFailureLine('/work', DENIED)).toBe('Could not read /work: EACCES: permission denied');
  });

  it('says the Reference repos could not be read', () => {
    expect(referenceReposReadingFailureLine(DENIED)).toBe('Could not read the Reference repos: EACCES: permission denied');
  });

  it('says a notice could not be shown', () => {
    expect(noticeFailureLine('window closed')).toBe('Could not show a notice: window closed');
  });

  it('says the settings of the workspace could not be updated', () => {
    expect(workspaceSettingsFailureLine('settings refused')).toBe('Could not update the settings of the workspace: settings refused');
  });

  it('says which worktree the watchers could not read', () => {
    expect(worktreeReadingFailureLine(WORKTREE, 'git failed')).toBe('Could not read the worktree /work/z-tickets/ACME-100/ACME-101/billing-api: git failed');
  });

  it('says the worktrees could not be watched', () => {
    expect(worktreesWatchingFailureLine('too many watchers')).toBe('Could not watch the worktrees: too many watchers');
  });

  it('gives the path of the worktree and the first line of the error', () => {
    expect(pathFailureLine(WORKTREE, 'git reported a conflict without naming a file')).toBe(
      '/work/z-tickets/ACME-100/ACME-101/billing-api: git reported a conflict without naming a file',
    );
  });

  it('gives the path of the worktree and the first line of the error when the status of a worktree could not be read', () => {
    expect(pathFailureLine(WORKTREE, 'fatal: not a git repository (or any of the parent directories): .git')).toBe(
      '/work/z-tickets/ACME-100/ACME-101/billing-api: fatal: not a git repository (or any of the parent directories): .git',
    );
  });

  it('gives the path of the worktree and the first line of the error when git does not give the git folders of a worktree', () => {
    expect(pathFailureLine(WORKTREE, "fatal: cannot change to '/work/z-tickets/ACME-100/ACME-101/billing-api': No such file or directory")).toBe(
      "/work/z-tickets/ACME-100/ACME-101/billing-api: fatal: cannot change to '/work/z-tickets/ACME-100/ACME-101/billing-api': No such file or directory",
    );
  });

  it('says that the First run could not be kept as done, under the key of the workspace state', () => {
    expect(firstRunDoneStoringFailureLine('disk full')).toBe('ticketree.firstRunDone: disk full');
  });

  it('says the Stories folder of the registry could not be kept, under the key of the workspace state', () => {
    expect(ownedEntriesFolderStoringFailureLine('disk full')).toBe('ticketree.ownedEntriesFolder: disk full');
  });

  it('says the time of the last fetch could not be stored, under the key of the workspace state', () => {
    expect(lastFetchStoringFailureLine('disk full')).toBe('ticketree.lastFetch: disk full');
  });

  it('says the Update point of a worktree could not be kept, with the folder of the worktree', () => {
    expect(pathFailureLine('/workspace/z-tickets/ACME-100/ACME-101/billing-api', 'disk full')).toBe('/workspace/z-tickets/ACME-100/ACME-101/billing-api: disk full');
  });

  it('says which view could not open its bar of progress, as in ticketree.stories', () => {
    expect(progressFailureLine('ticketree.stories', 'view not found')).toBe('ticketree.stories: view not found');
  });

  it('says the Sync could not show its progress', () => {
    expect(syncProgressFailureLine('the item is gone')).toBe('Could not show the progress of the Sync: the item is gone');
  });

  it('keeps the line with nothing after the colon for an error with no text', () => {
    expect(noticeFailureLine('')).toBe('Could not show a notice: ');
  });

  it('says the worktree was left out of the Update of the Story because it could not be read, with no full stop', () => {
    expect(updatePickerUnreadableLine('/workspace/z-tickets/ACME-200/ACME-202/shared-types', '200')).toBe(
      '/workspace/z-tickets/ACME-200/ACME-202/shared-types: left out of the Update of Story 200: could not read the worktree',
    );
  });
});

describe('the line of the first line of an error, under the path it came from', () => {
  it('gives the path of a folder and the first line of the error', () => {
    expect(pathFailureLine(WORKTREE, DENIED)).toBe('/work/z-tickets/ACME-100/ACME-101/billing-api: EACCES: permission denied');
  });

  it('gives an address, with no user and no password in it, as the path', () => {
    expect(pathFailureLine('https://example.test/shared-types.git', 'fatal: repository not found')).toBe('https://example.test/shared-types.git: fatal: repository not found');
  });

  it('gives the path and a colon even when the error has no line to say', () => {
    expect(pathFailureLine(WORKTREE, '')).toBe('/work/z-tickets/ACME-100/ACME-101/billing-api: ');
  });
});
