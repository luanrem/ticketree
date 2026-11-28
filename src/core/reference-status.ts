import { hasIssueKey } from './issue-key.ts';
import type { ReferenceReading } from './ports.ts';

/** Why a Reference needs action, in the order DESIGN.md C4 lists the reasons: the first one is what the row says. */
export type ReferenceReason = 'notAGitRepo' | 'onSubtaskBranch' | 'notOnDefault';

/** A Reference is up to date, or it needs action for the reasons. A shallow clone is no reason: it only changes the description. */
export type ReferenceStatus =
  | { kind: 'upToDate'; defaultBranch: string; shallow: boolean }
  /** `defaultBranch` is undefined when there is none to tell, as for a folder that is not a clone. */
  | { kind: 'alert'; reasons: ReferenceReason[]; defaultBranch: string | undefined };

/** The status of a Reference, from what `git` said about its folder. */
export function referenceStatus(reading: ReferenceReading): ReferenceStatus {
  if (reading.kind === 'notARepo') return { kind: 'alert', reasons: ['notAGitRepo'], defaultBranch: undefined };
  const { branch, defaultBranch, shallow } = reading;
  if (branch.kind === 'branch' && branch.name === defaultBranch) return { kind: 'upToDate', defaultBranch, shallow };
  // The name of the branch is all that tells a branch of a Sub-task from any other: HEAD with no branch has no name to look in.
  const onSubtaskBranch = branch.kind === 'branch' && hasIssueKey(branch.name);
  return { kind: 'alert', reasons: [onSubtaskBranch ? 'onSubtaskBranch' : 'notOnDefault'], defaultBranch };
}
