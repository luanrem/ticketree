import { describe, expect, it } from 'vitest';
import { resolveStoriesSettings } from './settings.ts';

describe('resolveStoriesSettings', () => {
  it('uses the defaults when nothing is set', () => {
    expect(resolveStoriesSettings({})).toEqual({
      storiesFolder: 'z-tickets',
      storyIssueTypes: ['Story'],
      planFolder: 'tickets',
      repoMarker: '**Repo:**',
      doneMarker: '**Done:**',
      blockedByMarker: '**Blocked by:**',
    });
  });

  it('keeps the values the user set', () => {
    expect(
      resolveStoriesSettings({ storiesFolder: 'work', storyIssueTypes: ['Epic', 'Story'], planFolder: 'plan', repoMarker: 'Repository:', doneMarker: '**Completed:**', blockedByMarker: 'Waits for:' }),
    ).toEqual({
      storiesFolder: 'work',
      storyIssueTypes: ['Epic', 'Story'],
      planFolder: 'plan',
      repoMarker: 'Repository:',
      doneMarker: '**Completed:**',
      blockedByMarker: 'Waits for:',
    });
  });

  it('falls back to the defaults for values of the wrong type or empty', () => {
    expect(resolveStoriesSettings({ storiesFolder: 7, storyIssueTypes: 'Story', planFolder: '  ', repoMarker: '', doneMarker: ' ', blockedByMarker: true })).toEqual({
      storiesFolder: 'z-tickets',
      storyIssueTypes: ['Story'],
      planFolder: 'tickets',
      repoMarker: '**Repo:**',
      doneMarker: '**Done:**',
      blockedByMarker: '**Blocked by:**',
    });
  });

  it('falls back to the default done marker when it is empty, only spaces or not text, and so does the blocked-by marker', () => {
    for (const value of ['', '   ', 7, null, ['**Done:**']]) {
      expect(resolveStoriesSettings({ doneMarker: value, blockedByMarker: value })).toMatchObject({ doneMarker: '**Done:**', blockedByMarker: '**Blocked by:**' });
    }
  });

  it('drops the entries of the type list that are not text', () => {
    expect(resolveStoriesSettings({ storyIssueTypes: ['Task', 3, null] }).storyIssueTypes).toEqual(['Task']);
  });
});
