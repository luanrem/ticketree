import { beforeEach, describe, expect, it } from 'vitest';
import * as vscode from 'vscode';
import { host } from './host.ts';

describe('the notices of window.show*Message', () => {
  beforeEach(() => host.reset());

  it('rejects every kind of notice with the error of the stage, and shows none, while the host fails the notices', async () => {
    host.failNotices('no window');
    await expect(vscode.window.showErrorMessage('Something failed', 'Show Details')).rejects.toThrow('no window');
    await expect(vscode.window.showWarningMessage('Careful')).rejects.toThrow('no window');
    await expect(vscode.window.showInformationMessage('Done')).rejects.toThrow('no window');
    expect(host.messages).toEqual([]);
  });

  it('keeps the message of the error as given, with every line of it', async () => {
    host.failNotices("fatal: unable to access 'https://user:token@example.test/web-app.git/'\nhint: check the address");
    await expect(vscode.window.showErrorMessage('Something failed')).rejects.toThrow(/token@example\.test\/web-app\.git\/'\nhint: check the address$/);
  });

  it('shows notices again when the host stops failing them', () => {
    host.failNotices('no window');
    host.failNotices(undefined);
    void vscode.window.showErrorMessage('Something failed');
    expect(host.messages.map((message) => message.text)).toEqual(['Something failed']);
  });

  it('keeps a warning with modal: true and a detail as a modal with that detail, and resolves with the button the user picks', async () => {
    const choice = vscode.window.showWarningMessage('Abort the update of 201?', { modal: true, detail: 'Discards the merge in progress.' }, 'Abort update');
    const [message] = host.openMessages;
    if (!message) throw new Error('no modal');
    expect([message.severity, message.text, message.detail, message.modal, message.buttons]).toEqual(['warning', 'Abort the update of 201?', 'Discards the merge in progress.', true, ['Abort update']]);
    host.answer(message, 'Abort update');
    expect(await choice).toBe('Abort update');
  });

  it('resolves a modal with undefined when the user cancels it, as the Cancel button VS Code adds to every modal does', async () => {
    const choice = vscode.window.showWarningMessage('Abort the update of 201?', { modal: true }, 'Abort update');
    const [message] = host.openMessages;
    if (!message) throw new Error('no modal');
    host.answer(message, undefined);
    expect(await choice).toBeUndefined();
    expect(host.openMessages).toEqual([]);
  });

  it('forgets the failure on reset', () => {
    host.failNotices('no window');
    host.reset();
    void vscode.window.showErrorMessage('Something failed');
    expect(host.messages).toHaveLength(1);
  });
});
