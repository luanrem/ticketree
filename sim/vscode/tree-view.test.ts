import { beforeEach, describe, expect, it } from 'vitest';
import * as vscode from 'vscode';
import { host } from './host.ts';

interface Item {
  id: string;
}

const STORY: Item = { id: 'story:ACME-400' };

describe('reveal of a tree view', () => {
  beforeEach(() => host.reset());

  it('keeps each element revealed with the options it was given, in order', async () => {
    const view = vscode.window.createTreeView<Item>('demo.rows', {
      treeDataProvider: { getTreeItem: (item) => ({ id: item.id }), getChildren: () => [STORY], getParent: () => undefined },
    });
    await view.reveal(STORY, { select: true, focus: true });
    await view.reveal(STORY);
    await view.reveal(STORY, { expand: 2 });
    expect(host.view('demo.rows')?.revealed).toEqual([
      { element: STORY, options: { select: true, focus: true } },
      { element: STORY, options: undefined },
      { element: STORY, options: { expand: 2 } },
    ]);
  });

  it('refuses, as VS Code does, when the provider of the tree has no getParent, and keeps nothing', async () => {
    const view = vscode.window.createTreeView<Item>('demo.rows', { treeDataProvider: { getTreeItem: (item) => ({ id: item.id }), getChildren: () => [STORY] } });
    await expect(view.reveal(STORY, { select: true, focus: true })).rejects.toThrow("Required registered TreeDataProvider to implement 'getParent' method to access 'reveal' method");
    expect(host.view('demo.rows')?.revealed).toEqual([]);
  });

  it('selects the element revealed, unless select is false, as VS Code does, and tells the listeners of the selection', async () => {
    const view = vscode.window.createTreeView<Item>('demo.rows', {
      treeDataProvider: { getTreeItem: (item) => ({ id: item.id }), getChildren: () => [STORY], getParent: () => undefined },
    });
    const told: (readonly Item[])[] = [];
    view.onDidChangeSelection((event) => told.push(event.selection));
    await view.reveal(STORY, { select: false });
    expect(view.selection).toEqual([]);
    await view.reveal(STORY);
    expect(view.selection).toEqual([STORY]);
    expect(told).toEqual([[STORY]]);
  });
});

describe('the visibility of a tree view', () => {
  beforeEach(() => host.reset());

  const provider = { getTreeItem: (item: Item) => ({ id: item.id }), getChildren: () => [STORY] };

  it('starts hidden, as a view whose container the user has not opened', () => {
    expect(vscode.window.createTreeView<Item>('demo.rows', { treeDataProvider: provider }).visible).toBe(false);
  });

  it('starts visible when the stage showed it before the view was created, and tells nobody', () => {
    host.setViewVisible('demo.rows', true);
    const view = vscode.window.createTreeView<Item>('demo.rows', { treeDataProvider: provider });
    expect(view.visible).toBe(true);
  });

  it('tells the listeners when the view is shown and hidden, and not when it stays as it was', () => {
    const view = vscode.window.createTreeView<Item>('demo.rows', { treeDataProvider: provider });
    const told: boolean[] = [];
    view.onDidChangeVisibility((event) => told.push(event.visible));
    host.setViewVisible('demo.rows', true);
    expect(view.visible).toBe(true);
    host.setViewVisible('demo.rows', true);
    host.setViewVisible('demo.rows', false);
    expect(view.visible).toBe(false);
    expect(told).toEqual([true, false]);
  });

  it('keeps the visibility of the stage for a view created again with the same id', () => {
    vscode.window.createTreeView<Item>('demo.rows', { treeDataProvider: provider }).dispose();
    host.setViewVisible('demo.rows', true);
    expect(vscode.window.createTreeView<Item>('demo.rows', { treeDataProvider: provider }).visible).toBe(true);
  });
});
