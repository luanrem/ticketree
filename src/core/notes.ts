import { firstLineOfFailure } from './first-line.ts';
import { compareNames, parseIssueKey } from './issue-key.ts';
import type { DiskPort } from './ports.ts';

/** The command of the click on a note: the one of VS Code that opens a file, as a single click in the Explorer does. It takes the address of the file and the options of the editor. */
export const OPEN_NOTE = { command: 'vscode.open', title: 'Open' } as const;

/** What a click on a note opens, and how: its file, in the active column, as a preview, as a single click in the Explorer does. */
export interface NoteClick {
  /** The absolute path of the note. */
  file: string;
  column: 'active';
  preview: true;
}

/** The notes of a Story as the row Notes shows them: the order of its rows and its description. */
export interface Notes {
  /** The paths relative to the folder of the Story, with `/` between the folders: the `spec.md` directly in it first, the rest in the order of the Explorer. */
  files: string[];
  /** `{first}`, and with more notes, `{first} · {n} more`. */
  description: string;
}

/** The `spec.md` directly in the folder of the Story, in any case; one in a subfolder has a `/` in its path. */
function isSpec(path: string): boolean {
  return path.toLowerCase() === 'spec.md';
}

/** The order and the description of the notes, from their paths relative to the folder of the Story; undefined with no note, so the Story has no row Notes. */
export function notesOf(paths: readonly string[]): Notes | undefined {
  const spec = paths.find(isSpec);
  const rest = paths.filter((path) => path !== spec).sort(compareNames);
  const files = spec === undefined ? rest : [spec, ...rest];
  const [first] = files;
  if (first === undefined) return undefined;
  return { files, description: files.length === 1 ? first : `${first} · ${files.length - 1} more` };
}

/** A file or folder whose name starts with a dot, such as `.DS_Store` or `.obsidian`, is hidden, and so is all inside it. */
function isHidden(name: string): boolean {
  return name.startsWith('.');
}

/**
 * The paths, relative to the folder of the Story, of every file in it and in its subfolders, less the issue file directly in it, the folders of the first level named as an
 * issue (where the Sub-tasks and their worktrees are, ADR 0001) and all that is hidden. A link to a folder is left out too, whatever it points to, with no line: it can point
 * back to the Story, or to a whole repo; a link to a file is a note, by the path of the link. A folder that cannot be listed is left out, with a line in `diagnostics`.
 */
export async function readNotes(disk: DiskPort, storyFolder: string, issueFile: string, diagnostics: string[]): Promise<string[]> {
  const notes: string[] = [];
  const walk = async (relative: string): Promise<void> => {
    const folder = relative === '' ? storyFolder : `${storyFolder}/${relative}`;
    let entries;
    try {
      entries = await disk.list(folder);
    } catch (error) {
      diagnostics.push(`${folder}: ${firstLineOfFailure(error)}`);
      return;
    }
    for (const entry of entries) {
      if (isHidden(entry.name)) continue;
      const path = relative === '' ? entry.name : `${relative}/${entry.name}`;
      if (entry.kind === 'file') {
        if (path !== issueFile) notes.push(path);
      } else if (!entry.link && (relative !== '' || parseIssueKey(entry.name) === undefined)) {
        await walk(path);
      }
    }
  };
  await walk('');
  return notes;
}
