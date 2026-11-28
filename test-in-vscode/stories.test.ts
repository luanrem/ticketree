/// <reference types="mocha" />
import * as assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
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

  test('writes the tab labels and the locks of the workspace and keeps the Reference repos', async () => {
    const extension = vscode.extensions.getExtension<TestApi>('luanrem.ticketree');
    assert.ok(extension, 'VS Code did not find the extension luanrem.ticketree');
    const api = await extension.activate();
    // The two readings write the entries, each after its own reading: the Stories folder (the worktrees) and the Reference. Both are waited for.
    await api.storyKeys();
    await api.referencesWritten();

    const folder = vscode.workspace.workspaceFolders?.[0];
    assert.ok(folder, 'the test opens VS Code on the example workspace');
    const label = (shortKey: string): string => `\${filename}.\${extname} · ${shortKey}`;
    const entry = (story: string, subtask: string, repo: string): string => `${folder.name}/z-tickets/${story}/${subtask}/${repo}/**`;
    const reference = (repo: string): string => `${folder.name}/${repo}/**`;
    const repos = ['admin-tools', 'billing-api', 'docs-site', 'legacy-reports', 'shared-types', 'web-app'];

    // The workspace level, not the merged value: that is where the extension writes.
    const patterns = vscode.workspace.getConfiguration('workbench.editor.customLabels').inspect<Record<string, unknown>>('patterns')?.workspaceValue;
    assert.deepEqual(patterns, {
      [entry('ACME-100', 'ACME-101', 'billing-api')]: label('101'),
      [entry('ACME-200', 'ACME-201', 'web-app')]: label('201'),
      [entry('ACME-200', 'ACME-202', 'shared-types')]: label('202'),
      ...Object.fromEntries(repos.map((repo) => [reference(repo), label(`REF/${repo}`)])),
    });

    // The pattern of the lock is relative to the workspace folder, with no folder name in front, unlike the one of the tab label.
    const locks = vscode.workspace.getConfiguration('files').inspect<Record<string, unknown>>('readonlyInclude')?.workspaceValue;
    assert.deepEqual(locks, Object.fromEntries(repos.map((repo) => [`${repo}/**`, true])));

    // The sandbox saves this setting in the workspace. It is read from the file, and writing the entries must not take it out.
    const saved = JSON.parse(await readFile(`${folder.uri.fsPath}/.vscode/settings.json`, 'utf8')) as Record<string, unknown>;
    assert.deepEqual(saved['ticketree.referenceRepos'], repos);
  });
});
