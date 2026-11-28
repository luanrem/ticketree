import { beforeEach, describe, expect, it } from 'vitest';
import * as vscode from 'vscode';
import { host } from './host.ts';

const file = (path: string): vscode.Uri => vscode.Uri.file(path);

/** The changes that `window.tabGroups` announced, as the labels of the tabs that opened, closed and changed in each. */
function listenToTabs(): { tabs: { opened: string[]; closed: string[]; changed: string[] }[]; groups: { opened: number; closed: number; changed: number }[] } {
  const seen: ReturnType<typeof listenToTabs> = { tabs: [], groups: [] };
  vscode.window.tabGroups.onDidChangeTabs((event) => {
    seen.tabs.push({ opened: event.opened.map((tab) => tab.label), closed: event.closed.map((tab) => tab.label), changed: event.changed.map((tab) => tab.label) });
  });
  vscode.window.tabGroups.onDidChangeTabGroups((event) => {
    seen.groups.push({ opened: event.opened.length, closed: event.closed.length, changed: event.changed.length });
  });
  return seen;
}

describe('window.tabGroups', () => {
  beforeEach(() => host.reset());

  it('starts with one active group that has no tab and no active tab', () => {
    const { activeTabGroup } = vscode.window.tabGroups;
    expect([activeTabGroup.isActive, activeTabGroup.viewColumn, activeTabGroup.tabs.length, activeTabGroup.activeTab]).toEqual([true, 1, 0, undefined]);
  });

  it('makes the first tab opened in a group the active one, and the tab opened later active too', () => {
    host.openTab(new vscode.TabInputText(file('/ws/a.ts')));
    host.openTab(new vscode.TabInputText(file('/ws/b.ts')));
    const { activeTabGroup } = vscode.window.tabGroups;
    expect(activeTabGroup.tabs.map((tab) => [tab.label, tab.isActive])).toEqual([
      ['a.ts', false],
      ['b.ts', true],
    ]);
    expect(activeTabGroup.activeTab?.label).toBe('b.ts');
  });

  it('keeps the active tab when a tab is opened in the background, except in an empty group', () => {
    host.openTab(new vscode.TabInputText(file('/ws/a.ts')), { active: false });
    host.openTab(new vscode.TabInputText(file('/ws/b.ts')), { active: false });
    expect(vscode.window.tabGroups.activeTabGroup.activeTab?.label).toBe('a.ts');
  });

  it('gives the tab the group it is in and the input it was opened with', () => {
    const input = new vscode.TabInputText(file('/ws/a.ts'));
    const tab = host.openTab(input);
    expect(tab.input).toBe(input);
    expect(tab.group).toBe(vscode.window.tabGroups.activeTabGroup);
  });

  it('names a tab after its file, a comparison after both sides, and takes the label it is given', () => {
    const text = host.openTab(new vscode.TabInputText(file('/ws/src/a.ts')));
    const diff = host.openTab(new vscode.TabInputTextDiff(file('/ref/src/a.ts'), file('/ws/src/b.ts')));
    const named = host.openTab(new vscode.TabInputWebview('docs.view'), { label: 'Docs' });
    expect([text.label, diff.label, named.label]).toEqual(['a.ts', 'a.ts ↔ b.ts', 'Docs']);
  });

  it('opens a tab in the group of the column asked for, making that group the active one', () => {
    const first = host.openTab(new vscode.TabInputText(file('/ws/a.ts')));
    const second = host.openTab(new vscode.TabInputText(file('/ws/b.ts')), { group: 1 });
    const { activeTabGroup } = vscode.window.tabGroups;
    expect([first.group, second.group].map((group) => [group.viewColumn, group.isActive, group.tabs.length])).toEqual([
      [1, false, 1],
      [2, true, 1],
    ]);
    expect(activeTabGroup).toBe(second.group);
    expect(activeTabGroup.activeTab).toBe(second);
  });

  it('switches the active tab inside the group, and the active group when the tab is in another one', () => {
    const first = host.openTab(new vscode.TabInputText(file('/ws/a.ts')));
    host.openTab(new vscode.TabInputText(file('/ws/b.ts')));
    const other = host.openTab(new vscode.TabInputText(file('/ws/c.ts')), { group: 1 });

    host.activateTab(first);

    const { activeTabGroup } = vscode.window.tabGroups;
    expect(activeTabGroup).toBe(first.group);
    expect(activeTabGroup.activeTab).toBe(first);
    expect(other.isActive).toBe(true);
    expect(other.group.isActive).toBe(false);
  });

  it('gives the next tab the activity when the active tab closes, and none when the last one closes', () => {
    const first = host.openTab(new vscode.TabInputText(file('/ws/a.ts')));
    const second = host.openTab(new vscode.TabInputText(file('/ws/b.ts')));
    host.activateTab(first);

    host.closeTab(first);
    expect(vscode.window.tabGroups.activeTabGroup.activeTab).toBe(second);

    host.closeTab(second);
    expect(vscode.window.tabGroups.activeTabGroup.activeTab).toBeUndefined();
    expect(vscode.window.tabGroups.activeTabGroup.tabs).toEqual([]);
  });

  it('gives the previous tab the activity when the last tab of the group closes while it is active', () => {
    const first = host.openTab(new vscode.TabInputText(file('/ws/a.ts')));
    const second = host.openTab(new vscode.TabInputText(file('/ws/b.ts')));
    host.closeTab(second);
    expect(vscode.window.tabGroups.activeTabGroup.activeTab).toBe(first);
  });

  it('keeps the active tab when another tab closes', () => {
    const first = host.openTab(new vscode.TabInputText(file('/ws/a.ts')));
    const second = host.openTab(new vscode.TabInputText(file('/ws/b.ts')));
    host.closeTab(first);
    expect(vscode.window.tabGroups.activeTabGroup.activeTab).toBe(second);
  });

  it('forgets the tabs and the groups on reset', () => {
    host.openTab(new vscode.TabInputText(file('/ws/a.ts')), { group: 1 });
    host.reset();
    const { activeTabGroup } = vscode.window.tabGroups;
    expect([activeTabGroup.viewColumn, activeTabGroup.tabs]).toEqual([1, []]);
  });
});

describe('onDidChangeTabs and onDidChangeTabGroups', () => {
  beforeEach(() => host.reset());

  it('announces a tab that opens, with the tab that stopped being active as changed', () => {
    host.openTab(new vscode.TabInputText(file('/ws/a.ts')));
    const seen = listenToTabs();
    host.openTab(new vscode.TabInputText(file('/ws/b.ts')));
    expect(seen.tabs).toEqual([{ opened: ['b.ts'], closed: [], changed: ['a.ts'] }]);
  });

  it('announces the first tab of a group as opened only, and nothing about the group', () => {
    const seen = listenToTabs();
    host.openTab(new vscode.TabInputText(file('/ws/a.ts')));
    expect(seen.tabs).toEqual([{ opened: ['a.ts'], closed: [], changed: [] }]);
    expect(seen.groups).toEqual([]);
  });

  it('announces a tab opened in the background as opened only', () => {
    host.openTab(new vscode.TabInputText(file('/ws/a.ts')));
    const seen = listenToTabs();
    host.openTab(new vscode.TabInputText(file('/ws/b.ts')), { active: false });
    expect(seen.tabs).toEqual([{ opened: ['b.ts'], closed: [], changed: [] }]);
  });

  it('announces a switch of the active tab as a change of both tabs', () => {
    const first = host.openTab(new vscode.TabInputText(file('/ws/a.ts')));
    host.openTab(new vscode.TabInputText(file('/ws/b.ts')));
    const seen = listenToTabs();
    host.activateTab(first);
    expect(seen.tabs).toEqual([{ opened: [], closed: [], changed: ['b.ts', 'a.ts'] }]);
  });

  it('announces nothing when the tab asked for is already the active one', () => {
    host.openTab(new vscode.TabInputText(file('/ws/a.ts')));
    const second = host.openTab(new vscode.TabInputText(file('/ws/b.ts')));
    const seen = listenToTabs();
    host.activateTab(second);
    expect(seen).toEqual({ tabs: [], groups: [] });
  });

  it('announces a tab that closes, with the tab that became active as changed', () => {
    const first = host.openTab(new vscode.TabInputText(file('/ws/a.ts')));
    host.openTab(new vscode.TabInputText(file('/ws/b.ts')));
    host.activateTab(first);
    const seen = listenToTabs();
    host.closeTab(first);
    expect(seen.tabs).toEqual([{ opened: [], closed: ['a.ts'], changed: ['b.ts'] }]);
  });

  it('announces a group that opens, and the groups that gain and lose the activity', () => {
    host.openTab(new vscode.TabInputText(file('/ws/a.ts')));
    const seen = listenToTabs();
    host.openTab(new vscode.TabInputText(file('/ws/b.ts')), { group: 1 });
    expect(seen.groups).toEqual([{ opened: 1, closed: 0, changed: 1 }]);
  });

  it('announces the two groups as changed when the activity moves from one to the other', () => {
    const first = host.openTab(new vscode.TabInputText(file('/ws/a.ts')));
    host.openTab(new vscode.TabInputText(file('/ws/b.ts')), { group: 1 });
    const seen = listenToTabs();
    host.activateTab(first);
    expect(seen.groups).toEqual([{ opened: 0, closed: 0, changed: 2 }]);
  });
});

describe('the inputs of a tab', () => {
  it('keep the addresses and the types they were made with', () => {
    const input = {
      text: new vscode.TabInputText(file('/ws/a.ts')),
      diff: new vscode.TabInputTextDiff(file('/ref/a.ts'), file('/ws/a.ts')),
      custom: new vscode.TabInputCustom(file('/ws/logo.png'), 'imagePreview.previewEditor'),
      notebook: new vscode.TabInputNotebook(file('/ws/n.ipynb'), 'jupyter-notebook'),
      notebookDiff: new vscode.TabInputNotebookDiff(file('/ref/n.ipynb'), file('/ws/n.ipynb'), 'jupyter-notebook'),
      webview: new vscode.TabInputWebview('docs.view'),
    };
    expect([input.text.uri.fsPath, input.diff.original.fsPath, input.diff.modified.fsPath]).toEqual(['/ws/a.ts', '/ref/a.ts', '/ws/a.ts']);
    expect([input.custom.uri.fsPath, input.custom.viewType]).toEqual(['/ws/logo.png', 'imagePreview.previewEditor']);
    expect([input.notebook.uri.fsPath, input.notebook.notebookType]).toEqual(['/ws/n.ipynb', 'jupyter-notebook']);
    expect([input.notebookDiff.original.fsPath, input.notebookDiff.modified.fsPath, input.notebookDiff.notebookType]).toEqual(['/ref/n.ipynb', '/ws/n.ipynb', 'jupyter-notebook']);
    expect(input.webview.viewType).toBe('docs.view');
    expect(new vscode.TabInputTerminal()).toBeInstanceOf(vscode.TabInputTerminal);
  });
});

describe('the label of a tab', () => {
  beforeEach(() => {
    host.reset();
    host.setWorkspaceFolders(['/disk/workspace']);
  });

  const labelOf = (tab: ReturnType<typeof host.openTab>): string => tab.label;
  const open = (path: string, label?: string): ReturnType<typeof host.openTab> => host.openTab(new vscode.TabInputText(vscode.Uri.file(path)), label === undefined ? {} : { label });

  it('is the label the patterns of the workspace configuration give the file, whenever they were set', () => {
    const tab = open('/disk/workspace/api/src/a.ts');
    expect(labelOf(tab)).toBe('a.ts');
    host.setConfiguration({ 'workbench.editor.customLabels.patterns': { 'workspace/api/**': '${filename}.${extname} · 101' } });
    expect(labelOf(tab)).toBe('a.ts · 101');
  });

  it('is the name of the file when the custom labels are turned off with workbench.editor.customLabels.enabled', () => {
    host.setConfiguration({ 'workbench.editor.customLabels.patterns': { 'workspace/api/**': '${filename}.${extname} · 101' }, 'workbench.editor.customLabels.enabled': false });
    expect(labelOf(open('/disk/workspace/api/src/a.ts'))).toBe('a.ts');
  });

  it('leaves alone a tab that was given its title, and a tab that is a comparison', () => {
    host.setConfiguration({ 'workbench.editor.customLabels.patterns': { 'workspace/api/**': '${filename}.${extname} · 101' } });
    expect(labelOf(open('/disk/workspace/api/src/a.ts', 'Docs'))).toBe('Docs');
    const diff = host.openTab(new vscode.TabInputTextDiff(vscode.Uri.file('/disk/workspace/api/a.ts'), vscode.Uri.file('/disk/workspace/api/b.ts')));
    expect(labelOf(diff)).toBe('a.ts ↔ b.ts');
  });
});
