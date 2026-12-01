// Plain values of the vscode API: no behaviour beyond what the real classes have.

export class ThemeColor {
  readonly id: string;

  constructor(id: string) {
    this.id = id;
  }
}

export class ThemeIcon {
  static readonly File = new ThemeIcon('file');
  static readonly Folder = new ThemeIcon('folder');

  readonly id: string;
  readonly color: ThemeColor | undefined;

  constructor(id: string, color?: ThemeColor) {
    this.id = id;
    this.color = color;
  }
}

export interface UriChange {
  scheme?: string;
  authority?: string;
  path?: string;
  query?: string;
  fragment?: string;
}

export class Uri {
  static file(path: string): Uri {
    return new Uri('file', '', path, '', '');
  }

  static from(components: { scheme: string; authority?: string; path?: string; query?: string; fragment?: string }): Uri {
    return new Uri(components.scheme, components.authority ?? '', components.path ?? '', components.query ?? '', components.fragment ?? '');
  }

  static parse(value: string): Uri {
    const match = /^([a-zA-Z][\w+.-]*):(?:\/\/([^/?#]*))?([^?#]*)(?:\?([^#]*))?(?:#(.*))?$/.exec(value);
    if (!match) throw new Error(`Invalid URI: ${value}`);
    return new Uri(match[1] ?? '', match[2] ?? '', match[3] ?? '', match[4] ?? '', match[5] ?? '');
  }

  static joinPath(base: Uri, ...segments: string[]): Uri {
    const parts = [base.path, ...segments].join('/').split('/');
    const out: string[] = [];
    for (const part of parts) {
      if (part === '' || part === '.') continue;
      if (part === '..') out.pop();
      else out.push(part);
    }
    return base.with({ path: `/${out.join('/')}` });
  }

  readonly scheme: string;
  readonly authority: string;
  readonly path: string;
  readonly query: string;
  readonly fragment: string;

  private constructor(scheme: string, authority: string, path: string, query: string, fragment: string) {
    this.scheme = scheme;
    this.authority = authority;
    this.path = path;
    this.query = query;
    this.fragment = fragment;
  }

  get fsPath(): string {
    return this.path;
  }

  with(change: UriChange): Uri {
    return new Uri(
      change.scheme ?? this.scheme,
      change.authority ?? this.authority,
      change.path ?? this.path,
      change.query ?? this.query,
      change.fragment ?? this.fragment,
    );
  }

  toString(): string {
    const authority = this.authority || this.scheme === 'file' ? `//${this.authority}` : '';
    const query = this.query ? `?${this.query}` : '';
    const fragment = this.fragment ? `#${this.fragment}` : '';
    return `${this.scheme}:${authority}${this.path}${query}${fragment}`;
  }

  toJSON(): string {
    return this.toString();
  }
}

/** A place in a text: a line and a character in it, both counted from 0. */
export class Position {
  readonly line: number;
  readonly character: number;

  constructor(line: number, character: number) {
    this.line = line;
    this.character = character;
  }

  isBefore(other: Position): boolean {
    return this.line < other.line || (this.line === other.line && this.character < other.character);
  }
}

/** A stretch of a text between two positions. As in VS Code, an end before the start is put back in order. */
export class Range {
  readonly start: Position;
  readonly end: Position;

  constructor(start: Position, end: Position);
  constructor(startLine: number, startCharacter: number, endLine: number, endCharacter: number);
  constructor(first: Position | number, second: Position | number, endLine?: number, endCharacter?: number) {
    const start = first instanceof Position ? first : new Position(first, second as number);
    const end = second instanceof Position ? second : new Position(endLine as number, endCharacter as number);
    const inOrder = !end.isBefore(start);
    this.start = inOrder ? start : end;
    this.end = inOrder ? end : start;
  }

  get isEmpty(): boolean {
    return this.start.line === this.end.line && this.start.character === this.end.character;
  }
}

/** A range that remembers which end the cursor is at: the active one is where the user is, and it is the end of the range unless `isReversed`. */
export class Selection extends Range {
  readonly anchor: Position;
  readonly active: Position;

  constructor(anchor: Position, active: Position);
  constructor(anchorLine: number, anchorCharacter: number, activeLine: number, activeCharacter: number);
  constructor(first: Position | number, second: Position | number, activeLine?: number, activeCharacter?: number) {
    const anchor = first instanceof Position ? first : new Position(first, second as number);
    const active = second instanceof Position ? second : new Position(activeLine as number, activeCharacter as number);
    super(anchor, active);
    this.anchor = anchor;
    this.active = active;
  }

  get isReversed(): boolean {
    return this.active.isBefore(this.anchor);
  }
}

/** The column of the editor area. `Active` is the group the user is in. */
export const ViewColumn = { Active: -1, Beside: -2, One: 1, Two: 2, Three: 3 } as const;
export type ViewColumn = (typeof ViewColumn)[keyof typeof ViewColumn];

/** A glob pattern that is matched on the paths below a base folder. */
export class RelativePattern {
  baseUri: Uri;
  pattern: string;

  constructor(base: Uri | string | { uri: Uri }, pattern: string) {
    this.baseUri = typeof base === 'string' ? Uri.file(base) : base instanceof Uri ? base : base.uri;
    this.pattern = pattern;
  }

  get base(): string {
    return this.baseUri.fsPath;
  }
}

export const TreeItemCollapsibleState = { None: 0, Collapsed: 1, Expanded: 2 } as const;
export type TreeItemCollapsibleState = (typeof TreeItemCollapsibleState)[keyof typeof TreeItemCollapsibleState];

export const StatusBarAlignment = { Left: 1, Right: 2 } as const;
export type StatusBarAlignment = (typeof StatusBarAlignment)[keyof typeof StatusBarAlignment];

export const ConfigurationTarget = { Global: 1, Workspace: 2, WorkspaceFolder: 3 } as const;
export type ConfigurationTarget = (typeof ConfigurationTarget)[keyof typeof ConfigurationTarget];

export const ExtensionMode = { Production: 1, Development: 2, Test: 3 } as const;

export const FileType = { Unknown: 0, File: 1, Directory: 2, SymbolicLink: 64 } as const;
export type FileType = (typeof FileType)[keyof typeof FileType];

/** The error a file system provider throws, as VS Code tells them apart: by `code`, the name of the kind. */
export class FileSystemError extends Error {
  static NoPermissions(message?: string): FileSystemError {
    return new FileSystemError(message ?? '', 'NoPermissions');
  }

  static Unavailable(message?: string): FileSystemError {
    return new FileSystemError(message ?? '', 'Unavailable');
  }

  readonly code: string;

  private constructor(message: string, code: string) {
    super(message);
    this.name = 'FileSystemError';
    this.code = code;
  }
}

export interface TreeItemLabel {
  label: string;
  highlights?: [number, number][];
}

export interface Command {
  title: string;
  command: string;
  tooltip?: string;
  arguments?: unknown[];
}

export class MarkdownString {
  value: string;

  constructor(value = '') {
    this.value = value;
  }

  appendText(value: string): this {
    this.value += value;
    return this;
  }

  appendMarkdown(value: string): this {
    this.value += value;
    return this;
  }
}

export class TreeItem {
  label?: string | TreeItemLabel;
  id?: string;
  iconPath?: ThemeIcon | Uri | string;
  description?: string | boolean;
  resourceUri?: Uri;
  tooltip?: string | MarkdownString;
  command?: Command;
  collapsibleState: TreeItemCollapsibleState;
  contextValue?: string;

  constructor(labelOrUri: string | TreeItemLabel | Uri, collapsibleState: TreeItemCollapsibleState = TreeItemCollapsibleState.None) {
    if (labelOrUri instanceof Uri) this.resourceUri = labelOrUri;
    else this.label = labelOrUri;
    this.collapsibleState = collapsibleState;
  }
}

export class FileDecoration {
  badge?: string;
  tooltip?: string;
  color?: ThemeColor;
  propagate?: boolean;

  constructor(badge?: string, tooltip?: string, color?: ThemeColor) {
    if (badge !== undefined) this.badge = badge;
    if (tooltip !== undefined) this.tooltip = tooltip;
    if (color !== undefined) this.color = color;
  }
}

// The inputs of a tab: what `Tab.input` holds, one class for each kind of editor VS Code opens in a tab.

export class TabInputText {
  readonly uri: Uri;

  constructor(uri: Uri) {
    this.uri = uri;
  }
}

export class TabInputTextDiff {
  readonly original: Uri;
  readonly modified: Uri;

  constructor(original: Uri, modified: Uri) {
    this.original = original;
    this.modified = modified;
  }
}

export class TabInputCustom {
  readonly uri: Uri;
  readonly viewType: string;

  constructor(uri: Uri, viewType: string) {
    this.uri = uri;
    this.viewType = viewType;
  }
}

export class TabInputWebview {
  readonly viewType: string;

  constructor(viewType: string) {
    this.viewType = viewType;
  }
}

export class TabInputNotebook {
  readonly uri: Uri;
  readonly notebookType: string;

  constructor(uri: Uri, notebookType: string) {
    this.uri = uri;
    this.notebookType = notebookType;
  }
}

export class TabInputNotebookDiff {
  readonly original: Uri;
  readonly modified: Uri;
  readonly notebookType: string;

  constructor(original: Uri, modified: Uri, notebookType: string) {
    this.original = original;
    this.modified = modified;
    this.notebookType = notebookType;
  }
}

export class TabInputTerminal {}
