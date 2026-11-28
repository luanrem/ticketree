// What the user does with tabs, on the imitation of `window.tabGroups`: open, switch and close. The test and the scenario reach it
// through `host`, and the extension only sees the result and the events, as in VS Code.

import { FakeTab, FakeTabGroup, configurationValue, state, type TabGroupsChange, type TabsChange } from './state.ts';
import { customTabLabel } from './tab-label.ts';
import { TabInputCustom, TabInputNotebook, TabInputNotebookDiff, TabInputText, TabInputTextDiff } from './types.ts';

export interface OpenTabOptions {
  /** The title of the tab. Without it, a tab takes the name of its file, and a comparison the names of both sides. */
  label?: string;
  /** The group, counted from 0. A group that does not exist yet opens. The first one by default. */
  group?: number;
  /** False opens the tab in the background; the first tab of a group is the active one anyway. True by default. */
  active?: boolean;
}

function basename(path: string): string {
  return path.split('/').filter(Boolean).pop() ?? path;
}

function defaultLabel(input: unknown): string {
  if (input instanceof TabInputTextDiff || input instanceof TabInputNotebookDiff) return `${basename(input.original.path)} ↔ ${basename(input.modified.path)}`;
  if (input instanceof TabInputText || input instanceof TabInputCustom || input instanceof TabInputNotebook) return basename(input.uri.path);
  return '';
}

/** What the patterns of the workspace give a tab that shows one file; undefined for the other tabs, and when the custom labels are turned off. */
function customLabel(input: unknown): string | undefined {
  // VS Code turns the custom labels on by default.
  if (configurationValue('workbench.editor.customLabels.enabled') === false) return undefined;
  if (!(input instanceof TabInputText || input instanceof TabInputCustom || input instanceof TabInputNotebook)) return undefined;
  const path = input.uri.path;
  const folder = state.workspaceFolders.map((root) => ({ name: root.split('/').pop() ?? root, path: root })).find((root) => path.startsWith(`${root.path.replace(/\/+$/, '')}/`));
  return customTabLabel(configurationValue('workbench.editor.customLabels.patterns'), { path, folder });
}

/** Tells the extension what changed, in the order VS Code does: the groups first. Nothing is announced when nothing changed. */
function announce(tabs: Partial<TabsChange>, groups: Partial<TabGroupsChange>): void {
  const groupsChange = { opened: groups.opened ?? [], closed: groups.closed ?? [], changed: groups.changed ?? [] };
  if (groupsChange.opened.length + groupsChange.closed.length + groupsChange.changed.length > 0) state.tabGroupsChanged.fire(groupsChange);
  const tabsChange = { opened: tabs.opened ?? [], closed: tabs.closed ?? [], changed: tabs.changed ?? [] };
  if (tabsChange.opened.length + tabsChange.closed.length + tabsChange.changed.length > 0) state.tabsChanged.fire(tabsChange);
  state.changed.fire();
}

/** Makes the group the active one; returns the groups whose activity changed, the one that lost it first. */
function activateGroup(group: FakeTabGroup): FakeTabGroup[] {
  const previous = state.activeTabGroup;
  if (previous === group) return [];
  state.activeTabGroup = group;
  return [previous, group];
}

export function openTab(input: unknown, options: OpenTabOptions = {}): FakeTab {
  const column = options.group ?? 0;
  const opened: FakeTabGroup[] = [];
  while (state.tabGroups.length <= column) {
    const group = new FakeTabGroup(state.tabGroups.length + 1);
    state.tabGroups.push(group);
    opened.push(group);
  }
  const group = state.tabGroups[column] as FakeTabGroup;
  const tab = new FakeTab(() => options.label ?? customLabel(input) ?? defaultLabel(input), input, group);
  const previous = group.activeTab;
  group.tabs.push(tab);

  const active = options.active ?? true;
  const changedTabs: FakeTab[] = [];
  if (active || previous === undefined) {
    group.activeTab = tab;
    if (previous) changedTabs.push(previous);
  }
  // A group that just opened is announced as opened only, not also as changed.
  const changedGroups = active ? activateGroup(group).filter((changed) => !opened.includes(changed)) : [];
  announce({ opened: [tab], changed: changedTabs }, { opened, changed: changedGroups });
  return tab;
}

export function activateTab(tab: FakeTab): void {
  const group = tab.group;
  if (!group.tabs.includes(tab)) throw new Error(`the tab '${tab.label}' is closed`);
  const changedTabs: FakeTab[] = [];
  if (group.activeTab !== tab) {
    if (group.activeTab) changedTabs.push(group.activeTab);
    changedTabs.push(tab);
    group.activeTab = tab;
  }
  announce({ changed: changedTabs }, { changed: activateGroup(group) });
}

export function closeTab(tab: FakeTab): void {
  const group = tab.group;
  const index = group.tabs.indexOf(tab);
  if (index < 0) throw new Error(`the tab '${tab.label}' is already closed`);
  group.tabs.splice(index, 1);
  const changedTabs: FakeTab[] = [];
  if (group.activeTab === tab) {
    // The tab that took its place; the one before it when it was the last. A group with no tab left has no active tab.
    group.activeTab = group.tabs[index] ?? group.tabs[index - 1];
    if (group.activeTab) changedTabs.push(group.activeTab);
  }
  announce({ closed: [tab], changed: changedTabs }, {});
}
