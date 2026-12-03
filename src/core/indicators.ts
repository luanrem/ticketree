import type { NoAccess } from './no-access.ts';
import type { WorktreeStatus } from './ports.ts';

/** How much a worktree needs you, from DESIGN.md C5. Only the highest one paints the label. */
export type Severity = 'attention' | 'error';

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
export const SEVERITY_COLORS: Record<Severity, string> = { attention: 'list.warningForeground', error: 'list.errorForeground' };

function plural(count: number, one: string, other: string): string {
  return count === 1 ? `1 ${one}` : `${count} ${other}`;
}

interface Piece {
  /** What the description says; undefined for a line that is only in the tooltip. */
  text?: string;
  tooltip: string;
  severity?: Severity;
}

/** The highest severity of the pieces: error wins over attention. */
function highest(pieces: readonly Piece[]): Severity | undefined {
  if (pieces.some((piece) => piece.severity === 'error')) return 'error';
  return pieces.some((piece) => piece.severity === 'attention') ? 'attention' : undefined;
}

/**
 * The indicators of a worktree, from what `git` said about it. A reading that failed shows none. `noAccess` is what the last fetch of the repo of the worktree
 * said, when it failed: it is the last piece, whatever else the worktree shows, shallow or not.
 */
export function indicatorsOf(status: WorktreeStatus, noAccess?: Pick<NoAccess, 'detail'>): Indicators {
  if (status.kind === 'failed') return { description: '', severity: undefined, tooltip: [] };
  const pieces: Piece[] = [];
  const onBranch = status.branch.kind === 'branch';
  // A shallow clone counts wrong without saying so, and sees one branch of the remote, so what was pushed can look as if it was not:
  // it shows only the local changes and `shallow` (docs/reference/git-commands.md).
  if (!status.shallow) {
    if (status.defaultBranch === undefined) {
      // No piece for it, and no severity: the Reference view already warns about a repo with no known default. The line takes the place of the ↓ one.
      pieces.push({ tooltip: 'Default branch unknown: behind count unavailable' });
    } else if (status.behindDefault > 0) {
      pieces.push({
        text: `↓${status.behindDefault}`,
        tooltip: `${plural(status.behindDefault, 'commit', 'commits')} behind ${status.defaultBranch}`,
        severity: 'attention',
      });
    }
    // With no branch (a detached HEAD) there is no remote branch to be behind of, and none that the remote lacks.
    if (onBranch && status.behindRemote > 0) {
      pieces.push({
        text: `⇣${status.behindRemote} from remote`,
        tooltip: `${plural(status.behindRemote, 'commit', 'commits')} behind its remote branch`,
        severity: 'attention',
      });
    }
    if (onBranch && status.localOnly) pieces.push({ text: 'local only', tooltip: 'Branch not on the remote yet' });
    else if (status.unpushed > 0) pieces.push({ text: `↑${status.unpushed}`, tooltip: `${plural(status.unpushed, 'commit', 'commits')} not pushed` });
  }
  const changed = status.localChanges.length;
  if (changed > 0) pieces.push({ text: `●${changed}`, tooltip: `${plural(changed, 'file', 'files')} with local changes` });
  if (status.shallow) pieces.push({ text: 'shallow', tooltip: 'Shallow clone: behind counts unavailable', severity: 'attention' });
  if (noAccess) pieces.push({ text: 'no access', tooltip: noAccess.detail, severity: 'error' });
  return {
    description: pieces.flatMap((piece) => (piece.text === undefined ? [] : [piece.text])).join(' '),
    severity: highest(pieces),
    tooltip: pieces.map((piece) => piece.tooltip),
  };
}
