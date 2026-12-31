import { beforeEach, describe, expect, it } from 'vitest';
import * as vscode from 'vscode';
import { testCard } from '../scenarios/test-card.ts';
import { host } from '../vscode/host.ts';
import { collectWorkbench, findRow, readView } from './snapshot.ts';

const manifest = testCard.manifest ?? {};

describe('the workbench snapshot of the test card', () => {
  beforeEach(async () => {
    host.reset();
    await testCard.setup();
  });

  it('lists the views of the container in the order of the manifest', async () => {
    const workbench = await collectWorkbench(manifest);
    expect(workbench.containers.map((container) => container.id)).toEqual(['simtest']);
    expect(workbench.containers[0]?.views.map((view) => view.name)).toEqual(['Rows', 'Message', 'Welcome', 'No provider']);
  });

  it('adds up the badges of the views on the container', async () => {
    const workbench = await collectWorkbench(manifest);
    expect(workbench.containers[0]?.badge).toBe(2);
  });

  it('reads label, highlights, description, icon and colour of a row', async () => {
    const view = await readView('simtest.rows', manifest);
    expect(findRow(view.rows, '101 highlighted key')).toMatchObject({
      highlights: [[0, 3]],
      description: 'highlights 0 to 3',
      icon: 'repo',
      iconColor: '',
      collapsible: 'none',
    });
    expect(findRow(view.rows, 'working')).toMatchObject({ icon: 'loading', iconSpin: true, iconColor: 'charts.blue' });
  });

  it('gives a row the colour and the badge of its file decoration', async () => {
    const view = await readView('simtest.rows', manifest);
    expect(findRow(view.rows, 'label in the error colour')).toMatchObject({ labelColor: 'list.errorForeground', badge: '!!' });
    expect(findRow(view.rows, 'label in the attention colour')).toMatchObject({ labelColor: 'list.warningForeground', badge: '' });
  });

  it('gives a row that points to a file the address of the file, the icon of the file and the decoration of that address', async () => {
    const view = await readView('simtest.rows', manifest);
    expect(findRow(view.rows, 'decorated.ts')).toMatchObject({ resource: 'file:///workspace/decorated.ts', icon: 'file', labelColor: 'simtest.accent', badge: '01' });
    expect(findRow(view.rows, 'no icon')?.resource).toBe('');
  });

  it('gives a row the inline buttons whose when clause matches it', async () => {
    const view = await readView('simtest.rows', manifest);
    expect(findRow(view.rows, 'row with buttons')?.actions.map((action) => action.title)).toEqual(['Start', 'Sync']);
    expect(findRow(view.rows, 'no icon')?.actions).toEqual([]);
  });

  it('marks the row revealed with select as selected, and no other', async () => {
    const view = await readView('simtest.rows', manifest);
    const selected = (rows: typeof view.rows): string[] => rows.flatMap((row) => [...(row.selected ? [row.label] : []), ...selected(row.children)]);
    expect(selected(view.rows)).toEqual(['selected row']);
    expect(findRow(view.rows, 'selected row')?.actions.map((action) => action.title)).toEqual(['Start', 'Sync']);
  });

  it('does not load the children of a closed row until it is toggled', async () => {
    const closed = await collectWorkbench(manifest);
    const rows = closed.containers[0]?.views[0]?.rows ?? [];
    const row = findRow(rows, 'level 2, closed');
    expect(row).toMatchObject({ collapsible: 'collapsed', children: [] });

    const opened = await collectWorkbench(manifest, { toggled: new Set([`simtest.rows:${row?.path}`]) });
    expect(findRow(opened.containers[0]?.views[0]?.rows ?? [], 'level 2, closed')).toMatchObject({
      collapsible: 'expanded',
      children: [{ label: 'not loaded until opened' }],
    });
  });

  it('tells a view with a message, a view with welcome content and a view nobody registered apart', async () => {
    const views = (await collectWorkbench(manifest)).containers[0]?.views ?? [];
    expect(views[1]).toMatchObject({ registered: true, message: 'A view with no rows shows its message.', welcome: [] });
    expect(views[2]).toMatchObject({ registered: true, message: '', welcome: [{ text: 'Welcome content, from the manifest.' }, { command: 'simtest.toast' }] });
    expect(views[3]).toMatchObject({ registered: false, rows: [] });
  });

  it('tells the view that has a bar of progress apart, and clears it when the task ends', async () => {
    const views = (await collectWorkbench(manifest)).containers[0]?.views ?? [];
    expect(views.map((view) => view.progress)).toEqual([true, false, false, false]);
    await vscode.window.withProgress({ location: { viewId: 'simtest.message' } }, async () => {
      expect((await readView('simtest.message', manifest)).progress).toBe(true);
    });
    expect((await readView('simtest.message', manifest)).progress).toBe(false);
  });

  it('orders the status bar items by side and by priority', async () => {
    const workbench = await collectWorkbench(manifest);
    expect(workbench.statusLeft.map((item) => item.id)).toEqual(['simtest.left', 'simtest.plain']);
    expect(workbench.statusLeft[0]).toMatchObject({ color: 'simtest.accent', parts: [{ kind: 'icon', id: 'circle-filled' }, { kind: 'text' }] });
    expect(workbench.statusRight.map((item) => item.text)).toEqual(['$(sync~spin) right side']);
  });

  it('shows a message until the user answers it', async () => {
    expect((await collectWorkbench(manifest)).messages).toMatchObject([{ severity: 'info', buttons: ['Main', 'Other'], modal: false }]);
    const message = host.openMessages[0];
    if (!message) throw new Error('no open message');
    host.answer(message, 'Main');
    expect((await collectWorkbench(manifest)).messages).toEqual([]);
    expect(message.answer).toBe('Main');
  });

  it('shows the picker open over the window, busy, with an item marked', async () => {
    expect((await collectWorkbench(manifest)).quickPick).toEqual({
      title: 'Picker title',
      placeholder: 'help text, while busy',
      items: [
        { label: 'an item', description: 'its description' },
        { label: 'the item marked', description: '' },
      ],
      active: 'the item marked',
      busy: true,
      canSelectMany: false,
      checked: [],
    });
  });

  it('decorates the tab of an open file', async () => {
    const workbench = await collectWorkbench(manifest);
    expect(workbench.tabs).toEqual([
      { path: '/workspace/plain.ts', label: 'plain.ts', labelColor: '', badge: '', locked: false, active: false },
      { path: '/workspace/decorated.ts', label: 'decorated.ts', labelColor: 'simtest.accent', badge: '01', locked: false, active: true },
    ]);
  });
});

describe('the snapshot, with custom labels in the configuration', () => {
  beforeEach(() => {
    host.reset();
    host.setWorkspaceFolders(['/workspace']);
    host.setConfiguration({ 'workbench.editor.customLabels.patterns': { 'workspace/api/**': '${filename}.${extname} · 101' } });
  });

  it('gives each tab the label the configuration produces, and the name of the file to the tabs it does not match', async () => {
    host.openTab(new vscode.TabInputText(vscode.Uri.file('/workspace/api/src/a.ts')));
    host.openTab(new vscode.TabInputText(vscode.Uri.file('/workspace/notes/b.md')), { active: false });
    expect((await collectWorkbench({})).tabs.map((tab) => tab.label)).toEqual(['a.ts · 101', 'b.md']);
  });
});

describe('the snapshot, with files.readonlyInclude in the configuration', () => {
  beforeEach(() => {
    host.reset();
    host.setWorkspaceFolders(['/disk/workspace']);
    host.setConfiguration({ 'files.readonlyInclude': { 'billing-api/**': true } });
  });

  it('marks the tab of a file that the setting covers as locked, and no other', async () => {
    host.openTab(new vscode.TabInputText(vscode.Uri.file('/disk/workspace/billing-api/src/late-fee.ts')));
    host.openTab(new vscode.TabInputText(vscode.Uri.file('/disk/workspace/z-tickets/ACME-100/ACME-101/billing-api/src/late-fee.ts')), { active: false });
    host.openTab(new vscode.TabInputText(vscode.Uri.file('/disk/other/billing-api/a.ts')), { active: false });
    expect((await collectWorkbench({})).tabs.map((tab) => [tab.path, tab.locked])).toEqual([
      ['/disk/workspace/billing-api/src/late-fee.ts', true],
      ['/disk/workspace/z-tickets/ACME-100/ACME-101/billing-api/src/late-fee.ts', false],
      ['/disk/other/billing-api/a.ts', false],
    ]);
  });

  it('locks the tab of the right side of a comparison, as it decorates it', async () => {
    host.openTab(new vscode.TabInputTextDiff(vscode.Uri.file('/disk/workspace/web-app/a.ts'), vscode.Uri.file('/disk/workspace/billing-api/a.ts')));
    expect((await collectWorkbench({})).tabs[0]?.locked).toBe(true);
  });

  it('marks no tab that shows no file, and no tab when the setting is gone', async () => {
    host.openTab(new vscode.TabInputWebview('markdown.preview'));
    expect((await collectWorkbench({})).tabs.map((tab) => tab.locked)).toEqual([false]);
    host.setConfiguration({ 'files.readonlyInclude': {} });
    host.openTab(new vscode.TabInputText(vscode.Uri.file('/disk/workspace/billing-api/src/late-fee.ts')));
    expect((await collectWorkbench({})).tabs.map((tab) => tab.locked)).toEqual([false, false]);
  });
});

describe('the snapshot of a picker of window.createQuickPick', () => {
  beforeEach(() => host.reset());

  it('has no picker when none is shown', async () => {
    vscode.window.createQuickPick();
    expect((await collectWorkbench({})).quickPick).toBeUndefined();
  });

  it('has the open picker: its title, help text, items with their descriptions, the item marked and the busy indicator', async () => {
    const quickPick = vscode.window.createQuickPick();
    quickPick.title = 'Start 102';
    quickPick.placeholder = 'Pick the repo';
    quickPick.items = [{ label: 'docs-site', description: 'shallow' }, { label: 'web-app' }];
    quickPick.activeItems = [quickPick.items[1] as vscode.QuickPickItem];
    quickPick.busy = true;
    quickPick.show();
    expect((await collectWorkbench({})).quickPick).toEqual({
      title: 'Start 102',
      placeholder: 'Pick the repo',
      items: [
        { label: 'docs-site', description: 'shallow' },
        { label: 'web-app', description: '' },
      ],
      active: 'web-app',
      busy: true,
      canSelectMany: false,
      checked: [],
    });
  });

  it('has the items checked of a picker of many items', async () => {
    const quickPick = vscode.window.createQuickPick();
    quickPick.title = 'Choose Reference repos';
    quickPick.canSelectMany = true;
    quickPick.items = [{ label: 'admin-tools' }, { label: 'billing-api' }, { label: 'web-app' }];
    quickPick.selectedItems = [quickPick.items[2] as vscode.QuickPickItem, quickPick.items[0] as vscode.QuickPickItem];
    quickPick.show();
    expect((await collectWorkbench({})).quickPick).toMatchObject({ canSelectMany: true, checked: ['admin-tools', 'web-app'] });
  });

  it('drops a picker once it is hidden, and shows the one that is open after it', async () => {
    const first = vscode.window.createQuickPick();
    first.title = 'Start 301';
    first.show();
    first.hide();
    expect((await collectWorkbench({})).quickPick).toBeUndefined();
    const second = vscode.window.createQuickPick();
    second.title = 'Start 301';
    second.placeholder = 'Pick the branch';
    second.show();
    expect((await collectWorkbench({})).quickPick).toMatchObject({ placeholder: 'Pick the branch', items: [], active: '', busy: false });
  });
});

describe('the snapshot of a box of window.showInputBox', () => {
  beforeEach(() => host.reset());

  it('has no box when none is open, and none once it is answered', async () => {
    expect((await collectWorkbench({})).inputBox).toBeUndefined();
    host.answerInputBoxes('ACME-102-show-late-fee');
    await vscode.window.showInputBox({ title: 'Start 102' });
    expect((await collectWorkbench({})).inputBox).toBeUndefined();
  });

  it('has the open box: its title, help text and the value it came with, and no message', async () => {
    void vscode.window.showInputBox({ title: 'Start 102', prompt: 'Name the new branch, made from origin/main', value: 'ACME-102-show-late-fee' });
    expect((await collectWorkbench({})).inputBox).toEqual({
      title: 'Start 102',
      prompt: 'Name the new branch, made from origin/main',
      placeholder: '',
      text: 'ACME-102-show-late-fee',
      message: undefined,
    });
  });

  it('shows the text typed in place of the value, with the message under it and its severity', async () => {
    const validateInput = (value: string): vscode.InputBoxValidationMessage | string | undefined =>
      value === 'export-totals' ? { message: 'Branch export-totals is on the remote. Press Enter to start on it.', severity: vscode.InputBoxValidationSeverity.Info } : value === '' ? 'Enter a branch name.' : undefined;
    void vscode.window.showInputBox({ title: 'Start 303', value: 'ACME-303-', validateInput });
    const box = host.inputBoxes[0]!;
    await host.typeInInputBox(box, 'export-totals');
    expect((await collectWorkbench({})).inputBox).toMatchObject({ text: 'export-totals', message: { text: 'Branch export-totals is on the remote. Press Enter to start on it.', severity: 'info' } });
    await host.typeInInputBox(box, '');
    expect((await collectWorkbench({})).inputBox).toMatchObject({ text: '', message: { text: 'Enter a branch name.', severity: 'error' } });
  });

  it('names the three severities as the border of the message draws them: info, warning and error', async () => {
    void vscode.window.showInputBox({ validateInput: (value) => ({ message: value, severity: { i: vscode.InputBoxValidationSeverity.Info, w: vscode.InputBoxValidationSeverity.Warning, e: vscode.InputBoxValidationSeverity.Error }[value] ?? vscode.InputBoxValidationSeverity.Error }) });
    const box = host.inputBoxes[0]!;
    const severities: string[] = [];
    for (const typed of ['i', 'w', 'e']) {
      await host.typeInInputBox(box, typed);
      severities.push((await collectWorkbench({})).inputBox?.message?.severity ?? '');
    }
    expect(severities).toEqual(['info', 'warning', 'error']);
  });

  it('has the placeholder, which the field shows while it has no text', async () => {
    void vscode.window.showInputBox({ title: 'Set doc link of 100', placeHolder: 'https://docs.example/late-fees' });
    expect((await collectWorkbench({})).inputBox).toMatchObject({ placeholder: 'https://docs.example/late-fees', text: '' });
  });
});

describe('the imitation of vscode', () => {
  beforeEach(() => host.reset());

  it('runs a registered command and refuses an unknown one', async () => {
    vscode.commands.registerCommand('demo.double', (value: number) => value * 2);
    await expect(vscode.commands.executeCommand('demo.double', 21)).resolves.toBe(42);
    await expect(vscode.commands.executeCommand('demo.missing')).rejects.toThrow("command 'demo.missing' not found");
    expect(host.executedCommands.map((entry) => entry.command)).toEqual(['demo.double', 'demo.missing']);
  });

  it('keeps context keys set through setContext', async () => {
    await vscode.commands.executeCommand('setContext', 'ticketree.hasStories', true);
    expect(host.contextKeys).toEqual({ 'ticketree.hasStories': true });
  });

  it('reads a setting from the stage, then from the manifest default, then from the caller', () => {
    host.loadConfigurationDefaults({ contributes: { configuration: { properties: { 'demo.folder': { default: 'z-tickets' } } } } });
    expect(vscode.workspace.getConfiguration('demo').get('folder')).toBe('z-tickets');
    expect(vscode.workspace.getConfiguration('demo').get('other', 'fallback')).toBe('fallback');
    host.setConfiguration({ 'demo.folder': 'stories' });
    expect(vscode.workspace.getConfiguration('demo').get('folder')).toBe('stories');
  });

  it('announces a configuration change to whoever listens', async () => {
    const seen: boolean[] = [];
    vscode.workspace.onDidChangeConfiguration((event) => seen.push(event.affectsConfiguration('demo')));
    await vscode.workspace.getConfiguration('demo').update('folder', 'x', vscode.ConfigurationTarget.Workspace);
    expect(seen).toEqual([true]);
  });

  it('lets a test act as the file system and as the window', () => {
    const created: string[] = [];
    const focus: boolean[] = [];
    vscode.workspace.createFileSystemWatcher('**/z-tickets/**').onDidCreate((uri) => created.push(uri.fsPath));
    vscode.window.onDidChangeWindowState((state) => focus.push(state.focused));
    expect(host.fireWatchers('created', '/ws/z-tickets/ACME-100/ACME-103', 'z-tickets')).toBe(1);
    host.setWindowFocused(false);
    expect(created).toEqual(['/ws/z-tickets/ACME-100/ACME-103']);
    expect(focus).toEqual([false]);
  });

  it('forgets everything on reset', () => {
    vscode.commands.registerCommand('demo.once', () => undefined);
    vscode.window.createStatusBarItem().show();
    host.reset();
    expect(host.statusBarItems).toEqual([]);
    expect(() => vscode.commands.registerCommand('demo.once', () => undefined)).not.toThrow();
  });
});
