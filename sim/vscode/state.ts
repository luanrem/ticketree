import type * as vs from 'vscode';
import type { FakeTextDocument } from './documents.ts';
import { EventEmitter } from './events.ts';
import type { QuickPickAnswer, ShownQuickPick } from './quick-pick.ts';
import type { ConfigurationTarget, InputBoxValidationSeverity, Selection, StatusBarAlignment, ThemeColor, Uri } from './types.ts';

// Everything the imitation knows. One object, reset between tests and between scenarios.

export interface ViewBadge {
  value: number;
  tooltip: string;
}

export class FakeTreeView<T = unknown> {
  readonly viewId: string;
  readonly provider: vs.TreeDataProvider<T>;
  readonly onDidExpandElement = new EventEmitter<{ element: T }>().event;
  readonly onDidCollapseElement = new EventEmitter<{ element: T }>().event;
  readonly onDidChangeSelection: EventEmitter<{ selection: readonly T[] }>['event'];
  readonly onDidChangeVisibility: EventEmitter<{ visible: boolean }>['event'];
  readonly onDidChangeCheckboxState = new EventEmitter<{ items: readonly [T, number][] }>().event;
  /** Elements passed to reveal(), in order, each with the options it was given. */
  readonly revealed: { element: T; options: { select?: boolean; focus?: boolean; expand?: boolean | number } | undefined }[] = [];

  #selection: readonly T[] = [];
  /** Tells the listeners of the selection. A function with no T in it, so that a view of rows is still a view of `unknown`. */
  readonly #tellSelection: () => void;
  readonly #visibilityChanged = new EventEmitter<{ visible: boolean }>();
  #message: string | undefined;
  #title: string | undefined;
  #description: string | undefined;
  #badge: ViewBadge | undefined;

  constructor(viewId: string, provider: vs.TreeDataProvider<T>) {
    this.viewId = viewId;
    this.provider = provider;
    const selectionChanged = new EventEmitter<{ selection: readonly T[] }>();
    this.onDidChangeSelection = selectionChanged.event;
    this.#tellSelection = () => selectionChanged.fire({ selection: this.#selection });
    this.onDidChangeVisibility = this.#visibilityChanged.event;
  }

  /** Whether the view is on the screen. The stage says it (`host.setViewVisible`); a view starts hidden, as one whose container the user has not opened. */
  get visible(): boolean {
    return state.visibleViews.has(this.viewId);
  }

  /** Tells the listeners of the visibility what it is now. Only the stage calls it, after it changed. */
  tellVisibility(): void {
    this.#visibilityChanged.fire({ visible: this.visible });
  }

  /** The selected elements. Only a reveal changes it: the imitation has no click. */
  get selection(): readonly T[] {
    return this.#selection;
  }

  get message(): string | undefined {
    return this.#message;
  }
  set message(value: string | undefined) {
    this.#message = value;
    state.changed.fire();
  }

  get title(): string | undefined {
    return this.#title;
  }
  set title(value: string | undefined) {
    this.#title = value;
    state.changed.fire();
  }

  get description(): string | undefined {
    return this.#description;
  }
  set description(value: string | undefined) {
    this.#description = value;
    state.changed.fire();
  }

  get badge(): ViewBadge | undefined {
    return this.#badge;
  }
  set badge(value: ViewBadge | undefined) {
    this.#badge = value;
    state.changed.fire();
  }

  reveal(element: T, options?: { select?: boolean; focus?: boolean; expand?: boolean | number }): Promise<void> {
    // The documentation of reveal: the provider of the tree must implement getParent. This is the error VS Code gives without it.
    if (typeof this.provider.getParent !== 'function') return Promise.reject(new Error("Required registered TreeDataProvider to implement 'getParent' method to access 'reveal' method"));
    this.revealed.push({ element, options });
    // `select` is on unless it is false.
    if (options?.select !== false) {
      this.#selection = [element];
      this.#tellSelection();
      state.changed.fire();
    }
    return Promise.resolve();
  }

  dispose(): void {
    state.treeViews.delete(this.viewId);
    state.changed.fire();
  }
}

export class FakeStatusBarItem {
  readonly id: string;
  readonly alignment: StatusBarAlignment;
  readonly priority: number | undefined;
  name: string | undefined;
  accessibilityInformation: { label: string; role?: string } | undefined;
  visible = false;

  #text = '';
  #tooltip: string | vs.MarkdownString | undefined;
  #color: string | ThemeColor | undefined;
  #backgroundColor: ThemeColor | undefined;
  #command: string | vs.Command | undefined;

  constructor(id: string, alignment: StatusBarAlignment, priority: number | undefined) {
    this.id = id;
    this.alignment = alignment;
    this.priority = priority;
  }

  get text(): string {
    return this.#text;
  }
  set text(value: string) {
    this.#text = value;
    state.changed.fire();
  }

  get tooltip(): string | vs.MarkdownString | undefined {
    return this.#tooltip;
  }
  set tooltip(value: string | vs.MarkdownString | undefined) {
    this.#tooltip = value;
    state.changed.fire();
  }

  get color(): string | ThemeColor | undefined {
    return this.#color;
  }
  set color(value: string | ThemeColor | undefined) {
    this.#color = value;
    state.changed.fire();
  }

  get backgroundColor(): ThemeColor | undefined {
    return this.#backgroundColor;
  }
  set backgroundColor(value: ThemeColor | undefined) {
    this.#backgroundColor = value;
    state.changed.fire();
  }

  get command(): string | vs.Command | undefined {
    return this.#command;
  }
  set command(value: string | vs.Command | undefined) {
    this.#command = value;
    state.changed.fire();
  }

  // Showing an item that is shown, or hiding one that is hidden, changes nothing on the screen, so nothing asks it to draw again.
  show(): void {
    if (state.statusBarItemError) throw state.statusBarItemError;
    if (this.visible) return;
    this.visible = true;
    state.changed.fire();
  }

  hide(): void {
    if (state.statusBarItemError) throw state.statusBarItemError;
    if (!this.visible) return;
    this.visible = false;
    state.changed.fire();
  }

  dispose(): void {
    const index = state.statusBarItems.indexOf(this);
    if (index >= 0) state.statusBarItems.splice(index, 1);
    state.changed.fire();
  }
}

export class FakeOutputChannel {
  readonly name: string;
  /** What was written, one entry per line. */
  readonly lines: string[] = [];
  /** Whether `show` was called: the user was taken to the channel. */
  shown = false;

  constructor(name: string) {
    this.name = name;
  }

  appendLine(value: string): void {
    this.lines.push(value);
  }

  show(_preserveFocus?: boolean): void {
    this.shown = true;
  }

  dispose(): void {
    const index = state.outputChannels.indexOf(this);
    if (index >= 0) state.outputChannels.splice(index, 1);
  }
}

/** What `window.withProgress` was asked in a view: it is open from the start of the task to its end. */
export interface ProgressRequest {
  viewId: string;
  open: boolean;
}

export interface ShownMessage {
  severity: 'info' | 'warning' | 'error';
  text: string;
  detail: string | undefined;
  modal: boolean;
  buttons: string[];
  /** The button the user picked; undefined while open or when dismissed. */
  answer: string | undefined;
  open: boolean;
  resolve: (choice: string | undefined) => void;
}

/** The message a box shows under its text, with its severity: what `validateInput` answered with a text (an error) or with an `InputBoxValidationMessage`. */
export interface InputBoxMessage {
  text: string;
  severity: InputBoxValidationSeverity;
}

/** A box of `window.showInputBox`: what it was given, the answers `validateInput` refused, the message under it, and the answer that closed it. */
export interface ShownInputBox {
  title: string | undefined;
  prompt: string | undefined;
  placeHolder: string | undefined;
  value: string | undefined;
  /** The two offsets of `value` the box was given to select (`valueSelection`): both the same is the cursor, with nothing selected; undefined when it was given none. */
  valueSelection: [number, number] | undefined;
  /** Whether the box was given `ignoreFocusOut`: a click outside would not close it. Only kept; the simulator does not click outside. */
  ignoreFocusOut: boolean;
  /** Each answer `validateInput` refused, with its message, in order; the box stayed open after each. A refusal is an error: a text, or a message of severity `Error`. */
  rejected: { value: string; message: string }[];
  /** The text the user typed without confirming it (`host.typeInInputBox`); undefined when none was typed, and the box shows its `value`. */
  typed: string | undefined;
  /** What the box shows under its text: the message of the answer that closed it, when its severity was `Info` or `Warning`, or the message of the text typed last, whatever its severity. A refused answer is in `rejected`, not here. */
  message: InputBoxMessage | undefined;
  /** The text that closed the box; undefined while open or when closed with Esc. */
  answer: string | undefined;
  open: boolean;
}

/** A dialog of `window.showOpenDialog`: the options it was given, the folder of `defaultUri` as a path, and the path that closed it. */
export interface ShownOpenDialog {
  title: string | undefined;
  openLabel: string | undefined;
  canSelectFiles: boolean | undefined;
  canSelectFolders: boolean | undefined;
  canSelectMany: boolean | undefined;
  defaultPath: string | undefined;
  /** The path chosen; undefined while open or when cancelled. */
  answer: string | undefined;
  open: boolean;
}

export interface FakeWatcher {
  /** The folder a `RelativePattern` is relative to. A string pattern has none. */
  base: string | undefined;
  pattern: string;
  created: EventEmitter<Uri>;
  changed: EventEmitter<Uri>;
  deleted: EventEmitter<Uri>;
}

/** A tab, as `window.tabGroups` gives it. It is the active one of its group while the group says so. */
export class FakeTab {
  readonly input: unknown;
  readonly group: FakeTabGroup;
  readonly #labelOf: () => string;

  /** `labelOf` is asked every time: the label of a tab follows the configuration, as in VS Code. */
  constructor(labelOf: () => string, input: unknown, group: FakeTabGroup) {
    this.#labelOf = labelOf;
    this.input = input;
    this.group = group;
  }

  get label(): string {
    return this.#labelOf();
  }

  get isActive(): boolean {
    return this.group.activeTab === this;
  }
}

/** A group of tabs. Its column is its place in the list of groups, counted from 1. */
export class FakeTabGroup {
  readonly viewColumn: number;
  readonly tabs: FakeTab[] = [];
  activeTab: FakeTab | undefined;

  constructor(viewColumn: number) {
    this.viewColumn = viewColumn;
  }

  get isActive(): boolean {
    return state.activeTabGroup === this;
  }
}

export interface TabsChange {
  opened: readonly FakeTab[];
  closed: readonly FakeTab[];
  changed: readonly FakeTab[];
}

export interface TabGroupsChange {
  opened: readonly FakeTabGroup[];
  closed: readonly FakeTabGroup[];
  changed: readonly FakeTabGroup[];
}

/** The text editor the user is in: the file it shows and where the cursor is. The stage sets it; it does not follow the tabs. */
export interface FakeTextEditor {
  readonly document: { readonly uri: Uri };
  readonly selection: Selection;
}

/** An update of the configuration the imitation wrote: the whole key, the value, and the target the code asked for, undefined when it asked for none. */
export interface ConfigurationUpdate {
  key: string;
  value: unknown;
  target: ConfigurationTarget | boolean | undefined;
}

export interface HostState {
  commands: Map<string, (...args: any[]) => unknown>;
  executedCommands: { command: string; args: unknown[] }[];
  contextKeys: Map<string, unknown>;
  treeViews: Map<string, FakeTreeView>;
  /** The ids of the views on the screen, the ones not created yet too: the stage shows a view before the extension creates it. */
  visibleViews: Set<string>;
  statusBarItems: FakeStatusBarItem[];
  outputChannels: FakeOutputChannel[];
  /** The calls of `window.withProgress` in a view, in order, the ones that ended too. */
  progressRequests: ProgressRequest[];
  /** The providers of file decorations, each with what it gave, by address, and was not told to change since (sim/vscode/decorations.ts). */
  decorationProviders: Map<vs.FileDecorationProvider, Map<string, Promise<vs.FileDecoration | null | undefined>>>;
  /** The providers of file systems, by the scheme of the addresses they answer for, with the options they were registered with. */
  fileSystemProviders: Map<string, { provider: vs.FileSystemProvider; options: { isCaseSensitive?: boolean; isReadonly?: boolean | vs.MarkdownString } }>;
  messages: ShownMessage[];
  inputBoxes: ShownInputBox[];
  /** What the next boxes of `window.showInputBox` are answered, in order; undefined is Esc. */
  inputBoxAnswers: (string | undefined)[];
  /** The `validateInput` each box was given, which `host.typeInInputBox` asks about a text typed; a box without one has none. */
  inputBoxValidators: WeakMap<ShownInputBox, (value: string) => unknown>;
  /** The dialogs of `window.showOpenDialog` the extension opened, in order, the closed ones too. */
  openDialogs: ShownOpenDialog[];
  /** What the next dialogs of `window.showOpenDialog` are answered, in order: the path chosen, or undefined to cancel. */
  openDialogAnswers: (string | undefined)[];
  /** When set, every `window.showOpenDialog` is rejected with this error, and no dialog opens. */
  openDialogError: Error | undefined;
  /** The pickers of `window.createQuickPick` the extension showed, in order, the closed ones too. */
  quickPicks: ShownQuickPick[];
  /** What the next pickers of `window.createQuickPick` are answered, in order (sim/vscode/quick-pick.ts). */
  quickPickAnswers: QuickPickAnswer[];
  /** The values of the workspace level. */
  configuration: Map<string, unknown>;
  /** The values of the user level. */
  userConfiguration: Map<string, unknown>;
  /** The updates of the configuration the extension wrote, in order: not the ones that failed, nor the settings the stage set. */
  configurationUpdates: ConfigurationUpdate[];
  /** When set, every update of the configuration is rejected with this error. */
  configurationUpdateError: Error | undefined;
  /** The only setting whose updates fail with `configurationUpdateError`; undefined fails all of them. */
  configurationUpdateErrorKey: string | undefined;
  /** When set, `inspect` of a configuration throws this error. */
  configurationInspectError: Error | undefined;
  configurationDefaults: Map<string, unknown>;
  /** When set, `setContext` is rejected with this error. */
  contextKeyError: Error | undefined;
  /** When set, every notice (`window.show*Message`) is rejected with this error and none is shown. */
  noticeError: Error | undefined;
  /** When set, showing and hiding a status bar item throws this error. */
  statusBarItemError: Error | undefined;
  /** When set, every update of the `workspaceState` is rejected with this error. */
  workspaceStateError: Error | undefined;
  /** When set, `window.withProgress` is rejected with this error: no bar opens and the task does not run. */
  progressError: Error | undefined;
  /** The views whose request of `window.withProgress` throws this error at the call, with no promise: no bar opens and the task does not run. */
  progressRefusals: Map<string, Error>;
  workspaceFolders: string[];
  watchers: FakeWatcher[];
  windowFocused: boolean;
  /** `window.state.active`: whether the user used the window a moment ago. It does not depend on the focus. */
  windowActive: boolean;
  /** `workspace.isTrusted`. The host turns it off to start in Restricted Mode and on when it grants the trust. */
  trusted: boolean;
  /** The groups of tabs; there is always at least one. */
  tabGroups: FakeTabGroup[];
  activeTabGroup: FakeTabGroup;
  /** Undefined when the user is in no text editor: a terminal, an image, or nothing open. */
  activeTextEditor: FakeTextEditor | undefined;
  openedExternal: string[];
  /** Whether `env.openExternal` answers false, as when the user refuses the question of VS Code about opening the site. */
  externalRefused: boolean;
  /** The error `env.openExternal` rejects with, or undefined when it does not. */
  externalError: Error | undefined;
  clipboard: string;
  /** The error `env.clipboard.writeText` rejects with, as when the system does not give the clipboard; undefined when it works. */
  clipboardError: Error | undefined;
  /** The text documents that are open, as `workspace.textDocuments` gives them. */
  documents: FakeTextDocument[];
  /** What the extension asked for to save or to revert a document, in order: `TextDocument.save`, `workspace.save`, `workspace.saveAll` and the commands that do. */
  documentRequests: string[];
  /** Whether the extension `vscode.git` is there. It is, as in a VS Code that has it on; the stage can take it out. */
  gitExtensionPresent: boolean;
  /** Which extension object `vscode.git` is now. The stage gives another one back after taking it out, and the one of before opens nothing. */
  gitExtensionCurrent: object;
  /** Whether the extension `vscode.git` is on: its exports say `enabled`. It is, as with `git.enabled` on; the stage can turn it off. */
  gitExtensionEnabled: boolean;
  /** Whether the extension `vscode.git` is active. It is; the stage can hold the activation back until it finishes it. */
  gitExtensionActive: boolean;
  /** The calls of `activate()` that are waiting for the stage to finish the activation. */
  gitActivationWaiting: (() => void)[];
  /** The state of the API of the extension `vscode.git`. It is initialized; the stage can hold it back until it finishes the initialization. */
  gitApiState: 'uninitialized' | 'initialized';
  gitApiStateChanged: EventEmitter<'uninitialized' | 'initialized'>;
  /** The folders that were asked of the VS Code Git to open as repositories, in order, whatever it answered. */
  openRepositoryRequests: string[];
  /** The members read from the extension `vscode.git`, from its exports and from its API, each once, in the order they were first read. */
  gitMembersRead: Set<string>;
  /** What the stage made the VS Code Git answer for a folder: nothing (`null`) or an error. A folder that is not here gets its repository. */
  openRepositoryAnswers: Map<string, { kind: 'null' } | { kind: 'error'; message: string }>;
  /** Fires whenever something a screen would show has changed. */
  changed: EventEmitter<void>;
  windowStateChanged: EventEmitter<{ focused: boolean; active: boolean }>;
  tabsChanged: EventEmitter<TabsChange>;
  tabGroupsChanged: EventEmitter<TabGroupsChange>;
  configurationChanged: EventEmitter<{ affectsConfiguration(section: string): boolean }>;
  trustGranted: EventEmitter<void>;
  documentSaved: EventEmitter<FakeTextDocument>;
}

function createState(): HostState {
  const firstGroup = new FakeTabGroup(1);
  return {
    commands: new Map(),
    executedCommands: [],
    contextKeys: new Map(),
    treeViews: new Map(),
    visibleViews: new Set(),
    statusBarItems: [],
    outputChannels: [],
    progressRequests: [],
    decorationProviders: new Map(),
    fileSystemProviders: new Map(),
    messages: [],
    inputBoxes: [],
    inputBoxAnswers: [],
    inputBoxValidators: new WeakMap(),
    openDialogs: [],
    openDialogAnswers: [],
    openDialogError: undefined,
    quickPicks: [],
    quickPickAnswers: [],
    configuration: new Map(),
    userConfiguration: new Map(),
    configurationUpdates: [],
    configurationUpdateError: undefined,
    configurationUpdateErrorKey: undefined,
    configurationInspectError: undefined,
    configurationDefaults: new Map(),
    contextKeyError: undefined,
    noticeError: undefined,
    statusBarItemError: undefined,
    workspaceStateError: undefined,
    progressError: undefined,
    progressRefusals: new Map(),
    workspaceFolders: [],
    watchers: [],
    windowFocused: true,
    windowActive: true,
    trusted: true,
    tabGroups: [firstGroup],
    activeTabGroup: firstGroup,
    activeTextEditor: undefined,
    openedExternal: [],
    externalRefused: false,
    externalError: undefined,
    clipboard: '',
    clipboardError: undefined,
    documents: [],
    documentRequests: [],
    gitExtensionPresent: true,
    gitExtensionCurrent: {},
    gitExtensionEnabled: true,
    gitExtensionActive: true,
    gitActivationWaiting: [],
    gitApiState: 'initialized',
    gitApiStateChanged: new EventEmitter(),
    openRepositoryRequests: [],
    gitMembersRead: new Set(),
    openRepositoryAnswers: new Map(),
    changed: new EventEmitter(),
    windowStateChanged: new EventEmitter(),
    tabsChanged: new EventEmitter(),
    tabGroupsChanged: new EventEmitter(),
    configurationChanged: new EventEmitter(),
    trustGranted: new EventEmitter(),
    documentSaved: new EventEmitter(),
  };
}

export const state: HostState = createState();

/** Forgets everything, including listeners. Listeners on `changed` survive: the page re-renders through them. */
export function resetState(): void {
  const changed = state.changed;
  Object.assign(state, createState(), { changed });
  changed.fire();
}

/** Whether the bar of progress of the view is on: some `window.withProgress` of it is still running. */
export function viewInProgress(viewId: string): boolean {
  return state.progressRequests.some((request) => request.viewId === viewId && request.open);
}

/** The context keys a `when` clause reads: the ones VS Code keeps itself, which here is `isWorkspaceTrusted`, equal to `workspace.isTrusted`, and the ones set with `setContext`. */
export function contextKeyValues(): Record<string, unknown> {
  return { isWorkspaceTrusted: state.trusted, ...Object.fromEntries(state.contextKeys) };
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Tells the extension that these settings changed: each key written and the sections above it are affected. */
export function fireConfigurationChanged(keys: string[]): void {
  state.configurationChanged.fire({
    affectsConfiguration: (asked) => keys.some((full) => full === asked || full.startsWith(`${asked}.`)),
  });
}

/** The value of a setting: the workspace over the user over the default; objects of the levels are merged, key by key. */
export function configurationValue(full: string): unknown {
  const levels = [state.configurationDefaults, state.userConfiguration, state.configuration].filter((level) => level.has(full)).map((level) => level.get(full));
  const last = levels[levels.length - 1];
  if (!isPlainObject(last)) return last;
  return Object.assign({}, ...levels.filter(isPlainObject));
}
