// The other side of the imitation: what a test or a scenario uses to set the stage,
// to act as the user, and to read what the extension did.

import type * as vs from 'vscode';
import { closeDocument, openDocument, saveDocument, setDocumentDirty } from './documents.ts';
import type { Disposable } from './events.ts';
import { globMatches } from './glob.ts';
import { messageOfValidation } from './input-box.ts';
import { contextKeyValues, fireConfigurationChanged, resetState, state, viewInProgress, type ConfigurationUpdate, type FakeStatusBarItem, type FakeTab, type FakeTreeView, type ShownInputBox, type ShownMessage, type ShownOpenDialog } from './state.ts';
import type { QuickPickAnswer, ShownQuickPick } from './quick-pick.ts';
import { activateTab, closeTab, openTab, type OpenTabOptions } from './tabs.ts';
import { ExtensionMode, Selection, Uri } from './types.ts';

function memento(failure: () => Error | undefined = () => undefined): vs.Memento & { setKeysForSync(keys: readonly string[]): void } {
  const values = new Map<string, unknown>();
  return {
    keys: () => [...values.keys()],
    get: <T>(key: string, defaultValue?: T) => (values.has(key) ? (values.get(key) as T) : defaultValue) as T,
    update: (key: string, value: unknown) => {
      const error = failure();
      if (error) return Promise.reject(error);
      if (value === undefined) values.delete(key);
      else values.set(key, value);
      return Promise.resolve();
    },
    setKeysForSync: () => undefined,
  };
}

function secretStorage(): Pick<vs.SecretStorage, 'get' | 'store' | 'delete'> {
  const values = new Map<string, string>();
  return {
    get: (key) => Promise.resolve(values.get(key)),
    store: (key, value) => {
      values.set(key, value);
      return Promise.resolve();
    },
    delete: (key) => {
      values.delete(key);
      return Promise.resolve();
    },
  };
}

export const host = {
  /** Forgets everything the extension registered and everything the stage had. */
  reset(): void {
    resetState();
  },

  /**
   * A context to pass to the extension's start function. Only the parts Ticketree uses are real. Given the context of an earlier window, it is the window opened
   * again on the same workspace: it has the `workspaceState` of that one, as VS Code keeps it, and nothing else of it.
   */
  createContext(extensionPath = '/extension', reopenedFrom?: vs.ExtensionContext): vs.ExtensionContext {
    const context = {
      subscriptions: [] as Disposable[],
      extensionPath,
      extensionUri: Uri.file(extensionPath),
      extensionMode: ExtensionMode.Test,
      workspaceState: reopenedFrom?.workspaceState ?? memento(() => state.workspaceStateError),
      globalState: memento(),
      secrets: secretStorage(),
    };
    return context as unknown as vs.ExtensionContext;
  },

  /** Reads the default of every setting from the manifest, as VS Code does. */
  loadConfigurationDefaults(manifest: { contributes?: { configuration?: unknown } }): void {
    const configuration = manifest.contributes?.configuration;
    const blocks = Array.isArray(configuration) ? configuration : configuration ? [configuration] : [];
    for (const block of blocks as { properties?: Record<string, { default?: unknown }> }[]) {
      for (const [key, property] of Object.entries(block.properties ?? {})) {
        if (property.default !== undefined) state.configurationDefaults.set(key, property.default);
      }
    }
  },

  setWorkspaceFolders(paths: string[]): void {
    state.workspaceFolders = [...paths];
    state.changed.fire();
  },

  /**
   * Sets settings as if the user wrote them in the settings of the workspace, or, with `'user'`, in the user settings,
   * and tells the extension, as VS Code does when settings.json changes.
   */
  setConfiguration(values: Record<string, unknown>, level: 'workspace' | 'user' = 'workspace'): void {
    const target = level === 'user' ? state.userConfiguration : state.configuration;
    for (const [key, value] of Object.entries(values)) target.set(key, value);
    fireConfigurationChanged(Object.keys(values));
    state.changed.fire();
  },

  /**
   * Makes the updates of the configuration fail with this message, as when settings.json cannot be written; undefined stops it.
   * With `setting`, only the updates of that setting fail (`files.readonlyInclude`); without it, every update does.
   */
  failConfigurationUpdates(message: string | undefined, setting?: string): void {
    state.configurationUpdateError = message === undefined ? undefined : new Error(message);
    state.configurationUpdateErrorKey = message === undefined ? undefined : setting;
  },

  /** The updates of the configuration the extension wrote, in order, each with the target it asked for or none: not the ones that failed, nor the settings the stage set. */
  get configurationUpdates(): ConfigurationUpdate[] {
    return state.configurationUpdates;
  },

  /** Makes `inspect` of a configuration throw this message, as when VS Code cannot read the settings; `get` and `update` go on working. Undefined stops it. */
  failConfigurationInspects(message: string | undefined): void {
    state.configurationInspectError = message === undefined ? undefined : new Error(message);
  },

  /**
   * Makes `setContext` fail with this message, as when VS Code does not take the key; undefined stops it.
   * A key that fails keeps the value it had.
   */
  failContextKeys(message: string | undefined): void {
    state.contextKeyError = message === undefined ? undefined : new Error(message);
  },

  /** Makes every notice (`window.showInformationMessage`, `showWarningMessage` and `showErrorMessage`) reject with this message, and none is shown; undefined stops it. */
  failNotices(message: string | undefined): void {
    state.noticeError = message === undefined ? undefined : new Error(message);
  },

  /** Makes showing and hiding a status bar item throw this message, and the item stays as it was; undefined stops it. */
  failStatusBarItems(message: string | undefined): void {
    state.statusBarItemError = message === undefined ? undefined : new Error(message);
  },

  /** Makes every update of the `workspaceState` reject with this message, as when VS Code cannot write what it keeps of the workspace, and the key keeps the value it had; undefined stops it. */
  failWorkspaceState(message: string | undefined): void {
    state.workspaceStateError = message === undefined ? undefined : new Error(message);
  },

  /** Makes `window.withProgress` reject with this message, as when a view does not open its bar: no bar opens and the task does not run; undefined stops it. */
  failProgress(message: string | undefined): void {
    state.progressError = message === undefined ? undefined : new Error(message);
  },

  /**
   * Makes `window.withProgress` of the view throw this message at the call, with no promise, as when VS Code refuses the request: no bar opens for the view, no request
   * is kept and the task does not run. The other views do not change; undefined stops it.
   */
  refuseProgress(viewId: string, message: string | undefined): void {
    if (message === undefined) state.progressRefusals.delete(viewId);
    else state.progressRefusals.set(viewId, new Error(message));
  },

  /**
   * Acts as the user opening an editor in a tab. `input` is one of the `TabInput` classes. The tab becomes the active one of its
   * group, and the group the active group, unless `active` is false. Returns the tab, which the other two methods take.
   */
  openTab(input: unknown, options?: OpenTabOptions): FakeTab {
    return openTab(input, options);
  },

  /** Acts as the user switching to the tab, in its group; the group becomes the active one. */
  activateTab(tab: FakeTab): void {
    activateTab(tab);
  },

  /** Acts as the user closing the tab. The tab next to it becomes active; the group stays, empty, when it was the last one. */
  closeTab(tab: FakeTab): void {
    closeTab(tab);
  },

  /**
   * Acts as the user being in a text editor with this file, the cursor at `cursor` (the start of the first line when it is not given); undefined leaves
   * every text editor. It does not open a tab: the stage opens the tab, as the user does, and says where the cursor is.
   */
  setActiveTextEditor(path: string | undefined, cursor: { line: number; character?: number } = { line: 0 }): void {
    const position = { line: cursor.line, character: cursor.character ?? 0 };
    state.activeTextEditor = path === undefined ? undefined : { document: { uri: Uri.file(path) }, selection: new Selection(position.line, position.character, position.line, position.character) };
  },

  /** Sets the stage: the workspace opens trusted or not. It tells nobody; `grantWorkspaceTrust` is what the user does on the trust screen. */
  setWorkspaceTrusted(trusted: boolean): void {
    state.trusted = trusted;
    state.changed.fire();
  },

  /** Acts as the user trusting the workspace: `workspace.isTrusted` turns true and `onDidGrantWorkspaceTrust` fires. */
  grantWorkspaceTrust(): void {
    state.trusted = true;
    state.trustGranted.fire();
    state.changed.fire();
  },

  /**
   * Acts as the user opening the file in an editor: it enters `workspace.textDocuments`. With `dirty`, it opens with unsaved changes.
   * A file that is already open keeps its document and its unsaved changes.
   */
  openDocument(path: string, options?: { dirty?: boolean }): void {
    openDocument(path, options);
  },

  /** Acts as the user typing in an open document (`dirty` true) or undoing it back to what is on disk (`dirty` false). It is not a save. */
  setDocumentDirty(path: string, dirty: boolean): void {
    setDocumentDirty(path, dirty);
  },

  /** Acts as the user saving an open document: its unsaved changes go and `workspace.onDidSaveTextDocument` fires. */
  saveDocument(path: string): void {
    saveDocument(path);
  },

  /** Acts as the user closing an open document. Unsaved changes are lost, and nobody is told of a save. */
  closeDocument(path: string): void {
    closeDocument(path);
  },

  /** What the extension asked for to save or to revert a document, in order. Empty when it never did. */
  get saveAndRevertRequests(): string[] {
    return state.documentRequests;
  },

  /** Sets the stage: the window has no extension `vscode.git`, as when the user turned it off. It stays out until the next reset. */
  removeGitExtension(): void {
    state.gitExtensionPresent = false;
  },

  /**
   * Acts as the user turning the Git back on after taking it out: the extension `vscode.git` is there again, as another object than the
   * one before. That one opens no repository and keeps no request, as an extension that was disposed. Only for the test that proves the
   * extension is looked for at each request.
   */
  returnGitExtension(): void {
    state.gitExtensionPresent = true;
    state.gitExtensionCurrent = {};
  },

  /** Sets the stage: the extension `vscode.git` is there but off, as with `git.enabled` off. Its exports say `enabled` false and it gives no API. */
  disableGitExtension(): void {
    state.gitExtensionEnabled = false;
  },

  /** Acts as the user turning `git.enabled` back on: the exports of the extension `vscode.git` say `enabled` again, and it gives its API. */
  enableGitExtension(): void {
    state.gitExtensionEnabled = true;
  },

  /** Sets the stage: the extension `vscode.git` is not active yet, as when it is still starting. `finishGitExtensionActivation` ends it. */
  holdGitExtensionActivation(): void {
    state.gitExtensionActive = false;
  },

  /** Acts as the extension `vscode.git` finishing its activation: it is active, and each `activate()` that waited gets its answer. */
  finishGitExtensionActivation(): void {
    state.gitExtensionActive = true;
    const waiting = state.gitActivationWaiting;
    state.gitActivationWaiting = [];
    for (const resolve of waiting) resolve();
  },

  /** Sets the stage: the API of the VS Code Git says `uninitialized`, as while it scans the folders. `finishGitInitialization` ends it. */
  holdGitInitialization(): void {
    state.gitApiState = 'uninitialized';
  },

  /** Acts as the VS Code Git finishing its start: the API says `initialized` and tells the listeners of its state. */
  finishGitInitialization(): void {
    if (state.gitApiState === 'initialized') return;
    state.gitApiState = 'initialized';
    state.gitApiStateChanged.fire('initialized');
  },

  /** Sets the stage: the VS Code Git answers `null` when asked to open this folder, as when it refuses without saying why. */
  refuseToOpenRepository(path: string): void {
    state.openRepositoryAnswers.set(path, { kind: 'null' });
  },

  /** Sets the stage: the VS Code Git rejects with this error when asked to open this folder. */
  failToOpenRepository(path: string, message: string): void {
    state.openRepositoryAnswers.set(path, { kind: 'error', message });
  },

  /** The folders the extension asked the VS Code Git to open as repositories, in order. Empty when it never asked. */
  get openRepositoryRequests(): string[] {
    return state.openRepositoryRequests;
  },

  /**
   * The members the extension read from the extension `vscode.git`, from its exports and from its API, each once, in the order they were
   * first read. A member the imitation does not have is in it too: reading it gives `undefined`. A promise that settles with the exports
   * reads `then` from them, and it is here. Empty when nothing was read.
   */
  get gitMembersRead(): string[] {
    return [...state.gitMembersRead];
  },

  /** Moves the focus of the window. Like VS Code, it only tells about a change: the value it already has says nothing. */
  setWindowFocused(focused: boolean): void {
    if (state.windowFocused === focused) return;
    state.windowFocused = focused;
    state.windowStateChanged.fire({ focused, active: state.windowActive });
  },

  /** Moves the activity of the window, the user using it or stopping. Like the focus, it only tells about a change, and it does not touch the focus. */
  setWindowActive(active: boolean): void {
    if (state.windowActive === active) return;
    state.windowActive = active;
    state.windowStateChanged.fire({ focused: state.windowFocused, active });
  },

  /**
   * Acts as the file system: tells every watcher whose pattern matches the path that it changed, and returns how many there were.
   * A pattern with a base is matched on the path below the base; a string pattern, on the whole path.
   * `patternPart`, when given, narrows the watchers to those whose pattern contains it.
   */
  fireWatchers(kind: 'created' | 'changed' | 'deleted', path: string, patternPart = ''): number {
    const watchers = state.watchers.filter((watcher) => {
      if (!watcher.pattern.includes(patternPart)) return false;
      const base = watcher.base?.replace(/\/+$/, '');
      if (base === undefined) return globMatches(watcher.pattern, path.replace(/^\/+/, ''));
      return path.startsWith(`${base}/`) && globMatches(watcher.pattern, path.slice(base.length + 1));
    });
    for (const watcher of watchers) watcher[kind].fire(Uri.file(path));
    return watchers.length;
  },

  /** Acts as the user answering a message. `choice` undefined closes it without picking a button. */
  answer(message: ShownMessage, choice: string | undefined): void {
    message.resolve(choice);
  },

  /** Acts as the user answering the next boxes of `window.showInputBox`, in order: a text is typed and confirmed, undefined is Esc. */
  answerInputBoxes(...answers: (string | undefined)[]): void {
    state.inputBoxAnswers.push(...answers);
  },

  /** Acts as the user typing `text` in an open box without confirming it: the box keeps the text, and the message its `validateInput` answers for it, with its severity, and stays open. */
  async typeInInputBox(box: ShownInputBox, text: string): Promise<void> {
    box.typed = text;
    box.message = messageOfValidation(await state.inputBoxValidators.get(box)?.(text));
    state.changed.fire();
  },

  /** The boxes of `window.showInputBox` the extension opened, in order, the closed ones too. */
  get inputBoxes(): ShownInputBox[] {
    return state.inputBoxes;
  },

  /** Acts as the user answering the next dialogs of `window.showOpenDialog`, in order: the path of the folder chosen, or undefined to cancel. */
  answerOpenDialogs(...answers: (string | undefined)[]): void {
    state.openDialogAnswers.push(...answers);
  },

  /** Makes every `window.showOpenDialog` reject with this message, and no dialog opens; undefined stops it. */
  failOpenDialogs(message: string | undefined): void {
    state.openDialogError = message === undefined ? undefined : new Error(message);
  },

  /** The dialogs of `window.showOpenDialog` the extension opened, in order, the closed ones too. */
  get openDialogs(): ShownOpenDialog[] {
    return state.openDialogs;
  },

  /**
   * Acts as the user answering the next pickers of `window.createQuickPick`, in order: the label of the item to accept with Enter, the labels to leave checked in a picker of many
   * items before Enter, undefined for Esc, or `CLICK_OUTSIDE`.
   */
  answerQuickPicks(...answers: QuickPickAnswer[]): void {
    state.quickPickAnswers.push(...answers);
  },

  /** The pickers of `window.createQuickPick` the extension showed, in order, the closed ones too. */
  get quickPicks(): ShownQuickPick[] {
    return state.quickPicks;
  },

  /** Resolves with the first open picker that `wanted` accepts, now or when what the pickers show changes: a scenario waits with it for the step it captures. */
  untilQuickPick(wanted: (picker: ShownQuickPick) => boolean): Promise<ShownQuickPick> {
    return new Promise((resolve) => {
      const found = (): ShownQuickPick | undefined => state.quickPicks.find((picker) => picker.open && wanted(picker));
      const now = found();
      if (now) {
        resolve(now);
        return;
      }
      const listening = state.changed.event(() => {
        const picker = found();
        if (!picker) return;
        listening.dispose();
        resolve(picker);
      });
    });
  },

  /** Resolves with the first open box of text that `wanted` accepts, now or when what the boxes show changes: a scenario waits with it for the box it captures. */
  untilInputBox(wanted: (box: ShownInputBox) => boolean): Promise<ShownInputBox> {
    return new Promise((resolve) => {
      const found = (): ShownInputBox | undefined => state.inputBoxes.find((box) => box.open && wanted(box));
      const now = found();
      if (now) {
        resolve(now);
        return;
      }
      const listening = state.changed.event(() => {
        const box = found();
        if (!box) return;
        listening.dispose();
        resolve(box);
      });
    });
  },

  /** Acts as the user showing or hiding the view, by opening or closing its container or the view itself. A view that exists tells its listeners when it changed. */
  setViewVisible(viewId: string, visible: boolean): void {
    if (state.visibleViews.has(viewId) === visible) return;
    if (visible) state.visibleViews.add(viewId);
    else state.visibleViews.delete(viewId);
    state.treeViews.get(viewId)?.tellVisibility();
    state.changed.fire();
  },

  view(viewId: string): FakeTreeView | undefined {
    return state.treeViews.get(viewId);
  },

  get views(): FakeTreeView[] {
    return [...state.treeViews.values()];
  },

  get statusBarItems(): FakeStatusBarItem[] {
    return state.statusBarItems;
  },

  /** The calls of `window.withProgress` in a view, in order: the view, and whether the task is still running. Empty when the extension never asked. */
  get progressRequests(): { viewId: string; open: boolean }[] {
    return state.progressRequests.map(({ viewId, open }) => ({ viewId, open }));
  },

  /** Whether the bar of progress of the view is on: some request of it is open. */
  viewInProgress,

  /** What was written to the output channel with this name, one entry per line. Empty when there is no such channel. */
  outputLines(name: string): string[] {
    return state.outputChannels.find((channel) => channel.name === name)?.lines ?? [];
  },

  /** The names of the output channels that exist. */
  get outputChannelNames(): string[] {
    return state.outputChannels.map((channel) => channel.name);
  },

  /** The pattern of each file watcher that exists. */
  get watcherPatterns(): string[] {
    return state.watchers.map((watcher) => watcher.pattern);
  },

  /** Whether the channel with this name was brought to the user's eyes with `show`. False when there is no such channel. */
  outputShown(name: string): boolean {
    return state.outputChannels.find((channel) => channel.name === name)?.shown ?? false;
  },

  get messages(): ShownMessage[] {
    return state.messages;
  },

  get openMessages(): ShownMessage[] {
    return state.messages.filter((message) => message.open);
  },

  get executedCommands(): { command: string; args: unknown[] }[] {
    return state.executedCommands;
  },

  /** The keys the extension set with `setContext`. */
  get contextKeys(): Record<string, unknown> {
    return Object.fromEntries(state.contextKeys);
  },

  /** Every key a `when` clause can read: the ones of `contextKeys` and the ones VS Code keeps itself (`isWorkspaceTrusted`). */
  contextKeyValues,

  get openedExternal(): string[] {
    return state.openedExternal;
  },

  /** Makes every `env.openExternal` answer false, as when the user refuses the question of VS Code about opening the site, or true again. The address it was asked to open is kept either way. */
  refuseExternal(refused: boolean): void {
    state.externalRefused = refused;
  },

  /** Makes every `env.openExternal` reject with this message, which wins over a refusal; undefined stops it. The address it was asked to open is kept. */
  failExternal(message: string | undefined): void {
    state.externalError = message === undefined ? undefined : new Error(message);
  },

  get clipboard(): string {
    return state.clipboard;
  },

  /** Makes every `env.clipboard.writeText` reject with this message, and the clipboard keep its text; undefined stops it. */
  failClipboard(message: string | undefined): void {
    state.clipboardError = message === undefined ? undefined : new Error(message);
  },

  get decorationProviders(): vs.FileDecorationProvider[] {
    return [...state.decorationProviders.keys()];
  },

  /** The provider of the file system registered for the scheme, with its options; undefined when there is none. */
  fileSystemProvider(scheme: string): { provider: vs.FileSystemProvider; options: { isCaseSensitive?: boolean; isReadonly?: boolean | vs.MarkdownString } } | undefined {
    return state.fileSystemProviders.get(scheme);
  },

  /** Called after anything a screen would show has changed. */
  onDidChange(listener: () => void): Disposable {
    return state.changed.event(listener);
  },
};
