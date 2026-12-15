import { describe, expect, it } from 'vitest';
import manifest from '../../package.json';
import { paletteCommands, titleActions } from '../../sim/host/manifest.ts';
import { evaluateWhen } from '../../sim/host/when.ts';
import { ADD_STORY } from '../core/add-story.ts';
import { ADD_EXISTING_SUBTASK } from '../core/add-subtask.ts';
import { COMPARE_COPY, COMPARE_WITH_REFERENCE, OPEN_COPY, OPEN_IN_REFERENCE, REFERENCE_COPY_KEY } from '../core/copy-target.ts';
import { SET_DOC_LINK } from '../core/doc-links.ts';
import { OPEN_DIFF } from '../core/file-diff.ts';
import { INSTALL, INSTALL_COMMANDS_SETTING } from '../core/install.ts';
import { OPEN_IN_JIRA, OPEN_LINK } from '../core/issue-link.ts';
import { DIAGNOSE } from '../core/no-access.ts';
import { PULL } from '../core/pull.ts';
import { RESTRICTED_MODE_NOTICE } from '../core/restricted-mode.ts';
import { DEFAULT_STORIES_SETTINGS } from '../core/settings.ts';
import { DEFAULT_BRANCH_NAME_TEMPLATE } from '../core/branch-name.ts';
import { START } from '../core/start-subtask.ts';
import { STORY_COLORS, storyColorId } from '../core/story-colors.ts';
import { SYNC_ALL, SYNC_STORY, SYNC_SUBTASK } from '../core/sync-repos.ts';
import { UNSHALLOW } from '../core/unshallow.ts';
import { ADD_EXTRA_REPO } from '../core/add-extra-repo.ts';

const properties = manifest.contributes.configuration.properties as Record<string, { default?: unknown; type?: string; description?: string }>;

/** The buttons of the rows. */
const buttons = (): { command: string; when?: string; group?: string }[] =>
  (manifest.contributes as { menus?: Record<string, { command: string; when?: string; group?: string }[]> }).menus?.['view/item/context'] ?? [];

const viewsWelcome = (): { view: string; contents: string; when?: string }[] => manifest.contributes.viewsWelcome;
const welcomeOf = (view: string, when: string) => viewsWelcome().filter((entry) => entry.view === view && entry.when === when);

describe('the manifest', () => {
  it('does not declare the Git of VS Code, or any other extension, as a dependency or as part of a pack, so that it turns on without it', () => {
    expect(manifest).not.toHaveProperty('extensionDependencies');
    expect(manifest).not.toHaveProperty('extensionPack');
  });

  it('declares a Ticketree container on the activity bar with the extension icon', () => {
    expect(manifest.contributes.viewsContainers.activitybar).toEqual([{ id: 'ticketree', title: 'Ticketree', icon: 'media/ticketree.svg' }]);
  });

  it('declares the Where am I view, the Stories view and the Reference view inside that container, in that order', () => {
    expect(manifest.contributes.views).toEqual({
      ticketree: [
        { id: 'ticketree.whereAmI', name: 'Where am I' },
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

  it('declares for the Reference view the text of an empty view and the button that opens the setting of the list, with no command of the extension, only with the workspace trusted', () => {
    expect(welcomeOf('ticketree.reference', 'isWorkspaceTrusted')).toEqual([
      {
        view: 'ticketree.reference',
        contents: 'No Reference repos configured.\n[Open settings](command:workbench.action.openSettings?%5B%22ticketree.referenceRepos%22%5D)',
        when: 'isWorkspaceTrusted',
      },
    ]);
    const [, link] = /\(command:([^)]*)\)/.exec(welcomeOf('ticketree.reference', 'isWorkspaceTrusted')[0]?.contents ?? '') ?? [];
    const [command, query] = (link ?? '').split('?');
    expect(command).toBe('workbench.action.openSettings');
    expect(JSON.parse(decodeURIComponent(query ?? ''))).toEqual(['ticketree.referenceRepos']);
  });

  it('declares for each of the three views the text of Restricted Mode and, below it, the button that opens the trust screen of VS Code, only with the workspace not trusted', () => {
    for (const view of ['ticketree.whereAmI', 'ticketree.stories', 'ticketree.reference']) {
      expect(welcomeOf(view, '!isWorkspaceTrusted'), view).toEqual([
        { view, contents: 'Ticketree is off in Restricted Mode.\n[Manage Workspace Trust](command:workbench.trust.manage)', when: '!isWorkspaceTrusted' },
      ]);
    }
  });

  it('says in the notice of Restricted Mode the same sentence and the same button as the welcome content of the three views', () => {
    for (const view of ['ticketree.whereAmI', 'ticketree.stories', 'ticketree.reference']) {
      const [entry] = welcomeOf(view, '!isWorkspaceTrusted');
      expect(entry?.contents, view).toBe(`${RESTRICTED_MODE_NOTICE.text}\n[${RESTRICTED_MODE_NOTICE.button}](command:${RESTRICTED_MODE_NOTICE.buttonCommand})`);
    }
  });

  it('declares no other welcome content than the Restricted Mode text of the three views and the empty text of the Reference', () => {
    expect(viewsWelcome()).toHaveLength(4);
  });

  it('declares that the extension runs in Restricted Mode with limits, and why the trust matters, with no setting marked as restricted', () => {
    const untrusted = (manifest as { capabilities?: { untrustedWorkspaces?: Record<string, unknown> } }).capabilities?.untrustedWorkspaces;
    expect(untrusted).toEqual({
      supported: 'limited',
      description: 'Ticketree runs git in the repos of this workspace and writes workspace settings.',
    });
    expect(untrusted).not.toHaveProperty('restrictedConfigurations');
  });

  it('turns the extension on when VS Code finishes opening the window, not only when a view is opened', () => {
    expect(manifest.activationEvents).toEqual(['onStartupFinished']);
  });

  it('declares the issue URL base: a text, empty by default, with the description of docs/reference/settings.md', () => {
    expect(properties['ticketree.issueUrlBase']).toEqual({
      type: 'string',
      default: '',
      description: 'The base address of an issue; the key goes at the end. Empty: no link.',
    });
  });

  it('declares the settings of the Stories tree with their defaults', () => {
    expect(properties['ticketree.storiesFolder']?.default).toBe('z-tickets');
    expect(properties['ticketree.storyIssueTypes']?.default).toEqual(['Story']);
    expect(properties['ticketree.plan.folder']?.default).toBe('tickets');
    expect(properties['ticketree.plan.repoMarker']?.default).toBe('**Repo:**');
  });

  it('declares the done marker and the blocked-by marker of a plan ticket as text, with their defaults and descriptions', () => {
    expect(properties['ticketree.plan.doneMarker']).toEqual({
      type: 'string',
      default: '**Done:**',
      description: 'The start of the line that marks a plan ticket as done.',
    });
    expect(properties['ticketree.plan.blockedByMarker']).toEqual({
      type: 'string',
      default: '**Blocked by:**',
      description: 'The start of the line of a plan ticket that says what blocks it.',
    });
  });

  it('declares the template of the name of a new branch: a text, {key}-{slug} by default, with the description of docs/reference/settings.md, the default the core falls back to', () => {
    expect(properties['ticketree.branchNameTemplate']).toEqual({
      type: 'string',
      default: '{key}-{slug}',
      description: 'The name of a new branch: {key} is the whole key of the Sub-task, {slug} the start of its title.',
    });
    expect(DEFAULT_BRANCH_NAME_TEMPLATE).toBe(properties['ticketree.branchNameTemplate']?.default);
  });

  it('declares the install commands: an object of a text by repo name, empty by default, with the description of docs/reference/settings.md', () => {
    expect(properties['ticketree.installCommands']).toEqual({
      type: 'object',
      additionalProperties: { type: 'string' },
      default: {},
      description: 'The install command of each repo, by repo name, in place of the one its lockfile gives. An empty command turns the install of the repo off.',
    });
    expect(INSTALL_COMMANDS_SETTING).toBe('ticketree.installCommands');
  });

  it('declares the defaults the core falls back to', () => {
    expect(DEFAULT_STORIES_SETTINGS).toEqual({
      storiesFolder: properties['ticketree.storiesFolder']?.default,
      storyIssueTypes: properties['ticketree.storyIssueTypes']?.default,
      planFolder: properties['ticketree.plan.folder']?.default,
      repoMarker: properties['ticketree.plan.repoMarker']?.default,
      doneMarker: properties['ticketree.plan.doneMarker']?.default,
      blockedByMarker: properties['ticketree.plan.blockedByMarker']?.default,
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

  it('declares the commands of the buttons, in order: Open diff with the icon diff, Open with go-to-file and Compare with Reference with diff on the rows, then Open in Reference with go-to-file and Compare with Reference with diff at the top of the editor, then Start with play, Install with desktop-download, Pull with repo-pull, Unshallow with cloud-download, Add extra repo… with no icon, then Sync this repo, Sync this Story and Sync all repos, all with sync, Diagnose with question, Open in Jira with no icon, Set doc link… with edit, Open with link-external, Add a Story… with add, and Add existing Sub-task… with add, all with the category Ticketree, and no other command', () => {
    expect((manifest.contributes as { commands?: unknown }).commands).toEqual([
      { command: 'ticketree.openDiff', title: 'Open diff', icon: '$(diff)', category: 'Ticketree' },
      { command: 'ticketree.openCopy', title: 'Open', icon: '$(go-to-file)', category: 'Ticketree' },
      { command: 'ticketree.compareCopy', title: 'Compare with Reference', icon: '$(diff)', category: 'Ticketree' },
      { command: 'ticketree.openInReference', title: 'Open in Reference', icon: '$(go-to-file)', category: 'Ticketree' },
      { command: 'ticketree.compareWithReference', title: 'Compare with Reference', icon: '$(diff)', category: 'Ticketree' },
      { command: 'ticketree.startSubtask', title: 'Start', icon: '$(play)', category: 'Ticketree' },
      { command: 'ticketree.install', title: 'Install', icon: '$(desktop-download)', category: 'Ticketree' },
      { command: 'ticketree.pull', title: 'Pull', icon: '$(repo-pull)', category: 'Ticketree' },
      { command: 'ticketree.unshallow', title: 'Unshallow', icon: '$(cloud-download)', category: 'Ticketree' },
      { command: 'ticketree.addExtraRepo', title: 'Add extra repo…', category: 'Ticketree' },
      { command: 'ticketree.syncSubtask', title: 'Sync this repo', icon: '$(sync)', category: 'Ticketree' },
      { command: 'ticketree.syncStory', title: 'Sync this Story', icon: '$(sync)', category: 'Ticketree' },
      { command: 'ticketree.syncAll', title: 'Sync all repos', icon: '$(sync)', category: 'Ticketree' },
      { command: 'ticketree.diagnose', title: 'Diagnose', icon: '$(question)', category: 'Ticketree' },
      { command: 'ticketree.openInJira', title: 'Open in Jira', category: 'Ticketree' },
      { command: 'ticketree.setDocLink', title: 'Set doc link…', icon: '$(edit)', category: 'Ticketree' },
      { command: 'ticketree.openLink', title: 'Open', icon: '$(link-external)', category: 'Ticketree' },
      { command: 'ticketree.addStory', title: 'Add a Story…', icon: '$(add)', category: 'Ticketree' },
      { command: 'ticketree.addExistingSubtask', title: 'Add existing Sub-task…', icon: '$(add)', category: 'Ticketree' },
    ]);
  });

  it('declares the category Ticketree in every command, the ones that stay out of the command palette too, so that the palette shows each as "Ticketree: title" and a new command that goes there comes with the prefix', () => {
    const commands = (manifest.contributes as { commands: { command: string; category?: string }[] }).commands;
    expect(commands.length).toBeGreaterThan(0);
    for (const { command, category } of commands) expect(category, command).toBe('Ticketree');
  });

  it('declares the commands with the text and the id of the core, so that the row and the manifest name the same commands', () => {
    const commands = (manifest.contributes as { commands: { command: string; title: string }[] }).commands;
    expect(commands.map(({ command, title }) => [command, title])).toEqual([OPEN_DIFF, OPEN_COPY, COMPARE_COPY, OPEN_IN_REFERENCE, COMPARE_WITH_REFERENCE, START, INSTALL, PULL, UNSHALLOW, ADD_EXTRA_REPO, SYNC_SUBTASK, SYNC_STORY, SYNC_ALL, DIAGNOSE, OPEN_IN_JIRA, SET_DOC_LINK, OPEN_LINK, ADD_STORY, ADD_EXISTING_SUBTASK].map(({ command, title }) => [command, title]));
  });

  it('puts Open diff as the one button of a changedFile row in the Stories view', () => {
    expect(buttons().filter((item) => item.command === 'ticketree.openDiff')).toEqual([{ command: 'ticketree.openDiff', when: 'view == ticketree.stories && viewItem == changedFile', group: 'inline' }]);
  });

  it('puts Sync this repo as the button of the kinds of Sub-task with a worktree and no action running, with or without the mark .install, in the Stories view, and as the last of its buttons', () => {
    expect(buttons().filter((item) => item.command === 'ticketree.syncSubtask')).toEqual([
      { command: 'ticketree.syncSubtask', when: 'view == ticketree.stories && viewItem =~ /^subtask(\\.behindRemote|\\.shallow)?(\\.install)?$/', group: 'inline@11' },
    ]);
  });

  it('puts Start as the button of a subtask.noWorktree row, the kind of a Sub-task with no worktree and no action running, in the Stories view, as the first of its buttons', () => {
    expect(buttons().filter((item) => item.command === 'ticketree.startSubtask')).toEqual([{ command: 'ticketree.startSubtask', when: 'view == ticketree.stories && viewItem == subtask.noWorktree', group: 'inline@1' }]);
  });

  it('puts Install as the button of a row with the mark .install, in the Stories view, after Start and before Pull', () => {
    expect(buttons().filter((item) => item.command === 'ticketree.install')).toEqual([{ command: 'ticketree.install', when: 'view == ticketree.stories && viewItem =~ /\\.install$/', group: 'inline@2' }]);
    const group = (command: string): number => Number(buttons().find((item) => item.command === command)?.group?.split('@')[1]);
    expect(group('ticketree.startSubtask')).toBeLessThan(group('ticketree.install'));
    expect(group('ticketree.install')).toBeLessThan(group('ticketree.pull'));
  });

  it('puts Pull as the button of a subtask.behindRemote row, the kind of a Sub-task behind its remote branch, with or without the mark .install, in the Stories view, before Sync this repo', () => {
    expect(buttons().filter((item) => item.command === 'ticketree.pull')).toEqual([{ command: 'ticketree.pull', when: 'view == ticketree.stories && viewItem =~ /^subtask\\.behindRemote(\\.install)?$/', group: 'inline@6' }]);
    const group = (command: string): number => Number(buttons().find((item) => item.command === command)?.group?.split('@')[1]);
    expect(group('ticketree.pull')).toBeLessThan(group('ticketree.syncSubtask'));
  });

  describe('the kinds of Sub-task row each entry of a Sub-task takes, by its when', () => {
    const KINDS = ['subtask', 'subtask.install', 'subtask.behindRemote', 'subtask.behindRemote.install', 'subtask.shallow', 'subtask.shallow.install', 'subtask.noWorktree', 'subtask.running'];
    /** The kinds whose row in the Stories view gets the entry of the command, as VS Code reads its `when`, with a valid issue URL base. */
    const kindsOf = (command: string): string[] =>
      KINDS.filter((viewItem) => buttons().some((item) => item.command === command && evaluateWhen(item.when, { view: 'ticketree.stories', viewItem, 'ticketree.issueUrlBaseValid': true })));

    it.each([
      [INSTALL.command, ['subtask.install', 'subtask.behindRemote.install', 'subtask.shallow.install']],
      [PULL.command, ['subtask.behindRemote', 'subtask.behindRemote.install']],
      [SYNC_SUBTASK.command, ['subtask', 'subtask.install', 'subtask.behindRemote', 'subtask.behindRemote.install', 'subtask.shallow', 'subtask.shallow.install']],
      [UNSHALLOW.command, ['subtask.shallow', 'subtask.shallow.install']],
      [START.command, ['subtask.noWorktree']],
      [ADD_EXTRA_REPO.command, ['subtask', 'subtask.install', 'subtask.behindRemote', 'subtask.behindRemote.install', 'subtask.shallow', 'subtask.shallow.install']],
      [OPEN_IN_JIRA.command, KINDS],
    ])('gives %s to %j', (command, kinds) => {
      expect(kindsOf(command)).toEqual(kinds);
    });

    it('gives no button of a row to subtask.running, the Sub-task whose action is running', () => {
      const inline = buttons().filter((item) => item.group?.startsWith('inline') && evaluateWhen(item.when, { view: 'ticketree.stories', viewItem: 'subtask.running' }));
      expect(inline).toEqual([]);
    });
  });

  it('puts Sync this Story as the first button of a story row in the Stories view', () => {
    expect(buttons().filter((item) => item.command === 'ticketree.syncStory')).toEqual([{ command: 'ticketree.syncStory', when: 'view == ticketree.stories && viewItem == story', group: 'inline@1' }]);
  });

  it('puts Add existing Sub-task… as the button of a story row in the Stories view, after Sync this Story, and on no other row', () => {
    expect(buttons().filter((item) => item.command === 'ticketree.addExistingSubtask')).toEqual([
      { command: 'ticketree.addExistingSubtask', when: 'view == ticketree.stories && viewItem == story', group: 'inline@2' },
    ]);
  });

  it('puts Diagnose as the button of a referenceAlert.noAccess row, the kind of a Reference with no access among its reasons, in the Reference view', () => {
    expect(buttons().filter((item) => item.command === 'ticketree.diagnose')).toEqual([{ command: 'ticketree.diagnose', when: 'view == ticketree.reference && viewItem == referenceAlert.noAccess', group: 'inline' }]);
  });

  it('puts Unshallow as the one button of a referenceRepo.shallow row, the kind of a Reference up to date and shallow, in the Reference view, and in the menu of a subtask.shallow row, after Open in Jira, and on no row whose action runs', () => {
    expect(buttons().filter((item) => item.command === 'ticketree.unshallow')).toEqual([
      { command: 'ticketree.unshallow', when: 'view == ticketree.reference && viewItem == referenceRepo.shallow', group: 'inline' },
      { command: 'ticketree.unshallow', when: 'view == ticketree.stories && viewItem =~ /^subtask\\.shallow(\\.install)?$/', group: 'navigation@5' },
    ]);
    const order = (command: string): number => Number(buttons().find((item) => item.command === command && item.when?.includes('ticketree.stories'))?.group?.split('@')[1]);
    expect(order('ticketree.openInJira')).toBeLessThan(order('ticketree.unshallow'));
  });

  it('puts Add extra repo… in the menu of a Sub-task row with a worktree and no action running, after Open in Jira and before Unshallow', () => {
    expect(buttons().filter((item) => item.command === 'ticketree.addExtraRepo')).toEqual([
      { command: 'ticketree.addExtraRepo', when: 'view == ticketree.stories && viewItem =~ /^subtask(\\.behindRemote|\\.shallow)?(\\.install)?$/', group: 'navigation@4' },
    ]);
    const order = (command: string): number => Number(buttons().find((item) => item.command === command && item.when?.includes('ticketree.stories'))?.group?.split('@')[1]);
    expect(order('ticketree.openInJira')).toBeLessThan(order('ticketree.addExtraRepo'));
    expect(order('ticketree.addExtraRepo')).toBeLessThan(order('ticketree.unshallow'));
  });

  it('puts Open in Jira in the menu of every kind of Sub-task row in the Stories view, out of the buttons of the row, only when the context key says the issue URL base is valid', () => {
    expect(buttons().filter((item) => item.command === 'ticketree.openInJira')).toEqual([
      { command: 'ticketree.openInJira', when: 'view == ticketree.stories && viewItem =~ /^subtask/ && ticketree.issueUrlBaseValid', group: 'navigation@2' },
    ]);
  });

  it('puts Set doc link… as the one button of a docLink row in the Stories view', () => {
    expect(buttons().filter((item) => item.command === 'ticketree.setDocLink')).toEqual([{ command: 'ticketree.setDocLink', when: 'view == ticketree.stories && viewItem == docLink', group: 'inline' }]);
  });

  it('puts Open as the one button of a pr row, the kind of a Sub-task branch with a pull request, in the Stories view, and on no pr.none or pr.noAccess row', () => {
    expect(buttons().filter((item) => item.command === 'ticketree.openLink')).toEqual([{ command: 'ticketree.openLink', when: 'view == ticketree.stories && viewItem == pr', group: 'inline' }]);
  });

  it('puts Add a Story… and then Sync all repos in the title of the Stories view, in the group navigation, Add a Story… only with the workspace trusted, and nothing else in the title of a view', () => {
    const menus = (manifest.contributes as { menus?: Record<string, { command: string; when?: string; group?: string }[]> }).menus;
    expect(menus?.['view/title']).toEqual([
      { command: 'ticketree.addStory', when: 'view == ticketree.stories && isWorkspaceTrusted', group: 'navigation@1' },
      { command: 'ticketree.syncAll', when: 'view == ticketree.stories', group: 'navigation@2' },
    ]);
  });

  it('shows the button add, Add a Story…, before the button sync, Sync all repos, in the title of the Stories view, with the workspace trusted', () => {
    expect(titleActions(manifest, 'ticketree.stories', { isWorkspaceTrusted: true })).toEqual([
      { command: 'ticketree.addStory', title: 'Add a Story…', icon: 'add' },
      { command: 'ticketree.syncAll', title: 'Sync all repos', icon: 'sync' },
    ]);
  });

  it('offers Add a Story… in the command palette as Ticketree: Add a Story…, with the workspace trusted', () => {
    expect(paletteCommands(manifest, { isWorkspaceTrusted: true }).filter((action) => action.command === 'ticketree.addStory')).toEqual([
      { command: 'ticketree.addStory', title: 'Ticketree: Add a Story…', icon: 'add' },
    ]);
  });

  it('hides the button Add a Story… and its command in the palette in Restricted Mode, with the workspace not trusted, and keeps the button sync, Sync all repos, and its command in the palette', () => {
    expect(titleActions(manifest, 'ticketree.stories', { isWorkspaceTrusted: false })).toEqual([{ command: 'ticketree.syncAll', title: 'Sync all repos', icon: 'sync' }]);
    const palette = paletteCommands(manifest, { isWorkspaceTrusted: false }).map((action) => action.title);
    expect(palette).toContain('Ticketree: Sync all repos');
    expect(palette).not.toContain('Ticketree: Add a Story…');
  });

  it('puts Open and then Compare with Reference as the buttons of the copies in the Where am I view: Open in both kinds of copy, and Compare only in the copy that has a Reference to compare with', () => {
    expect(buttons().filter((item) => item.command === 'ticketree.openCopy' || item.command === 'ticketree.compareCopy')).toEqual([
      { command: 'ticketree.openCopy', when: 'view == ticketree.whereAmI && viewItem =~ /^(copySubtask|copyReference)/', group: 'inline@1' },
      { command: 'ticketree.compareCopy', when: 'view == ticketree.whereAmI && viewItem == copySubtask', group: 'inline@2' },
    ]);
  });

  it('keeps the commands that need a row out of the command palette, offers the two of the top of the editor only when the context key says they apply, Add a Story… only with the workspace trusted, and leaves Sync all repos in it with no rule', () => {
    const menus = (manifest.contributes as { menus?: Record<string, { command: string; when?: string }[]> }).menus;
    expect(menus?.commandPalette).toEqual([
      { command: 'ticketree.openDiff', when: 'false' },
      { command: 'ticketree.openCopy', when: 'false' },
      { command: 'ticketree.compareCopy', when: 'false' },
      { command: 'ticketree.startSubtask', when: 'false' },
      { command: 'ticketree.install', when: 'false' },
      { command: 'ticketree.pull', when: 'false' },
      { command: 'ticketree.syncSubtask', when: 'false' },
      { command: 'ticketree.syncStory', when: 'false' },
      { command: 'ticketree.diagnose', when: 'false' },
      { command: 'ticketree.unshallow', when: 'false' },
      { command: 'ticketree.addExtraRepo', when: 'false' },
      { command: 'ticketree.openInJira', when: 'false' },
      { command: 'ticketree.setDocLink', when: 'false' },
      { command: 'ticketree.openLink', when: 'false' },
      { command: 'ticketree.addExistingSubtask', when: 'false' },
      { command: 'ticketree.openInReference', when: REFERENCE_COPY_KEY },
      { command: 'ticketree.compareWithReference', when: REFERENCE_COPY_KEY },
      { command: 'ticketree.addStory', when: 'isWorkspaceTrusted' },
    ]);
  });

  it('keeps every command that is a button of a row out of the command palette, so that a new button that forgets the rule breaks this test', () => {
    const menus = (manifest.contributes as { menus?: Record<string, { command: string; when?: string }[]> }).menus;
    const hidden = new Set((menus?.commandPalette ?? []).filter((entry) => entry.when === 'false').map((entry) => entry.command));
    const buttonCommands = [...new Set(buttons().map((item) => item.command))];
    expect(buttonCommands.length).toBeGreaterThan(0);
    expect(buttonCommands.filter((command) => !hidden.has(command))).toEqual([]);
  });

  it('puts Open in Reference and then Compare with Reference at the top of the editor, in the group navigation, when the context key says the active file is in the Reference', () => {
    const menus = (manifest.contributes as { menus?: Record<string, { command: string; when?: string; group?: string }[]> }).menus;
    expect(menus?.['editor/title']).toEqual([
      { command: 'ticketree.openInReference', when: REFERENCE_COPY_KEY, group: 'navigation@1' },
      { command: 'ticketree.compareWithReference', when: REFERENCE_COPY_KEY, group: 'navigation@2' },
    ]);
  });

  it('declares no menu other than the buttons of the rows, the buttons in the title of a view, the buttons at the top of the editor and the palette rule', () => {
    expect(Object.keys((manifest.contributes as { menus?: object }).menus ?? {}).sort()).toEqual(['commandPalette', 'editor/title', 'view/item/context', 'view/title']);
  });

  it('defines no keyboard shortcut', () => {
    expect((manifest.contributes as { keybindings?: unknown }).keybindings).toBeUndefined();
  });
});
