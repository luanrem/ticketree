import { describe, expect, it } from 'vitest';
import { colorVariable, contributedColors, rowActions, titleActions, welcomeLines, type Manifest } from './manifest.ts';

const manifest: Manifest = {
  contributes: {
    commands: [
      { command: 'demo.sync', title: 'Sync', icon: '$(sync)' },
      { command: 'demo.add', title: 'Add…', icon: '$(add)' },
      { command: 'demo.start', title: 'Start', icon: '$(play)' },
      { command: 'demo.plain', title: 'No icon' },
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

describe('rowActions', () => {
  it('lists the inline group whose when clause matches the row', () => {
    expect(rowActions(manifest, 'demo.rows', 'subtask.noWorktree', {}).map((action) => action.command)).toEqual(['demo.start', 'demo.sync']);
    expect(rowActions(manifest, 'demo.rows', 'subtask.worktree', {}).map((action) => action.command)).toEqual(['demo.sync']);
    expect(rowActions(manifest, 'demo.rows', 'story', {})).toEqual([]);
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
