import { beforeEach, describe, expect, it } from 'vitest';
import * as vscode from 'vscode';
import { host } from './host.ts';

describe('window.createStatusBarItem', () => {
  beforeEach(() => host.reset());

  it('makes an item that is hidden until it is shown, on the side and with the priority it was asked for', () => {
    const item = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, -100);
    expect([item.alignment, item.priority, host.statusBarItems[0]?.visible]).toEqual([vscode.StatusBarAlignment.Left, -100, false]);
    item.show();
    expect(host.statusBarItems.map((shown) => shown.visible)).toEqual([true]);
  });

  it('hides a shown item, and lists it no more once disposed', () => {
    const item = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left);
    item.show();
    item.hide();
    expect(host.statusBarItems[0]?.visible).toBe(false);
    item.dispose();
    expect(host.statusBarItems).toEqual([]);
  });

  it('asks the window to draw again when an item is shown or hidden, and not when it already is', () => {
    const item = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left);
    let drawn = 0;
    host.onDidChange(() => drawn++);
    item.hide();
    item.show();
    item.show();
    item.hide();
    item.hide();
    expect(drawn).toBe(2);
  });

  it('keeps the text, the tooltip and the color, which a theme color gives by its id', () => {
    const item = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left);
    item.text = '$(circle-filled) 101 · billing-api';
    item.tooltip = 'ACME-101 [billing-api] Calculate late fees';
    item.color = new vscode.ThemeColor('ticketree.storyBlue');
    expect([item.text, item.tooltip, item.color]).toEqual(['$(circle-filled) 101 · billing-api', 'ACME-101 [billing-api] Calculate late fees', new vscode.ThemeColor('ticketree.storyBlue')]);
  });

  it('has no name and no command until the extension gives them', () => {
    const item = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 0);
    expect([item.name, item.command]).toEqual([undefined, undefined]);
  });

  it('takes the id first when the id is given', () => {
    const item = vscode.window.createStatusBarItem('ticketree.test', vscode.StatusBarAlignment.Right, 3);
    expect([item.id, item.alignment, item.priority]).toEqual(['ticketree.test', vscode.StatusBarAlignment.Right, 3]);
  });

  it('throws the error of the stage when the item is shown or hidden, and leaves it as it was, while the host fails the status bar items', () => {
    const item = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left);
    host.failStatusBarItems('no status bar');
    expect(() => item.show()).toThrow('no status bar');
    expect(host.statusBarItems[0]?.visible).toBe(false);
    host.failStatusBarItems(undefined);
    item.show();
    host.failStatusBarItems('no status bar');
    expect(() => item.hide()).toThrow('no status bar');
    expect(host.statusBarItems[0]?.visible).toBe(true);
  });

  it('forgets the failure of the status bar items on reset', () => {
    host.failStatusBarItems('no status bar');
    host.reset();
    vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left).show();
    expect(host.statusBarItems[0]?.visible).toBe(true);
  });
});
