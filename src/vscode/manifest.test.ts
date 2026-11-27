import { describe, expect, it } from 'vitest';
import manifest from '../../package.json';
import { DEFAULT_STORIES_SETTINGS } from '../core/settings.ts';

const properties = manifest.contributes.configuration.properties as Record<string, { default?: unknown; type?: string; description?: string }>;

describe('the manifest', () => {
  it('declares a Ticketree container on the activity bar with the extension icon', () => {
    expect(manifest.contributes.viewsContainers.activitybar).toEqual([{ id: 'ticketree', title: 'Ticketree', icon: 'media/ticketree.svg' }]);
  });

  it('declares the Stories view inside that container', () => {
    expect(manifest.contributes.views).toEqual({ ticketree: [{ id: 'ticketree.stories', name: 'Stories' }] });
  });

  it('declares the settings of the Stories tree with their defaults', () => {
    expect(properties['ticketree.storiesFolder']?.default).toBe('z-tickets');
    expect(properties['ticketree.storyIssueTypes']?.default).toEqual(['Story']);
    expect(properties['ticketree.plan.folder']?.default).toBe('tickets');
    expect(properties['ticketree.plan.repoMarker']?.default).toBe('**Repo:**');
  });

  it('declares the defaults the core falls back to', () => {
    expect(DEFAULT_STORIES_SETTINGS).toEqual({
      storiesFolder: properties['ticketree.storiesFolder']?.default,
      storyIssueTypes: properties['ticketree.storyIssueTypes']?.default,
      planFolder: properties['ticketree.plan.folder']?.default,
      repoMarker: properties['ticketree.plan.repoMarker']?.default,
    });
  });

  it('describes every setting it declares, in English', () => {
    for (const [name, property] of Object.entries(properties)) {
      expect(property.description, name).toMatch(/^[A-Z]/);
    }
  });

  it('declares no command, menu or button yet', () => {
    expect(manifest.contributes).not.toHaveProperty('commands');
    expect(manifest.contributes).not.toHaveProperty('menus');
  });
});
