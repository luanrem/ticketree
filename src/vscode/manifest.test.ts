import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import manifest from '../../package.json';
import { paletteCommands, titleActions } from '../../sim/host/manifest.ts';
import { evaluateWhen } from '../../sim/host/when.ts';
import { ADD_STORY } from '../core/add-story.ts';
import { ADD_EXISTING_SUBTASK } from '../core/add-subtask.ts';
import { COMPARE_COPY, COMPARE_WITH_REFERENCE, OPEN_COPY, OPEN_IN_REFERENCE, REFERENCE_COPY_KEY } from '../core/copy-target.ts';
import { COMMIT, COPY_COMMIT_COMMAND, DEFAULT_COMMIT_MESSAGE_TEMPLATE } from '../core/commit.ts';
import { SET_DOC_LINK } from '../core/doc-links.ts';
import { SET_TITLE } from '../core/titles.ts';
import { OPEN_DIFF } from '../core/file-diff.ts';
import { CHOOSE_REFERENCE_REPOS, RUN_SETUP_AGAIN } from '../core/first-run.ts';
import { INSTALL, INSTALL_COMMANDS_SETTING } from '../core/install.ts';
import { OPEN_IN_JIRA, OPEN_LINK } from '../core/issue-link.ts';
import { DIAGNOSE } from '../core/no-access.ts';
import { CREATE_PR } from '../core/create-pr.ts';
import { PULL } from '../core/pull.ts';
import { PUSH } from '../core/push.ts';
import { RESTRICTED_MODE_COMMANDS, RESTRICTED_MODE_NOTICE } from '../core/restricted-mode.ts';
import { DEFAULT_STORIES_SETTINGS } from '../core/settings.ts';
import { DEFAULT_BRANCH_NAME_TEMPLATE } from '../core/branch-name.ts';
import { START } from '../core/start-subtask.ts';
import { STORY_COLORS, storyColorId } from '../core/story-colors.ts';
import { SYNC_ALL, SYNC_STORY, SYNC_SUBTASK } from '../core/sync-repos.ts';
import { UNSHALLOW } from '../core/unshallow.ts';
import { ADD_EXTRA_REPO } from '../core/add-extra-repo.ts';
import { UPDATE_STORY } from '../core/update-picker.ts';
import { STORY_MORE } from '../core/story-more.ts';
import { ABORT_UPDATE, FINISH_UPDATE, UNDO_UPDATE, UPDATE } from '../core/update.ts';

const properties = manifest.contributes.configuration.properties as Record<string, { default?: unknown; type?: string; description?: string; scope?: string }>;

const readDoc = (path: string): string => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');

/** A setting as docs/reference/settings.md gives it: its schema in the manifest, with no description, and the feature or backlog file it comes with. */
interface DocumentedSetting {
  readonly name: string;
  readonly schema: Record<string, unknown>;
  readonly comesWith: string;
}

const SCHEMA_OF_TYPE: Record<string, Record<string, unknown>> = {
  texto: { type: 'string' },
  'lista de textos': { type: 'array', items: { type: 'string' } },
  'objeto de nome de repo para texto': { type: 'object', additionalProperties: { type: 'string' } },
  'sim ou não': { type: 'boolean' },
};

const unquote = (cell: string): string | undefined => /^`(.*)`$/.exec(cell)?.[1];

/** The default of a setting as the column "Padrão" writes it: a text in code, JSON in code for a list or an object, `vazio`, `sim` or `não`. */
const readDefault = (name: string, type: string, cell: string): unknown => {
  const code = unquote(cell);
  if (code !== undefined) return type === 'texto' ? code : JSON.parse(code);
  if (cell === 'vazio') return '';
  if (cell === 'sim') return true;
  if (cell === 'não') return false;
  throw new Error(`${name}: the default ${cell} of docs/reference/settings.md is not one the test reads`);
};

/** The cell "Entra com" of a setting: a feature of docs/features with no extension, or a file of docs/backlog with its extension. */
const readComesWith = (name: string, cell: string): string => {
  const comesWith = unquote(cell);
  const features = readdirSync(new URL('../../docs/features', import.meta.url)).map((file) => file.replace(/\.md$/, ''));
  const backlog = readdirSync(new URL('../../docs/backlog', import.meta.url));
  if (comesWith !== undefined && (features.includes(comesWith) || backlog.includes(comesWith))) return comesWith;
  throw new Error(`${name}: ${cell} of docs/reference/settings.md is neither a feature of docs/features with no .md nor a file of docs/backlog`);
};

/** The rows of the table "Configurações" of docs/reference/settings.md, all but the header and the separator. */
const documentedSettings = (): DocumentedSetting[] => {
  const [, section = ''] = /^## Configurações\n([\s\S]*?)^## /m.exec(readDoc('docs/reference/settings.md')) ?? [];
  return section
    .split('\n')
    .filter((row) => row.startsWith('|'))
    .slice(2)
    .map((row) => {
      const cells = row.split('|').slice(1, -1).map((cell) => cell.trim());
      const name = unquote(cells[0] ?? '');
      if (name === undefined) throw new Error(`the name of the row ${row} of docs/reference/settings.md is not in code`);
      const type = cells[1] ?? '';
      const typeSchema = SCHEMA_OF_TYPE[type];
      if (typeSchema === undefined) throw new Error(`${name}: the type ${type} of docs/reference/settings.md is not one the test reads`);
      return { name, schema: { ...typeSchema, default: readDefault(name, type, cells[2] ?? '') }, comesWith: readComesWith(name, cells.at(-1) ?? '') };
    });
};

const documented = (name: string): Record<string, unknown> | undefined => documentedSettings().find((setting) => setting.name === name)?.schema;

/** The features docs/README.md marks as delivered, by the name of their file with no extension. */
const deliveredFeatures = (): string[] =>
  [...readDoc('docs/README.md').matchAll(/^- `docs\/features\/([^`]+)\.md`:.*Estado: entregue\.$/gm)].map(([, feature]) => feature ?? '');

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

  it('declares the list of Reference repos with the type and the default of docs/reference/settings.md', () => {
    expect(properties['ticketree.referenceRepos']).toEqual({
      ...documented('ticketree.referenceRepos'),
      description: 'The repos that are Reference: names of folders of the workspace root.',
    });
  });

  it('declares for the Reference view the text of an empty view and, below it, the button Choose repos…, which opens the picker of Reference repos, only with the workspace trusted', () => {
    expect(welcomeOf('ticketree.reference', 'isWorkspaceTrusted')).toEqual([
      {
        view: 'ticketree.reference',
        contents: 'No Reference repos configured.\n[Choose repos…](command:ticketree.chooseReferenceRepos)',
        when: 'isWorkspaceTrusted',
      },
    ]);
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

  it('declares the issue URL base with the type and the default of docs/reference/settings.md', () => {
    expect(properties['ticketree.issueUrlBase']).toEqual({
      ...documented('ticketree.issueUrlBase'),
      description: 'The base address of an issue; the key goes at the end. Empty: no link.',
    });
  });

  it('declares the settings of the Stories tree with the types and the defaults of docs/reference/settings.md', () => {
    for (const name of ['ticketree.storiesFolder', 'ticketree.storyIssueTypes', 'ticketree.plan.folder', 'ticketree.plan.repoMarker']) {
      expect(properties[name], name).toEqual({ ...documented(name), description: properties[name]?.description });
    }
  });

  it('declares the done marker and the blocked-by marker of a plan ticket with the types and the defaults of docs/reference/settings.md, and their descriptions', () => {
    expect(properties['ticketree.plan.doneMarker']).toEqual({
      ...documented('ticketree.plan.doneMarker'),
      description: 'The start of the line that marks a plan ticket as done.',
    });
    expect(properties['ticketree.plan.blockedByMarker']).toEqual({
      ...documented('ticketree.plan.blockedByMarker'),
      description: 'The start of the line of a plan ticket that says what blocks it.',
    });
  });

  it('declares the template of the name of a new branch with the type and the default of docs/reference/settings.md, the default the core falls back to', () => {
    expect(properties['ticketree.branchNameTemplate']).toEqual({
      ...documented('ticketree.branchNameTemplate'),
      description: 'The name of a new branch: {key} is the whole key of the Sub-task, {slug} the start of its title.',
    });
    expect(DEFAULT_BRANCH_NAME_TEMPLATE).toBe(properties['ticketree.branchNameTemplate']?.default);
  });

  it('declares the template of the suggested commit message with the type and the default of docs/reference/settings.md, the default the core falls back to', () => {
    expect(properties['ticketree.commitMessageTemplate']).toEqual({
      ...documented('ticketree.commitMessageTemplate'),
      description: 'The commit message suggested when the plan has no done line to take it from: {subtaskKey} is the whole key of the Sub-task, {message} stands for nothing.',
    });
    expect(DEFAULT_COMMIT_MESSAGE_TEMPLATE).toBe(properties['ticketree.commitMessageTemplate']?.default);
  });

  it('declares the install commands with the type and the default of docs/reference/settings.md, and a description that says all the document says', () => {
    expect(properties['ticketree.installCommands']).toEqual({
      ...documented('ticketree.installCommands'),
      description:
        'The install command of each repo, by repo name, in place of the one its lockfile gives: { "billing-api": "yarn install --frozen-lockfile && yarn build" }. An empty command, or one of only spaces, turns the install of the repo off. A value that is not a text counts as if the repo were not there. In a repo with its dependencies in git, nothing installs, whatever the value.',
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

  it('declares every setting it declares in docs/reference/settings.md, with the same type and the same default; the scope is not in the table and is checked on its own', () => {
    const rows = documentedSettings();
    for (const [name, property] of Object.entries(properties)) {
      const row = rows.find((setting) => setting.name === name);
      expect(row, `${name} has no row in docs/reference/settings.md`).toBeDefined();
      expect({ ...property, description: undefined, scope: undefined }, name).toEqual({ ...row?.schema, description: undefined, scope: undefined });
    }
  });

  it('declares the scope machine for the own GitHub login alone, so that the settings screen shows it in the User and Remote tabs and not in the Workspace one, and no other scope for any setting', () => {
    const scoped = Object.entries(properties).filter(([, property]) => property.scope !== undefined);
    expect(scoped.map(([name, property]) => [name, property.scope])).toEqual([['ticketree.useOwnGitHubLogin', 'machine']]);
  });

  it('declares the setting of the own GitHub login with the type and the default of docs/reference/settings.md, the scope machine and the description of the feature', () => {
    expect(properties['ticketree.useOwnGitHubLogin']).toEqual({
      ...documented('ticketree.useOwnGitHubLogin'),
      scope: 'machine',
      description: "Use your own gh login for Ticketree's git and gh calls instead of the environment token. Sessions keep the environment token.",
    });
    expect(properties['ticketree.useOwnGitHubLogin']?.default).toBe(false);
  });

  it('declares every setting docs/reference/settings.md gives to a delivered feature, and none of the backlog or of a feature not yet delivered is asked for', () => {
    const delivered = deliveredFeatures();
    expect(delivered).toContain('21-install-and-hooks');
    const asked = documentedSettings().filter((setting) => delivered.includes(setting.comesWith));
    const notDelivered = [...readDoc('docs/README.md').matchAll(/^- `docs\/features\/([^`]+)\.md`:.*Estado: (?!entregue\.$)[^.]+\.$/gm)].map(([, feature]) => feature ?? '');
    expect(notDelivered, 'docs/README.md has no feature that is not delivered').not.toHaveLength(0);
    for (const feature of notDelivered) expect(delivered, feature).not.toContain(feature);
    expect(asked.map((setting) => setting.comesWith).filter((comesWith) => notDelivered.includes(comesWith))).toEqual([]);
    for (const { name } of asked) expect(Object.keys(properties), `${name} is not in the manifest`).toContain(name);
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

  it('declares the commands of the buttons, in order: Open diff with the icon diff, Open with go-to-file and Compare with Reference with diff on the rows, then Open in Reference with go-to-file and Compare with Reference with diff at the top of the editor, then Start with play, Install with desktop-download, Abort update with close, Finish update with check, Undo update with discard, Pull with repo-pull, Update with git-merge, Copy command with copy, Update… with no icon, Unshallow with cloud-download, Add extra repo… with no icon, then Sync this repo, Sync this Story and Sync all repos, all with sync, Diagnose with question, Open in Jira with no icon, Set doc link… with edit, Set title… with no icon, Open with link-external, Add a Story… with add, Add existing Sub-task… with add, then Run setup again and Choose repos…, both with no icon, all with the category Ticketree, and no other command', () => {
    expect((manifest.contributes as { commands?: unknown }).commands).toEqual([
      { command: 'ticketree.openDiff', title: 'Open diff', icon: '$(diff)', category: 'Ticketree' },
      { command: 'ticketree.openCopy', title: 'Open', icon: '$(go-to-file)', category: 'Ticketree' },
      { command: 'ticketree.compareCopy', title: 'Compare with Reference', icon: '$(diff)', category: 'Ticketree' },
      { command: 'ticketree.openInReference', title: 'Open in Reference', icon: '$(go-to-file)', category: 'Ticketree' },
      { command: 'ticketree.compareWithReference', title: 'Compare with Reference', icon: '$(diff)', category: 'Ticketree' },
      { command: 'ticketree.startSubtask', title: 'Start', icon: '$(play)', category: 'Ticketree' },
      { command: 'ticketree.install', title: 'Install', icon: '$(desktop-download)', category: 'Ticketree' },
      { command: 'ticketree.abortUpdate', title: 'Abort update', icon: '$(close)', category: 'Ticketree' },
      { command: 'ticketree.finishUpdate', title: 'Finish update', icon: '$(check)', category: 'Ticketree' },
      { command: 'ticketree.undoUpdate', title: 'Undo update', icon: '$(discard)', category: 'Ticketree' },
      { command: 'ticketree.pull', title: 'Pull', icon: '$(repo-pull)', category: 'Ticketree' },
      { command: 'ticketree.update', title: 'Update', icon: '$(git-merge)', category: 'Ticketree' },
      { command: 'ticketree.commit', title: 'Commit', icon: '$(git-commit)', category: 'Ticketree' },
      { command: 'ticketree.copyCommitCommand', title: 'Copy command', icon: '$(copy)', category: 'Ticketree' },
      { command: 'ticketree.push', title: 'Push', icon: '$(repo-push)', category: 'Ticketree' },
      { command: 'ticketree.updateStory', title: 'Update…', category: 'Ticketree' },
      { command: 'ticketree.storyMore', title: 'More…', icon: '$(ellipsis)', category: 'Ticketree' },
      { command: 'ticketree.unshallow', title: 'Unshallow', icon: '$(cloud-download)', category: 'Ticketree' },
      { command: 'ticketree.addExtraRepo', title: 'Add extra repo…', category: 'Ticketree' },
      { command: 'ticketree.syncSubtask', title: 'Sync this repo', icon: '$(sync)', category: 'Ticketree' },
      { command: 'ticketree.syncStory', title: 'Sync this Story', icon: '$(sync)', category: 'Ticketree' },
      { command: 'ticketree.syncAll', title: 'Sync all repos', icon: '$(sync)', category: 'Ticketree' },
      { command: 'ticketree.diagnose', title: 'Diagnose', icon: '$(question)', category: 'Ticketree' },
      { command: 'ticketree.openInJira', title: 'Open in Jira', category: 'Ticketree' },
      { command: 'ticketree.setDocLink', title: 'Set doc link…', icon: '$(edit)', category: 'Ticketree' },
      { command: 'ticketree.setTitle', title: 'Set title…', category: 'Ticketree' },
      { command: 'ticketree.openLink', title: 'Open', icon: '$(link-external)', category: 'Ticketree' },
      { command: 'ticketree.createPr', title: 'Create PR', icon: '$(git-pull-request-create)', category: 'Ticketree' },
      { command: 'ticketree.addStory', title: 'Add a Story…', icon: '$(add)', category: 'Ticketree' },
      { command: 'ticketree.addExistingSubtask', title: 'Add existing Sub-task…', icon: '$(add)', category: 'Ticketree' },
      { command: 'ticketree.runSetupAgain', title: 'Run setup again', category: 'Ticketree' },
      { command: 'ticketree.chooseReferenceRepos', title: 'Choose repos…', category: 'Ticketree' },
    ]);
  });

  it('declares the category Ticketree in every command, the ones that stay out of the command palette too, so that the palette shows each as "Ticketree: title" and a new command that goes there comes with the prefix', () => {
    const commands = (manifest.contributes as { commands: { command: string; category?: string }[] }).commands;
    expect(commands.length).toBeGreaterThan(0);
    for (const { command, category } of commands) expect(category, command).toBe('Ticketree');
  });

  it('declares the commands with the text and the id of the core, so that the row and the manifest name the same commands', () => {
    const commands = (manifest.contributes as { commands: { command: string; title: string }[] }).commands;
    expect(commands.map(({ command, title }) => [command, title])).toEqual([OPEN_DIFF, OPEN_COPY, COMPARE_COPY, OPEN_IN_REFERENCE, COMPARE_WITH_REFERENCE, START, INSTALL, ABORT_UPDATE, FINISH_UPDATE, UNDO_UPDATE, PULL, UPDATE, COMMIT, COPY_COMMIT_COMMAND, PUSH, UPDATE_STORY, STORY_MORE, UNSHALLOW, ADD_EXTRA_REPO, SYNC_SUBTASK, SYNC_STORY, SYNC_ALL, DIAGNOSE, OPEN_IN_JIRA, SET_DOC_LINK, SET_TITLE, OPEN_LINK, CREATE_PR, ADD_STORY, ADD_EXISTING_SUBTASK, RUN_SETUP_AGAIN, CHOOSE_REFERENCE_REPOS].map(({ command, title }) => [command, title]));
  });

  it('puts Open diff as the one button of a changedFile row in the Stories view', () => {
    expect(buttons().filter((item) => item.command === 'ticketree.openDiff')).toEqual([{ command: 'ticketree.openDiff', when: 'view == ticketree.stories && viewItem == changedFile', group: 'inline' }]);
  });

  it('puts Sync this repo as the button of the kinds of Sub-task with a worktree and no action running, with or without any of the marks, in the Stories view, and as the last of its buttons', () => {
    expect(buttons().filter((item) => item.command === 'ticketree.syncSubtask')).toEqual([
      { command: 'ticketree.syncSubtask', when: 'view == ticketree.stories && viewItem =~ /^subtask(\\.behindRemote|\\.shallow)?(\\.merging)?(\\.finish)?(\\.undo)?(\\.update)?(\\.commit)?(\\.install)?(\\.push)?$/', group: 'inline@11' },
    ]);
  });

  it('puts Start as the button of a subtask.noWorktree row, the kind of a Sub-task with no worktree and no action running, in the Stories view, as the first of its buttons', () => {
    expect(buttons().filter((item) => item.command === 'ticketree.startSubtask')).toEqual([{ command: 'ticketree.startSubtask', when: 'view == ticketree.stories && viewItem == subtask.noWorktree', group: 'inline@1' }]);
  });

  it('puts Install as the button of a row with the mark .install, in the Stories view, after Start and before Pull', () => {
    expect(buttons().filter((item) => item.command === 'ticketree.install')).toEqual([{ command: 'ticketree.install', when: 'view == ticketree.stories && viewItem =~ /\\.install(\\.push)?$/', group: 'inline@2' }]);
    const group = (command: string): number => Number(buttons().find((item) => item.command === command)?.group?.split('@')[1]);
    expect(group('ticketree.startSubtask')).toBeLessThan(group('ticketree.install'));
    expect(group('ticketree.install')).toBeLessThan(group('ticketree.pull'));
  });

  it('puts Abort update as the button of a row with the mark .merging, with or without the other marks, in the Stories view, after Install and before Pull', () => {
    expect(buttons().filter((item) => item.command === 'ticketree.abortUpdate')).toEqual([
      { command: 'ticketree.abortUpdate', when: 'view == ticketree.stories && viewItem =~ /^subtask(\\.behindRemote|\\.shallow)?\\.merging(\\.finish)?(\\.undo)?(\\.update)?(\\.commit)?(\\.install)?(\\.push)?$/', group: 'inline@3' },
    ]);
    const group = (command: string): number => Number(buttons().find((item) => item.command === command)?.group?.split('@')[1]);
    expect(group('ticketree.install')).toBeLessThan(group('ticketree.abortUpdate'));
    expect(group('ticketree.abortUpdate')).toBeLessThan(group('ticketree.pull'));
  });

  it('puts Finish update as the button of a row with the mark .finish, with or without the other marks, in the Stories view, after Abort update and before Pull', () => {
    expect(buttons().filter((item) => item.command === 'ticketree.finishUpdate')).toEqual([
      { command: 'ticketree.finishUpdate', when: 'view == ticketree.stories && viewItem =~ /^subtask(\\.behindRemote|\\.shallow)?(\\.merging)?\\.finish(\\.undo)?(\\.update)?(\\.commit)?(\\.install)?(\\.push)?$/', group: 'inline@4' },
    ]);
    const group = (command: string): number => Number(buttons().find((item) => item.command === command)?.group?.split('@')[1]);
    expect(group('ticketree.abortUpdate')).toBeLessThan(group('ticketree.finishUpdate'));
    expect(group('ticketree.finishUpdate')).toBeLessThan(group('ticketree.pull'));
  });

  it('puts Undo update as the button of a row with the mark .undo, with or without the other marks, in the Stories view, after Finish update and before Pull', () => {
    expect(buttons().filter((item) => item.command === 'ticketree.undoUpdate')).toEqual([
      { command: 'ticketree.undoUpdate', when: 'view == ticketree.stories && viewItem =~ /^subtask(\\.behindRemote|\\.shallow)?(\\.merging)?(\\.finish)?\\.undo(\\.update)?(\\.commit)?(\\.install)?(\\.push)?$/', group: 'inline@5' },
    ]);
    const group = (command: string): number => Number(buttons().find((item) => item.command === command)?.group?.split('@')[1]);
    expect(group('ticketree.finishUpdate')).toBeLessThan(group('ticketree.undoUpdate'));
    expect(group('ticketree.undoUpdate')).toBeLessThan(group('ticketree.pull'));
  });

  it('puts Pull as the button of a subtask.behindRemote row, the kind of a Sub-task behind its remote branch, with or without any of the marks, in the Stories view, before Sync this repo', () => {
    expect(buttons().filter((item) => item.command === 'ticketree.pull')).toEqual([{ command: 'ticketree.pull', when: 'view == ticketree.stories && viewItem =~ /^subtask\\.behindRemote(\\.merging)?(\\.finish)?(\\.undo)?(\\.update)?(\\.commit)?(\\.install)?(\\.push)?$/', group: 'inline@6' }]);
    const group = (command: string): number => Number(buttons().find((item) => item.command === command)?.group?.split('@')[1]);
    expect(group('ticketree.pull')).toBeLessThan(group('ticketree.syncSubtask'));
  });

  it('puts Update as the button of a row with the mark .update, with or without the other marks, in the Stories view, after Pull and before Sync this repo', () => {
    expect(buttons().filter((item) => item.command === 'ticketree.update')).toEqual([
      { command: 'ticketree.update', when: 'view == ticketree.stories && viewItem =~ /^subtask(\\.behindRemote|\\.shallow)?(\\.merging)?(\\.finish)?(\\.undo)?\\.update(\\.commit)?(\\.install)?(\\.push)?$/', group: 'inline@7' },
    ]);
    const group = (command: string): number => Number(buttons().find((item) => item.command === command)?.group?.split('@')[1]);
    expect(group('ticketree.pull')).toBeLessThan(group('ticketree.update'));
    expect(group('ticketree.update')).toBeLessThan(group('ticketree.syncSubtask'));
  });

  it('puts Commit as the button of a row with the mark .commit, with or without the other marks, in the Stories view, after Update and before Copy command, and keeps it out of the command palette', () => {
    expect(buttons().filter((item) => item.command === 'ticketree.commit')).toEqual([
      { command: 'ticketree.commit', when: 'view == ticketree.stories && viewItem =~ /^subtask(\\.behindRemote|\\.shallow)?(\\.merging)?(\\.finish)?(\\.undo)?(\\.update)?\\.commit(\\.install)?(\\.push)?$/', group: 'inline@8' },
    ]);
    const group = (command: string): number => Number(buttons().find((item) => item.command === command)?.group?.split('@')[1]);
    expect(group('ticketree.update')).toBeLessThan(group('ticketree.commit'));
    expect(group('ticketree.commit')).toBeLessThan(group('ticketree.copyCommitCommand'));
    const menus = (manifest.contributes as { menus: Record<string, { command: string; when?: string }[]> }).menus;
    expect(menus.commandPalette?.filter((item) => item.command === 'ticketree.commit')).toEqual([{ command: 'ticketree.commit', when: 'false' }]);
  });

  it('puts Copy command as the button of a row with the mark .commit, with or without the other marks, in the Stories view, after Commit and before Sync this repo, and keeps it out of the command palette', () => {
    expect(buttons().filter((item) => item.command === 'ticketree.copyCommitCommand')).toEqual([
      { command: 'ticketree.copyCommitCommand', when: 'view == ticketree.stories && viewItem =~ /^subtask(\\.behindRemote|\\.shallow)?(\\.merging)?(\\.finish)?(\\.undo)?(\\.update)?\\.commit(\\.install)?(\\.push)?$/', group: 'inline@9' },
    ]);
    const group = (command: string): number => Number(buttons().find((item) => item.command === command)?.group?.split('@')[1]);
    expect(group('ticketree.update')).toBeLessThan(group('ticketree.copyCommitCommand'));
    expect(group('ticketree.copyCommitCommand')).toBeLessThan(group('ticketree.syncSubtask'));
    const menus = (manifest.contributes as { menus: Record<string, { command: string; when?: string }[]> }).menus;
    expect(menus.commandPalette?.filter((item) => item.command === 'ticketree.copyCommitCommand')).toEqual([{ command: 'ticketree.copyCommitCommand', when: 'false' }]);
  });

  it('puts Push as the button of a row with the mark .push, with or without the other marks, in the Stories view, after Copy command and before Sync this repo, and keeps it out of the command palette', () => {
    expect(buttons().filter((item) => item.command === 'ticketree.push')).toEqual([{ command: 'ticketree.push', when: 'view == ticketree.stories && viewItem =~ /\\.push$/', group: 'inline@10' }]);
    const group = (command: string): number => Number(buttons().find((item) => item.command === command)?.group?.split('@')[1]);
    expect(group('ticketree.copyCommitCommand')).toBeLessThan(group('ticketree.push'));
    expect(group('ticketree.push')).toBeLessThan(group('ticketree.syncSubtask'));
    const menus = (manifest.contributes as { menus: Record<string, { command: string; when?: string }[]> }).menus;
    expect(menus.commandPalette?.filter((item) => item.command === 'ticketree.push')).toEqual([{ command: 'ticketree.push', when: 'false' }]);
  });

  it('declares no command, and no button, with force in its name: nothing in the extension force-pushes', () => {
    const commands = (manifest.contributes as { commands: { command: string; title: string }[] }).commands;
    expect(commands.filter(({ command, title }) => /force/i.test(`${command} ${title}`))).toEqual([]);
  });

  it('orders the buttons of a Sub-task as the table C4: Install, Abort update, Finish update, Undo update, Pull, Update, Commit, Copy command, Push, Sync this repo', () => {
    const order = [INSTALL, ABORT_UPDATE, FINISH_UPDATE, UNDO_UPDATE, PULL, UPDATE, COMMIT, COPY_COMMIT_COMMAND, PUSH, SYNC_SUBTASK].map(({ command }) => Number(buttons().find((item) => item.command === command)?.group?.split('@')[1]));
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(new Set(order).size).toBe(order.length);
  });

  describe('the kinds of Sub-task row each entry of a Sub-task takes, by its when', () => {
    /** The marks a kind of Sub-task row may have after it, in this order (DESIGN.md C4). */
    const MARKS = ['.merging', '.finish', '.undo', '.update', '.commit', '.install', '.push'];
    /** Each combination of the marks, in their order, from none to all of them. */
    const COMBINATIONS = MARKS.reduce<string[]>((combinations, mark) => [...combinations, ...combinations.map((combination) => combination + mark)], ['']);
    const marked = (base: string): string[] => COMBINATIONS.map((marks) => base + marks);
    const KINDS = [...marked('subtask'), ...marked('subtask.behindRemote'), ...marked('subtask.shallow'), 'subtask.noWorktree', 'subtask.running'];
    const WITH_WORKTREE = [...marked('subtask'), ...marked('subtask.behindRemote'), ...marked('subtask.shallow')];
    /** The kinds whose row in the Stories view gets the entry of the command, as VS Code reads its `when`, with a valid issue URL base. */
    const kindsOf = (command: string): string[] =>
      KINDS.filter((viewItem) => buttons().some((item) => item.command === command && evaluateWhen(item.when, { view: 'ticketree.stories', viewItem, 'ticketree.issueUrlBaseValid': true })));

    it.each<[string, string, string[]]>([
      [INSTALL.command, 'every kind with a worktree and the mark .install', WITH_WORKTREE.filter((kind) => kind.includes('.install'))],
      [PUSH.command, 'every kind with a worktree and the mark .push', WITH_WORKTREE.filter((kind) => kind.endsWith('.push'))],
      [ABORT_UPDATE.command, 'every kind with a worktree and the mark .merging', WITH_WORKTREE.filter((kind) => kind.includes('.merging'))],
      [FINISH_UPDATE.command, 'every kind with a worktree and the mark .finish', WITH_WORKTREE.filter((kind) => kind.includes('.finish'))],
      [UNDO_UPDATE.command, 'every kind with a worktree and the mark .undo', WITH_WORKTREE.filter((kind) => kind.includes('.undo'))],
      [UPDATE.command, 'every kind with a worktree and the mark .update', WITH_WORKTREE.filter((kind) => kind.includes('.update'))],
      [COMMIT.command, 'every kind with a worktree and the mark .commit', WITH_WORKTREE.filter((kind) => kind.includes('.commit'))],
      [COPY_COMMIT_COMMAND.command, 'every kind with a worktree and the mark .commit', WITH_WORKTREE.filter((kind) => kind.includes('.commit'))],
      [PULL.command, 'subtask.behindRemote with any marks', marked('subtask.behindRemote')],
      [SYNC_SUBTASK.command, 'every kind with a worktree and no action running, with any marks', WITH_WORKTREE],
      [UNSHALLOW.command, 'subtask.shallow with any marks', marked('subtask.shallow')],
      [START.command, 'subtask.noWorktree', ['subtask.noWorktree']],
      [ADD_EXTRA_REPO.command, 'every kind with a worktree and no action running, with any marks', WITH_WORKTREE],
      [OPEN_IN_JIRA.command, 'every kind of Sub-task', KINDS],
    ])('gives %s to %s', (command, _kinds, kinds) => {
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

  it('puts More… as the button of a story row in the Stories view, after Add existing Sub-task…, and on no other row, and keeps it out of the command palette', () => {
    expect(buttons().filter((item) => item.command === 'ticketree.storyMore')).toEqual([
      { command: 'ticketree.storyMore', when: 'view == ticketree.stories && viewItem == story', group: 'inline@3' },
    ]);
    const menus = (manifest.contributes as { menus: Record<string, { command: string; when?: string }[]> }).menus;
    expect(menus.commandPalette?.filter((item) => item.command === 'ticketree.storyMore')).toEqual([{ command: 'ticketree.storyMore', when: 'false' }]);
    const commands = (manifest.contributes as { commands: { command: string; title: string; icon?: string }[] }).commands;
    expect(commands.find((item) => item.command === 'ticketree.storyMore')).toMatchObject({ title: 'More\u2026', icon: '$(ellipsis)' });
  });

  it('keeps the buttons of a story row to Sync this Story, Add existing Sub-task… and More…, in this order', () => {
    const inline = buttons().filter((item) => item.group?.startsWith('inline') && evaluateWhen(item.when, { view: 'ticketree.stories', viewItem: 'story' }));
    expect(inline.sort((a, b) => Number(a.group?.split('@')[1]) - Number(b.group?.split('@')[1])).map(({ command }) => command)).toEqual(['ticketree.syncStory', 'ticketree.addExistingSubtask', 'ticketree.storyMore']);
  });

  it('puts Update… as the first item of the context menu of a story row in the Stories view, with no inline group, in the command and in no other menu', () => {
    const menus = (manifest.contributes as { menus: Record<string, { command: string; when?: string; group?: string }[]> }).menus;
    const entries = Object.entries(menus).flatMap(([menu, items]) => items.filter((item) => item.command === UPDATE_STORY.command).map((item) => ({ menu, ...item })));
    expect(entries).toEqual([
      { menu: 'view/item/context', command: 'ticketree.updateStory', when: 'view == ticketree.stories && viewItem == story', group: 'navigation@1' },
      { menu: 'commandPalette', command: 'ticketree.updateStory', when: 'false' },
    ]);
    expect(UPDATE_STORY.title).toBe('Update\u2026');
  });

  it('has no command that updates all the Sub-tasks of a Story without the picker: the commands that say Update are the four of a row, the Update of a row, and Update…', () => {
    const commands = (manifest.contributes as { commands: { command: string; title: string }[] }).commands;
    const updating = commands.filter(({ command, title }) => /update/i.test(`${command} ${title}`)).map(({ command }) => command);
    expect(updating).toEqual(['ticketree.abortUpdate', 'ticketree.finishUpdate', 'ticketree.undoUpdate', 'ticketree.update', 'ticketree.updateStory']);
  });

  it('puts Diagnose as the button of a referenceAlert.noAccess row, the kind of a Reference with no access among its reasons, in the Reference view', () => {
    expect(buttons().filter((item) => item.command === 'ticketree.diagnose')).toEqual([{ command: 'ticketree.diagnose', when: 'view == ticketree.reference && viewItem == referenceAlert.noAccess', group: 'inline' }]);
  });

  it('puts Unshallow as the one button of a referenceRepo.shallow row, the kind of a Reference up to date and shallow, in the Reference view, and in the menu of a subtask.shallow row, after Open in Jira, and on no row whose action runs', () => {
    expect(buttons().filter((item) => item.command === 'ticketree.unshallow')).toEqual([
      { command: 'ticketree.unshallow', when: 'view == ticketree.reference && viewItem == referenceRepo.shallow', group: 'inline' },
      { command: 'ticketree.unshallow', when: 'view == ticketree.stories && viewItem =~ /^subtask\\.shallow(\\.merging)?(\\.finish)?(\\.undo)?(\\.update)?(\\.commit)?(\\.install)?(\\.push)?$/', group: 'navigation@5' },
    ]);
    const order = (command: string): number => Number(buttons().find((item) => item.command === command && item.when?.includes('ticketree.stories'))?.group?.split('@')[1]);
    expect(order('ticketree.openInJira')).toBeLessThan(order('ticketree.unshallow'));
  });

  it('puts Add extra repo… in the menu of a Sub-task row with a worktree and no action running, after Open in Jira and before Unshallow', () => {
    expect(buttons().filter((item) => item.command === 'ticketree.addExtraRepo')).toEqual([
      { command: 'ticketree.addExtraRepo', when: 'view == ticketree.stories && viewItem =~ /^subtask(\\.behindRemote|\\.shallow)?(\\.merging)?(\\.finish)?(\\.undo)?(\\.update)?(\\.commit)?(\\.install)?(\\.push)?$/', group: 'navigation@4' },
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

  it('puts Set title… last in the context menu of the story row and of every kind of Sub-task row, out of the palette, and on no other row, "Other folders" included', () => {
    const menus = (manifest.contributes as { menus: Record<string, { command: string; when?: string; group?: string }[]> }).menus;
    const entries = Object.entries(menus).flatMap(([menu, items]) => items.filter((item) => item.command === SET_TITLE.command).map((item) => ({ menu, ...item })));
    expect(entries).toEqual([
      { menu: 'view/item/context', command: 'ticketree.setTitle', when: 'view == ticketree.stories && viewItem == story', group: 'navigation@9' },
      { menu: 'view/item/context', command: 'ticketree.setTitle', when: 'view == ticketree.stories && viewItem =~ /^subtask/', group: 'navigation@9' },
      { menu: 'commandPalette', command: 'ticketree.setTitle', when: 'false' },
    ]);
    expect(SET_TITLE.title).toBe('Set title\u2026');
    // The tree has no rows in Restricted Mode, and the command is out of the palette: there is nothing to show a notice for.
    expect(RESTRICTED_MODE_COMMANDS).not.toContain(SET_TITLE.command);
    const orders = (menus['view/item/context'] ?? []).filter((item) => item.group?.startsWith('navigation@') && item.when?.includes('ticketree.stories')).map((item) => Number(item.group?.split('@')[1]));
    expect(Math.max(...orders)).toBe(9);
  });

  it.each(['story', 'subtask', 'subtask.noWorktree', 'subtask.behindRemote', 'subtask.shallow', 'subtask.running', 'subtask.merging.finish', 'subtask.shallow.merging.install'])('shows Set title… on a row with the contextValue %s', (viewItem) => {
    const when = (manifest.contributes as { menus: Record<string, { command: string; when?: string }[]> }).menus['view/item/context']?.filter((item) => item.command === SET_TITLE.command).map((item) => item.when ?? '');
    expect(when?.some((clause) => (clause.includes('viewItem == story') ? viewItem === 'story' : new RegExp(/viewItem =~ \/(.*)\//.exec(clause)?.[1] ?? '$^').test(viewItem)))).toBe(true);
  });

  it.each(['otherFolders', 'otherFolder', 'docLink', 'issueLink', 'notes', 'noteFile', 'branch', 'pr', 'pr.none', 'plan', 'changedFile', 'referenceRepo', 'activeFile', 'copySubtask'])('does not show Set title… on a row with the contextValue %s', (viewItem) => {
    const when = (manifest.contributes as { menus: Record<string, { command: string; when?: string }[]> }).menus['view/item/context']?.filter((item) => item.command === SET_TITLE.command).map((item) => item.when ?? '');
    expect(when?.some((clause) => (clause.includes('viewItem == story') ? viewItem === 'story' : new RegExp(/viewItem =~ \/(.*)\//.exec(clause)?.[1] ?? '$^').test(viewItem)))).toBe(false);
  });

  it('puts Set doc link… as the one button of a docLink row in the Stories view', () => {
    expect(buttons().filter((item) => item.command === 'ticketree.setDocLink')).toEqual([{ command: 'ticketree.setDocLink', when: 'view == ticketree.stories && viewItem == docLink', group: 'inline' }]);
  });

  it('puts Open as the one button of a pr row, the kind of a Sub-task branch with a pull request, in the Stories view, and on no pr.none or pr.noAccess row', () => {
    expect(buttons().filter((item) => item.command === 'ticketree.openLink')).toEqual([{ command: 'ticketree.openLink', when: 'view == ticketree.stories && viewItem == pr', group: 'inline' }]);
  });

  it('puts Create PR as the one button of a pr.none row, the kind of a Sub-task branch with no pull request, in the Stories view, and on no pr or pr.noAccess row, and keeps it out of the command palette', () => {
    expect(buttons().filter((item) => item.command === 'ticketree.createPr')).toEqual([{ command: 'ticketree.createPr', when: 'view == ticketree.stories && viewItem == pr.none', group: 'inline' }]);
    const viewItems = (command: string): string[] => ['pr', 'pr.none', 'pr.noAccess'].filter((viewItem) => buttons().some((item) => item.command === command && evaluateWhen(item.when, { view: 'ticketree.stories', viewItem })));
    expect(viewItems('ticketree.createPr')).toEqual(['pr.none']);
    expect(viewItems('ticketree.openLink')).toEqual(['pr']);
    const menus = (manifest.contributes as { menus: Record<string, { command: string; when?: string }[]> }).menus;
    expect(menus.commandPalette?.filter((item) => item.command === 'ticketree.createPr')).toEqual([{ command: 'ticketree.createPr', when: 'false' }]);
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

  it('offers Run setup again in the command palette as Ticketree: Run setup again only with the workspace trusted, and Choose repos… never', () => {
    const offered = (isWorkspaceTrusted: boolean) =>
      paletteCommands(manifest, { isWorkspaceTrusted }).filter((action) => action.command === 'ticketree.runSetupAgain' || action.command === 'ticketree.chooseReferenceRepos');
    expect(offered(true)).toEqual([{ command: 'ticketree.runSetupAgain', title: 'Ticketree: Run setup again', icon: '' }]);
    expect(offered(false)).toEqual([]);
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

  it('keeps the commands that need a row, and Choose repos…, out of the command palette, offers the two of the top of the editor only when the context key says they apply, Add a Story… and Run setup again only with the workspace trusted, and leaves Sync all repos in it with no rule', () => {
    const menus = (manifest.contributes as { menus?: Record<string, { command: string; when?: string }[]> }).menus;
    expect(menus?.commandPalette).toEqual([
      { command: 'ticketree.openDiff', when: 'false' },
      { command: 'ticketree.openCopy', when: 'false' },
      { command: 'ticketree.compareCopy', when: 'false' },
      { command: 'ticketree.startSubtask', when: 'false' },
      { command: 'ticketree.install', when: 'false' },
      { command: 'ticketree.abortUpdate', when: 'false' },
      { command: 'ticketree.finishUpdate', when: 'false' },
      { command: 'ticketree.undoUpdate', when: 'false' },
      { command: 'ticketree.pull', when: 'false' },
      { command: 'ticketree.update', when: 'false' },
      { command: 'ticketree.commit', when: 'false' },
      { command: 'ticketree.copyCommitCommand', when: 'false' },
      { command: 'ticketree.push', when: 'false' },
      { command: 'ticketree.updateStory', when: 'false' },
      { command: 'ticketree.storyMore', when: 'false' },
      { command: 'ticketree.syncSubtask', when: 'false' },
      { command: 'ticketree.syncStory', when: 'false' },
      { command: 'ticketree.diagnose', when: 'false' },
      { command: 'ticketree.unshallow', when: 'false' },
      { command: 'ticketree.addExtraRepo', when: 'false' },
      { command: 'ticketree.openInJira', when: 'false' },
      { command: 'ticketree.setDocLink', when: 'false' },
      { command: 'ticketree.setTitle', when: 'false' },
      { command: 'ticketree.openLink', when: 'false' },
      { command: 'ticketree.createPr', when: 'false' },
      { command: 'ticketree.addExistingSubtask', when: 'false' },
      { command: 'ticketree.chooseReferenceRepos', when: 'false' },
      { command: 'ticketree.openInReference', when: REFERENCE_COPY_KEY },
      { command: 'ticketree.compareWithReference', when: REFERENCE_COPY_KEY },
      { command: 'ticketree.addStory', when: 'isWorkspaceTrusted' },
      { command: 'ticketree.runSetupAgain', when: 'isWorkspaceTrusted' },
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
