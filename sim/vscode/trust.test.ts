import { beforeEach, describe, expect, it } from 'vitest';
import * as vscode from 'vscode';
import { host } from './host.ts';

describe('workspace trust', () => {
  beforeEach(() => host.reset());

  it('says the workspace is trusted until the host says it is not, as VS Code does with the trust turned off', () => {
    expect(vscode.workspace.isTrusted).toBe(true);
    host.setWorkspaceTrusted(false);
    expect(vscode.workspace.isTrusted).toBe(false);
  });

  it('keeps the context key isWorkspaceTrusted equal to isTrusted, before and after the trust is granted', () => {
    expect(host.contextKeyValues().isWorkspaceTrusted).toBe(true);
    host.setWorkspaceTrusted(false);
    expect(host.contextKeyValues().isWorkspaceTrusted).toBe(false);
    host.grantWorkspaceTrust();
    expect(host.contextKeyValues().isWorkspaceTrusted).toBe(true);
  });

  it('leaves the context key out of the keys the extension set, which are the only ones the extension owns', async () => {
    await vscode.commands.executeCommand('setContext', 'ticketree.demo', true);
    expect(host.contextKeys).toEqual({ 'ticketree.demo': true });
    expect(host.contextKeyValues()).toEqual({ isWorkspaceTrusted: true, 'ticketree.demo': true });
  });

  it('turns the workspace trusted and tells the listeners once when the host grants the trust', () => {
    host.setWorkspaceTrusted(false);
    let granted = 0;
    vscode.workspace.onDidGrantWorkspaceTrust(() => {
      granted++;
      expect(vscode.workspace.isTrusted).toBe(true);
    });
    host.grantWorkspaceTrust();
    expect(granted).toBe(1);
  });

  it('tells nobody when the host only says the workspace is not trusted', () => {
    let granted = 0;
    vscode.workspace.onDidGrantWorkspaceTrust(() => granted++);
    host.setWorkspaceTrusted(false);
    expect(granted).toBe(0);
  });

  it('does not tell a listener that was disposed', () => {
    host.setWorkspaceTrusted(false);
    let granted = 0;
    vscode.workspace.onDidGrantWorkspaceTrust(() => granted++).dispose();
    host.grantWorkspaceTrust();
    expect(granted).toBe(0);
  });

  it('asks the window to draw again when the trust is granted, because the welcome content follows the context key', () => {
    host.setWorkspaceTrusted(false);
    let drawn = 0;
    host.onDidChange(() => drawn++);
    host.grantWorkspaceTrust();
    expect(drawn).toBeGreaterThan(0);
  });

  it('takes the command workbench.trust.manage as a command of VS Code itself: it is only recorded, the trust screen does not open and the trust does not change', async () => {
    host.setWorkspaceTrusted(false);
    await expect(vscode.commands.executeCommand('workbench.trust.manage')).resolves.toBeUndefined();
    expect(host.executedCommands).toEqual([{ command: 'workbench.trust.manage', args: [] }]);
    expect(vscode.workspace.isTrusted).toBe(false);
  });

  it('trusts the workspace again after a reset', () => {
    host.setWorkspaceTrusted(false);
    host.reset();
    expect(vscode.workspace.isTrusted).toBe(true);
  });
});
