import { hasIssueKey } from './issue-key.ts';
import type { NoAccess } from './no-access.ts';
import type { ReferenceReading } from './ports.ts';

/** Why a Reference needs action, in the order DESIGN.md C4 lists the reasons: the first one is what the row says. */
export type ReferenceReason = 'notAGitRepo' | 'defaultBranchUnknown' | 'onSubtaskBranch' | 'notOnDefault' | 'localChanges' | 'localCommits' | 'noAccess';

/** A Reference is up to date, or it needs action for the reasons. A shallow clone is no reason: it only changes the description. */
export type ReferenceStatus =
  | { kind: 'upToDate'; defaultBranch: string; shallow: boolean }
  | {
      kind: 'alert';
      reasons: ReferenceReason[];
      /** Undefined when there is none to tell, as for a folder that is not a clone. */
      defaultBranch: string | undefined;
      /** The first line of the error of `git`: of the reading of a Reference that could not be read, or of the fetch of one with no access. */
      detail?: string;
    };

/**
 * The status of a Reference, from what `git` said about its folder. `noAccess` is what the last fetch of the repo said, when it failed: a clone adds it as the
 * last reason. A folder that is no clone, or that git could not read, is not a clone to have no access to.
 */
export function referenceStatus(reading: ReferenceReading, noAccess?: Pick<NoAccess, 'detail'>): ReferenceStatus {
  if (reading.kind === 'notARepo') return { kind: 'alert', reasons: ['notAGitRepo'], defaultBranch: undefined };
  if (reading.kind === 'failed') return { kind: 'alert', reasons: ['notAGitRepo'], defaultBranch: undefined, detail: reading.detail };
  const { branch, defaultBranch, localChanges, localCommits, shallow } = reading;
  const reasons: ReferenceReason[] = [];
  if (defaultBranch === undefined) reasons.push('defaultBranchUnknown');
  if (!(branch.kind === 'branch' && branch.name === defaultBranch)) {
    // The name of the branch is all that tells a branch of a Sub-task from any other: HEAD with no branch has no name to look in.
    // Without a default there is no "not on {default}" to say: the Reference is already in alert for not knowing it.
    if (branch.kind === 'branch' && hasIssueKey(branch.name)) reasons.push('onSubtaskBranch');
    else if (defaultBranch !== undefined) reasons.push('notOnDefault');
  }
  if (localChanges) reasons.push('localChanges');
  // The reading counts them on the default only; a clone anywhere else is already in alert, and the commits there are nobody's to count.
  if (localCommits > 0 && branch.kind === 'branch' && branch.name === defaultBranch) reasons.push('localCommits');
  if (noAccess) reasons.push('noAccess');
  if (reasons.length === 0 && defaultBranch !== undefined) return { kind: 'upToDate', defaultBranch, shallow };
  return noAccess ? { kind: 'alert', reasons, defaultBranch, detail: noAccess.detail } : { kind: 'alert', reasons, defaultBranch };
}
