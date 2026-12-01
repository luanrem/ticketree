import { beforeEach, describe, expect, it } from 'vitest';
import * as vscode from 'vscode';
import { host } from './host.ts';

describe('Position, Range and Selection', () => {
  it('holds a line and a character, counted from 0', () => {
    const position = new vscode.Position(1, 4);
    expect([position.line, position.character]).toEqual([1, 4]);
  });

  it('makes a range from two positions or from four numbers, with the start first', () => {
    const fromPositions = new vscode.Range(new vscode.Position(2, 0), new vscode.Position(2, 5));
    const fromNumbers = new vscode.Range(2, 0, 2, 5);
    expect(fromNumbers).toEqual(fromPositions);
    expect([fromNumbers.start.line, fromNumbers.end.character, fromNumbers.isEmpty]).toEqual([2, 5, false]);
  });

  it('puts the end before the start back in order, as VS Code does for a range', () => {
    const range = new vscode.Range(3, 2, 1, 0);
    expect([range.start.line, range.end.line]).toEqual([1, 3]);
  });

  it('says an empty range, which is where a cursor is, has the same start and end', () => {
    expect(new vscode.Range(4, 0, 4, 0).isEmpty).toBe(true);
  });

  it('is a range that remembers where the cursor is: the active end is where the user is', () => {
    const selection = new vscode.Selection(1, 0, 3, 2);
    expect([selection.anchor.line, selection.active.line, selection.isReversed]).toEqual([1, 3, false]);
    expect(selection).toBeInstanceOf(vscode.Range);
  });
});

describe('window.activeTextEditor', () => {
  beforeEach(() => host.reset());

  it('is undefined while the stage has no text editor', () => {
    expect(vscode.window.activeTextEditor).toBeUndefined();
  });

  it('gives the file and the cursor the stage set, as VS Code gives the editor the user is in', () => {
    host.setActiveTextEditor('/ws/a.ts', { line: 1, character: 3 });
    const editor = vscode.window.activeTextEditor;
    expect(editor?.document.uri.toString()).toBe('file:///ws/a.ts');
    expect([editor?.selection.active.line, editor?.selection.active.character, editor?.selection.isEmpty]).toEqual([1, 3, true]);
  });

  it('puts the cursor at the start of the first line when the stage gives none', () => {
    host.setActiveTextEditor('/ws/a.ts');
    expect([vscode.window.activeTextEditor?.selection.active.line, vscode.window.activeTextEditor?.selection.active.character]).toEqual([0, 0]);
  });

  it('is undefined again when the stage closes the editor', () => {
    host.setActiveTextEditor('/ws/a.ts');
    host.setActiveTextEditor(undefined);
    expect(vscode.window.activeTextEditor).toBeUndefined();
  });

  it('is forgotten with the rest of the stage', () => {
    host.setActiveTextEditor('/ws/a.ts');
    host.reset();
    expect(vscode.window.activeTextEditor).toBeUndefined();
  });
});

describe('the command vscode.open', () => {
  beforeEach(() => host.reset());

  it('is recorded as asked, with its arguments as they came, and opens no tab', async () => {
    const target = vscode.Uri.file('/ws/a.ts');
    const options = { viewColumn: vscode.ViewColumn.Active, preview: true, selection: new vscode.Range(1, 0, 1, 0) };
    await vscode.commands.executeCommand('vscode.open', target, options);
    expect(host.executedCommands).toEqual([{ command: 'vscode.open', args: [target, options] }]);
    expect(vscode.window.tabGroups.activeTabGroup.tabs).toEqual([]);
  });

  it('refuses something that is not an address, as the command of VS Code does', async () => {
    await expect(vscode.commands.executeCommand('vscode.open', '/ws/a.ts')).rejects.toThrow(/vscode\.open/);
  });

  it('refuses a selection that is not a range', async () => {
    await expect(vscode.commands.executeCommand('vscode.open', vscode.Uri.file('/ws/a.ts'), { selection: { line: 1 } })).rejects.toThrow(/vscode\.open.*selection/);
  });

  it('knows the column of the active group as -1, and the others as their number', () => {
    expect([vscode.ViewColumn.Active, vscode.ViewColumn.Beside, vscode.ViewColumn.One, vscode.ViewColumn.Two]).toEqual([-1, -2, 1, 2]);
  });
});

describe('the command vscode.diff with a selection', () => {
  beforeEach(() => host.reset());

  it('is recorded with the selection of its options', async () => {
    const options = { preview: true, selection: new vscode.Range(1, 0, 1, 0) };
    await vscode.commands.executeCommand('vscode.diff', vscode.Uri.file('/a'), vscode.Uri.file('/b'), 'a (REF ↔ 101)', options);
    expect(host.executedCommands[0]?.args[3]).toBe(options);
  });

  it('refuses a selection that is not a range', async () => {
    await expect(vscode.commands.executeCommand('vscode.diff', vscode.Uri.file('/a'), vscode.Uri.file('/b'), 'a', { selection: 3 })).rejects.toThrow(/vscode\.diff.*selection/);
  });
});
