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

describe('env.openExternal, when the stage makes it refuse or fail', () => {
  beforeEach(() => host.reset());
  const address = 'https://github.example/acme/shared-types/compare/ACME-202-filter-types?expand=1';

  it('answers false, as when the user refuses the question of VS Code about opening the site, and still keeps the address it was asked to open', async () => {
    host.refuseExternal(true);
    await expect(vscode.env.openExternal(vscode.Uri.parse(address))).resolves.toBe(false);
    expect(host.openedExternal).toEqual([address]);
  });

  it('answers true again when the stage stops refusing', async () => {
    host.refuseExternal(true);
    host.refuseExternal(false);
    await expect(vscode.env.openExternal(vscode.Uri.parse(address))).resolves.toBe(true);
  });

  it('rejects with the message of the stage, and keeps the address it was asked to open, when the stage makes it fail', async () => {
    host.failExternal('No browser to open the page.');
    await expect(vscode.env.openExternal(vscode.Uri.parse(address))).rejects.toThrow('No browser to open the page.');
    expect(host.openedExternal).toEqual([address]);
    host.failExternal(undefined);
    await expect(vscode.env.openExternal(vscode.Uri.parse(address))).resolves.toBe(true);
  });

  it('rejects, and does not answer false, when the stage makes it both refuse and fail', async () => {
    host.refuseExternal(true);
    host.failExternal('No browser to open the page.');
    await expect(vscode.env.openExternal(vscode.Uri.parse(address))).rejects.toThrow('No browser to open the page.');
  });

  it('answers true again when the stage is reset', async () => {
    host.refuseExternal(true);
    host.reset();
    await expect(vscode.env.openExternal(vscode.Uri.parse(address))).resolves.toBe(true);
    host.failExternal('No browser to open the page.');
    host.reset();
    await expect(vscode.env.openExternal(vscode.Uri.parse(address))).resolves.toBe(true);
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
