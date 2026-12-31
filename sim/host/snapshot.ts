// Turns what the extension registered in the imitation into plain data: the same data a test
// asserts on and the page draws. If it is not in the snapshot, it is not on the screen.

import type { Row } from '../../src/core/row.ts';
import { decorationOf } from '../vscode/decorations.ts';
import { isReadonlyPath } from '../vscode/readonly.ts';
import { contextKeyValues, state, viewInProgress, type FakeTreeView } from '../vscode/state.ts';
import {
  InputBoxValidationSeverity,
  StatusBarAlignment,
  TabInputCustom,
  TabInputNotebook,
  TabInputNotebookDiff,
  TabInputText,
  TabInputTextDiff,
  TreeItemCollapsibleState,
  type Uri,
} from '../vscode/types.ts';
import { parseCodiconText, parseIconId, type TextPart } from './codicon-text.ts';
import { rowActions, titleActions, welcomeLines, type Action, type Manifest, type WelcomeLine } from './manifest.ts';

export interface RowSnapshot {
  /** Position in the tree, as child indexes: "0/2/1". */
  path: string;
  label: string;
  highlights: [number, number][];
  description: string;
  /** Codicon id, without modifiers; empty when the row has no icon. */
  icon: string;
  iconSpin: boolean;
  /** Theme colour id of the icon; empty for the default colour. */
  iconColor: string;
  /** Theme colour id that a file decoration gives the label; empty for none. */
  labelColor: string;
  /** The decoration badge, at most 2 characters; empty for none. */
  badge: string;
  /** The address the row points to (`resourceUri`), as text; empty for none. */
  resource: string;
  tooltip: string;
  contextValue: string;
  collapsible: 'none' | 'collapsed' | 'expanded';
  /** The row is in the selection of its view. */
  selected: boolean;
  /** The command a click runs; empty for none. */
  command: string;
  commandArguments: unknown[];
  actions: Action[];
  children: RowSnapshot[];
}

export interface ViewSnapshot {
  id: string;
  name: string;
  description: string;
  /** False when the manifest declares the view and nothing registered a provider for it. VS Code then shows its welcome content, or a note when it has none. */
  registered: boolean;
  message: string;
  welcome: WelcomeLine[];
  badge: number;
  badgeTooltip: string;
  /** The bar of progress of the view is on: a `window.withProgress` of the view is still running. */
  progress: boolean;
  titleActions: Action[];
  rows: RowSnapshot[];
}

export interface ContainerSnapshot {
  id: string;
  title: string;
  /** A codicon id ("$(name)" in the manifest) or a path relative to the extension. */
  icon: string;
  badge: number;
  views: ViewSnapshot[];
}

export interface StatusItemSnapshot {
  id: string;
  parts: TextPart[];
  text: string;
  tooltip: string;
  /** Theme colour id, a CSS colour, or empty. */
  color: string;
  background: string;
  command: string;
}

export interface MessageSnapshot {
  index: number;
  severity: 'info' | 'warning' | 'error';
  text: string;
  detail: string;
  modal: boolean;
  buttons: string[];
}

export interface TabSnapshot {
  path: string;
  label: string;
  labelColor: string;
  badge: string;
  /** The file is covered by `files.readonlyInclude`: the tab shows the lock. */
  locked: boolean;
  active: boolean;
}

/** The picker of `window.createQuickPick` open at the top of the window. */
export interface QuickPickSnapshot {
  title: string;
  /** The help text, in the box while nothing is typed. */
  placeholder: string;
  items: { label: string; description: string }[];
  /** The label of the item marked; empty when none is. */
  active: string;
  /** The bar of the busy indicator is on, under the box. */
  busy: boolean;
  /** A picker of many items: each item has a box to check, and the header the box that checks them all, the count and `OK`. */
  canSelectMany: boolean;
  /** The labels of the items checked, in the order of the items; empty in a picker of one item. */
  checked: string[];
}

/** The box of `window.showInputBox` open at the top of the window. */
export interface InputBoxSnapshot {
  title: string;
  /** The help text, under the field. */
  prompt: string;
  /** The grey text of the field while it has no text. */
  placeholder: string;
  /** The text in the field: what the user typed, or, with nothing typed, the value the box came with. */
  text: string;
  /** The message under the field, with the severity that colours its border; undefined for none. */
  message: { text: string; severity: 'info' | 'warning' | 'error' } | undefined;
}

export interface WorkbenchSnapshot {
  containers: ContainerSnapshot[];
  statusLeft: StatusItemSnapshot[];
  statusRight: StatusItemSnapshot[];
  messages: MessageSnapshot[];
  tabs: TabSnapshot[];
  /** The open picker; undefined when none is. VS Code shows one at a time, the last one shown. */
  quickPick: QuickPickSnapshot | undefined;
  /** The open box of text; undefined when none is. The window draws it only when no picker is open. */
  inputBox: InputBoxSnapshot | undefined;
}

export interface SnapshotOptions {
  /** Rows the user toggled, as "viewId:path". A toggled row is the opposite of its initial state. */
  toggled?: ReadonlySet<string>;
  /** Open every row, whatever its state. Tests use it to see the whole tree. */
  expandAll?: boolean;
}

function basename(path: string): string {
  return path.split('/').filter(Boolean).pop() ?? path;
}

function tooltipText(tooltip: unknown): string {
  if (typeof tooltip === 'string') return tooltip;
  if (tooltip && typeof tooltip === 'object' && 'value' in tooltip) return String(tooltip.value);
  return '';
}

function colorId(color: unknown): string {
  if (typeof color === 'string') return color;
  if (color && typeof color === 'object' && 'id' in color) return String(color.id);
  return '';
}

/** The file a tab shows, which is what the decoration of the tab is asked about; the right side of a comparison. None for a terminal or a page. */
function fileOfTab(input: unknown): Uri | undefined {
  if (input instanceof TabInputTextDiff || input instanceof TabInputNotebookDiff) return input.modified;
  if (input instanceof TabInputText || input instanceof TabInputCustom || input instanceof TabInputNotebook) return input.uri;
  return undefined;
}

/** The decoration the window keeps for the address: a change the provider did not tell does not show, as in VS Code. */
async function decorationShown(uri: Uri | undefined): Promise<{ labelColor: string; badge: string }> {
  const decoration = uri && (await decorationOf(uri));
  return decoration ? { labelColor: colorId(decoration.color), badge: decoration.badge ?? '' } : { labelColor: '', badge: '' };
}

/** The ids of the TreeItems of the selected elements of the view. */
async function selectedIdsOf(view: FakeTreeView): Promise<Set<string>> {
  const items = await Promise.all(view.selection.map(async (element) => await view.provider.getTreeItem(element)));
  return new Set(items.flatMap((item) => (item.id === undefined ? [] : [item.id])));
}

async function collectRows(
  view: FakeTreeView,
  manifest: Manifest,
  keys: Record<string, unknown>,
  options: SnapshotOptions,
  element: unknown,
  parentPath: string,
  selectedIds: ReadonlySet<string>,
): Promise<RowSnapshot[]> {
  const children = (await view.provider.getChildren(element)) ?? [];
  const rows: RowSnapshot[] = [];
  for (const [index, child] of children.entries()) {
    const item = await view.provider.getTreeItem(child);
    const path = parentPath === '' ? String(index) : `${parentPath}/${index}`;
    const uri = item.resourceUri;
    const rawLabel = item.label;
    const label = typeof rawLabel === 'string' ? rawLabel : (rawLabel?.label ?? (uri ? basename(uri.path) : ''));
    const highlights = typeof rawLabel === 'object' ? (rawLabel.highlights ?? []) : [];
    const collapsibleState: number = item.collapsibleState ?? TreeItemCollapsibleState.None;
    const canOpen = collapsibleState !== TreeItemCollapsibleState.None;

    const iconPath: unknown = item.iconPath;
    let icon = { id: '', spin: false };
    let iconColor = '';
    if (iconPath && typeof iconPath === 'object' && 'id' in iconPath) {
      icon = parseIconId(String(iconPath.id));
      iconColor = colorId((iconPath as { color?: unknown }).color);
    } else if (!iconPath && uri) {
      icon = { id: canOpen ? 'folder' : 'file', spin: false };
    }

    const startsOpen = collapsibleState === TreeItemCollapsibleState.Expanded;
    const toggled = options.toggled?.has(`${view.viewId}:${path}`) ?? false;
    const open = canOpen && (options.expandAll === true || startsOpen !== toggled);
    const contextValue = item.contextValue ?? '';
    // VS Code knows an element by the id of its TreeItem, so a selected row stays selected when the tree gives new elements; with no id, by the element itself.
    const selected = item.id !== undefined ? selectedIds.has(item.id) : view.selection.includes(child);

    rows.push({
      path,
      label,
      highlights,
      description: typeof item.description === 'string' ? item.description : '',
      icon: icon.id,
      iconSpin: icon.spin,
      iconColor,
      ...(await decorationShown(uri)),
      resource: uri?.toString() ?? '',
      tooltip: tooltipText(item.tooltip),
      contextValue,
      collapsible: !canOpen ? 'none' : open ? 'expanded' : 'collapsed',
      selected,
      command: item.command?.command ?? '',
      commandArguments: item.command?.arguments ?? [],
      actions: rowActions(manifest, view.viewId, contextValue, keys),
      children: open ? await collectRows(view, manifest, keys, options, child, path, selectedIds) : [],
    });
  }
  return rows;
}

async function collectView(
  declared: { id: string; name: string },
  manifest: Manifest,
  keys: Record<string, unknown>,
  options: SnapshotOptions,
): Promise<ViewSnapshot> {
  const view = state.treeViews.get(declared.id);
  const rows = view ? await collectRows(view, manifest, keys, options, undefined, '', await selectedIdsOf(view)) : [];
  const message = view?.message ?? '';
  return {
    id: declared.id,
    name: view?.title ?? declared.name,
    description: view?.description ?? '',
    registered: view !== undefined,
    message,
    welcome: rows.length === 0 && message === '' ? (welcomeLines(manifest, declared.id, keys) ?? []) : [],
    badge: view?.badge?.value ?? 0,
    badgeTooltip: view?.badge?.tooltip ?? '',
    progress: viewInProgress(declared.id),
    titleActions: titleActions(manifest, declared.id, keys),
    rows,
  };
}

function collectStatus(alignment: StatusBarAlignment): StatusItemSnapshot[] {
  return state.statusBarItems
    .filter((item) => item.visible && item.alignment === alignment)
    .sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0))
    .map((item) => ({
      id: item.id,
      parts: parseCodiconText(item.text),
      text: item.text,
      tooltip: tooltipText(item.tooltip),
      color: colorId(item.color),
      background: colorId(item.backgroundColor),
      command: typeof item.command === 'string' ? item.command : (item.command?.command ?? ''),
    }));
}

function collectQuickPick(): QuickPickSnapshot | undefined {
  const open = state.quickPicks.findLast((quickPick) => quickPick.open);
  if (!open) return undefined;
  return {
    title: open.title ?? '',
    placeholder: open.placeholder ?? '',
    items: open.items.map(({ label, description }) => ({ label, description: description ?? '' })),
    active: open.active ?? '',
    busy: open.busy,
    canSelectMany: open.canSelectMany,
    checked: [...open.checked],
  };
}

const SEVERITY_NAMES = { [InputBoxValidationSeverity.Info]: 'info', [InputBoxValidationSeverity.Warning]: 'warning', [InputBoxValidationSeverity.Error]: 'error' } as const;

function collectInputBox(): InputBoxSnapshot | undefined {
  const open = state.inputBoxes.findLast((box) => box.open);
  if (!open) return undefined;
  return {
    title: open.title ?? '',
    prompt: open.prompt ?? '',
    placeholder: open.placeHolder ?? '',
    text: open.typed ?? open.value ?? '',
    message: open.message === undefined ? undefined : { text: open.message.text, severity: SEVERITY_NAMES[open.message.severity] },
  };
}

/** Everything the workbench would show right now. */
export async function collectWorkbench(manifest: Manifest, options: SnapshotOptions = {}): Promise<WorkbenchSnapshot> {
  const keys = contextKeyValues();
  const containers: ContainerSnapshot[] = [];
  for (const container of manifest.contributes?.viewsContainers?.activitybar ?? []) {
    const views: ViewSnapshot[] = [];
    for (const declared of manifest.contributes?.views?.[container.id] ?? []) {
      views.push(await collectView(declared, manifest, keys, options));
    }
    const icon = /^\$\(([a-z0-9-]+)\)$/.exec(container.icon)?.[1] ?? container.icon;
    containers.push({ id: container.id, title: container.title, icon, badge: views.reduce((sum, view) => sum + view.badge, 0), views });
  }

  const tabs: TabSnapshot[] = [];
  for (const group of state.tabGroups) {
    for (const tab of group.tabs) {
      const uri = fileOfTab(tab.input);
      tabs.push({ path: uri?.path ?? '', label: tab.label, ...(await decorationShown(uri)), locked: uri !== undefined && isReadonlyPath(uri.path), active: tab.isActive });
    }
  }

  return {
    containers,
    statusLeft: collectStatus(StatusBarAlignment.Left),
    statusRight: collectStatus(StatusBarAlignment.Right),
    messages: state.messages.flatMap((message, index) =>
      message.open
        ? [{ index, severity: message.severity, text: message.text, detail: message.detail ?? '', modal: message.modal, buttons: message.buttons }]
        : [],
    ),
    tabs,
    quickPick: collectQuickPick(),
    inputBox: collectInputBox(),
  };
}

/** One view, with every row open. This is what a test of the thin layer reads. */
export async function readView(viewId: string, manifest: Manifest = {}): Promise<ViewSnapshot> {
  const keys = contextKeyValues();
  const declared = Object.values(manifest.contributes?.views ?? {})
    .flat()
    .find((view) => view.id === viewId);
  return collectView(declared ?? { id: viewId, name: viewId }, manifest, keys, { expandAll: true });
}

/** The first row with this label, at any depth. */
export function findRow(rows: RowSnapshot[], label: string): RowSnapshot | undefined {
  for (const row of rows) {
    if (row.label === label) return row;
    const inside = findRow(row.children, label);
    if (inside) return inside;
  }
  return undefined;
}

/** The row of this view with this label, at any depth, as the view hands it to the command of its button: the Row, whole. Throws when there is none. */
export async function treeRow(viewId: string, label: string): Promise<Row> {
  const walk = async (parent: Row | undefined): Promise<Row | undefined> => {
    for (const row of ((await state.treeViews.get(viewId)?.provider.getChildren(parent)) ?? []) as Row[]) {
      if (row.label === label) return row;
      const inside = await walk(row);
      if (inside) return inside;
    }
    return undefined;
  };
  const found = await walk(undefined);
  if (!found) throw new Error(`no row ${label}`);
  return found;
}
