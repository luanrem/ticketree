import type { AddExtraRepoTarget } from './add-extra-repo.ts';
import { branchPrOf, type BranchPr, type PrState } from './branch-pr.ts';
import { docLinkDescription, readDocLinks, type DocLink, type DocLinks } from './doc-links.ts';
import { conflictedFiles } from './conflicted-file.ts';
import { copyNameOf } from './copy-name.ts';
import { fileDiffOf } from './file-diff.ts';
import { firstLineOfFailure } from './first-line.ts';
import type { StoriesIdentity } from './file-identity.ts';
import { HOOKS_MISSING_TOOLTIP, indicatorsOf, SEVERITY_COLORS } from './indicators.ts';
import { commitApplies, commitUnavailableLines, type CommitTarget } from './commit.ts';
import { installOfHooks, installUnavailableLine } from './install.ts';
import { issueAddress } from './issue-link.ts';
import { compareNames } from './issue-key.ts';
import { notesOf, type Notes } from './notes.ts';
import { planProgressOf } from './plan-progress.ts';
import type { NoAccess } from './no-access.ts';
import { pathFailureLine } from './output-lines.ts';
import type { DiskPort, GitPort, PrListReading, WorktreeStatus } from './ports.ts';
import { readPrBranches } from './pr-branches.ts';
import { readPrimaryRepos } from './primary-repos.ts';
import { readTitles } from './titles.ts';
import { currentPrReading, type PrReadings } from './pr-watch.ts';
import { pullApplies } from './pull.ts';
import { pushApplies } from './push.ts';
import type { WorktreeState } from './worktree-state.ts';
import type { Row } from './row.ts';
import type { StoriesSettings } from './settings.ts';
import { keyAndTitle, readStoriesFolder, worktreesOf, type OtherFolder, type StoriesModel, type Story, type Subtask, type Worktree } from './stories.ts';
import { resolveStoryColors, storyColorId, type StoryColor } from './story-colors.ts';
import { unshallowAppliesToSubtask } from './unshallow.ts';
import type { UpdatePoints } from './update-point.ts';
import { abortUpdateApplies, finishUpdateApplies, undoUpdateApplies, updateApplies, updateUnavailableLines } from './update.ts';
import { SHOW_OUTPUT, type Warning } from './warning.ts';

export type { Warning };

/** What the Stories view shows: its rows, the text that stands in when there is no Story (DESIGN.md C10), and what went wrong. */
export interface StoriesView {
  rows: Row[];
  message: string | undefined;
  /** One for each worktree whose branch could not be told. */
  warnings: Warning[];
  /** Lines for the output channel that are not worth a notice. */
  diagnostics: string[];
  /** The whole key of each Story of the first level, in the order of the rows. The box of `Add a Story…` reads it to refuse a Story that already exists, the box of `Add existing Sub-task…` reads it to refuse a key that is a Story, and the test inside VS Code reads it too. */
  storyKeys: string[];
  /** The whole keys of the Sub-tasks of each Story of the first level, by the whole key of the Story, in the order of the rows. The box of `Add a Story…` refuses them, and the box of `Add existing Sub-task…` reads them to refuse a Sub-task that is already in a Story. */
  subtaskKeys: Map<string, string[]>;
}

function tooltipOf(key: string, title: string | undefined, issue: Story['issue']): string {
  const first = keyAndTitle(key, title);
  return issue?.status && issue.fetchedOn ? `${first}\n${issue.status}, as of ${issue.fetchedOn}` : first;
}

/** The id of the color of a Story, which its Sub-tasks with a worktree share; undefined for the default color. */
function colorIdOf(story: Story, colors: ReadonlyMap<string, StoryColor>): string | undefined {
  const color = colors.get(story.key.key);
  return color === undefined ? undefined : storyColorId(color);
}

/**
 * What the ids of the row of a worktree and of its children hold after their kind: `{Story}/{Sub-task}` for the primary worktree, and for a Sub-task with no worktree, as before
 * there were extras, so that VS Code keeps open what the user opened; `{Sub-task}:{repo}` for an extra, which no path of a changed file of the primary can give. `extra` is the
 * repo of an extra, and undefined for the primary and for a Sub-task with no worktree.
 */
function rowKeyOf(storyKey: string, key: string, extra: string | undefined): string {
  return extra === undefined ? `${storyKey}/${key}` : `${storyKey}/${key}:${extra}`;
}

/** The repo of the worktree in the id of its row: the one of an extra, and undefined for the primary and for a Sub-task with no worktree. */
function extraOf(subtask: Subtask, worktree: Worktree | undefined): string | undefined {
  return worktree === undefined || worktree === subtask.worktree ? undefined : worktree.name;
}

/** The id of the row of a worktree of a Sub-task, or of a Sub-task with no worktree, which the tree gives and the search of the row of a Sub-task finds. */
function subtaskRowId(rowKey: string): string {
  return `subtask:${rowKey}`;
}

function branchRow(rowKey: string, worktree: Worktree | undefined): Row | undefined {
  const branch = worktree?.branch;
  if (branch?.kind !== 'branch') return undefined;
  return {
    id: `branch:${rowKey}`,
    kind: 'branch',
    label: branch.name,
    highlights: [],
    description: '',
    icon: 'git-branch',
    iconColor: undefined,
    labelColor: undefined,
    file: undefined,
    diff: undefined,
    copy: undefined,
    sync: undefined,
    pull: undefined,
    start: undefined,
    unshallow: undefined,
    install: undefined,
    abortUpdate: undefined,
    finishUpdate: undefined,
    undoUpdate: undefined,
    update: undefined,
    commit: undefined,
    push: undefined,
    createPr: undefined,
    addExtraRepo: undefined,
    link: undefined,
    jira: undefined,
    docLinkStory: undefined,
    addSubtaskStory: undefined,
    updateStory: undefined,
    setTitle: undefined,
    fileClick: undefined,
    tooltip: undefined,
    initialState: 'none',
    children: [],
  };
}

/** The icon of the row of a pull request, and its color, by the state of the pull request (DESIGN.md C4). */
const PR_ICONS: Record<PrState, { icon: string; color: string | undefined }> = {
  open: { icon: 'git-pull-request', color: 'testing.iconPassed' },
  draft: { icon: 'git-pull-request-draft', color: undefined },
  merged: { icon: 'git-merge', color: 'charts.purple' },
  closed: { icon: 'git-pull-request-closed', color: 'list.errorForeground' },
};

/** `{state} · CI {result}`, or the state alone when the pull request has no checks. */
function prDescription(pr: BranchPr): string {
  return pr.checks === undefined ? pr.state : `${pr.state} · CI ${pr.checks}`;
}

/** What the row of a pull request shows of the last reading of gh: the pull request that counts, `no PR`, or `no access` with the first line of the error. */
function prLook(reading: PrListReading): Pick<Row, 'kind' | 'label' | 'description' | 'icon' | 'iconColor' | 'tooltip' | 'link'> {
  if (reading.kind === 'failed') {
    // The same first line as the line of the output channel (C11): a token in an address of the error is never shown.
    return { kind: 'pr.noAccess', label: 'PR', description: 'no access', icon: 'git-pull-request', iconColor: 'list.errorForeground', tooltip: firstLineOfFailure(reading.detail), link: undefined };
  }
  const pr = branchPrOf(reading.prs);
  if (pr === undefined) return { kind: 'pr.none', label: 'no PR', description: '', icon: 'git-pull-request', iconColor: 'disabledForeground', tooltip: undefined, link: undefined };
  const { icon, color } = PR_ICONS[pr.state];
  return { kind: 'pr', label: `PR #${pr.number}`, description: prDescription(pr), icon, iconColor: color, tooltip: pr.title, link: pr.url };
}

/**
 * The row of the pull request of the branch of a Sub-task: the one that counts (`branchPrOf`), whose address a click opens, `no PR`, or `no access` when the last question
 * failed. Undefined with no branch, and before gh answered for the branch the worktree is on now: an answer for another branch is never shown, and nothing says loading. The row `no PR` takes the
 * worktree, the repo and the short key of its Sub-task for the button `Create PR`.
 */
function prRow(rowKey: string, worktree: Worktree | undefined, prs: PrReadings | undefined, repo: string, shortKey: string): Row | undefined {
  const reading = worktree && prs && currentPrReading(prs, worktree);
  if (worktree === undefined || reading === undefined) return undefined;
  const look = prLook(reading);
  return {
    // The same id whatever the row says, so that VS Code keeps the place of the row when the pull request changes.
    id: `pr:${rowKey}`,
    kind: look.kind,
    label: look.label,
    highlights: [],
    description: look.description,
    icon: look.icon,
    iconColor: look.iconColor,
    labelColor: undefined,
    file: undefined,
    diff: undefined,
    copy: undefined,
    sync: undefined,
    pull: undefined,
    start: undefined,
    unshallow: undefined,
    install: undefined,
    abortUpdate: undefined,
    finishUpdate: undefined,
    undoUpdate: undefined,
    update: undefined,
    commit: undefined,
    push: undefined,
    createPr: look.kind === 'pr.none' ? { worktree: worktree.path, repo, shortKey } : undefined,
    addExtraRepo: undefined,
    link: look.link,
    jira: undefined,
    docLinkStory: undefined,
    addSubtaskStory: undefined,
    updateStory: undefined,
    setTitle: undefined,
    fileClick: undefined,
    tooltip: look.tooltip,
    initialState: 'none',
    children: [],
  };
}

/** The row Plan of a Sub-task: how many plan tickets are done and which is the next released, whose file a click opens. Undefined with no plan. */
function planRow(storyKey: string, subtask: Subtask): Row | undefined {
  const progress = planProgressOf(subtask.plan, subtask.blockerFiles);
  if (progress === undefined) return undefined;
  return {
    id: `plan:${storyKey}/${subtask.key.key}`,
    kind: 'plan',
    label: 'Plan',
    highlights: [],
    description: progress.description,
    icon: 'checklist',
    iconColor: undefined,
    labelColor: undefined,
    file: undefined,
    diff: undefined,
    copy: undefined,
    sync: undefined,
    pull: undefined,
    start: undefined,
    unshallow: undefined,
    install: undefined,
    abortUpdate: undefined,
    finishUpdate: undefined,
    undoUpdate: undefined,
    update: undefined,
    commit: undefined,
    push: undefined,
    createPr: undefined,
    addExtraRepo: undefined,
    link: undefined,
    jira: undefined,
    docLinkStory: undefined,
    addSubtaskStory: undefined,
    updateStory: undefined,
    setTitle: undefined,
    // The address goes in its own field, and not in `file`, which would give the row the icon of the file from the theme and its decorations.
    fileClick: { file: progress.opens.path, column: 'active', preview: true },
    tooltip: progress.tooltip,
    initialState: 'none',
    children: [],
  };
}

/** What the worktrees were last read to be, with the preview of a conflict that came with the reading, by the path of each. A worktree that is not here was not read yet. */
export type WorktreeStatuses = ReadonlyMap<string, WorktreeState>;

/**
 * One row for each file that the `●{n}` counts, in the order of the Explorer on the whole path. They come from the same reading as the `●`,
 * so a worktree with no status read, or whose reading failed, has none. During a merge in progress, only the files still in conflict have a row, which a click
 * opens in the editor: what the merge brought is not the work of the branch, and a file in conflict has no diff to open.
 */
function changedFileRows(rowKey: string, subtask: Subtask, worktree: Worktree | undefined, status: WorktreeStatus | undefined): Row[] {
  if (status?.kind !== 'read' || worktree === undefined) return [];
  const { path, name: repo } = worktree;
  const { merging } = status;
  return [...(merging ? conflictedFiles(status.localChanges) : status.localChanges)]
    .sort((a, b) => compareNames(a.path, b.path))
    .map((changed) => ({
      id: `changedFile:${rowKey}/${changed.path}`,
      kind: merging ? 'changedFile.conflicted' : 'changedFile',
      label: changed.path,
      highlights: [],
      description: '',
      icon: 'file',
      iconColor: undefined,
      labelColor: undefined,
      file: `${path}/${changed.path}`,
      diff: merging ? undefined : fileDiffOf({ worktree: path, shortKey: subtask.key.shortKey, name: copyNameOf(subtask, worktree), repo }, changed),
      copy: undefined,
      sync: undefined,
      pull: undefined,
      start: undefined,
      unshallow: undefined,
      install: undefined,
      abortUpdate: undefined,
      finishUpdate: undefined,
      undoUpdate: undefined,
      update: undefined,
      commit: undefined,
      push: undefined,
      createPr: undefined,
      addExtraRepo: undefined,
      link: undefined,
      jira: undefined,
      docLinkStory: undefined,
      addSubtaskStory: undefined,
      updateStory: undefined,
      setTitle: undefined,
      fileClick: merging ? { file: `${path}/${changed.path}`, column: 'active', preview: true } : undefined,
      tooltip: undefined,
      initialState: 'none',
      children: [],
    }));
}

/** The repos whose last fetch failed, by name: the repo of a worktree is the name of its folder. */
export type NoAccessByRepo = ReadonlyMap<string, NoAccess>;

/** An action of a button or of the menu of the row of a Sub-task, which the row shows while it runs: `commit` is the Commit, `update` is any of the Update, the Abort, the Finish and the Undo; the Add extra repo with the repo it adds. */
export type RunningAction = 'pull' | 'start' | 'install' | 'update' | 'commit' | 'push' | { add: string };

/**
 * The worktrees on which an action is running, by the path of their folder, with the action. The Start runs on the worktree it creates, by the path it will have, in the folder of
 * the Sub-task, before git has made it.
 */
export type RunningActions = ReadonlyMap<string, RunningAction>;

/**
 * The action running on the row of a worktree, or on the row of a Sub-task with no worktree, with `worktree` undefined: the Start or the Install of a worktree in the folder of the
 * Sub-task, the Start when both run. The Install is on it from the Start that goes on with the install until the reading finds the new worktree, and the Install of a worktree that
 * is gone is on it too, until the install is over. A Pull of a worktree that is gone is not on the row of the Sub-task with none.
 */
export function runningActionOf(running: RunningActions | undefined, folder: string, worktree: Worktree | undefined): RunningAction | undefined {
  if (worktree !== undefined) return running?.get(worktree.path);
  // The slash keeps `ACME-1020/web-app` out of the folder `ACME-102`.
  const inFolder = [...(running ?? [])].filter(([path]) => path.startsWith(`${folder}/`)).map(([, action]) => action);
  return inFolder.includes('start') ? 'start' : inFolder.includes('install') ? 'install' : undefined;
}

/** What the row of a Sub-task says while each action runs (DESIGN.md C3). */
const RUNNING_DESCRIPTIONS = { pull: 'pulling…', start: 'starting…', install: 'installing…', update: 'updating…', commit: 'committing…', push: 'pushing…' } as const;

function runningDescription(action: RunningAction): string {
  return typeof action === 'string' ? RUNNING_DESCRIPTIONS[action] : `adding ${action.add}…`;
}

/** Whether an Add extra repo runs on a row of the Sub-task of this folder: only one runs at a time in a Sub-task. */
export function addingIn(running: RunningActions, folder: string): boolean {
  // The slash keeps `ACME-1020/web-app` out of the folder `ACME-102`.
  return [...running].some(([path, action]) => typeof action !== 'string' && path.startsWith(`${folder}/`));
}

/** The repos whose Unshallow runs or waits in the queue, by name: the repo of a worktree is the name of its folder. */
export type UnshallowingRepos = ReadonlySet<string>;

/**
 * What is known of the worktrees, which the rows of the Sub-tasks show. A field that is not given is empty: nothing read, no repo without access, no action running, no Unshallow
 * running, no answer of gh, no install command in the settings.
 */
export interface StoriesWorktrees {
  statuses?: WorktreeStatuses;
  noAccess?: NoAccessByRepo;
  running?: RunningActions;
  unshallowing?: UnshallowingRepos;
  prs?: PrReadings;
  /** The value of the setting `ticketree.installCommands`, as it was read, whatever its type: the install command of a repo with `hooks missing` comes from it first. */
  installCommands?: unknown;
  /** The Update points the workspaceState keeps, by the path of the folder of their worktree: the Undo update of a row comes from them. */
  updatePoints?: UpdatePoints;
}

/** What the item `Add extra repo…` of the row of a worktree of the Sub-task needs. */
function addExtraRepoTarget(subtask: Subtask, worktree: Worktree): AddExtraRepoTarget {
  return {
    key: subtask.key.key,
    shortKey: subtask.key.shortKey,
    folder: subtask.folder,
    repo: worktree.name,
    title: subtask.title,
    prBranch: subtask.prBranch,
    worktree: worktree.path,
    used: worktreesOf(subtask).map(({ name }) => name),
    planRepos: subtask.plan.map(({ repo }) => repo).filter((repo) => repo !== ''),
  };
}

/** What the buttons of the Commit of the row of a worktree of the Sub-task need: the done lines are those of every plan ticket that is done, and the core chooses among them by the repo. */
function commitTargetOf(subtask: Subtask, worktree: Worktree, repo: string): CommitTarget {
  const doneLines = subtask.plan.flatMap(({ number, repo: planRepo, text }) => (text?.doneText === undefined ? [] : [{ number, repo: planRepo, text: text.doneText }]));
  return { worktree: worktree.path, repo, shortKey: subtask.key.shortKey, subtaskKey: subtask.key.key, doneLines };
}

/**
 * The row of one worktree of a Sub-task, made with that worktree: its branch, pull request, changed files, indicators, kind and buttons. `worktree` is the primary or an
 * extra, and undefined for a Sub-task with no worktree. The row Plan is only under the primary, or under the row of a Sub-task with no worktree.
 */
function subtaskRow(storyKey: string, subtask: Subtask, worktree: Worktree | undefined, storyColor: string | undefined, worktrees: StoriesWorktrees, issueUrlBase: string | undefined): Row {
  const { shortKey } = subtask.key;
  const withWorktree = worktree !== undefined;
  const rowKey = rowKeyOf(storyKey, subtask.key.key, extraOf(subtask, worktree));
  // The repo of the row is the one of its worktree, which for the primary is the repo of the Sub-task.
  const repo = worktree?.name ?? subtask.repo;
  const branch = branchRow(rowKey, worktree);
  const pr = prRow(rowKey, worktree, worktrees.prs, repo, shortKey);
  const plan = worktree === subtask.worktree ? planRow(storyKey, subtask) : undefined;
  // A worktree that was not read yet, or whose reading failed, shows no indicators: the row is as it is without them.
  const state = worktree && worktrees.statuses?.get(worktree.path);
  const status = state?.status;
  const indicators = state && worktree ? indicatorsOf(state.status, worktree.path, worktrees.noAccess?.get(worktree.name), state.preview) : undefined;
  const tooltip = tooltipOf(subtask.key.key, subtask.title, subtask.issue);
  // A row stays in `pulling…`, `installing…`, `updating…`, `committing…`, `pushing…` or `starting…` until its worktree leaves the set, whatever the reading says: the row goes back to `repo` only after the reading that the end of the action asked for.
  // Only the row of that worktree is in it: the other rows of the Sub-task keep their buttons. The Start runs on a Sub-task with none, which has one by the reading of its end, and
  // so does the install that the Start goes on with, until the reading finds the new worktree, so the row turns from `starting…` straight to `installing…`.
  // Every Sub-task with a worktree of a repo whose Unshallow runs or waits stays in `unshallowing…` the same way, until the repo leaves the set.
  const acting = runningActionOf(worktrees.running, subtask.folder, worktree);
  const unshallowing = worktree !== undefined && worktrees.unshallowing?.has(worktree.name) === true;
  const running = acting !== undefined || unshallowing;
  const pull = !running && worktree && pullApplies(status) ? { worktree: worktree.path, repo, shortKey } : undefined;
  const start = !running && !withWorktree ? { key: subtask.key.key, shortKey, folder: subtask.folder, repo: subtask.repo, title: subtask.title, prBranch: subtask.prBranch } : undefined;
  // The Pull never applies to a shallow clone, so the two never apply together.
  const unshallow = worktree && unshallowAppliesToSubtask(status, running) ? worktree.name : undefined;
  const hooks = worktree && installOfHooks(status, worktree.path, worktrees.installCommands, repo);
  const install = !running && worktree && hooks?.kind === 'command' ? { worktree: worktree.path, repo, shortKey, command: hooks.command } : undefined;
  const addExtraRepo = !running && worktree ? addExtraRepoTarget(subtask, worktree) : undefined;
  const updateTarget = !running && worktree ? { worktree: worktree.path, repo, shortKey, extra: extraOf(subtask, worktree) !== undefined } : undefined;
  const abortUpdate = abortUpdateApplies(status) ? updateTarget : undefined;
  const finishUpdate = abortUpdate !== undefined && finishUpdateApplies(status) ? abortUpdate : undefined;
  const undoUpdate = worktree && undoUpdateApplies(status, worktrees.updatePoints?.get(worktree.path)) ? updateTarget : undefined;
  const update = updateApplies(status) ? updateTarget : undefined;
  const commit = !running && worktree && commitApplies(status) ? commitTargetOf(subtask, worktree, repo) : undefined;
  const push = pushApplies(status) ? updateTarget : undefined;
  // With no install command, the line of why goes under the line of `hooks missing`, whatever else the tooltip says.
  const unavailable = hooks?.kind === 'unavailable' ? installUnavailableLine(hooks.reason, repo) : undefined;
  const indicatorLines = (indicators?.tooltip ?? []).flatMap((line) => (line === HOOKS_MISSING_TOOLTIP && unavailable !== undefined ? [line, unavailable] : [line]));
  // The lines of why the Update and the Commit do not apply come after those of the indicators, in that order, and before the line of `no access`, which stays the last, as its piece is.
  const noAccessLines = status?.kind === 'read' && worktree !== undefined && worktrees.noAccess?.has(worktree.name) === true ? 1 : 0;
  return {
    id: subtaskRowId(rowKey),
    kind: running ? 'subtask.running' : !withWorktree ? 'subtask.noWorktree' : pull ? 'subtask.behindRemote' : unshallow ? 'subtask.shallow' : 'subtask',
    label: repo === '' ? shortKey : `${shortKey} ${repo}`,
    highlights: [[0, shortKey.length]],
    description: acting ? runningDescription(acting) : unshallowing ? 'unshallowing…' : withWorktree ? (indicators?.description ?? '') : 'no worktree',
    icon: running ? 'loading~spin' : 'repo',
    iconColor: withWorktree ? storyColor : 'disabledForeground',
    labelColor: indicators?.severity && SEVERITY_COLORS[indicators.severity],
    file: undefined,
    diff: undefined,
    copy: undefined,
    sync: withWorktree ? { kind: 'subtask', subtask: subtask.key.key, repo } : undefined,
    pull,
    start,
    unshallow,
    install,
    abortUpdate,
    finishUpdate,
    undoUpdate,
    update,
    commit,
    push,
    createPr: undefined,
    addExtraRepo,
    link: undefined,
    // Opening the issue does not touch the worktree, so every kind of Sub-task has it, the one with no worktree and the one being pulled too.
    jira: issueUrlBase === undefined ? undefined : issueAddress(issueUrlBase, subtask.key.key),
    docLinkStory: undefined,
    addSubtaskStory: undefined,
    updateStory: undefined,
    setTitle: { key: subtask.key.key, shortKey },
    fileClick: undefined,
    tooltip: [tooltip, ...indicatorLines.slice(0, indicatorLines.length - noAccessLines), ...updateUnavailableLines(status), ...commitUnavailableLines(status), ...indicatorLines.slice(indicatorLines.length - noAccessLines)].join('\n'),
    // A Sub-task with a worktree opens even when its branch could not be told: it has a worktree all the same. One with no worktree only has the row Plan, closed.
    initialState: withWorktree ? 'expanded' : plan ? 'collapsed' : 'none',
    children: [...(branch ? [branch] : []), ...(pr ? [pr] : []), ...(plan ? [plan] : []), ...changedFileRows(rowKey, subtask, worktree, status)],
  };
}

/** The row Jira of a Story, whose click opens its issue in the browser. */
function issueLinkRow(story: Story, issueUrlBase: string): Row {
  const address = issueAddress(issueUrlBase, story.key.key);
  return {
    id: `issueLink:${story.key.key}`,
    kind: 'issueLink',
    label: 'Jira',
    highlights: [],
    description: story.key.key,
    icon: 'link-external',
    iconColor: undefined,
    labelColor: undefined,
    file: undefined,
    diff: undefined,
    copy: undefined,
    sync: undefined,
    pull: undefined,
    start: undefined,
    unshallow: undefined,
    install: undefined,
    abortUpdate: undefined,
    finishUpdate: undefined,
    undoUpdate: undefined,
    update: undefined,
    commit: undefined,
    push: undefined,
    createPr: undefined,
    addExtraRepo: undefined,
    link: address,
    jira: undefined,
    docLinkStory: undefined,
    addSubtaskStory: undefined,
    updateStory: undefined,
    setTitle: undefined,
    fileClick: undefined,
    tooltip: address,
    initialState: 'none',
    children: [],
  };
}

/** The row Doc of a Story: its click opens the doc link, and with no link it says `not set` and opens nothing. */
function docLinkRow(story: Story, docLinks: DocLinks): Row {
  const link = docLinks.get(story.key.key);
  return {
    id: `docLink:${story.key.key}`,
    kind: 'docLink',
    label: 'Doc',
    highlights: [],
    description: docLinkDescription(link),
    icon: 'link-external',
    iconColor: undefined,
    labelColor: undefined,
    file: undefined,
    diff: undefined,
    copy: undefined,
    sync: undefined,
    pull: undefined,
    start: undefined,
    unshallow: undefined,
    install: undefined,
    abortUpdate: undefined,
    finishUpdate: undefined,
    undoUpdate: undefined,
    update: undefined,
    commit: undefined,
    push: undefined,
    createPr: undefined,
    addExtraRepo: undefined,
    link: link?.url,
    jira: undefined,
    docLinkStory: story.key.key,
    addSubtaskStory: undefined,
    updateStory: undefined,
    setTitle: undefined,
    fileClick: undefined,
    tooltip: link?.url,
    initialState: 'none',
    children: [],
  };
}

/** A note of the Story, which a click opens as a single click in the Explorer does; the icon comes from the theme, by the file. */
function noteFileRow(story: Story, path: string): Row {
  return {
    id: `noteFile:${story.key.key}/${path}`,
    kind: 'noteFile',
    label: path,
    highlights: [],
    description: '',
    icon: 'file',
    iconColor: undefined,
    labelColor: undefined,
    file: `${story.folder}/${path}`,
    diff: undefined,
    copy: undefined,
    sync: undefined,
    pull: undefined,
    start: undefined,
    unshallow: undefined,
    install: undefined,
    abortUpdate: undefined,
    finishUpdate: undefined,
    undoUpdate: undefined,
    update: undefined,
    commit: undefined,
    push: undefined,
    createPr: undefined,
    addExtraRepo: undefined,
    link: undefined,
    jira: undefined,
    docLinkStory: undefined,
    addSubtaskStory: undefined,
    updateStory: undefined,
    setTitle: undefined,
    fileClick: { file: `${story.folder}/${path}`, column: 'active', preview: true },
    tooltip: undefined,
    initialState: 'none',
    children: [],
  };
}

/** The row Notes of a Story, closed at first: VS Code keeps it open or closed by its id after that. */
function notesRow(story: Story, notes: Notes): Row {
  return {
    id: `notes:${story.key.key}`,
    kind: 'notes',
    label: 'Notes',
    highlights: [],
    description: notes.description,
    icon: 'note',
    iconColor: undefined,
    labelColor: undefined,
    file: undefined,
    diff: undefined,
    copy: undefined,
    sync: undefined,
    pull: undefined,
    start: undefined,
    unshallow: undefined,
    install: undefined,
    abortUpdate: undefined,
    finishUpdate: undefined,
    undoUpdate: undefined,
    update: undefined,
    commit: undefined,
    push: undefined,
    createPr: undefined,
    addExtraRepo: undefined,
    link: undefined,
    jira: undefined,
    docLinkStory: undefined,
    addSubtaskStory: undefined,
    updateStory: undefined,
    setTitle: undefined,
    fileClick: undefined,
    tooltip: undefined,
    initialState: 'collapsed',
    children: notes.files.map((path) => noteFileRow(story, path)),
  };
}

function storyRow(story: Story, colors: ReadonlyMap<string, StoryColor>, worktrees: StoriesWorktrees, issueUrlBase: string | undefined, docLinks: DocLinks): Row {
  const color = colorIdOf(story, colors);
  const { shortKey } = story.key;
  const hasWorktree = story.subtasks.some((subtask) => subtask.worktree !== undefined);
  const notes = notesOf(story.notes);
  const children = [
    ...(issueUrlBase === undefined ? [] : [issueLinkRow(story, issueUrlBase)]),
    docLinkRow(story, docLinks),
    ...(notes === undefined ? [] : [notesRow(story, notes)]),
    // One row for each worktree of a Sub-task, the primary first; one row for a Sub-task with none.
    ...story.subtasks.flatMap((subtask) =>
      (subtask.worktree ? worktreesOf(subtask) : [undefined]).map((worktree) => subtaskRow(story.key.key, subtask, worktree, color, worktrees, issueUrlBase)),
    ),
  ];
  return {
    id: storyRowId(story.key.key),
    kind: 'story',
    label: story.title === undefined ? shortKey : `${shortKey} ${story.title}`,
    highlights: [[0, shortKey.length]],
    description: '',
    icon: 'circle-filled',
    iconColor: color,
    labelColor: undefined,
    file: undefined,
    diff: undefined,
    copy: undefined,
    sync: { kind: 'story', story: story.key.key },
    pull: undefined,
    start: undefined,
    unshallow: undefined,
    install: undefined,
    abortUpdate: undefined,
    finishUpdate: undefined,
    undoUpdate: undefined,
    update: undefined,
    commit: undefined,
    push: undefined,
    createPr: undefined,
    addExtraRepo: undefined,
    link: undefined,
    jira: undefined,
    docLinkStory: undefined,
    addSubtaskStory: story.key.key,
    updateStory: { story: story.key.key, shortKey },
    setTitle: { key: story.key.key, shortKey },
    fileClick: undefined,
    tooltip: tooltipOf(story.key.key, story.title, story.issue),
    initialState: children.length === 0 ? 'none' : hasWorktree ? 'expanded' : 'collapsed',
    children,
  };
}

function warningsOf(model: StoriesModel): Warning[] {
  const warnings: Warning[] = [];
  for (const story of model.stories) {
    for (const subtask of story.subtasks) {
      for (const worktree of worktreesOf(subtask)) {
        const where = `${worktree.name} (${subtask.key.shortKey})`;
        if (worktree.branch.kind === 'detachedHead') {
          warnings.push({ text: `Detached HEAD in ${where}.`, button: SHOW_OUTPUT, outputLine: `${worktree.path}: detached HEAD` });
        } else if (worktree.branch.kind === 'failed') {
          warnings.push({ text: `Reading the branch failed in ${where}.`, button: SHOW_OUTPUT, outputLine: pathFailureLine(worktree.path, worktree.branch.detail) });
        }
      }
    }
  }
  return warnings;
}

function otherFolderRow(folder: OtherFolder): Row {
  return {
    id: `otherFolder:${folder.name}`,
    kind: 'otherFolder',
    label: folder.name,
    highlights: [],
    description: '',
    icon: 'folder',
    iconColor: undefined,
    labelColor: undefined,
    file: undefined,
    diff: undefined,
    copy: undefined,
    sync: undefined,
    pull: undefined,
    start: undefined,
    unshallow: undefined,
    install: undefined,
    abortUpdate: undefined,
    finishUpdate: undefined,
    undoUpdate: undefined,
    update: undefined,
    commit: undefined,
    push: undefined,
    createPr: undefined,
    addExtraRepo: undefined,
    link: undefined,
    jira: undefined,
    docLinkStory: undefined,
    addSubtaskStory: undefined,
    updateStory: undefined,
    setTitle: undefined,
    fileClick: undefined,
    tooltip: undefined,
    initialState: 'none',
    children: [],
  };
}

function otherFoldersRow(folders: OtherFolder[]): Row {
  return {
    id: 'otherFolders',
    kind: 'otherFolders',
    label: 'Other folders',
    highlights: [],
    description: `(${folders.length})`,
    icon: 'folder',
    iconColor: undefined,
    labelColor: undefined,
    file: undefined,
    diff: undefined,
    copy: undefined,
    sync: undefined,
    pull: undefined,
    start: undefined,
    unshallow: undefined,
    install: undefined,
    abortUpdate: undefined,
    finishUpdate: undefined,
    undoUpdate: undefined,
    update: undefined,
    commit: undefined,
    push: undefined,
    createPr: undefined,
    addExtraRepo: undefined,
    link: undefined,
    jira: undefined,
    docLinkStory: undefined,
    addSubtaskStory: undefined,
    updateStory: undefined,
    setTitle: undefined,
    fileClick: undefined,
    tooltip: undefined,
    initialState: 'collapsed',
    children: folders.map(otherFolderRow),
  };
}

/**
 * The rows of the Stories view, the Stories first and Other folders last. With no status read for a worktree, its row shows no indicators. `issueUrlBase` is the issue URL base
 * when it is valid (`resolveIssueUrlBase`); without it, no Story has the row Jira and no Sub-task has `Open in Jira`. `docLinks` are the doc links read, by the whole key of the Story.
 */
export function rowsOf(
  model: StoriesModel,
  colors: ReadonlyMap<string, StoryColor>,
  worktrees: StoriesWorktrees = {},
  issueUrlBase: string | undefined = undefined,
  docLinks: DocLinks = new Map(),
): Row[] {
  const rows = model.stories.map((story) => storyRow(story, colors, worktrees, issueUrlBase, docLinks));
  if (model.otherFolders.length > 0) rows.push(otherFoldersRow(model.otherFolders));
  return rows;
}

function storyRowId(storyKey: string): string {
  return `story:${storyKey}`;
}

/** The row of the Story with this whole key at the first level of the rows; undefined when there is none. */
export function storyRowOf(rows: Row[], storyKey: string): Row | undefined {
  return rows.find((row) => row.id === storyRowId(storyKey));
}

/** The row of the primary worktree of the Sub-task with this whole key, or its only row, inside the row of the Story with this whole key; undefined when there is none. */
export function subtaskRowOf(rows: Row[], storyKey: string, key: string): Row | undefined {
  return storyRowOf(rows, storyKey)?.children.find((row) => row.id === subtaskRowId(rowKeyOf(storyKey, key, undefined)));
}

/** The rows and the message of the Stories view, from what was read in the Stories folder, and the indicators of the worktrees from what was read of each. */
export function buildStoriesView(
  model: StoriesModel,
  settings: StoriesSettings,
  colors: ReadonlyMap<string, StoryColor>,
  fileWarnings: Warning[],
  worktrees: StoriesWorktrees = {},
  issueUrlBase: string | undefined = undefined,
  docLinks: DocLinks = new Map(),
): StoriesView {
  return {
    rows: rowsOf(model, colors, worktrees, issueUrlBase, docLinks),
    message: model.stories.length === 0 ? `No Stories found in ${settings.storiesFolder}.` : undefined,
    warnings: [...warningsOf(model), ...fileWarnings],
    diagnostics: model.diagnostics,
    storyKeys: model.stories.map((story) => story.key.key),
    subtaskKeys: new Map(model.stories.map((story) => [story.key.key, story.subtasks.map((subtask) => subtask.key.key)])),
  };
}

/** The view; what the same reading says about whose a file is; the colors given so far in this window, which the next reading takes back; and the doc links read. */
export interface LoadedStoriesView {
  view: StoriesView;
  identity: StoriesIdentity;
  remembered: Map<string, StoryColor>;
  /** Empty when the file is not there or cannot be read. */
  docLinks: Map<string, DocLink>;
}

/**
 * Reads the PR branches, the primary repos, the typed titles and the Stories folder, gives the Stories their colors, reads their doc links and builds the view. With no workspace folder open it is the same as a
 * Stories folder that is not there. `remembered` is what the last reading gave back, and `worktrees` what is known of the worktrees: what was last read of each, the repos whose last fetch failed, and the Sub-tasks on which an action is running. `issueUrlBase` is the issue URL base when it is valid.
 */
export async function loadStoriesView(
  disk: DiskPort,
  git: GitPort,
  workspaceRoot: string | undefined,
  settings: StoriesSettings,
  remembered: ReadonlyMap<string, StoryColor>,
  worktrees: StoriesWorktrees = {},
  issueUrlBase: string | undefined = undefined,
): Promise<LoadedStoriesView> {
  if (workspaceRoot === undefined) {
    const identity: StoriesIdentity = { model: { stories: [], otherFolders: [], diagnostics: [] }, colors: new Map() };
    return { view: buildStoriesView(identity.model, settings, identity.colors, []), identity, remembered: new Map(remembered), docLinks: new Map() };
  }
  const storiesRoot = `${workspaceRoot}/${settings.storiesFolder}`;
  const branches = await readPrBranches(disk, storiesRoot);
  const primaries = await readPrimaryRepos(disk, storiesRoot);
  const typedTitles = await readTitles(disk, storiesRoot);
  // An unreadable file shows every Sub-task with the repo it would have with no file, and every Sub-task with two worktrees with the primary of no entry, until a reading finds it readable again.
  const model = await readStoriesFolder(
    disk,
    git,
    workspaceRoot,
    settings,
    branches.kind === 'readable' ? branches.branches : new Map(),
    primaries.kind === 'readable' ? primaries.repos : new Map(),
    // An unreadable file leaves every row with the Summary of its issue file, until a reading finds it readable again.
    typedTitles.kind === 'readable' ? typedTitles.titles : new Map(),
  );
  const resolved = await resolveStoryColors(disk, storiesRoot, model.stories.map((story) => story.key.key), remembered);
  const links = await readDocLinks(disk, storiesRoot);
  // An unreadable file shows every Story with no link, until a reading finds it readable again.
  const docLinks = links.kind === 'readable' ? links.links : new Map<string, DocLink>();
  const warnings = [...resolved.warnings, ...(links.kind === 'readable' ? [] : [links.warning]), ...(branches.kind === 'readable' ? [] : [branches.warning]), ...(primaries.kind === 'readable' ? [] : [primaries.warning]), ...(typedTitles.kind === 'readable' ? [] : [typedTitles.warning])];
  return {
    view: buildStoriesView(model, settings, resolved.colors, warnings, worktrees, issueUrlBase, docLinks),
    identity: { model, colors: resolved.colors },
    remembered: resolved.remembered,
    docLinks,
  };
}
