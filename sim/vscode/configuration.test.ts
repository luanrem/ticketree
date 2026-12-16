import { beforeEach, describe, expect, it } from 'vitest';
import * as vscode from 'vscode';
import { host } from './host.ts';

const LABELS = 'workbench.editor.customLabels';

describe('workspace.getConfiguration', () => {
  beforeEach(() => host.reset());

  it('tells the value of each level apart: inspect gives the workspace value and the user value of a setting', () => {
    host.setConfiguration({ [`${LABELS}.patterns`]: { 'a/**': 'w' } });
    host.setConfiguration({ [`${LABELS}.patterns`]: { 'b/**': 'u' } }, 'user');
    expect(vscode.workspace.getConfiguration(LABELS).inspect('patterns')).toMatchObject({ workspaceValue: { 'a/**': 'w' }, globalValue: { 'b/**': 'u' } });
  });

  it('merges the objects of the levels in get, the workspace entry winning over the user one for the same key', () => {
    host.setConfiguration({ [`${LABELS}.patterns`]: { 'a/**': 'w', 'c/**': 'w' } });
    host.setConfiguration({ [`${LABELS}.patterns`]: { 'b/**': 'u', 'c/**': 'u' } }, 'user');
    expect(vscode.workspace.getConfiguration(LABELS).get('patterns')).toEqual({ 'b/**': 'u', 'c/**': 'w', 'a/**': 'w' });
  });

  it('takes the workspace value of a setting that is not an object over the user value', () => {
    host.setConfiguration({ 'demo.size': 3 }, 'user');
    expect(vscode.workspace.getConfiguration('demo').get('size')).toBe(3);
    host.setConfiguration({ 'demo.size': 5 });
    expect(vscode.workspace.getConfiguration('demo').get('size')).toBe(5);
  });

  it('writes to the level it is told to: the workspace target leaves the user value alone, and the other way round', async () => {
    host.setConfiguration({ 'demo.size': 3 }, 'user');
    await vscode.workspace.getConfiguration('demo').update('size', 5, vscode.ConfigurationTarget.Workspace);
    expect(vscode.workspace.getConfiguration('demo').inspect('size')).toMatchObject({ workspaceValue: 5, globalValue: 3 });
    await vscode.workspace.getConfiguration('demo').update('size', 7, vscode.ConfigurationTarget.Global);
    expect(vscode.workspace.getConfiguration('demo').inspect('size')).toMatchObject({ workspaceValue: 5, globalValue: 7 });
  });

  it('notes each update it writes, in order: the whole key, the value and the target asked for, or none, and the update with no target still goes to the workspace', async () => {
    await vscode.workspace.getConfiguration('demo').update('size', 5, vscode.ConfigurationTarget.Workspace);
    await vscode.workspace.getConfiguration(LABELS).update('patterns', { 'a/**': 'x' }, vscode.ConfigurationTarget.Global);
    await vscode.workspace.getConfiguration('demo').update('size', undefined);
    await vscode.workspace.getConfiguration('demo').update('color', 'red');
    expect(host.configurationUpdates).toEqual([
      { key: 'demo.size', value: 5, target: vscode.ConfigurationTarget.Workspace },
      { key: `${LABELS}.patterns`, value: { 'a/**': 'x' }, target: vscode.ConfigurationTarget.Global },
      { key: 'demo.size', value: undefined, target: undefined },
      { key: 'demo.color', value: 'red', target: undefined },
    ]);
    expect(vscode.workspace.getConfiguration('demo').inspect('color')?.workspaceValue).toBe('red');
  });

  it('notes no update the host fails, nor a setting the stage sets, and forgets the notes with the reset', async () => {
    host.setConfiguration({ 'demo.size': 5 });
    host.failConfigurationUpdates('EACCES: settings.json is read-only');
    await expect(vscode.workspace.getConfiguration('demo').update('size', 6, vscode.ConfigurationTarget.Workspace)).rejects.toThrow('EACCES');
    expect(host.configurationUpdates).toEqual([]);
    host.failConfigurationUpdates(undefined);
    await vscode.workspace.getConfiguration('demo').update('size', 6, vscode.ConfigurationTarget.Workspace);
    expect(host.configurationUpdates).toHaveLength(1);
    host.reset();
    expect(host.configurationUpdates).toEqual([]);
  });

  it('removes the value of the level when it is updated to undefined', async () => {
    host.setConfiguration({ 'demo.size': 5 });
    await vscode.workspace.getConfiguration('demo').update('size', undefined, vscode.ConfigurationTarget.Workspace);
    expect(vscode.workspace.getConfiguration('demo').inspect('size')?.workspaceValue).toBeUndefined();
  });

  it('rejects an update, and leaves the value as it was, while the host fails the writes of the configuration', async () => {
    host.setConfiguration({ 'demo.size': 5 });
    host.failConfigurationUpdates('EACCES: settings.json is read-only');
    await expect(vscode.workspace.getConfiguration('demo').update('size', 6, vscode.ConfigurationTarget.Workspace)).rejects.toThrow('EACCES: settings.json is read-only');
    expect(vscode.workspace.getConfiguration('demo').get('size')).toBe(5);
    host.failConfigurationUpdates(undefined);
    await vscode.workspace.getConfiguration('demo').update('size', 6, vscode.ConfigurationTarget.Workspace);
    expect(vscode.workspace.getConfiguration('demo').get('size')).toBe(6);
  });

  it('fails only the updates of the setting it is told to, and lets the others through', async () => {
    host.failConfigurationUpdates('EACCES: settings.json is read-only', 'files.readonlyInclude');
    await expect(vscode.workspace.getConfiguration('files').update('readonlyInclude', { 'a/**': true }, vscode.ConfigurationTarget.Workspace)).rejects.toThrow('EACCES');
    await vscode.workspace.getConfiguration(LABELS).update('patterns', { 'a/**': 'x' }, vscode.ConfigurationTarget.Workspace);
    expect(vscode.workspace.getConfiguration('files').inspect('readonlyInclude')?.workspaceValue).toBeUndefined();
    expect(vscode.workspace.getConfiguration(LABELS).inspect('patterns')?.workspaceValue).toEqual({ 'a/**': 'x' });
  });

  it('throws from inspect, and lets get and update through, while the host fails the inspections of the configuration', async () => {
    host.setConfiguration({ 'demo.size': 5 });
    host.failConfigurationInspects('settings.json cannot be read');
    expect(() => vscode.workspace.getConfiguration('demo').inspect('size')).toThrow('settings.json cannot be read');
    expect(vscode.workspace.getConfiguration('demo').get('size')).toBe(5);
    await vscode.workspace.getConfiguration('demo').update('size', 6, vscode.ConfigurationTarget.Workspace);
    host.failConfigurationInspects(undefined);
    expect(vscode.workspace.getConfiguration('demo').inspect('size')?.workspaceValue).toBe(6);
  });

  it.each(['workspace', 'user'] as const)('tells the extension about a change of the %s settings, affecting each key written and the sections above it', (level) => {
    const events: { affectsConfiguration(section: string): boolean }[] = [];
    vscode.workspace.onDidChangeConfiguration((event) => events.push(event));
    host.setConfiguration({ 'demo.issueUrlBase': 'https://tracker.example/browse/', 'shared.size': 3 }, level);
    expect(events).toHaveLength(1);
    const affects = (section: string): boolean | undefined => events[0]?.affectsConfiguration(section);
    expect(['demo.issueUrlBase', 'demo', 'shared.size', 'shared'].map(affects)).toEqual([true, true, true, true]);
    expect(['demo.issueUrlBase.x', 'shared.size.x'].map(affects)).toEqual([false, false]);
    expect(['demo.issue', 'demo.size', 'shared.color', 'other'].map(affects)).toEqual([false, false, false, false]);
  });

  it('forgets the failure of the inspections on reset', () => {
    host.failConfigurationInspects('settings.json cannot be read');
    host.reset();
    expect(vscode.workspace.getConfiguration('demo').inspect('size')?.key).toBe('demo.size');
  });
});

describe('the command workbench.action.openSettings', () => {
  beforeEach(() => host.reset());

  it('is a command of VS Code itself: it is only recorded, with its filter, and no settings screen opens', async () => {
    await expect(vscode.commands.executeCommand('workbench.action.openSettings', '@ext:demo.ext')).resolves.toBeUndefined();
    expect(host.executedCommands).toEqual([{ command: 'workbench.action.openSettings', args: ['@ext:demo.ext'] }]);
  });
});
