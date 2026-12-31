import type { GitPort, ReferenceReading } from './ports.ts';
import { compareNames } from './issue-key.ts';
import type { NoAccess } from './no-access.ts';
import { isFolderName, referenceRepos, type ReferenceFindings } from './reference-repos.ts';
import { pathFailureLine } from './output-lines.ts';
import { referenceStatus, type ReferenceReason, type ReferenceStatus } from './reference-status.ts';
import type { Row } from './row.ts';
import { unshallowAppliesToReference } from './unshallow.ts';
import { SHOW_OUTPUT, type Warning } from './warning.ts';

/** A Reference of the list and what was found out about it. */
export interface ReferenceItem {
  name: string;
  status: ReferenceStatus;
}

/** What the Reference view shows: its rows, the summary beside the name of the view (DESIGN.md C2) and the counter of the icon (C1). */
export interface ReferenceView {
  rows: Row[];
  /** Undefined for no text. */
  header: string | undefined;
  /** Undefined for no counter. */
  badge: { value: number; tooltip: string } | undefined;
  /** An error notice (C11) for each Reference that `git` could not read, in the order of the list. */
  warnings: Warning[];
}

/** A Reference that git confirmed as a clone: where it is, the branch it is on and what is wrong with it, for the file item of the status bar (DESIGN.md C8). */
export interface ReferenceClone {
  name: string;
  /** The folder of the clone, in the workspace root. */
  path: string;
  /** The branch the clone is on; undefined for no branch at all (detached HEAD). */
  branch: string | undefined;
  /** The default branch of the clone, as its reading says; undefined when the clone does not say (DESIGN.md C4, `default branch unknown`). */
  defaultBranch: string | undefined;
  /** Whether the clone is shallow, as its reading says, in alert or not. */
  shallow: boolean;
  /** The reasons it needs action, in the text of the tooltip of its row; none when it is up to date. */
  reasons: string[];
}

/** The view, and what the reading found out about the list: what the entries of the settings of the workspace follow, and the clones the status bar follows. */
export interface LoadedReferenceView extends ReferenceView {
  findings: ReferenceFindings;
  clones: ReferenceClone[];
  /** What was found out about each Reference of the list, in its order: the rows are built again from it, with no git, when the set of the Unshallow changes. */
  items: ReferenceItem[];
}

/** The theme colour of what needs action: the label and the icon of a Reference in alert. */
export const ERROR_COLOR = 'list.errorForeground';

function reasonText(reason: ReferenceReason, defaultBranch: string | undefined): string {
  switch (reason) {
    case 'notAGitRepo':
      return 'not a git repo';
    case 'defaultBranchUnknown':
      return 'default branch unknown';
    case 'onSubtaskBranch':
      return 'on a Sub-task branch';
    case 'notOnDefault':
      return `not on ${defaultBranch ?? ''}`;
    case 'localChanges':
      return 'local changes';
    case 'localCommits':
      return 'local commits';
    case 'noAccess':
      return 'no access';
  }
}

function needsAction(count: number): string {
  return count === 1 ? '1 needs action' : `${count} need action`;
}

function alertRow(name: string, status: Extract<ReferenceStatus, { kind: 'alert' }>): Row {
  const reasons = status.reasons.map((reason) => reasonText(reason, status.defaultBranch));
  return {
    id: `referenceAlert:${name}`,
    // `no access` may come after the reason the row says, and a row with it gets the button "Diagnose", which only the kind can tell.
    kind: status.reasons.includes('noAccess') ? 'referenceAlert.noAccess' : 'referenceAlert',
    label: name,
    highlights: [],
    description: reasons[0] ?? '',
    icon: 'warning',
    iconColor: ERROR_COLOR,
    labelColor: ERROR_COLOR,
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
    // Every reason, even when there is one only: the row says the first and the tooltip says them all. The error of `git`, whether of a reading that failed or of a fetch with no access, comes last.
    tooltip: (status.detail === undefined ? reasons : [...reasons, status.detail]).join('\n'),
    initialState: 'none',
    children: [],
  };
}

/**
 * The row of a Reference up to date: `referenceRepo.shallow`, with the repo of the button Unshallow, when the Unshallow applies to it, and `referenceRepo.running`, with no button, while its
 * Unshallow runs or waits in the queue, whatever the reading says (DESIGN.md C3): the row leaves `unshallowing…` only when the repo leaves the set.
 */
function repoRow(name: string, status: Extract<ReferenceStatus, { kind: 'upToDate' }>, unshallowing: boolean): Row {
  const shallow = unshallowAppliesToReference(status);
  return {
    id: `referenceRepo:${name}`,
    kind: unshallowing ? 'referenceRepo.running' : shallow ? 'referenceRepo.shallow' : 'referenceRepo',
    label: name,
    highlights: [],
    description: unshallowing ? 'unshallowing…' : status.shallow ? `${status.defaultBranch} · shallow` : status.defaultBranch,
    icon: unshallowing ? 'loading~spin' : 'lock',
    iconColor: undefined,
    labelColor: undefined,
    file: undefined,
    diff: undefined,
    copy: undefined,
    sync: undefined,
    pull: undefined,
    start: undefined,
    unshallow: !unshallowing && shallow ? name : undefined,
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

function groupRow(children: Row[]): Row {
  return {
    id: 'referenceGroup',
    kind: 'referenceGroup',
    label: 'up to date',
    highlights: [],
    description: `(${children.length})`,
    icon: 'lock',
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
    children,
  };
}

function header(upToDate: number, alerts: number): string | undefined {
  const parts = [upToDate > 0 ? `${upToDate} up to date` : undefined, alerts > 0 ? needsAction(alerts) : undefined];
  const text = parts.filter((part) => part !== undefined).join(', ');
  return text === '' ? undefined : text;
}

/**
 * The view of the Reference of the list: the ones that need action at the top, and the ones up to date in a group below. `unshallowing` is the repos whose Unshallow runs or waits,
 * by name: the row of each that is up to date says `unshallowing…`, and one in alert does not change.
 */
export function buildReferenceView(items: ReferenceItem[], warnings: Warning[] = [], unshallowing: ReadonlySet<string> = new Set()): ReferenceView {
  const byName = [...items].sort((a, b) => compareNames(a.name, b.name));
  const alerts = byName.flatMap(({ name, status }) => (status.kind === 'alert' ? [alertRow(name, status)] : []));
  const upToDate = byName.flatMap(({ name, status }) => (status.kind === 'upToDate' ? [repoRow(name, status, unshallowing.has(name))] : []));
  return {
    rows: upToDate.length > 0 ? [...alerts, groupRow(upToDate)] : alerts,
    header: header(upToDate.length, alerts.length),
    badge: alerts.length > 0 ? { value: alerts.length, tooltip: needsAction(alerts.length) } : undefined,
    warnings,
  };
}

/**
 * Reads each Reference of the list, one after the other, and builds the view. `raw` is the value of `ticketree.referenceRepos` as
 * the configuration gave it. With no workspace folder open there is nothing to read. A name that is not a folder of the workspace
 * root is not read: it is a Reference that is not a git repo, and git is not asked. `noAccess` is the repos whose last fetch failed, by name: their Reference
 * gets that as a reason. `unshallowing` is the repos whose Unshallow runs or waits, by name, as `buildReferenceView` takes them.
 */
export async function loadReferenceView(
  git: GitPort,
  workspaceRoot: string | undefined,
  raw: unknown,
  noAccess: ReadonlyMap<string, NoAccess> = new Map(),
  unshallowing: ReadonlySet<string> = new Set(),
): Promise<LoadedReferenceView> {
  const items: ReferenceItem[] = [];
  const warnings: Warning[] = [];
  const findings: ReferenceFindings = { repos: [], failed: [] };
  const clones: ReferenceClone[] = [];
  if (workspaceRoot !== undefined) {
    for (const name of referenceRepos(raw)) {
      const path = `${workspaceRoot}/${name}`;
      const reading: ReferenceReading = isFolderName(name) ? await git.readReference(path) : { kind: 'notARepo' };
      if (reading.kind === 'failed') {
        warnings.push({ text: `Could not read the Reference ${name}.`, button: SHOW_OUTPUT, outputLine: pathFailureLine(path, reading.detail) });
        findings.failed.push(name);
      } else if (reading.kind === 'repo') findings.repos.push(name);
      const status = referenceStatus(reading, noAccess.get(name));
      if (reading.kind === 'repo') {
        const reasons = status.kind === 'alert' ? status.reasons.map((reason) => reasonText(reason, status.defaultBranch)) : [];
        clones.push({ name, path, branch: reading.branch.kind === 'branch' ? reading.branch.name : undefined, defaultBranch: reading.defaultBranch, shallow: reading.shallow, reasons });
      }
      items.push({ name, status });
    }
  }
  return { ...buildReferenceView(items, warnings, unshallowing), findings, clones, items };
}
