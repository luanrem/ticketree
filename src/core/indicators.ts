import type { WorktreeStatus } from './ports.ts';

/** How much a worktree needs you, from DESIGN.md C5. Only the highest one paints the label. */
export type Severity = 'attention';

/** What the screen shows of what `git` said about a worktree. */
export interface Indicators {
  /** The pieces of DESIGN.md C5 in their fixed order, with a space between them; empty when the worktree is level with everything. */
  description: string;
  /** Undefined for no color. */
  severity: Severity | undefined;
  /** One line for each piece, in the order of the pieces. */
  tooltip: string[];
}

/** The id of the theme color that each severity gives the label of the row (DESIGN.md, "Do tema"). */
export const SEVERITY_COLORS: Record<Severity, string> = { attention: 'list.warningForeground' };

function plural(count: number, one: string, other: string): string {
  return count === 1 ? `1 ${one}` : `${count} ${other}`;
}

interface Piece {
  text: string;
  tooltip: string;
  severity?: Severity;
}

/** The indicators of a worktree, from what `git` said about it. A reading that failed shows none. */
export function indicatorsOf(status: WorktreeStatus): Indicators {
  if (status.kind === 'failed') return { description: '', severity: undefined, tooltip: [] };
  const pieces: Piece[] = [];
  // A shallow clone counts wrong without saying so, so it shows no behind count at all (docs/reference/git-commands.md).
  if (status.behindDefault > 0 && status.defaultBranch !== undefined && !status.shallow) {
    pieces.push({
      text: `↓${status.behindDefault}`,
      tooltip: `${plural(status.behindDefault, 'commit', 'commits')} behind ${status.defaultBranch}`,
      severity: 'attention',
    });
  }
  if (status.behindRemote > 0 && !status.shallow) {
    pieces.push({
      text: `⇣${status.behindRemote} from remote`,
      tooltip: `${plural(status.behindRemote, 'commit', 'commits')} behind its remote branch`,
      severity: 'attention',
    });
  }
  if (status.localOnly) pieces.push({ text: 'local only', tooltip: 'Branch not on the remote yet' });
  else if (status.unpushed > 0) pieces.push({ text: `↑${status.unpushed}`, tooltip: `${plural(status.unpushed, 'commit', 'commits')} not pushed` });
  if (status.localChanges > 0) pieces.push({ text: `●${status.localChanges}`, tooltip: `${plural(status.localChanges, 'file', 'files')} with local changes` });
  if (status.shallow) pieces.push({ text: 'shallow', tooltip: 'Shallow clone: behind counts unavailable', severity: 'attention' });
  return {
    description: pieces.map((piece) => piece.text).join(' '),
    severity: pieces.some((piece) => piece.severity === 'attention') ? 'attention' : undefined,
    tooltip: pieces.map((piece) => piece.tooltip),
  };
}
