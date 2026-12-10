import { describe, expect, it } from 'vitest';
import { colorVariable, contributedColors, editorTitleActions, paletteCommands, rowActions, rowMenuActions, titleActions, welcomeLines, type Manifest } from './manifest.ts';

const manifest: Manifest = {
  contributes: {
    commands: [
      { command: 'demo.sync', title: 'Sync', icon: '$(sync)', category: 'Demo' },
      { command: 'demo.add', title: 'Add…', icon: '$(add)' },
      { command: 'demo.start', title: 'Start', icon: '$(play)' },
      { command: 'demo.plain', title: 'No icon' },
      { command: 'demo.hidden', title: 'Only a button' },
      { command: 'demo.jump', title: 'Jump', icon: '$(go-to-file)', category: 'Demo' },
    ],
    menus: {
      'view/title': [
        { command: 'demo.sync', when: 'view == demo.rows', group: 'navigation@2' },
        { command: 'demo.add', when: 'view == demo.rows', group: 'navigation@1' },
        { command: 'demo.plain', when: 'view == demo.rows', group: 'other' },
      ],
      'view/item/context': [
        { command: 'demo.start', when: 'view == demo.rows && viewItem == subtask.noWorktree', group: 'inline' },
        { command: 'demo.sync', when: 'view == demo.rows && viewItem =~ /^subtask/', group: 'inline@2' },
        { command: 'demo.plain', when: 'view == demo.rows', group: 'navigation' },
        { command: 'demo.add', when: 'view == demo.rows && viewItem =~ /^subtask/ && demo.onRow', group: 'more@1' },
        { command: 'demo.jump', when: 'view == demo.rows && viewItem =~ /^subtask/', group: 'navigation@1' },
      ],
      'editor/title': [
        { command: 'demo.sync', when: 'demo.onFile', group: 'navigation@2' },
        { command: 'demo.jump', when: 'demo.onFile', group: 'navigation@1' },
        { command: 'demo.plain', when: 'demo.onFile', group: 'other' },
        { command: 'demo.start', group: 'navigation' },
      ],
      commandPalette: [
        { command: 'demo.hidden', when: 'false' },
        { command: 'demo.jump', when: 'demo.onFile' },
        { command: 'demo.add' },
      ],
    },
    viewsWelcome: [{ view: 'demo.empty', contents: 'Nothing here.\n[Open settings](command:demo.plain)' }],
    colors: [{ id: 'demo.accent', defaults: { dark: '#5AA2FF', light: '#1F6FD6' } }],
  },
};

describe('titleActions', () => {
  it('lists the navigation group of the view, in the order of the group', () => {
    expect(titleActions(manifest, 'demo.rows', {})).toEqual([
      { command: 'demo.add', title: 'Add…', icon: 'add' },
      { command: 'demo.sync', title: 'Sync', icon: 'sync' },
    ]);
  });

  it('has nothing for another view', () => {
    expect(titleActions(manifest, 'demo.other', {})).toEqual([]);
  });
});

describe('editorTitleActions', () => {
  it('lists the navigation group of the title of the editor whose when clause matches the context keys, in the order of the group', () => {
    expect(editorTitleActions(manifest, { 'demo.onFile': true })).toEqual([
      { command: 'demo.start', title: 'Start', icon: 'play' },
      { command: 'demo.jump', title: 'Jump', icon: 'go-to-file' },
      { command: 'demo.sync', title: 'Sync', icon: 'sync' },
    ]);
  });

  it('leaves out the buttons whose key is not set or is false', () => {
    expect(editorTitleActions(manifest, {}).map((action) => action.command)).toEqual(['demo.start']);
    expect(editorTitleActions(manifest, { 'demo.onFile': false }).map((action) => action.command)).toEqual(['demo.start']);
  });

  it('has nothing when the manifest has no menu of the title of the editor', () => {
    expect(editorTitleActions({ contributes: {} }, {})).toEqual([]);
  });
});

describe('paletteCommands', () => {
  it('lists the commands the palette offers: those the menu does not hide and whose when clause matches', () => {
    expect(paletteCommands(manifest, { 'demo.onFile': true }).map((action) => action.command)).toEqual(['demo.sync', 'demo.add', 'demo.start', 'demo.plain', 'demo.jump']);
  });

  it('leaves out a command whose when clause does not match, and one whose when clause is false', () => {
    const offered = paletteCommands(manifest, {}).map((action) => action.command);
    expect(offered).not.toContain('demo.jump');
    expect(offered).not.toContain('demo.hidden');
  });

  it('offers every command a menu entry does not mention', () => {
    expect(paletteCommands({ contributes: { commands: [{ command: 'demo.sync', title: 'Sync' }] } }, {})).toEqual([{ command: 'demo.sync', title: 'Sync', icon: '' }]);
  });

  it('shows a command that has a category as "category: title", as VS Code does, and one that has none as its title alone', () => {
    const titles = Object.fromEntries(paletteCommands(manifest, { 'demo.onFile': true }).map((action) => [action.command, action.title]));
    expect(titles).toMatchObject({ 'demo.sync': 'Demo: Sync', 'demo.jump': 'Demo: Jump', 'demo.add': 'Add…', 'demo.plain': 'No icon' });
  });

  it('keeps the title alone in the buttons: the row, the title of a view and the top of the editor show no category', () => {
    expect(titleActions(manifest, 'demo.rows', {}).map((action) => action.title)).toContain('Sync');
    expect(rowActions(manifest, 'demo.rows', 'subtask.noWorktree', {}).map((action) => action.title)).toEqual(['Start', 'Sync']);
    expect(editorTitleActions(manifest, { 'demo.onFile': true }).map((action) => action.title)).toEqual(['Start', 'Jump', 'Sync']);
  });
});

describe('rowActions', () => {
  it('lists the inline group whose when clause matches the row', () => {
    expect(rowActions(manifest, 'demo.rows', 'subtask.noWorktree', {}).map((action) => action.command)).toEqual(['demo.start', 'demo.sync']);
    expect(rowActions(manifest, 'demo.rows', 'subtask.worktree', {}).map((action) => action.command)).toEqual(['demo.sync']);
    expect(rowActions(manifest, 'demo.rows', 'story', {})).toEqual([]);
  });
});

describe('rowMenuActions', () => {
  it('lists the items of the menu of the row, out of the inline group, whose when clause matches the row and the context keys, navigation first and each group in its order', () => {
    expect(rowMenuActions(manifest, 'demo.rows', 'subtask.noWorktree', { 'demo.onRow': true }).map((action) => action.command)).toEqual(['demo.plain', 'demo.jump', 'demo.add']);
    expect(rowMenuActions(manifest, 'demo.rows', 'subtask', {}).map((action) => action.command)).toEqual(['demo.plain', 'demo.jump']);
    expect(rowMenuActions(manifest, 'demo.rows', 'story', { 'demo.onRow': true }).map((action) => action.command)).toEqual(['demo.plain']);
  });
});

describe('welcomeLines', () => {
  it('reads text lines and command buttons', () => {
    expect(welcomeLines(manifest, 'demo.empty', {})).toEqual([{ text: 'Nothing here.' }, { text: 'Open settings', command: 'demo.plain' }]);
  });

  it('is undefined when the view has no welcome content', () => {
    expect(welcomeLines(manifest, 'demo.rows', {})).toBeUndefined();
  });
});

describe('colours', () => {
  it('names the CSS variable as VS Code does', () => {
    expect(colorVariable('list.warningForeground')).toBe('--vscode-list-warningForeground');
  });

  it('gives the contributed colours of one theme', () => {
    expect(contributedColors(manifest, 'dark')).toEqual({ '--vscode-demo-accent': '#5AA2FF' });
    expect(contributedColors(manifest, 'light')).toEqual({ '--vscode-demo-accent': '#1F6FD6' });
  });
});
