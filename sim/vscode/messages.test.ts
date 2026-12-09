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

  it('forgets the failure on reset', () => {
    host.failNotices('no window');
    host.reset();
    void vscode.window.showErrorMessage('Something failed');
    expect(host.messages).toHaveLength(1);
  });
});
