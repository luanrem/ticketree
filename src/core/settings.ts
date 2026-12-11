/** The settings the Stories tree reads. The defaults are the ones in package.json (docs/reference/settings.md). */
export interface StoriesSettings {
  /** The Stories folder, relative to the workspace root. */
  storiesFolder: string;
  /** The issue types that count as a Story. */
  storyIssueTypes: string[];
  /** The folder of the plan tickets, inside a Sub-task. */
  planFolder: string;
  /** The start of the line of a plan ticket that says the repo. */
  repoMarker: string;
  /** The start of the line that marks a plan ticket as done. */
  doneMarker: string;
  /** The start of the line of a plan ticket that says what blocks it. */
  blockedByMarker: string;
}

export const DEFAULT_STORIES_SETTINGS: StoriesSettings = {
  storiesFolder: 'z-tickets',
  storyIssueTypes: ['Story'],
  planFolder: 'tickets',
  repoMarker: '**Repo:**',
  doneMarker: '**Done:**',
  blockedByMarker: '**Blocked by:**',
};

/** Fills what is missing or has the wrong type with the default, so a bad value in settings.json cannot break the tree. */
export function resolveStoriesSettings(raw: { [K in keyof StoriesSettings]?: unknown }): StoriesSettings {
  const text = (value: unknown, fallback: string): string => (typeof value === 'string' && value.trim() !== '' ? value.trim() : fallback);
  const types = Array.isArray(raw.storyIssueTypes) ? raw.storyIssueTypes.filter((type): type is string => typeof type === 'string') : undefined;
  return {
    storiesFolder: text(raw.storiesFolder, DEFAULT_STORIES_SETTINGS.storiesFolder),
    storyIssueTypes: types ?? DEFAULT_STORIES_SETTINGS.storyIssueTypes,
    planFolder: text(raw.planFolder, DEFAULT_STORIES_SETTINGS.planFolder),
    repoMarker: text(raw.repoMarker, DEFAULT_STORIES_SETTINGS.repoMarker),
    doneMarker: text(raw.doneMarker, DEFAULT_STORIES_SETTINGS.doneMarker),
    blockedByMarker: text(raw.blockedByMarker, DEFAULT_STORIES_SETTINGS.blockedByMarker),
  };
}
