import { describe, expect, it } from 'vitest';
import manifest from '../../package.json';
import { DEFAULT_STORIES_SETTINGS } from '../core/settings.ts';
import { STORY_COLORS, storyColorId } from '../core/story-colors.ts';

const properties = manifest.contributes.configuration.properties as Record<string, { default?: unknown; type?: string; description?: string }>;

describe('the manifest', () => {
  it('declares a Ticketree container on the activity bar with the extension icon', () => {
    expect(manifest.contributes.viewsContainers.activitybar).toEqual([{ id: 'ticketree', title: 'Ticketree', icon: 'media/ticketree.svg' }]);
  });

  it('declares the Stories view and, after it, the Reference view inside that container', () => {
    expect(manifest.contributes.views).toEqual({
      ticketree: [
        { id: 'ticketree.stories', name: 'Stories' },
        { id: 'ticketree.reference', name: 'Reference' },
      ],
    });
  });

  it('declares the list of Reference repos: a list of texts, empty by default', () => {
    expect(properties['ticketree.referenceRepos']).toEqual({
      type: 'array',
      items: { type: 'string' },
      default: [],
      description: 'The repos that are Reference: names of folders of the workspace root.',
    });
  });

  it('declares for the Reference view the text of an empty view and the button that opens the setting of the list, with no command of the extension', () => {
    expect(manifest.contributes.viewsWelcome).toEqual([
      {
        view: 'ticketree.reference',
        contents: 'No Reference repos configured.\n[Open settings](command:workbench.action.openSettings?%5B%22ticketree.referenceRepos%22%5D)',
      },
    ]);
    const [, link] = /\(command:([^)]*)\)/.exec(manifest.contributes.viewsWelcome[0]?.contents ?? '') ?? [];
    const [command, query] = (link ?? '').split('?');
    expect(command).toBe('workbench.action.openSettings');
    expect(JSON.parse(decodeURIComponent(query ?? ''))).toEqual(['ticketree.referenceRepos']);
  });

  it('turns the extension on when VS Code finishes opening the window, not only when a view is opened', () => {
    expect(manifest.activationEvents).toEqual(['onStartupFinished']);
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

  it('declares the four colors of a Story, with the ids and the values of DESIGN.md for the dark, light and high contrast themes', () => {
    const colors = (manifest.contributes as { colors?: unknown }).colors;
    expect(colors).toEqual([
      { id: 'ticketree.storyBlue', description: 'Story blue', defaults: { dark: '#5AA2FF', light: '#1F6FD6', highContrast: '#5AA2FF', highContrastLight: '#1F6FD6' } },
      { id: 'ticketree.storyPurple', description: 'Story purple', defaults: { dark: '#B691FF', light: '#7A4FD0', highContrast: '#B691FF', highContrastLight: '#7A4FD0' } },
      { id: 'ticketree.storyTeal', description: 'Story teal', defaults: { dark: '#45CFC0', light: '#0B7F74', highContrast: '#45CFC0', highContrastLight: '#0B7F74' } },
      { id: 'ticketree.storyPink', description: 'Story pink', defaults: { dark: '#F58AC6', light: '#B8347F', highContrast: '#F58AC6', highContrastLight: '#B8347F' } },
    ]);
  });

  it('declares a color for each Story color of the core', () => {
    const declared = ((manifest.contributes as { colors?: { id: string }[] }).colors ?? []).map((color) => color.id);
    expect(STORY_COLORS.map(storyColorId)).toEqual(declared);
  });

  it('declares no command, menu or button yet', () => {
    expect(manifest.contributes).not.toHaveProperty('commands');
    expect(manifest.contributes).not.toHaveProperty('menus');
  });
});
