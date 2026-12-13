// The simulator's own test card: every feature of the page, with no product code.
// If this image changes and nobody touched the simulator, something broke.

import * as vscode from 'vscode';
import { host } from '../vscode/host.ts';
import type { Scenario } from './types.ts';

interface Node {
  item: vscode.TreeItem;
  children?: Node[];
}

function node(label: string, options: Partial<vscode.TreeItem> = {}, children?: Node[]): Node {
  const state = children ? (options.collapsibleState ?? vscode.TreeItemCollapsibleState.Expanded) : vscode.TreeItemCollapsibleState.None;
  const item = new vscode.TreeItem(label, state);
  Object.assign(item, options, { collapsibleState: state });
  return children ? { item, children } : { item };
}

function icon(id: string, color?: string): vscode.ThemeIcon {
  return color ? new vscode.ThemeIcon(id, new vscode.ThemeColor(color)) : new vscode.ThemeIcon(id);
}

function provider(roots: Node[]): vscode.TreeDataProvider<Node> {
  const parents = new Map<Node, Node>();
  const walk = (parent: Node): void => {
    for (const child of parent.children ?? []) {
      parents.set(child, parent);
      walk(child);
    }
  };
  roots.forEach(walk);
  return {
    getTreeItem: (element) => element.item,
    getChildren: (element) => (element ? (element.children ?? []) : roots),
    getParent: (element) => parents.get(element),
  };
}

const selectedRow = node('selected row', { iconPath: icon('repo'), description: 'revealed with select', contextValue: 'withActions' });

const rows: Node[] = [
  node('Icons and theme colours', { iconPath: icon('symbol-color'), contextValue: 'group' }, [
    node('default colour', { iconPath: icon('circle-filled'), description: 'no ThemeColor' }),
    node('attention', { iconPath: icon('bell-dot', 'list.warningForeground'), description: 'list.warningForeground' }),
    node('error', { iconPath: icon('warning', 'list.errorForeground'), description: 'list.errorForeground' }),
    node('right', { iconPath: icon('check', 'testing.iconPassed'), description: 'testing.iconPassed' }),
    node('working', { iconPath: icon('loading~spin', 'charts.blue'), description: 'charts.blue, spinning' }),
    node('merged', { iconPath: icon('git-merge', 'charts.purple'), description: 'charts.purple' }),
    node('faded', { iconPath: icon('circle-slash', 'disabledForeground'), description: 'disabledForeground' }),
    node('contributed', { iconPath: icon('circle-filled', 'simtest.accent'), description: 'simtest.accent, from the manifest' }),
  ]),
  node('Labels', { iconPath: icon('symbol-text'), contextValue: 'group' }, [
    node('', { label: { label: '101 highlighted key', highlights: [[0, 3]] }, iconPath: icon('repo'), description: 'highlights 0 to 3' }),
    node('row with buttons', { iconPath: icon('repo'), description: 'hovered', contextValue: 'withActions' }),
    selectedRow,
    node('label in the attention colour', { resourceUri: vscode.Uri.parse('simtest:/attention'), iconPath: icon('repo') }),
    node('label in the error colour', { resourceUri: vscode.Uri.parse('simtest:/error'), iconPath: icon('repo'), description: 'with a badge' }),
    node('decorated.ts', { resourceUri: vscode.Uri.file('/workspace/decorated.ts'), iconPath: vscode.ThemeIcon.File, description: 'points to a file' }),
    node('no icon', { description: 'a row may have none' }),
  ]),
  node('Nesting', { iconPath: icon('list-tree'), contextValue: 'group' }, [
    node('level 2, open', { iconPath: icon('folder') }, [node('level 3', { iconPath: icon('file') }, [node('level 4', { iconPath: icon('file') })])]),
    node('level 2, closed', { iconPath: icon('folder'), collapsibleState: vscode.TreeItemCollapsibleState.Collapsed }, [
      node('not loaded until opened', { iconPath: icon('file') }),
    ]),
  ]),
];

export const testCard: Scenario = {
  id: 'test-card',
  title: 'Test card',
  manifest: {
    contributes: {
      viewsContainers: { activitybar: [{ id: 'simtest', title: 'Test card', icon: 'media/ticketree.svg' }] },
      views: {
        simtest: [
          { id: 'simtest.rows', name: 'Rows' },
          { id: 'simtest.message', name: 'Message' },
          { id: 'simtest.welcome', name: 'Welcome' },
          { id: 'simtest.unregistered', name: 'No provider' },
        ],
      },
      commands: [
        { command: 'simtest.add', title: 'Add…', icon: '$(add)' },
        { command: 'simtest.sync', title: 'Sync', icon: '$(sync)' },
        { command: 'simtest.start', title: 'Start', icon: '$(play)' },
        { command: 'simtest.toast', title: 'Show a message' },
      ],
      menus: {
        'view/title': [
          { command: 'simtest.add', when: 'view == simtest.rows', group: 'navigation@1' },
          { command: 'simtest.sync', when: 'view == simtest.rows', group: 'navigation@2' },
        ],
        'view/item/context': [
          { command: 'simtest.start', when: 'view == simtest.rows && viewItem == withActions', group: 'inline@1' },
          { command: 'simtest.sync', when: 'view == simtest.rows && viewItem == withActions', group: 'inline@2' },
        ],
      },
      viewsWelcome: [{ view: 'simtest.welcome', contents: 'Welcome content, from the manifest.\n[Show a message](command:simtest.toast)' }],
      colors: [{ id: 'simtest.accent', defaults: { dark: '#5AA2FF', light: '#1F6FD6' } }],
    },
  },
  hover: [{ view: 'simtest.rows', path: '1/1' }],

  setup() {
    const view = vscode.window.createTreeView('simtest.rows', { treeDataProvider: provider(rows) });
    view.description = 'view description';
    view.badge = { value: 2, tooltip: '2 need action' };
    // The imitation selects the row before the promise settles.
    void view.reveal(selectedRow, { select: true, focus: true });
    // A task that never ends: the bar of the view stays on, and the capture freezes it.
    void vscode.window.withProgress({ location: { viewId: 'simtest.rows' } }, () => new Promise<void>(() => undefined));

    const messageView = vscode.window.createTreeView('simtest.message', { treeDataProvider: provider([]) });
    messageView.message = 'A view with no rows shows its message.';

    vscode.window.registerTreeDataProvider('simtest.welcome', provider([]));

    vscode.window.registerFileDecorationProvider({
      provideFileDecoration(uri) {
        if (uri.scheme === 'simtest' && uri.path === '/attention') return { color: new vscode.ThemeColor('list.warningForeground') };
        if (uri.scheme === 'simtest' && uri.path === '/error') return { color: new vscode.ThemeColor('list.errorForeground'), badge: '!!' };
        if (uri.path.endsWith('/decorated.ts')) return { color: new vscode.ThemeColor('simtest.accent'), badge: '01' };
        return undefined;
      },
    });

    for (const command of ['simtest.add', 'simtest.sync', 'simtest.start']) {
      vscode.commands.registerCommand(command, () => undefined);
    }
    vscode.commands.registerCommand('simtest.toast', () => {
      void vscode.window.showInformationMessage('A message, with the main button first.', 'Main', 'Other');
    });

    const left = vscode.window.createStatusBarItem('simtest.left', vscode.StatusBarAlignment.Left, 10);
    left.text = '$(circle-filled) coloured item · with an icon';
    left.color = new vscode.ThemeColor('simtest.accent');
    left.show();
    const plain = vscode.window.createStatusBarItem('simtest.plain', vscode.StatusBarAlignment.Left, 5);
    plain.text = '$(terminal) plain item';
    plain.show();
    const right = vscode.window.createStatusBarItem('simtest.right', vscode.StatusBarAlignment.Right);
    right.text = '$(sync~spin) right side';
    right.show();

    host.openTab(new vscode.TabInputText(vscode.Uri.file('/workspace/plain.ts')), { active: false });
    host.openTab(new vscode.TabInputText(vscode.Uri.file('/workspace/decorated.ts')));

    void vscode.window.showInformationMessage('A message, with the main button first.', 'Main', 'Other');

    // A picker nobody answers: it stays open, and the capture freezes its busy bar.
    const picker = vscode.window.createQuickPick();
    picker.title = 'Picker title';
    picker.placeholder = 'help text, while busy';
    picker.items = [{ label: 'an item', description: 'its description' }, { label: 'the item marked' }];
    picker.activeItems = [picker.items[1] as vscode.QuickPickItem];
    picker.busy = true;
    picker.show();
  },
};
