/** The command of a click that opens a file: the one of VS Code that opens a file, as a single click in the Explorer does. It takes the address of the file and the options of the editor. */
export const OPEN_FILE = { command: 'vscode.open', title: 'Open' } as const;

/** What a click on a row opens, and how: a file, in the active column, as a preview, as a single click in the Explorer does. */
export interface FileClick {
  /** The absolute path of the file. */
  file: string;
  column: 'active';
  preview: true;
}
