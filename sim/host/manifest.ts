// Reads the parts of an extension manifest (package.json) that decide what the workbench shows.

import { evaluateWhen, type ContextKeys } from './when.ts';

export type Theme = 'dark' | 'light';

export interface ManifestView {
  id: string;
  name: string;
  when?: string;
}

export interface ManifestMenuItem {
  command: string;
  when?: string;
  group?: string;
}

export interface Manifest {
  contributes?: {
    viewsContainers?: { activitybar?: { id: string; title: string; icon: string }[] };
    views?: Record<string, ManifestView[]>;
    commands?: { command: string; title: string; icon?: string; category?: string }[];
    menus?: Record<string, ManifestMenuItem[]>;
    viewsWelcome?: { view: string; contents: string; when?: string }[];
    colors?: { id: string; description?: string; defaults: { dark: string; light: string; highContrast?: string; highContrastLight?: string } }[];
    configuration?: unknown;
  };
}

export interface Action {
  command: string;
  title: string;
  /** A codicon id, or empty when the command declares no icon. */
  icon: string;
}

export interface WelcomeLine {
  text: string;
  /** Set when the line is a button: "[Label](command:id)". */
  command?: string;
}

function declaredCommand(manifest: Manifest, command: string): NonNullable<NonNullable<Manifest['contributes']>['commands']>[number] | undefined {
  return manifest.contributes?.commands?.find((candidate) => candidate.command === command);
}

function toAction(manifest: Manifest, command: string): Action {
  const declared = declaredCommand(manifest, command);
  const icon = /^\$\(([a-z0-9-]+)\)$/.exec(declared?.icon ?? '')?.[1] ?? '';
  return { command, title: declared?.title ?? command, icon };
}

function groupOrder(group: string | undefined): number {
  const order = /@(-?\d+)$/.exec(group ?? '')?.[1];
  return order === undefined ? 0 : Number(order);
}

function menuActions(manifest: Manifest, menu: string, groupName: string, keys: ContextKeys): Action[] {
  return (manifest.contributes?.menus?.[menu] ?? [])
    .map((item, index) => ({ item, index }))
    .filter(({ item }) => (item.group ?? '').split('@')[0] === groupName && evaluateWhen(item.when, keys))
    .sort((a, b) => groupOrder(a.item.group) - groupOrder(b.item.group) || a.index - b.index)
    .map(({ item }) => toAction(manifest, item.command));
}

/** The buttons a row shows on hover: the "inline" group of view/item/context. */
export function rowActions(manifest: Manifest, view: string, viewItem: string | undefined, keys: ContextKeys): Action[] {
  return menuActions(manifest, 'view/item/context', 'inline', { ...keys, view, viewItem: viewItem ?? '' });
}

/**
 * The items of the menu a right click on a row opens: view/item/context out of the "inline" group. As in VS Code, the group "navigation" comes first and the
 * others in the order of their names, each in the order after its `@`.
 */
export function rowMenuActions(manifest: Manifest, view: string, viewItem: string | undefined, keys: ContextKeys): Action[] {
  const rowKeys = { ...keys, view, viewItem: viewItem ?? '' };
  const groupName = (item: ManifestMenuItem): string => (item.group ?? '').split('@')[0] ?? '';
  const groupRank = (item: ManifestMenuItem): string => (groupName(item) === 'navigation' ? '' : `~${groupName(item)}`);
  return (manifest.contributes?.menus?.['view/item/context'] ?? [])
    .map((item, index) => ({ item, index }))
    .filter(({ item }) => groupName(item) !== 'inline' && evaluateWhen(item.when, rowKeys))
    .sort((a, b) => groupRank(a.item).localeCompare(groupRank(b.item)) || groupOrder(a.item.group) - groupOrder(b.item.group) || a.index - b.index)
    .map(({ item }) => toAction(manifest, item.command));
}

/** The buttons in a view's header: the "navigation" group of view/title. */
export function titleActions(manifest: Manifest, view: string, keys: ContextKeys): Action[] {
  return menuActions(manifest, 'view/title', 'navigation', { ...keys, view });
}

/** The buttons at the top of the editor: the "navigation" group of editor/title, for the context keys given. */
export function editorTitleActions(manifest: Manifest, keys: ContextKeys): Action[] {
  return menuActions(manifest, 'editor/title', 'navigation', keys);
}

/**
 * The commands the command palette offers: every command of the manifest, except those that an entry of `commandPalette` hides with a `when` that does not hold
 * for the keys given (as `false` does). A command with no entry there is always offered. As in VS Code, the title of a command that declares a `category` reads
 * "category: title"; the buttons (rows, title of a view, top of the editor) show the title alone.
 */
export function paletteCommands(manifest: Manifest, keys: ContextKeys): Action[] {
  const entries = manifest.contributes?.menus?.commandPalette ?? [];
  return (manifest.contributes?.commands ?? [])
    .filter(({ command }) => entries.filter((entry) => entry.command === command).every((entry) => evaluateWhen(entry.when, keys)))
    .map(({ command }) => {
      const action = toAction(manifest, command);
      const category = declaredCommand(manifest, command)?.category;
      return category ? { ...action, title: `${category}: ${action.title}` } : action;
    });
}

/** The welcome content of a view, one entry per line; undefined when none applies. */
export function welcomeLines(manifest: Manifest, view: string, keys: ContextKeys): WelcomeLine[] | undefined {
  const entries = (manifest.contributes?.viewsWelcome ?? []).filter((entry) => entry.view === view && evaluateWhen(entry.when, { ...keys, view }));
  if (entries.length === 0) return undefined;
  return entries
    .flatMap((entry) => entry.contents.split('\n'))
    .filter((line) => line.trim() !== '')
    .map((line) => {
      const button = /^\[([^\]]+)\]\(command:([^)?]+)[^)]*\)$/.exec(line.trim());
      return button ? { text: button[1] ?? '', command: button[2] ?? '' } : { text: line };
    });
}

/** The CSS variable VS Code gives a theme colour: "list.warningForeground" becomes "--vscode-list-warningForeground". */
export function colorVariable(id: string): string {
  return `--vscode-${id.replaceAll('.', '-')}`;
}

/** The CSS variables for the colours the manifest contributes, in one theme. */
export function contributedColors(manifest: Manifest, theme: Theme): Record<string, string> {
  return Object.fromEntries((manifest.contributes?.colors ?? []).map((color) => [colorVariable(color.id), color.defaults[theme]]));
}
