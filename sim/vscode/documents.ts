// The text documents that are open, on the imitation of `workspace.textDocuments`: what the user does with them (open, type, save, close)
// is the host's, and the extension only sees the documents, the save event and, in `state.documentRequests`, what it asked for.

import { state } from './state.ts';
import { Uri } from './types.ts';

/** A document of a file on disk. The same object stays while the file stays open, as in VS Code, so a reader that kept it sees the changes. */
export class FakeTextDocument {
  readonly uri: Uri;
  readonly fileName: string;
  readonly isUntitled = false;
  isDirty: boolean;
  isClosed = false;

  constructor(path: string, dirty: boolean) {
    this.uri = Uri.file(path);
    this.fileName = this.uri.fsPath;
    this.isDirty = dirty;
  }

  /** Asking to save is recorded, and VS Code saves: the unsaved changes go and `onDidSaveTextDocument` fires. */
  save(): Promise<boolean> {
    state.documentRequests.push('TextDocument.save');
    saveDocument(this.fileName);
    return Promise.resolve(true);
  }
}

function openDocumentAt(path: string): FakeTextDocument {
  const document = state.documents.find((candidate) => candidate.fileName === Uri.file(path).fsPath);
  if (!document) throw new Error(`the document ${path} is not open`);
  return document;
}

/** Acts as the user opening the file in an editor. A file that is already open keeps its document, and its unsaved changes. */
export function openDocument(path: string, options: { dirty?: boolean } = {}): FakeTextDocument {
  const kept = state.documents.find((candidate) => candidate.fileName === Uri.file(path).fsPath);
  if (kept) {
    if (options.dirty) kept.isDirty = true;
    return kept;
  }
  const document = new FakeTextDocument(path, options.dirty === true);
  state.documents.push(document);
  state.changed.fire();
  return document;
}

/** Acts as the user typing in the document (`dirty` true), or undoing it back to what is on disk (`dirty` false). Nobody is told: it is not a save. */
export function setDocumentDirty(path: string, dirty: boolean): void {
  openDocumentAt(path).isDirty = dirty;
  state.changed.fire();
}

/** Acts as the user closing the document, with or without its unsaved changes lost. It is not a save. */
export function closeDocument(path: string): void {
  const document = openDocumentAt(path);
  document.isClosed = true;
  state.documents.splice(state.documents.indexOf(document), 1);
  state.changed.fire();
}

/** Acts as the save: the unsaved changes go, and `onDidSaveTextDocument` fires with the document. */
export function saveDocument(path: string): void {
  const document = openDocumentAt(path);
  document.isDirty = false;
  state.documentSaved.fire(document);
  state.changed.fire();
}

/** `workspace.save`: the request is recorded, and the document of the file, if there is one open, is saved. */
export function saveByWorkspace(uri: Uri): Promise<Uri | undefined> {
  state.documentRequests.push('workspace.save');
  if (state.documents.some((candidate) => candidate.fileName === uri.fsPath)) saveDocument(uri.fsPath);
  return Promise.resolve(uri);
}

/** `workspace.saveAll`: the request is recorded, and every document with unsaved changes is saved. */
export function saveAllByWorkspace(): Promise<boolean> {
  state.documentRequests.push('workspace.saveAll');
  for (const document of [...state.documents]) if (document.isDirty) saveDocument(document.fileName);
  return Promise.resolve(true);
}

/** The commands of VS Code itself that save or revert a document. Only recorded, as `vscode.diff` is: nothing changes. */
export function isSaveOrRevertCommand(command: string): boolean {
  return /^workbench\.action\.files\.(save|revert)/.test(command);
}
