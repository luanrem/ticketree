import { beforeEach, describe, expect, it } from 'vitest';
import * as vscode from 'vscode';
import { host } from './host.ts';

describe('window.state, when the stage moves the focus of the window', () => {
  beforeEach(() => host.reset());

  function watchFocus(): boolean[] {
    const events: boolean[] = [];
    vscode.window.onDidChangeWindowState((event) => events.push(event.focused));
    return events;
  }

  it('starts with the window focused', () => {
    expect(vscode.window.state.focused).toBe(true);
  });

  it('says nothing when the focus is set to the value it already has', () => {
    const events = watchFocus();
    host.setWindowFocused(true);
    expect(events).toEqual([]);
    expect(vscode.window.state.focused).toBe(true);
  });

  it('changes the state and tells it once when the window loses the focus', () => {
    const events = watchFocus();
    host.setWindowFocused(false);
    expect(events).toEqual([false]);
    expect(vscode.window.state.focused).toBe(false);
  });

  it('says nothing when the window is already without the focus', () => {
    host.setWindowFocused(false);
    const events = watchFocus();
    host.setWindowFocused(false);
    expect(events).toEqual([]);
    expect(vscode.window.state.focused).toBe(false);
  });

  it('tells that the focus is back when the window gets it again', () => {
    host.setWindowFocused(false);
    const events = watchFocus();
    host.setWindowFocused(true);
    expect(events).toEqual([true]);
    expect(vscode.window.state.focused).toBe(true);
  });

  it('gives the focus back to the window on reset', () => {
    host.setWindowFocused(false);
    host.reset();
    expect(vscode.window.state.focused).toBe(true);
  });
});
