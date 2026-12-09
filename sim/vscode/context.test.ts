import { beforeEach, describe, expect, it } from 'vitest';
import * as vscode from 'vscode';
import { host } from './host.ts';

describe('the context of the extension', () => {
  beforeEach(() => host.reset());

  it('has a workspaceState that keeps what was updated, and forgets a key updated to undefined', async () => {
    const { workspaceState } = host.createContext();
    expect(workspaceState.get('time')).toBeUndefined();
    expect(workspaceState.get('time', 7)).toBe(7);
    await workspaceState.update('time', 42);
    expect(workspaceState.get('time')).toBe(42);
    expect(workspaceState.keys()).toEqual(['time']);
    await workspaceState.update('time', undefined);
    expect(workspaceState.keys()).toEqual([]);
  });

  it('gives each new window its own workspaceState, and the same one to a window opened again on the workspace of an earlier one', async () => {
    const first = host.createContext();
    await first.workspaceState.update('time', 42);
    expect(host.createContext().workspaceState.get('time')).toBeUndefined();
    const reopened = host.createContext('/extension', first);
    expect(reopened.workspaceState.get('time')).toBe(42);
    expect(reopened.globalState.get('time')).toBeUndefined();
    expect(reopened.subscriptions).toEqual([]);
  });

  it('rejects setContext with the error of the stage, and keeps the key as it was, while the host fails the context keys', async () => {
    await vscode.commands.executeCommand('setContext', 'ticketree.demo', true);
    host.failContextKeys('no context');
    await expect(vscode.commands.executeCommand('setContext', 'ticketree.demo', false)).rejects.toThrow('no context');
    expect(host.contextKeys['ticketree.demo']).toBe(true);
    host.failContextKeys(undefined);
    await vscode.commands.executeCommand('setContext', 'ticketree.demo', false);
    expect(host.contextKeys['ticketree.demo']).toBe(false);
  });

  it('fails only the key it is told to, and lets the others through', async () => {
    host.failContextKeys('no context', 'ticketree.demo');
    await expect(vscode.commands.executeCommand('setContext', 'ticketree.demo', true)).rejects.toThrow('no context');
    await vscode.commands.executeCommand('setContext', 'ticketree.other', true);
    expect(host.contextKeys['ticketree.other']).toBe(true);
  });

  it('forgets the failure of the context keys on reset', async () => {
    host.failContextKeys('no context');
    host.reset();
    await vscode.commands.executeCommand('setContext', 'ticketree.demo', true);
    expect(host.contextKeys['ticketree.demo']).toBe(true);
  });
});
