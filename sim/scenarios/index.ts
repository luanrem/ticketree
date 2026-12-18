import { addStoryNew } from './add-story-new.ts';
import { addSubtaskFromPr } from './add-subtask-from-pr.ts';
import { changedFiles } from './changed-files.ts';
import { commitConfirm } from './commit-confirm.ts';
import { conflictPreview } from './conflict-preview.ts';
import { extraRepoTree } from './extra-repo-tree.ts';
import { fileIdentity } from './file-identity.ts';
import { firstRunReferencePick } from './first-run-reference-pick.ts';
import { planProgress } from './plan-progress.ts';
import { prStatus } from './pr-status.ts';
import { pullAvailable } from './pull-available.ts';
import { pullRunning } from './pull-running.ts';
import { pushConfirm } from './push-confirm.ts';
import { referenceBasic } from './reference-basic.ts';
import { referenceShallow } from './reference-shallow.ts';
import { restrictedMode } from './restricted-mode.ts';
import { restrictedModeSync } from './restricted-mode-sync.ts';
import { startPickBranch } from './start-pick-branch.ts';
import { startPickRepo } from './start-pick-repo.ts';
import { statusBarFetched } from './status-bar-fetched.ts';
import { storiesBasic } from './stories-basic.ts';
import { storyLinks } from './story-links.ts';
import { subtaskHooksMissing } from './subtask-hooks-missing.ts';
import { subtaskInstalling } from './subtask-installing.ts';
import { syncNoAccess } from './sync-no-access.ts';
import { syncProgress } from './sync-progress.ts';
import { testCard } from './test-card.ts';
import type { Scenario } from './types.ts';
import { unshallowRunning } from './unshallow-running.ts';
import { updateConfirm } from './update-confirm.ts';
import { updateConflict } from './update-conflict.ts';
import { updatePicker } from './update-picker.ts';
import { updatePickerEmpty } from './update-picker-empty.ts';
import { whereAmI } from './where-am-i.ts';
import { worktreeStatus } from './worktree-status.ts';

// Every scenario here gets a button in the simulator and two images from `pnpm shot`.
// A feature that shows something adds its scenarios to this list, after the test card.
export const scenarios: Scenario[] = [testCard, storiesBasic, fileIdentity, referenceBasic, worktreeStatus, changedFiles, whereAmI, restrictedMode, syncProgress, syncNoAccess, statusBarFetched, conflictPreview, pullAvailable, pullRunning, storyLinks, planProgress, prStatus, referenceShallow, unshallowRunning, addStoryNew, addSubtaskFromPr, startPickRepo, startPickBranch, restrictedModeSync, subtaskHooksMissing, subtaskInstalling, extraRepoTree, firstRunReferencePick, updateConflict, updateConfirm, updatePicker, updatePickerEmpty, commitConfirm, pushConfirm];
