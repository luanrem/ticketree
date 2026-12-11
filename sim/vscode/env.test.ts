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
