/** The command of the button `Open` of a copy and of the click on its row; it takes the row. The title is the tooltip of the button (DESIGN.md C4). */
export const OPEN_COPY = { command: 'ticketree.openCopy', title: 'Open' } as const;

/** The command of the button `Compare with Reference` of a copy of a Sub-task; it takes the row. */
export const COMPARE_COPY = { command: 'ticketree.compareCopy', title: 'Compare with Reference' } as const;

/**
 * What the row of a copy opens and compares. Facts only: the thin layer turns them into addresses and asks VS Code, with the line that `targetLine` gives.
 */
export interface CopyTarget {
  /** The absolute path of the copy of the row: what `Open` opens, and the right side of the comparison. */
  file: string;
  /** The lines the copy has, as an editor counts them; undefined when the copy could not be read. */
  lineCount: number | undefined;
  /** What the button `Compare with Reference` asks for; undefined in a row with nothing to compare with (the copy of the Reference, and a repo with no copy of the Reference). */
  compare: { reference: string; title: string } | undefined;
}

/**
 * The line a copy opens at, counted from 0 (DESIGN.md C4): the one the cursor is on, or the last of the copy when it has fewer lines, or the first when there is no
 * text editor active (`cursor` is undefined). A copy that could not be read has no line count, so the line of the cursor stands.
 */
export function targetLine(cursor: number | undefined, lineCount: number | undefined): number {
  if (cursor === undefined) return 0;
  return lineCount === undefined ? cursor : Math.min(cursor, lineCount - 1);
}

/** The title of the tab that compares the copy of a Sub-task with the Reference: the name of the file without its folders, and the short key (DESIGN.md C7). */
export function compareTitle(file: string, shortKey: string): string {
  return `${file.split('/').pop() ?? file} (REF ↔ ${shortKey})`;
}
