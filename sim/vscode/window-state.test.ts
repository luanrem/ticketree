import { beforeEach, describe, expect, it } from 'vitest';
import * as vscode from 'vscode';
import { host } from './host.ts';

describe('window.state, when the stage moves the focus of the window', () => {
  beforeEach(() => host.reset());

  function watchState(): { focused: boolean; active: boolean }[] {
    const events: { focused: boolean; active: boolean }[] = [];
    vscode.window.onDidChangeWindowState((event) => events.push({ focused: event.focused, active: event.active }));
    return events;
  }

  it('starts with the window focused', () => {
    expect(vscode.window.state.focused).toBe(true);
  });

  it('says nothing when the focus is set to the value it already has', () => {
    const events = watchState();
    host.setWindowFocused(true);
    expect(events).toEqual([]);
    expect(vscode.window.state.focused).toBe(true);
  });

  it('changes the state and tells it once when the window loses the focus', () => {
    const events = watchState();
    host.setWindowFocused(false);
    expect(events).toEqual([{ focused: false, active: true }]);
    expect(vscode.window.state.focused).toBe(false);
  });

  it('says nothing when the window is already without the focus', () => {
    host.setWindowFocused(false);
    const events = watchState();
    host.setWindowFocused(false);
    expect(events).toEqual([]);
    expect(vscode.window.state.focused).toBe(false);
  });

  it('tells that the focus is back when the window gets it again', () => {
    host.setWindowFocused(false);
    const events = watchState();
    host.setWindowFocused(true);
    expect(events).toEqual([{ focused: true, active: true }]);
    expect(vscode.window.state.focused).toBe(true);
  });

  it('gives the focus back to the window on reset', () => {
    host.setWindowFocused(false);
    host.reset();
    expect(vscode.window.state.focused).toBe(true);
  });

  it('starts with the window active', () => {
    expect(vscode.window.state.active).toBe(true);
  });

  it('changes the activity and tells the whole state once when the user stops using the window', () => {
    const events = watchState();
    host.setWindowActive(false);
    expect(events).toEqual([{ focused: true, active: false }]);
    expect(vscode.window.state.active).toBe(false);
  });

  it('says nothing when the activity is set to the value it already has', () => {
    const events = watchState();
    host.setWindowActive(true);
    expect(events).toEqual([]);
    host.setWindowActive(false);
    events.length = 0;
    host.setWindowActive(false);
    expect(events).toEqual([]);
  });

  it('keeps the activity when the focus changes', () => {
    host.setWindowActive(false);
    const events = watchState();
    host.setWindowFocused(false);
    expect(events).toEqual([{ focused: false, active: false }]);
    expect(vscode.window.state).toEqual({ focused: false, active: false });
  });

  it('keeps the focus when the activity changes', () => {
    host.setWindowFocused(false);
    host.setWindowActive(false);
    host.setWindowActive(true);
    expect(vscode.window.state).toEqual({ focused: false, active: true });
  });

  it('gives the activity back to the window on reset', () => {
    host.setWindowActive(false);
    host.reset();
    expect(vscode.window.state).toEqual({ focused: true, active: true });
  });
});
