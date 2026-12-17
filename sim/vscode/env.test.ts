import { beforeEach, describe, expect, it } from 'vitest';
import * as vscode from 'vscode';
import { host } from './host.ts';

describe('env.openExternal', () => {
  beforeEach(() => host.reset());

  it('keeps each address it opens as text, in order, and answers that it opened it', async () => {
    await expect(vscode.env.openExternal(vscode.Uri.parse('https://tracker.example/browse/ACME-101'))).resolves.toBe(true);
    await expect(vscode.env.openExternal(vscode.Uri.parse('https://tracker.example/browse/ACME-100'))).resolves.toBe(true);
    expect(host.openedExternal).toEqual(['https://tracker.example/browse/ACME-101', 'https://tracker.example/browse/ACME-100']);
  });
});

describe('env.clipboard', () => {
  beforeEach(() => host.reset());

  it('is empty until something is written, and gives back the last text written', async () => {
    await expect(vscode.env.clipboard.readText()).resolves.toBe('');
    await vscode.env.clipboard.writeText("git -C '/ws' commit -m 'ACME-101: '");
    await vscode.env.clipboard.writeText('the second text');
    await expect(vscode.env.clipboard.readText()).resolves.toBe('the second text');
    expect(host.clipboard).toBe('the second text');
  });

  it('keeps the text as it is, with its quotes, new lines and spaces at the ends', async () => {
    await vscode.env.clipboard.writeText("  it's\n\"quoted\" $HOME `date`  ");
    await expect(vscode.env.clipboard.readText()).resolves.toBe("  it's\n\"quoted\" $HOME `date`  ");
  });

  it('rejects the write with the message of the stage, and keeps what it had, when the stage makes it fail', async () => {
    await vscode.env.clipboard.writeText('before');
    host.failClipboard('The clipboard is locked.');
    await expect(vscode.env.clipboard.writeText('after')).rejects.toThrow('The clipboard is locked.');
    await expect(vscode.env.clipboard.readText()).resolves.toBe('before');
    host.failClipboard(undefined);
    await vscode.env.clipboard.writeText('after');
    await expect(vscode.env.clipboard.readText()).resolves.toBe('after');
  });

  it('starts empty again when the stage is reset', async () => {
    await vscode.env.clipboard.writeText('before');
    host.failClipboard('The clipboard is locked.');
    host.reset();
    await expect(vscode.env.clipboard.readText()).resolves.toBe('');
    await expect(vscode.env.clipboard.writeText('after')).resolves.toBeUndefined();
  });
});
