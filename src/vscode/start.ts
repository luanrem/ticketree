import * as vscode from 'vscode';
import type { Clock } from '../core/clock.ts';
import type { ClaudeCliPort, DiskPort, GhPort, GitPort, InstallPort } from '../core/ports.ts';
import { createInstallQueue } from '../core/install-queue.ts';
import { createUpdateQueue } from '../core/update-queue.ts';
import { createWork } from '../core/work.ts';
import { registerAddStory } from './add-story.ts';
import { registerAddSubtask } from './add-subtask.ts';
import { registerDocLink } from './doc-link.ts';
import { registerFileDecorations } from './file-decorations.ts';
import { registerFileStatusBar } from './file-status-bar.ts';
import { registerFirstRun } from './first-run.ts';
import { createGitOpenRequests } from './git-open-requests.ts';
import { createIdentityReader } from './identity.ts';
import { registerCommit } from './commit.ts';
import { registerCreatePr } from './create-pr.ts';
import { registerPush } from './push.ts';
import { registerCopyCommitCommand } from './copy-commit-command.ts';
import { registerInstall } from './install.ts';
import { registerIssueLink } from './issue-link.ts';
import { createNoAccessStates, registerDiagnose } from './no-access.ts';
import { registerOpenCopy } from './open-copy.ts';
import { registerOpenDiff } from './open-diff.ts';
import { registerPull } from './pull.ts';
import { createUpdatePointStore } from './update-points.ts';
import { registerUpdate } from './update.ts';
import { registerSetTitle } from './set-title.ts';
import { registerStoryMore } from './story-more.ts';
import { registerUpdatePicker } from './update-picker.ts';
import { registerReferenceView } from './reference-view.ts';
import { registerRestrictedModeNotices } from './restricted-mode.ts';
import { createRunningStates } from './running.ts';
import { registerStartSubtask } from './start-subtask.ts';
import { registerAddExtraRepo } from './add-extra-repo.ts';
import { registerStoriesView, type StoriesTestApi } from './stories-view.ts';
import { registerSync } from './sync.ts';
import { registerUnshallow } from './unshallow.ts';
import { createUnshallowingStates } from './unshallowing.ts';
import { registerWhereAmIView } from './where-am-i-view.ts';
import { createWorkspaceSettings } from './workspace-settings.ts';

/** What `activate` hands back, only for the test inside VS Code. It is not a command and not a screen. */
export interface TestApi extends StoriesTestApi {
  /** Resolves when the newest reading of the Reference has its lock and tab label entries written to the workspace. */
  referencesWritten(): Promise<void>;
  /** Resolves when every request to the VS Code Git, to open the repository of a worktree, made until now has its answer, granted or failed. */
  gitRequestsAnswered(): Promise<void>;
  /** The names of the repos with no access now: what the Stories, the Reference and the status bar say. */
  noAccessRepos(): Promise<string[]>;
  /** Resolves when every read and write of the disk, every `git` and every `gh` the extension started has ended. Once it is off, it starts no more. */
  workFinished(): Promise<void>;
}

/** What the thin layer asks the outside world for. `src/extension.ts` builds the real ones, the simulator builds examples. */
export interface Ports {
  disk: DiskPort;
  git: GitPort;
  gh: GhPort;
  install: InstallPort;
  claudeCli: ClaudeCliPort;
  clock: Clock;
}

/**
 * Turns the extension on. In Restricted Mode it does nothing but wait for the trust: no view gets a provider, so VS Code shows the
 * welcome content of the manifest, and nothing reads, runs or writes until `workspace.onDidGrantWorkspaceTrust` fires. The only thing
 * registered meanwhile is the list of commands of the core that VS Code still shows, and only to show the notice of Restricted Mode.
 * Then it takes them away and wires everything, once, in the same window. It is a gate and not a rule: it decides nothing but waiting.
 *
 * It takes everything it needs as arguments, so the simulator can call it with example data
 * and the imitation of vscode. It returns what only the test inside VS Code uses, at once, even when it has to wait for the trust.
 */
export function start(context: vscode.ExtensionContext, given: Ports): TestApi {
  // Turning the extension off stops what it would still ask of the disk, of `git`, of `gh` and of the install, so that nothing writes in the workspace after.
  const work = createWork();
  context.subscriptions.push({ dispose: () => work.stop() });
  const ports: Ports = { disk: work.track(given.disk), git: work.track(given.git), gh: work.track(given.gh), install: work.track(given.install), claudeCli: work.track(given.claudeCli), clock: given.clock };
  if (vscode.workspace.isTrusted) return { ...wire(context, ports), workFinished: () => work.finished() };
  const notices = registerRestrictedModeNotices();
  context.subscriptions.push(notices);
  const wired = new Promise<Omit<TestApi, 'workFinished'>>((resolve) => {
    const waiting = vscode.workspace.onDidGrantWorkspaceTrust(() => {
      // The event can only fire once for a workspace; dropping the listener makes sure the wiring happens once.
      waiting.dispose();
      // Before the wiring, so that the features register the real commands with the same ids.
      notices.dispose();
      resolve(wire(context, ports));
    });
    context.subscriptions.push(waiting);
  });
  return {
    storyKeys: async () => (await wired).storyKeys(),
    statusesRead: async () => (await wired).statusesRead(),
    referencesWritten: async () => (await wired).referencesWritten(),
    gitRequestsAnswered: async () => (await wired).gitRequestsAnswered(),
    noAccessRepos: async () => (await wired).noAccessRepos(),
    workFinished: () => work.finished(),
  };
}

/** Wires the extension to VS Code. Features register their views, commands and items here. */
function wire(context: vscode.ExtensionContext, ports: Ports): Omit<TestApi, 'workFinished'> {
  // The detail of what fails goes here; the screen only gets a sentence (DESIGN.md C11).
  const output = vscode.window.createOutputChannel('Ticketree');
  context.subscriptions.push(output);
  // The readings of the Stories folder and of the Reference both feed the entries of the two settings of the workspace.
  const workspaceSettings = createWorkspaceSettings(context, ports, output);
  // One reading of the Stories folder feeds the tree and the decorations of the files, and the worktrees it lists are asked of the VS Code Git.
  const gitOpenRequests = createGitOpenRequests(context, output);
  // The repos whose last fetch failed: the Stories, the Reference and the status bar all say it, so they share it.
  const noAccess = createNoAccessStates(context);
  // The Sub-tasks on which an action of their row is running: the rows of the Stories say `pulling…`, `starting…`, `installing…`, `updating…` or `adding {repo}…` for them.
  const running = createRunningStates(context);
  // The repos whose Unshallow runs or waits: the rows of the Reference and of their Sub-tasks say `unshallowing…` for them.
  const unshallowing = createUnshallowingStates(context);
  // The Update points of the worktrees, kept in the workspaceState: the rows of the Stories get the Undo update from them.
  const updatePoints = createUpdatePointStore(context, output);
  const reader = createIdentityReader(context, ports, output, workspaceSettings, gitOpenRequests, noAccess, running, unshallowing, updatePoints);
  registerFileDecorations(context, ports, output, reader);
  const stories = registerStoriesView(context, reader);
  const references = registerReferenceView(context, ports, output, workspaceSettings, noAccess, unshallowing);
  registerFileStatusBar(context, output, reader, references.reader, noAccess, running);
  const queue = registerSync(context, ports, output, reader, references, noAccess);
  registerUnshallow(context, output, reader, references, queue, unshallowing, noAccess);
  registerPull(context, ports, output, reader, running, noAccess, unshallowing);
  // The Updates of the window, one merge at a time, whether the button of a row asked for them or a list of worktrees.
  const updates = createUpdateQueue(ports.git);
  registerUpdate(context, ports, output, reader, running, noAccess, unshallowing, updatePoints, updates);
  registerUpdatePicker(context, output, reader, running, noAccess, unshallowing, updatePoints, updates);
  registerStoryMore(context);
  // The installs of the window, one at a time, whether a click on Install or the end of a Start asked for them.
  const installs = createInstallQueue(ports.install);
  const installClick = registerInstall(context, ports, output, reader, running, installs, unshallowing);
  registerCommit(context, ports, output, reader, running, noAccess, unshallowing, installClick);
  registerPush(context, ports, output, reader, running, noAccess, unshallowing);
  registerCopyCommitCommand(context, ports, output, reader, installClick);
  registerStartSubtask(context, ports, output, reader, references.reader, running, installs);
  registerAddExtraRepo(context, ports, output, reader, references.reader, running);
  registerDiagnose(context, output, noAccess);
  const whereAmI = registerWhereAmIView(context, ports, output, reader, references.reader);
  registerOpenDiff(context, ports.git, output);
  registerOpenCopy(context, whereAmI.editorCopies);
  registerIssueLink(context);
  registerCreatePr(context, ports, output, reader);
  registerDocLink(context, ports.disk, output, reader);
  registerSetTitle(context, ports.disk, output, reader);
  registerAddStory(context, ports.disk, output, reader, stories.treeView);
  registerAddSubtask(context, ports.disk, ports.gh, output, reader, stories.treeView);
  // After the views: it starts when the first of them becomes visible.
  registerFirstRun(context, ports, output, reader, [whereAmI.treeView, stories.treeView, references.treeView]);
  return {
    ...stories.api,
    referencesWritten: references.written,
    gitRequestsAnswered: () => gitOpenRequests.answered(),
    noAccessRepos: () => Promise.resolve([...noAccess.all().keys()]),
  };
}
