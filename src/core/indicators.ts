import { conflictedFiles } from './conflicted-file.ts';
import { hooksMissing } from './hooks.ts';
import type { NoAccess } from './no-access.ts';
import type { ConflictPreview, WorktreeStatus } from './ports.ts';
import { pullApplies } from './pull.ts';

/** How much a worktree needs you, from DESIGN.md C5. Only the highest one paints the label. */
export type Severity = 'attention' | 'error';

/** What the screen shows of what `git` said about a worktree. */
export interface Indicators {
  /** The pieces of DESIGN.md C5 in their fixed order, with a space between them; empty when the worktree is level with everything. */
  description: string;
  /** Undefined for no color. */
  severity: Severity | undefined;
  /** One line for each piece, in the order of the pieces; a piece that lists files has one more line below its own for each file. */
  tooltip: string[];
}

/** The line of the tooltip of the piece `hooks missing`, under which the row says why it has no button `Install`. */
export const HOOKS_MISSING_TOOLTIP = 'Commit hooks are not installed in this worktree';

/** The id of the theme color that each severity gives the label of the row (DESIGN.md, "Do tema"). */
export const SEVERITY_COLORS: Record<Severity, string> = { attention: 'list.warningForeground', error: 'list.errorForeground' };

function plural(count: number, one: string, other: string): string {
  return count === 1 ? `1 ${one}` : `${count} ${other}`;
}

interface Piece {
  /** What the description says; undefined for a line that is only in the tooltip. */
  text?: string;
  tooltip: string;
  /** The files that the tooltip lists below its line, one for each, whole as given. */
  files?: readonly string[];
  severity?: Severity;
}

/** The highest severity of the pieces: error wins over attention. */
function highest(pieces: readonly Piece[]): Severity | undefined {
  if (pieces.some((piece) => piece.severity === 'error')) return 'error';
  return pieces.some((piece) => piece.severity === 'attention') ? 'attention' : undefined;
}

/** What the ↓ piece says in the description of a row, with the preview of a conflict when there is one: `↓5`, `↓3 · no conflicts`, `↓5 · conflict in 2 files`. */
export function behindDescription(behind: number, preview: ConflictPreview | undefined): string {
  if (preview === undefined) return `↓${behind}`;
  if (preview.kind === 'clean') return `↓${behind} · no conflicts`;
  return `↓${behind} · conflict in ${plural(preview.files.length, 'file', 'files')}`;
}

/** The ↓ piece, with the preview of a conflict when there is one: what merging the default branch would do. */
function behindPiece(behind: number, defaultBranch: string, preview: ConflictPreview | undefined): Piece {
  const behindText = `${plural(behind, 'commit', 'commits')} behind ${defaultBranch}`;
  const text = behindDescription(behind, preview);
  if (preview === undefined) return { text, tooltip: behindText, severity: 'attention' };
  if (preview.kind === 'clean') return { text, tooltip: `${behindText}, no conflicts expected`, severity: 'attention' };
  return { text, tooltip: `${behindText}, conflict in ${plural(preview.files.length, 'file', 'files')}:`, files: preview.files, severity: 'error' };
}

/** The piece of a merge stopped in the worktree: the files still in conflict, or ready to finish when none is left. */
function mergePiece(files: readonly string[]): Piece {
  if (files.length === 0) return { text: 'merging · ready to finish', tooltip: 'Update in progress: ready to finish', severity: 'attention' };
  const conflict = plural(files.length, 'file', 'files');
  return { text: `merging · conflict in ${conflict}`, tooltip: `Update in progress: ${conflict} in conflict`, files, severity: 'error' };
}

/**
 * The indicators of the worktree in the folder `worktree`, from what `git` said about it. A reading that failed shows none. `noAccess` is what the last fetch of the repo of the worktree
 * said, when it failed: it is the last piece, whatever else the worktree shows, shallow or not. `preview` is what merging the default branch would do, when it was
 * worked out: it goes into the ↓ piece, which stays the first one. During a merge, the merge is the first piece, and the ↓ with its preview, the ⇣ and the ● are left out (the line of an unknown default stays, after it): what the
 * merge brings is not the work of the branch, and what is behind is being merged.
 */
export function indicatorsOf(status: WorktreeStatus, worktree: string, noAccess?: Pick<NoAccess, 'detail'>, preview?: ConflictPreview): Indicators {
  if (status.kind === 'failed') return { description: '', severity: undefined, tooltip: [] };
  const pieces: Piece[] = [];
  const onBranch = status.branch.kind === 'branch';
  const { merging } = status;
  if (merging) pieces.push(mergePiece(conflictedFiles(status.localChanges).map(({ path }) => path)));
  // A shallow clone counts wrong without saying so, and sees one branch of the remote, so what was pushed can look as if it was not:
  // it shows only the local changes and `shallow` (docs/reference/git-commands.md).
  if (!status.shallow) {
    if (status.defaultBranch === undefined) {
      // No piece for it, and no severity: the Reference view already warns about a repo with no known default. The line stays during a merge: it speaks of the repo, and with no
      // known default the merge is not the one of the default, so it does not stand in for the ↓ line that the merge takes out.
      pieces.push({ tooltip: 'Default branch unknown: behind count unavailable' });
    } else if (status.behindDefault > 0 && !merging) {
      // What is behind the default is what a merge in progress is merging: it takes out the ↓ piece.
      pieces.push(behindPiece(status.behindDefault, status.defaultBranch, preview));
    }
    // With no branch (a detached HEAD) there is no remote branch to be behind of, and none that the remote lacks. This is also where the button Pull applies.
    if (pullApplies(status)) {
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
  if (changed > 0 && !merging) pieces.push({ text: `●${changed}`, tooltip: `${plural(changed, 'file', 'files')} with local changes` });
  if (status.shallow) pieces.push({ text: 'shallow', tooltip: 'Shallow clone: behind counts unavailable', severity: 'attention' });
  // Like no access, it is no count, so a shallow clone and a detached HEAD show it too.
  if (hooksMissing(status, worktree)) pieces.push({ text: 'hooks missing', tooltip: HOOKS_MISSING_TOOLTIP, severity: 'attention' });
  if (noAccess) pieces.push({ text: 'no access', tooltip: noAccess.detail, severity: 'error' });
  return {
    description: pieces.flatMap((piece) => (piece.text === undefined ? [] : [piece.text])).join(' '),
    severity: highest(pieces),
    tooltip: pieces.flatMap((piece) => [piece.tooltip, ...(piece.files ?? [])]),
  };
}
