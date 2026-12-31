// An imitation of the `vscode` module, for tests and for the simulator.
//
// It implements only what Ticketree uses. When a feature needs a piece of the API that is
// missing here, add it in the same pull request, with a test, and nothing more than that piece.
// Product code never imports this file: it imports 'vscode', and the build maps the name.

import type * as vs from 'vscode';
import { keepDecorations } from './decorations.ts';
import { isSaveOrRevertCommand, saveAllByWorkspace, saveByWorkspace, type FakeTextDocument } from './documents.ts';
import { Disposable, EventEmitter } from './events.ts';
import { messageOfValidation } from './input-box.ts';
import { FakeQuickPick } from './quick-pick.ts';
import {
  FakeOutputChannel,
  FakeStatusBarItem,
  FakeTreeView,
  configurationValue,
  fireConfigurationChanged,
  state,
  type FakeTabGroup,
  type FakeTextEditor,
  type ProgressRequest,
  type ShownInputBox,
  type ShownOpenDialog,
  type ShownMessage,
  type TabGroupsChange,
  type TabsChange,
} from './state.ts';
import { ConfigurationTarget, FileSystemError, InputBoxValidationSeverity, Range, StatusBarAlignment, Uri, type RelativePattern } from './types.ts';

export { Disposable, EventEmitter } from './events.ts';
export { extensions } from './extensions.ts';
export {
  ConfigurationTarget,
  ExtensionMode,
  FileDecoration,
  FileSystemError,
  FileType,
  MarkdownString,
  Position,
  InputBoxValidationSeverity,
  Range,
  RelativePattern,
  Selection,
  StatusBarAlignment,
  TabInputCustom,
  TabInputNotebook,
  TabInputNotebookDiff,
  TabInputTerminal,
  TabInputText,
  TabInputTextDiff,
  TabInputWebview,
  ThemeColor,
  ThemeIcon,
  TreeItem,
  TreeItemCollapsibleState,
  Uri,
  ViewColumn,
} from './types.ts';

export const version = '1.90.0';

/** The options of an editor that open a file take the selection as a range; anything else VS Code does not take. */
function checkSelection(command: string, options: unknown): void {
  const selection = typeof options === 'object' && options !== null ? (options as { selection?: unknown }).selection : undefined;
  if (selection !== undefined && !(selection instanceof Range)) throw new Error(`Invalid arguments to ${command}: the selection must be a range`);
}

export const commands = {
  registerCommand(command: string, callback: (...args: any[]) => unknown, thisArg?: unknown): Disposable {
    if (state.commands.has(command)) throw new Error(`command '${command}' already exists`);
    state.commands.set(command, thisArg === undefined ? callback : callback.bind(thisArg));
    return new Disposable(() => state.commands.delete(command));
  },

  async executeCommand<T = unknown>(command: string, ...args: any[]): Promise<T> {
    state.executedCommands.push({ command, args });
    if (command === 'setContext') {
      if (state.contextKeyError) throw state.contextKeyError;
      state.contextKeys.set(String(args[0]), args[1]);
      state.changed.fire();
      return undefined as T;
    }
    // A command of VS Code itself: it is only recorded, as asked, and nothing opens. Its arguments are `(left: Uri, right: Uri, title?, options?)`.
    if (command === 'vscode.diff') {
      if (!(args[0] instanceof Uri) || !(args[1] instanceof Uri)) throw new Error('Invalid arguments to vscode.diff: the left and the right side must be addresses');
      checkSelection('vscode.diff', args[3]);
      return undefined as T;
    }
    // Likewise: `(target: Uri, options?)`, with the options of `showTextDocument` (`viewColumn`, `preview`, `selection`).
    if (command === 'vscode.open') {
      if (!(args[0] instanceof Uri)) throw new Error('Invalid arguments to vscode.open: the file must be an address');
      checkSelection('vscode.open', args[1]);
      return undefined as T;
    }
    // Likewise: a command that saves or reverts a document is only recorded, so that a test can tell the extension never asked.
    if (isSaveOrRevertCommand(command)) {
      state.documentRequests.push(command);
      return undefined as T;
    }
    // Likewise: the command that opens the trust screen of VS Code is only recorded; the trust changes only when the host grants it.
    if (command === 'workbench.trust.manage') return undefined as T;
    // Likewise: the command that opens the settings, with the filter as its argument, is only recorded; no settings screen opens.
    if (command === 'workbench.action.openSettings') return undefined as T;
    const handler = state.commands.get(command);
    if (!handler) throw new Error(`command '${command}' not found`);
    return (await handler(...args)) as T;
  },

  getCommands(): Promise<string[]> {
    return Promise.resolve([...state.commands.keys()]);
  },
};

function showMessage(severity: ShownMessage['severity'], text: string, rest: unknown[]): Promise<string | undefined> {
  if (state.noticeError) return Promise.reject(state.noticeError);
  let modal = false;
  let detail: string | undefined;
  const buttons: string[] = [];
  for (const item of rest) {
    if (typeof item === 'string') buttons.push(item);
    else if (item && typeof item === 'object' && 'title' in item) buttons.push(String(item.title));
    else if (item && typeof item === 'object') {
      const options = item as { modal?: boolean; detail?: string };
      modal = options.modal === true;
      detail = options.detail;
    }
  }
  return new Promise((resolve) => {
    const message: ShownMessage = {
      severity,
      text,
      detail,
      modal,
      buttons,
      answer: undefined,
      open: true,
      resolve: (choice) => {
        if (!message.open) return;
        message.open = false;
        message.answer = choice;
        state.changed.fire();
        resolve(choice);
      },
    };
    state.messages.push(message);
    state.changed.fire();
  });
}

/**
 * Answers the box with the answers the test gave, in order: each text goes through `validateInput`, and an error, a text or a message of severity `Error`, keeps the box open for the
 * next. A message of severity `Info` or `Warning` does not: the box closes with the text, as the Enter closes it in VS Code, and keeps the message. With no answer left, the box stays open.
 */
async function answerInputBox(box: ShownInputBox, validateInput: (value: string) => unknown): Promise<string | undefined> {
  for (;;) {
    if (state.inputBoxAnswers.length === 0) return new Promise<never>(() => undefined);
    const answer = state.inputBoxAnswers.shift();
    if (answer !== undefined) {
      const message = messageOfValidation(await validateInput(answer));
      if (message?.severity === InputBoxValidationSeverity.Error) {
        box.rejected.push({ value: answer, message: message.text });
        state.changed.fire();
        continue;
      }
      box.message = message;
    }
    box.open = false;
    box.answer = answer;
    state.changed.fire();
    return answer;
  }
}

/** The bar of the view from the start of the task to its end, once VS Code took the request: a failure of the stage rejects with no bar and no task. */
async function showProgress<R>(
  viewId: string,
  task: (progress: vs.Progress<{ message?: string; increment?: number }>, token: vs.CancellationToken) => PromiseLike<R>,
): Promise<R> {
  if (state.progressError) throw state.progressError;
  const request: ProgressRequest = { viewId, open: true };
  state.progressRequests.push(request);
  state.changed.fire();
  const token = { isCancellationRequested: false, onCancellationRequested: () => new Disposable(() => undefined) } as unknown as vs.CancellationToken;
  try {
    return await task({ report: () => undefined }, token);
  } finally {
    request.open = false;
    state.changed.fire();
  }
}

function registerView<T>(viewId: string, provider: vs.TreeDataProvider<T>): FakeTreeView<T> {
  const view = new FakeTreeView<T>(viewId, provider);
  provider.onDidChangeTreeData?.(() => state.changed.fire());
  state.treeViews.set(viewId, view);
  state.changed.fire();
  return view;
}

export const window = {
  registerTreeDataProvider<T>(viewId: string, treeDataProvider: vs.TreeDataProvider<T>): Disposable {
    const view = registerView(viewId, treeDataProvider);
    return new Disposable(() => view.dispose());
  },

  createTreeView<T>(viewId: string, options: { treeDataProvider: vs.TreeDataProvider<T> }): FakeTreeView<T> {
    return registerView(viewId, options.treeDataProvider);
  },

  createStatusBarItem(idOrAlignment?: string | StatusBarAlignment, alignmentOrPriority?: number, priority?: number): FakeStatusBarItem {
    const hasId = typeof idOrAlignment === 'string';
    const id = hasId ? idOrAlignment : `item-${state.statusBarItems.length + 1}`;
    const alignment = (hasId ? alignmentOrPriority : idOrAlignment) ?? StatusBarAlignment.Left;
    const item = new FakeStatusBarItem(id, alignment as StatusBarAlignment, hasId ? priority : alignmentOrPriority);
    state.statusBarItems.push(item);
    return item;
  },

  createOutputChannel(name: string): FakeOutputChannel {
    const channel = new FakeOutputChannel(name);
    state.outputChannels.push(channel);
    return channel;
  },

  /**
   * Only the location of a view, the one the extension asks: the bar of the view stays from the start of the task to its end,
   * whether it ends or fails. A view the host refuses throws at the call, with no promise. What the task reports and cancelling it are not imitated.
   */
  withProgress<R>(
    options: { location: { viewId: string } },
    task: (progress: vs.Progress<{ message?: string; increment?: number }>, token: vs.CancellationToken) => PromiseLike<R>,
  ): Promise<R> {
    const refusal = state.progressRefusals.get(options.location.viewId);
    if (refusal) throw refusal;
    return showProgress(options.location.viewId, task);
  },

  registerFileDecorationProvider(provider: vs.FileDecorationProvider): Disposable {
    const takeOut = keepDecorations(provider);
    state.changed.fire();
    return new Disposable(() => {
      takeOut();
      state.changed.fire();
    });
  },

  showInformationMessage(message: string, ...rest: unknown[]): Promise<string | undefined> {
    return showMessage('info', message, rest);
  },

  showWarningMessage(message: string, ...rest: unknown[]): Promise<string | undefined> {
    return showMessage('warning', message, rest);
  },

  showErrorMessage(message: string, ...rest: unknown[]): Promise<string | undefined> {
    return showMessage('error', message, rest);
  },

  /** Only `title`, `prompt`, `placeHolder`, `value`, `valueSelection`, `ignoreFocusOut` (kept, never clicked outside) and a `validateInput` that answers with a text or an `InputBoxValidationMessage`; Esc answers undefined. */
  showInputBox(options: vs.InputBoxOptions = {}): Promise<string | undefined> {
    const box: ShownInputBox = { title: options.title, prompt: options.prompt, placeHolder: options.placeHolder, value: options.value, valueSelection: options.valueSelection, ignoreFocusOut: options.ignoreFocusOut ?? false, rejected: [], typed: undefined, message: undefined, answer: undefined, open: true };
    if (options.validateInput !== undefined) state.inputBoxValidators.set(box, (value) => options.validateInput?.(value));
    state.inputBoxes.push(box);
    state.changed.fire();
    return answerInputBox(box, (value) => options.validateInput?.(value));
  },

  /** Only the options the First run uses; the folder chosen is the only address answered, and cancelling answers undefined. With no answer left, the dialog stays open; a failure of the stage rejects with no dialog. */
  showOpenDialog(options: vs.OpenDialogOptions = {}): Promise<Uri[] | undefined> {
    if (state.openDialogError) return Promise.reject(state.openDialogError);
    const dialog: ShownOpenDialog = {
      title: options.title,
      openLabel: options.openLabel,
      canSelectFiles: options.canSelectFiles,
      canSelectFolders: options.canSelectFolders,
      canSelectMany: options.canSelectMany,
      defaultPath: options.defaultUri?.fsPath,
      answer: undefined,
      open: true,
    };
    state.openDialogs.push(dialog);
    state.changed.fire();
    if (state.openDialogAnswers.length === 0) return new Promise<never>(() => undefined);
    const answer = state.openDialogAnswers.shift();
    dialog.open = false;
    dialog.answer = answer;
    state.changed.fire();
    return Promise.resolve(answer === undefined ? undefined : [Uri.file(answer)]);
  },

  /** Only what the Start and the First run use (sim/vscode/quick-pick.ts): the title, the help text, the items, the item marked, busy, accepting and hiding, the items checked of a picker of many items and ignoreFocusOut. */
  createQuickPick(): FakeQuickPick {
    return new FakeQuickPick(state.quickPicks, state.quickPickAnswers, () => state.changed.fire());
  },

  tabGroups: {
    get activeTabGroup(): FakeTabGroup {
      return state.activeTabGroup;
    },
    onDidChangeTabs: (listener: (event: TabsChange) => unknown, thisArgs?: unknown, disposables?: Disposable[]): Disposable =>
      state.tabsChanged.event(listener, thisArgs, disposables),
    onDidChangeTabGroups: (listener: (event: TabGroupsChange) => unknown, thisArgs?: unknown, disposables?: Disposable[]): Disposable =>
      state.tabGroupsChanged.event(listener, thisArgs, disposables),
  },

  get activeTextEditor(): FakeTextEditor | undefined {
    return state.activeTextEditor;
  },

  get state(): { focused: boolean; active: boolean } {
    return { focused: state.windowFocused, active: state.windowActive };
  },

  onDidChangeWindowState: (listener: (event: { focused: boolean; active: boolean }) => unknown, thisArgs?: unknown, disposables?: Disposable[]): Disposable =>
    state.windowStateChanged.event(listener, thisArgs, disposables),
};

function configurationKey(section: string | undefined, key: string): string {
  return section ? `${section}.${key}` : key;
}

export const workspace = {
  get isTrusted(): boolean {
    return state.trusted;
  },

  onDidGrantWorkspaceTrust: (listener: () => unknown, thisArgs?: unknown, disposables?: Disposable[]): Disposable =>
    state.trustGranted.event(listener, thisArgs, disposables),

  get textDocuments(): readonly vs.TextDocument[] {
    return [...state.documents] as unknown as vs.TextDocument[];
  },

  onDidSaveTextDocument: (listener: (document: vs.TextDocument) => unknown, thisArgs?: unknown, disposables?: Disposable[]): Disposable =>
    state.documentSaved.event(listener as unknown as (document: FakeTextDocument) => unknown, thisArgs, disposables),

  save: saveByWorkspace,

  saveAll: saveAllByWorkspace,

  get workspaceFolders(): { uri: Uri; name: string; index: number }[] | undefined {
    if (state.workspaceFolders.length === 0) return undefined;
    return state.workspaceFolders.map((path, index) => ({ uri: Uri.file(path), name: path.split('/').pop() ?? path, index }));
  },

  getConfiguration(section?: string) {
    return {
      get<T>(key: string, defaultValue?: T): T | undefined {
        const value = configurationValue(configurationKey(section, key));
        return (value === undefined ? defaultValue : value) as T | undefined;
      },
      has(key: string): boolean {
        return configurationValue(configurationKey(section, key)) !== undefined;
      },
      inspect<T>(key: string): { key: string; defaultValue: T | undefined; globalValue: T | undefined; workspaceValue: T | undefined } {
        if (state.configurationInspectError) throw state.configurationInspectError;
        const full = configurationKey(section, key);
        return {
          key: full,
          defaultValue: state.configurationDefaults.get(full) as T | undefined,
          globalValue: state.userConfiguration.get(full) as T | undefined,
          workspaceValue: state.configuration.get(full) as T | undefined,
        };
      },
      update(key: string, value: unknown, target?: ConfigurationTarget | boolean): Promise<void> {
        const full = configurationKey(section, key);
        if (state.configurationUpdateError && (state.configurationUpdateErrorKey === undefined || state.configurationUpdateErrorKey === full)) return Promise.reject(state.configurationUpdateError);
        // Without a target, VS Code writes to the workspace when there is one open.
        const level = target === ConfigurationTarget.Global || target === true ? state.userConfiguration : state.configuration;
        if (value === undefined) level.delete(full);
        else level.set(full, value);
        state.configurationUpdates.push({ key: full, value, target });
        fireConfigurationChanged([full]);
        state.changed.fire();
        return Promise.resolve();
      },
    };
  },

  onDidChangeConfiguration: (
    listener: (event: { affectsConfiguration(section: string): boolean }) => unknown,
    thisArgs?: unknown,
    disposables?: Disposable[],
  ): Disposable => state.configurationChanged.event(listener, thisArgs, disposables),

  registerFileSystemProvider(scheme: string, provider: vs.FileSystemProvider, options: { isCaseSensitive?: boolean; isReadonly?: boolean | vs.MarkdownString } = {}): Disposable {
    if (state.fileSystemProviders.has(scheme)) throw new Error(`a provider for the scheme '${scheme}' is already registered`);
    state.fileSystemProviders.set(scheme, { provider, options });
    return new Disposable(() => state.fileSystemProviders.delete(scheme));
  },

  fs: {
    /** Reads through the provider of the scheme of the address. Only the providers of extensions: the disk is not imitated. */
    async readFile(uri: Uri): Promise<Uint8Array> {
      const registered = state.fileSystemProviders.get(uri.scheme);
      if (!registered) throw FileSystemError.Unavailable(`No file system provider found for resource '${uri.toString()}'`);
      return registered.provider.readFile(uri);
    },
  },

  createFileSystemWatcher(globPattern: string | RelativePattern) {
    const watcher = {
      base: typeof globPattern === 'string' ? undefined : globPattern.base,
      pattern: typeof globPattern === 'string' ? globPattern : globPattern.pattern,
      created: new EventEmitter<Uri>(),
      changed: new EventEmitter<Uri>(),
      deleted: new EventEmitter<Uri>(),
    };
    state.watchers.push(watcher);
    return {
      onDidCreate: watcher.created.event,
      onDidChange: watcher.changed.event,
      onDidDelete: watcher.deleted.event,
      dispose(): void {
        const index = state.watchers.indexOf(watcher);
        if (index >= 0) state.watchers.splice(index, 1);
      },
    };
  },
};

export const env = {
  openExternal(target: Uri): Promise<boolean> {
    state.openedExternal.push(target.toString());
    if (state.externalError) return Promise.reject(state.externalError);
    return Promise.resolve(!state.externalRefused);
  },

  clipboard: {
    readText(): Promise<string> {
      return Promise.resolve(state.clipboard);
    },
    writeText(value: string): Promise<void> {
      if (state.clipboardError) return Promise.reject(state.clipboardError);
      state.clipboard = value;
      return Promise.resolve();
    },
  },
};
