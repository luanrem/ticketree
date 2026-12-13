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
