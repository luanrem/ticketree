/// <reference types="mocha" />
import * as assert from 'node:assert/strict';
import * as vscode from 'vscode';
import type { TestApi } from '../src/vscode/start.ts';

// Runs inside a real VS Code, opened on the example workspace (scripts/test-in-vscode.ts). Mocha, because that is what
// @vscode/test-cli runs. It is not part of `pnpm test`: it downloads VS Code.

suite('Ticketree inside VS Code', () => {
  test('activates without error and reports the three Stories of the example workspace', async () => {
    const extension = vscode.extensions.getExtension<TestApi>('luanrem.ticketree');
    assert.ok(extension, 'VS Code did not find the extension luanrem.ticketree');

    // activate() rejects when the extension's activate throws.
    const api = await extension.activate();

    assert.equal(extension.isActive, true);
    assert.deepEqual(await api.storyKeys(), ['ACME-100', 'ACME-200', 'ACME-300']);
  });
});
