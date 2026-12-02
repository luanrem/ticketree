import { beforeEach, describe, expect, it } from 'vitest';
import * as vscode from 'vscode';
import { host } from '../vscode/host.ts';
import type { Manifest } from './manifest.ts';
import { collectWorkbench, readView } from './snapshot.ts';

const manifest: Manifest = {
  contributes: {
    viewsContainers: { activitybar: [{ id: 'demo', title: 'Demo', icon: '$(star)' }] },
    views: { demo: [{ id: 'demo.guarded', name: 'Guarded' }, { id: 'demo.bare', name: 'Bare' }] },
    viewsWelcome: [
      { view: 'demo.guarded', contents: 'Off in Restricted Mode.\n[Manage Workspace Trust](command:workbench.trust.manage)', when: '!isWorkspaceTrusted' },
      { view: 'demo.guarded', contents: 'Nothing configured.', when: 'isWorkspaceTrusted' },
    ],
  },
};

const views = async () => (await collectWorkbench(manifest)).containers[0]?.views ?? [];

describe('the welcome content of a view with no provider', () => {
  beforeEach(() => host.reset());

  it('shows the welcome content of the manifest, as VS Code does for a view nobody registered a provider for', async () => {
    host.setWorkspaceTrusted(false);
    expect((await views())[0]).toMatchObject({
      registered: false,
      rows: [],
      message: '',
      welcome: [{ text: 'Off in Restricted Mode.' }, { text: 'Manage Workspace Trust', command: 'workbench.trust.manage' }],
    });
  });

  it('shows no welcome content for a view that has none in the manifest, and keeps the note that nobody registered a provider', async () => {
    expect((await views())[1]).toMatchObject({ registered: false, welcome: [] });
  });

  it('follows isWorkspaceTrusted in the when clause: the text of the trusted workspace takes the place of the other once the trust is granted', async () => {
    host.setWorkspaceTrusted(false);
    expect((await views())[0]?.welcome.map((line) => line.text)).toEqual(['Off in Restricted Mode.', 'Manage Workspace Trust']);
    host.grantWorkspaceTrust();
    expect((await views())[0]?.welcome.map((line) => line.text)).toEqual(['Nothing configured.']);
  });

  it('reads a single view with the same keys, as a test of the thin layer does', async () => {
    host.setWorkspaceTrusted(false);
    expect((await readView('demo.guarded', manifest)).welcome[0]).toEqual({ text: 'Off in Restricted Mode.' });
  });

  it('shows the welcome content only while the view has no rows and no message when a provider is registered', async () => {
    host.setWorkspaceTrusted(false);
    vscode.window.registerTreeDataProvider('demo.guarded', { getChildren: () => ['row'], getTreeItem: (label: string) => new vscode.TreeItem(label) });
    expect((await views())[0]).toMatchObject({ registered: true, welcome: [] });
  });
});
