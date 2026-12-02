import { beforeEach, describe, expect, it } from 'vitest';
import * as vscode from 'vscode';
import { host } from './host.ts';

const SETTINGS = '/ws/.vscode/settings.json';

const find = (path: string): vscode.TextDocument | undefined => vscode.workspace.textDocuments.find((document) => document.uri.fsPath === path);

describe('workspace.textDocuments', () => {
  beforeEach(() => host.reset());

  it('has no document until the host opens one', () => {
    expect(vscode.workspace.textDocuments).toEqual([]);
  });

  it('lists a document the host opened, saved, with its address and its file name', () => {
    host.openDocument(SETTINGS);
    const document = find(SETTINGS);
    expect([document?.uri.scheme, document?.fileName, document?.isDirty, document?.isClosed]).toEqual(['file', SETTINGS, false, false]);
  });

  it('opens a document with unsaved changes when the host says so', () => {
    host.openDocument(SETTINGS, { dirty: true });
    expect(find(SETTINGS)?.isDirty).toBe(true);
  });

  it('keeps one document for a file the host opens twice, and does not undo its unsaved changes', () => {
    host.openDocument(SETTINGS, { dirty: true });
    host.openDocument(SETTINGS);
    expect(vscode.workspace.textDocuments).toHaveLength(1);
    expect(find(SETTINGS)?.isDirty).toBe(true);
  });

  it('gives the same document object while the file stays open, so a reader that kept it sees the change', () => {
    host.openDocument(SETTINGS);
    const kept = find(SETTINGS);
    host.setDocumentDirty(SETTINGS, true);
    expect(kept?.isDirty).toBe(true);
    host.setDocumentDirty(SETTINGS, false);
    expect(kept?.isDirty).toBe(false);
  });

  it('removes a document the host closes, and marks the one a reader kept as closed, without telling anyone it was saved', () => {
    host.openDocument(SETTINGS, { dirty: true });
    const kept = find(SETTINGS);
    let saved = 0;
    vscode.workspace.onDidSaveTextDocument(() => saved++);
    host.closeDocument(SETTINGS);
    expect(find(SETTINGS)).toBeUndefined();
    expect(kept?.isClosed).toBe(true);
    expect(saved).toBe(0);
  });

  it('refuses to change or close a document that is not open, because that is a mistake of the test', () => {
    expect(() => host.setDocumentDirty(SETTINGS, true)).toThrow(/not open/);
    expect(() => host.closeDocument(SETTINGS)).toThrow(/not open/);
    expect(() => host.saveDocument(SETTINGS)).toThrow(/not open/);
  });

  it('forgets every document after a reset', () => {
    host.openDocument(SETTINGS);
    host.reset();
    expect(vscode.workspace.textDocuments).toEqual([]);
  });
});

describe('workspace.onDidSaveTextDocument', () => {
  beforeEach(() => host.reset());

  it('tells the listeners, with the document, once when the host saves it, and the document is no longer dirty by then', () => {
    host.openDocument(SETTINGS, { dirty: true });
    const seen: [string, boolean][] = [];
    vscode.workspace.onDidSaveTextDocument((document) => seen.push([document.uri.fsPath, document.isDirty]));
    host.saveDocument(SETTINGS);
    expect(seen).toEqual([[SETTINGS, false]]);
  });

  it('does not tell a listener that was disposed', () => {
    host.openDocument(SETTINGS, { dirty: true });
    let saved = 0;
    vscode.workspace.onDidSaveTextDocument(() => saved++).dispose();
    host.saveDocument(SETTINGS);
    expect(saved).toBe(0);
  });

  it('tells nobody when the unsaved changes go away without a save', () => {
    host.openDocument(SETTINGS, { dirty: true });
    let saved = 0;
    vscode.workspace.onDidSaveTextDocument(() => saved++);
    host.setDocumentDirty(SETTINGS, false);
    expect(saved).toBe(0);
  });

  it('lets a listener change the document right after the save, as a formatter on save does', () => {
    host.openDocument(SETTINGS, { dirty: true });
    vscode.workspace.onDidSaveTextDocument((document) => host.setDocumentDirty(document.uri.fsPath, true));
    host.saveDocument(SETTINGS);
    expect(find(SETTINGS)?.isDirty).toBe(true);
  });
});

describe('a refused update of the configuration and a document with unsaved changes', () => {
  beforeEach(() => host.reset());

  it('leaves it to the host to say which updates fail, whatever the text of the error, with the document unsaved or saved', async () => {
    host.openDocument(SETTINGS, { dirty: true });
    host.failConfigurationUpdates('boom');
    await expect(vscode.workspace.getConfiguration('demo').update('size', 1, vscode.ConfigurationTarget.Workspace)).rejects.toThrow('boom');
    host.saveDocument(SETTINGS);
    await expect(vscode.workspace.getConfiguration('demo').update('size', 1, vscode.ConfigurationTarget.Workspace)).rejects.toThrow('boom');
    host.failConfigurationUpdates(undefined);
    await vscode.workspace.getConfiguration('demo').update('size', 1, vscode.ConfigurationTarget.Workspace);
    expect(vscode.workspace.getConfiguration('demo').get('size')).toBe(1);
  });
});

describe('the requests to save or to revert a document', () => {
  beforeEach(() => host.reset());

  it('records none while nobody asks', () => {
    host.openDocument(SETTINGS, { dirty: true });
    host.saveDocument(SETTINGS);
    expect(host.saveAndRevertRequests).toEqual([]);
  });

  it('records TextDocument.save, and saves the document as VS Code does', async () => {
    host.openDocument(SETTINGS, { dirty: true });
    let saved = 0;
    vscode.workspace.onDidSaveTextDocument(() => saved++);
    await expect(find(SETTINGS)?.save()).resolves.toBe(true);
    expect(host.saveAndRevertRequests).toEqual(['TextDocument.save']);
    expect([find(SETTINGS)?.isDirty, saved]).toEqual([false, 1]);
  });

  it('records workspace.save with the file, and saves it', async () => {
    host.openDocument(SETTINGS, { dirty: true });
    await vscode.workspace.save(vscode.Uri.file(SETTINGS));
    expect(host.saveAndRevertRequests).toEqual(['workspace.save']);
    expect(find(SETTINGS)?.isDirty).toBe(false);
  });

  it('records workspace.saveAll, and saves every document that has unsaved changes', async () => {
    host.openDocument(SETTINGS, { dirty: true });
    host.openDocument('/ws/other.ts', { dirty: true });
    await vscode.workspace.saveAll();
    expect(host.saveAndRevertRequests).toEqual(['workspace.saveAll']);
    expect(vscode.workspace.textDocuments.map((document) => document.isDirty)).toEqual([false, false]);
  });

  it('records the commands that save or revert, and changes nothing, as for the other commands of VS Code itself', async () => {
    host.openDocument(SETTINGS, { dirty: true });
    await vscode.commands.executeCommand('workbench.action.files.save');
    await vscode.commands.executeCommand('workbench.action.files.saveAll');
    await vscode.commands.executeCommand('workbench.action.files.revert');
    expect(host.saveAndRevertRequests).toEqual(['workbench.action.files.save', 'workbench.action.files.saveAll', 'workbench.action.files.revert']);
    expect(find(SETTINGS)?.isDirty).toBe(true);
  });

  it('does not record a command that has nothing to do with saving or reverting', async () => {
    await vscode.commands.executeCommand('setContext', 'demo', true);
    expect(host.saveAndRevertRequests).toEqual([]);
  });
});
