import { beforeEach, describe, expect, it } from 'vitest';
import * as vscode from 'vscode';
import { host } from './host.ts';

/** A provider with one file, `/a.bin`, and no folders; the writes are refused as a read-only one refuses them. */
function providerOf(bytes: Uint8Array): vscode.FileSystemProvider {
  const refuse = (): never => {
    throw vscode.FileSystemError.NoPermissions('read only');
  };
  return {
    onDidChangeFile: new vscode.EventEmitter<vscode.FileChangeEvent[]>().event,
    watch: () => new vscode.Disposable(() => undefined),
    stat: () => ({ type: vscode.FileType.File, ctime: 0, mtime: 0, size: bytes.length }),
    readDirectory: () => [],
    createDirectory: refuse,
    readFile: () => bytes,
    writeFile: refuse,
    delete: refuse,
    rename: refuse,
  };
}

describe('workspace.registerFileSystemProvider', () => {
  beforeEach(() => host.reset());

  it('gives the bytes of a file through the provider of the scheme of its address, as the provider has them', async () => {
    const bytes = Uint8Array.of(0, 255, 13, 10, 200);
    vscode.workspace.registerFileSystemProvider('demo', providerOf(bytes), { isReadonly: true });
    expect(await vscode.workspace.fs.readFile(vscode.Uri.from({ scheme: 'demo', path: '/a.bin' }))).toEqual(bytes);
  });

  it('asks the provider with the address it was given, the query included', async () => {
    const asked: vscode.Uri[] = [];
    vscode.workspace.registerFileSystemProvider('demo', { ...providerOf(new Uint8Array()), readFile: (uri) => (asked.push(uri), new Uint8Array()) }, {});
    await vscode.workspace.fs.readFile(vscode.Uri.from({ scheme: 'demo', path: '/src/a.ts', query: '/ws/a b' }));
    expect(asked.map((uri) => [uri.scheme, uri.path, uri.query])).toEqual([['demo', '/src/a.ts', '/ws/a b']]);
  });

  it('keeps what the provider was registered with, for the test to read: the scheme and the options', () => {
    const provider = providerOf(new Uint8Array());
    vscode.workspace.registerFileSystemProvider('demo', provider, { isReadonly: true });
    expect(host.fileSystemProvider('demo')).toEqual({ provider, options: { isReadonly: true } });
    expect(host.fileSystemProvider('other')).toBeUndefined();
  });

  it('turns the failure of the provider into the failure of the read, with the error the provider threw', async () => {
    const failing = { ...providerOf(new Uint8Array()), readFile: (): never => { throw vscode.FileSystemError.Unavailable('git failed'); } };
    vscode.workspace.registerFileSystemProvider('demo', failing, {});
    await expect(vscode.workspace.fs.readFile(vscode.Uri.from({ scheme: 'demo', path: '/a' }))).rejects.toMatchObject({ code: 'Unavailable', message: 'git failed' });
  });

  it('waits for a provider that answers later', async () => {
    const bytes = Uint8Array.of(1, 2);
    vscode.workspace.registerFileSystemProvider('demo', { ...providerOf(bytes), readFile: () => Promise.resolve(bytes) }, {});
    expect(await vscode.workspace.fs.readFile(vscode.Uri.from({ scheme: 'demo', path: '/a' }))).toEqual(bytes);
  });

  it('refuses to read an address whose scheme has no provider', async () => {
    await expect(vscode.workspace.fs.readFile(vscode.Uri.from({ scheme: 'nobody', path: '/a' }))).rejects.toMatchObject({ code: 'Unavailable' });
  });

  it('refuses a second provider for a scheme that has one, as VS Code does', () => {
    vscode.workspace.registerFileSystemProvider('demo', providerOf(new Uint8Array()), {});
    expect(() => vscode.workspace.registerFileSystemProvider('demo', providerOf(new Uint8Array()), {})).toThrow(/demo/);
  });

  it('stops answering for the scheme once the registration is disposed, and lets another provider take it', async () => {
    const registration = vscode.workspace.registerFileSystemProvider('demo', providerOf(Uint8Array.of(1)), {});
    registration.dispose();
    await expect(vscode.workspace.fs.readFile(vscode.Uri.from({ scheme: 'demo', path: '/a' }))).rejects.toMatchObject({ code: 'Unavailable' });
    expect(() => vscode.workspace.registerFileSystemProvider('demo', providerOf(Uint8Array.of(2)), {})).not.toThrow();
  });

  it('forgets the providers on reset', () => {
    vscode.workspace.registerFileSystemProvider('demo', providerOf(new Uint8Array()), {});
    host.reset();
    expect(host.fileSystemProvider('demo')).toBeUndefined();
  });
});

describe('FileSystemError', () => {
  it('is an Error that carries the name of its kind as its code and the message it was given', () => {
    const error = vscode.FileSystemError.NoPermissions('read only');
    expect([error instanceof Error, error instanceof vscode.FileSystemError, error.code, error.message]).toEqual([true, true, 'NoPermissions', 'read only']);
    expect(vscode.FileSystemError.Unavailable('gone').code).toBe('Unavailable');
  });
});

describe('the command vscode.diff', () => {
  beforeEach(() => host.reset());

  it('is recorded as asked, with its arguments as they came, and opens no tab', async () => {
    const left = vscode.Uri.from({ scheme: 'demo', path: '/a.ts' });
    const right = vscode.Uri.file('/ws/a.ts');
    await vscode.commands.executeCommand('vscode.diff', left, right, 'a.ts · 101', { preview: true });
    expect(host.executedCommands).toEqual([{ command: 'vscode.diff', args: [left, right, 'a.ts · 101', { preview: true }] }]);
    expect(vscode.window.tabGroups.activeTabGroup.tabs).toEqual([]);
  });

  it('is there for the extension to ask without anyone registering it, and for a test to ask again', async () => {
    const left = vscode.Uri.file('/a');
    await vscode.commands.executeCommand('vscode.diff', left, left);
    await vscode.commands.executeCommand('vscode.diff', left, left);
    expect(host.executedCommands.length).toBe(2);
  });

  it('refuses a left or a right side that is not an address, as the command of VS Code does', async () => {
    await expect(vscode.commands.executeCommand('vscode.diff', '/a', vscode.Uri.file('/b'))).rejects.toThrow(/vscode\.diff/);
    await expect(vscode.commands.executeCommand('vscode.diff', vscode.Uri.file('/a'), undefined)).rejects.toThrow(/vscode\.diff/);
  });

  it('still fails for a command that nobody registered and is not built in', async () => {
    await expect(vscode.commands.executeCommand('nobody.knows')).rejects.toThrow("command 'nobody.knows' not found");
  });
});
