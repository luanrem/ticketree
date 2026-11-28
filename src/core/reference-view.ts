import type { GitPort } from './ports.ts';
import { compareNames } from './issue-key.ts';
import { referenceRepos } from './reference-repos.ts';
import { referenceStatus, type ReferenceReason, type ReferenceStatus } from './reference-status.ts';
import type { Row } from './row.ts';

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
}

const ERROR_COLOR = 'list.errorForeground';

function reasonText(reason: ReferenceReason, defaultBranch: string | undefined): string {
  switch (reason) {
    case 'notAGitRepo':
      return 'not a git repo';
    case 'onSubtaskBranch':
      return 'on a Sub-task branch';
    case 'notOnDefault':
      return `not on ${defaultBranch ?? ''}`;
  }
}

function needsAction(count: number): string {
  return count === 1 ? '1 needs action' : `${count} need action`;
}

function alertRow(name: string, status: Extract<ReferenceStatus, { kind: 'alert' }>): Row {
  const reasons = status.reasons.map((reason) => reasonText(reason, status.defaultBranch));
  return {
    id: `referenceAlert:${name}`,
    kind: 'referenceAlert',
    label: name,
    highlights: [],
    description: reasons[0] ?? '',
    icon: 'warning',
    iconColor: ERROR_COLOR,
    labelColor: ERROR_COLOR,
    // Every reason, even when there is one only: the row says the first and the tooltip says them all.
    tooltip: reasons.join('\n'),
    initialState: 'none',
    children: [],
  };
}

function repoRow(name: string, status: Extract<ReferenceStatus, { kind: 'upToDate' }>): Row {
  return {
    id: `referenceRepo:${name}`,
    kind: 'referenceRepo',
    label: name,
    highlights: [],
    description: status.shallow ? `${status.defaultBranch} · shallow` : status.defaultBranch,
    icon: 'lock',
    iconColor: undefined,
    labelColor: undefined,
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

/** The view of the Reference of the list: the ones that need action at the top, and the ones up to date in a group below. */
export function buildReferenceView(items: ReferenceItem[]): ReferenceView {
  const byName = [...items].sort((a, b) => compareNames(a.name, b.name));
  const alerts = byName.flatMap(({ name, status }) => (status.kind === 'alert' ? [alertRow(name, status)] : []));
  const upToDate = byName.flatMap(({ name, status }) => (status.kind === 'upToDate' ? [repoRow(name, status)] : []));
  return {
    rows: upToDate.length > 0 ? [...alerts, groupRow(upToDate)] : alerts,
    header: header(upToDate.length, alerts.length),
    badge: alerts.length > 0 ? { value: alerts.length, tooltip: needsAction(alerts.length) } : undefined,
  };
}

/**
 * Reads each Reference of the list, one after the other, and builds the view. `raw` is the value of `ticketree.referenceRepos` as
 * the configuration gave it. With no workspace folder open there is nothing to read.
 */
export async function loadReferenceView(git: GitPort, workspaceRoot: string | undefined, raw: unknown): Promise<ReferenceView> {
  const items: ReferenceItem[] = [];
  if (workspaceRoot !== undefined) {
    for (const name of referenceRepos(raw)) {
      items.push({ name, status: referenceStatus(await git.readReference(`${workspaceRoot}/${name}`)) });
    }
  }
  return buildReferenceView(items);
}
