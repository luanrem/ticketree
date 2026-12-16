/// <reference types="mocha" />
import * as assert from 'node:assert/strict';
import { readFile, realpath } from 'node:fs/promises';
import { join } from 'node:path';
import * as vscode from 'vscode';
import type { TestApi } from '../src/vscode/start.ts';

// Runs inside a real VS Code, opened on the example workspace (scripts/test-in-vscode.ts). Mocha, because that is what
// @vscode/test-cli runs. It is not part of `pnpm test`: it downloads VS Code.

/** What the extension `vscode.git` exports, in the parts this test reads. */
interface GitExtensionExports {
  readonly enabled: boolean;
  getAPI(version: 1): { readonly repositories: readonly { readonly rootUri: vscode.Uri }[] };
}

suite('Ticketree inside VS Code', () => {
  test('activates without error and reports the three Stories of the example workspace', async () => {
    const extension = vscode.extensions.getExtension<TestApi>('luanrem.ticketree');
    assert.ok(extension, 'VS Code did not find the extension luanrem.ticketree');

    // activate() rejects when the extension's activate throws.
    const api = await extension.activate();

    assert.equal(extension.isActive, true);
    assert.deepEqual(await api.storyKeys(), ['ACME-100', 'ACME-200', 'ACME-300']);
  });

  // The user folder of this window has `editor.formatOnSave` on (scripts/test-in-vscode.ts), the way the owner's window was
  // when the settings file stayed unsaved (feature 07).
  test('writes the tab labels and the locks of the workspace and keeps the Reference repos', async () => {
    assert.equal(vscode.workspace.getConfiguration('editor').get('formatOnSave'), true, 'the test window must run with editor.formatOnSave on');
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

    // The manifest declares the setting and the sandbox saves it in the workspace. Writing the entries must not take it out.
    assert.deepEqual(vscode.workspace.getConfiguration('ticketree').get('referenceRepos'), repos);

    // The file itself, not what VS Code reports: both entries must be on disk, and the sandbox's own setting must still be there.
    const file = JSON.parse(await readFile(join(folder.uri.fsPath, '.vscode/settings.json'), 'utf8')) as Record<string, unknown>;
    assert.deepEqual(Object.keys(file).sort(), ['files.readonlyInclude', 'ticketree.referenceRepos', 'workbench.editor.customLabels.patterns']);

    // The extension must never leave a document with unsaved changes, and it must stay that way a moment after the writes
    // (a formatter on save can change the file after the save).
    const unsaved = (): string[] => vscode.workspace.textDocuments.filter((document) => document.isDirty).map((document) => document.uri.toString());
    assert.deepEqual(unsaved(), [], 'a document has unsaved changes right after the activation');
    await new Promise((resolve) => setTimeout(resolve, 2000));
    assert.deepEqual(unsaved(), [], 'a document has unsaved changes a moment after the activation');
  });

  // The sandbox of this window is in a temporary folder, outside any repository, as a workspace in a Codespace is. The VS Code Git
  // finds no worktree there by itself (it scans one level down), so each repository it has at the end was opened by a request.
  test('has the VS Code Git open a repository in the folder of each of the three worktrees', async () => {
    const extension = vscode.extensions.getExtension<TestApi>('luanrem.ticketree');
    assert.ok(extension, 'VS Code did not find the extension luanrem.ticketree');
    const api = await extension.activate();
    // The first reading of the tree is what asks, and the requests are waited for after it.
    await api.storyKeys();
    await api.gitRequestsAnswered();

    const folder = vscode.workspace.workspaceFolders?.[0];
    assert.ok(folder, 'the test opens VS Code on the example workspace');
    const git = vscode.extensions.getExtension<GitExtensionExports>('vscode.git');
    assert.ok(git, 'the VS Code Git is not in this window: the extension vscode.git is missing');
    const exports = await git.activate();
    assert.equal(exports.enabled, true, 'the VS Code Git is off in this window: git.enabled is false');
    // Only here, in the test: the extension reads nothing from the repositories of the VS Code Git.
    const opened = await Promise.all(exports.getAPI(1).repositories.map((repository) => realpath(repository.rootUri.fsPath)));
    const worktrees = await Promise.all(
      ['ACME-100/ACME-101/billing-api', 'ACME-200/ACME-201/web-app', 'ACME-200/ACME-202/shared-types'].map((path) => realpath(join(folder.uri.fsPath, 'z-tickets', path))),
    );
    for (const worktree of worktrees) assert.ok(opened.includes(worktree), `no repository open in ${worktree}; open: ${opened.join(', ')}`);
  });

  // The example of this window was just built, as the owner's was in the validation run: admin-tools, docs-site and legacy-reports were never fetched,
  // so the fetch of the opening (feature 10) runs, and legacy-reports, whose remote is gone, gets no access (feature 09).
  // docs/features/24-validation-run-corrections.md, "A busca da abertura".
  test('fetches when it opens on the example just built, and legacy-reports gets no access', async () => {
    const extension = vscode.extensions.getExtension<TestApi>('luanrem.ticketree');
    assert.ok(extension, 'VS Code did not find the extension luanrem.ticketree');
    const api = await extension.activate();
    // The fetch runs real git on the six repos: it is waited for, never with no limit.
    const limit = Date.now() + 45_000;
    let repos = await api.noAccessRepos();
    while (!repos.includes('legacy-reports') && Date.now() < limit) {
      await new Promise((resolve) => setTimeout(resolve, 200));
      repos = await api.noAccessRepos();
    }
    assert.deepEqual(repos, ['legacy-reports'], 'the fetch of the opening did not give legacy-reports no access within 45 seconds');
  });
});
