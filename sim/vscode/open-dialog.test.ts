import { beforeEach, describe, expect, it } from 'vitest';
import * as vscode from 'vscode';
import { host } from './host.ts';

const FOLDER_DIALOG: vscode.OpenDialogOptions = {
  title: 'Choose the Stories folder',
  openLabel: 'Use as Stories folder',
  canSelectFiles: false,
  canSelectFolders: true,
  canSelectMany: false,
  defaultUri: vscode.Uri.file('/workspace'),
};

describe('the dialog of window.showOpenDialog', () => {
  beforeEach(() => host.reset());

  it('keeps the options it was given and answers the folder the test says, as the only address, and the dialog closes', async () => {
    host.answerOpenDialogs('/workspace/work-items');
    const chosen = await vscode.window.showOpenDialog(FOLDER_DIALOG);
    expect(chosen?.map((uri) => uri.fsPath)).toEqual(['/workspace/work-items']);
    expect(host.openDialogs).toEqual([
      {
        title: 'Choose the Stories folder',
        openLabel: 'Use as Stories folder',
        canSelectFiles: false,
        canSelectFolders: true,
        canSelectMany: false,
        defaultPath: '/workspace',
        answer: '/workspace/work-items',
        open: false,
      },
    ]);
  });

  it('answers undefined when cancelled', async () => {
    host.answerOpenDialogs(undefined);
    await expect(vscode.window.showOpenDialog(FOLDER_DIALOG)).resolves.toBeUndefined();
    expect(host.openDialogs.map(({ answer, open }) => ({ answer, open }))).toEqual([{ answer: undefined, open: false }]);
  });

  it('gives each dialog the next answer, in order', async () => {
    host.answerOpenDialogs('/workspace', '/workspace/work/items');
    expect((await vscode.window.showOpenDialog(FOLDER_DIALOG))?.[0]?.fsPath).toBe('/workspace');
    expect((await vscode.window.showOpenDialog(FOLDER_DIALOG))?.[0]?.fsPath).toBe('/workspace/work/items');
    expect(host.openDialogs).toHaveLength(2);
  });

  it('stays open with no answer left', async () => {
    let settled = false;
    void vscode.window.showOpenDialog(FOLDER_DIALOG).then(() => (settled = true));
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(settled).toBe(false);
    expect(host.openDialogs.map(({ open }) => open)).toEqual([true]);
  });

  it('keeps no default folder when the extension gives none', async () => {
    host.answerOpenDialogs(undefined);
    await vscode.window.showOpenDialog({ canSelectFolders: true });
    expect(host.openDialogs.map(({ defaultPath, title, openLabel }) => ({ defaultPath, title, openLabel }))).toEqual([{ defaultPath: undefined, title: undefined, openLabel: undefined }]);
  });

  it('rejects with the message of the stage, and opens no dialog, when the stage makes it fail', async () => {
    host.failOpenDialogs('no dialogs here');
    host.answerOpenDialogs('/workspace/work-items');
    await expect(vscode.window.showOpenDialog(FOLDER_DIALOG)).rejects.toThrow('no dialogs here');
    expect(host.openDialogs).toEqual([]);
    host.failOpenDialogs(undefined);
    expect((await vscode.window.showOpenDialog(FOLDER_DIALOG))?.[0]?.fsPath).toBe('/workspace/work-items');
  });
});
