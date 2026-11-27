import { describe, expect, it } from 'vitest';
import { resolveStoriesSettings } from './settings.ts';

describe('resolveStoriesSettings', () => {
  it('uses the defaults when nothing is set', () => {
    expect(resolveStoriesSettings({})).toEqual({ storiesFolder: 'z-tickets', storyIssueTypes: ['Story'], planFolder: 'tickets', repoMarker: '**Repo:**' });
  });

  it('keeps the values the user set', () => {
    expect(resolveStoriesSettings({ storiesFolder: 'work', storyIssueTypes: ['Epic', 'Story'], planFolder: 'plan', repoMarker: 'Repository:' })).toEqual({
      storiesFolder: 'work',
      storyIssueTypes: ['Epic', 'Story'],
      planFolder: 'plan',
      repoMarker: 'Repository:',
    });
  });

  it('falls back to the defaults for values of the wrong type or empty', () => {
    expect(resolveStoriesSettings({ storiesFolder: 7, storyIssueTypes: 'Story', planFolder: '  ', repoMarker: '' })).toEqual({
      storiesFolder: 'z-tickets',
      storyIssueTypes: ['Story'],
      planFolder: 'tickets',
      repoMarker: '**Repo:**',
    });
  });

  it('drops the entries of the type list that are not text', () => {
    expect(resolveStoriesSettings({ storyIssueTypes: ['Task', 3, null] }).storyIssueTypes).toEqual(['Task']);
  });
});
