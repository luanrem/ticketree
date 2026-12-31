import { describe, expect, it } from 'vitest';
import type { ReferenceItem } from './reference-view.ts';
import { buildReferenceView } from './reference-view.ts';
import { changedLabelColors, contextValueOf, labelColorAt, parentRow, rowAddress, type Row } from './row.ts';

const items: ReferenceItem[] = [
  { name: 'admin-tools', status: { kind: 'alert', reasons: ['onSubtaskBranch'], defaultBranch: 'master' } },
  { name: 'billing-api', status: { kind: 'upToDate', defaultBranch: 'main', shallow: false } },
];

describe('the address of a row', () => {
  const { rows } = buildReferenceView(items);
  const [alert, group] = rows;
  const inGroup = group?.children[0];

  it('has the scheme ticketree, and the address of a row differs from that of every other row', () => {
    const addresses = [alert, group, inGroup].map((row) => (row ? rowAddress(row) : undefined));
    expect(addresses.map((address) => address?.scheme)).toEqual(['ticketree', 'ticketree', 'ticketree']);
    expect(new Set(addresses.map((address) => address?.path)).size).toBe(3);
  });

  it('gives the color of the label of the row that has the address', () => {
    expect(labelColorAt(rows, alert ? rowAddress(alert) : { scheme: '', path: '' })).toBe('list.errorForeground');
  });

  it('gives no color for a row whose label has none, at any depth', () => {
    expect(labelColorAt(rows, group ? rowAddress(group) : { scheme: '', path: '' })).toBeUndefined();
    expect(labelColorAt(rows, inGroup ? rowAddress(inGroup) : { scheme: '', path: '' })).toBeUndefined();
  });

  it('gives no color for an address of no row, or of another scheme', () => {
    expect(labelColorAt(rows, { scheme: 'ticketree', path: '/referenceAlert:missing' })).toBeUndefined();
    expect(labelColorAt(rows, { scheme: 'file', path: alert ? rowAddress(alert).path : '' })).toBeUndefined();
  });
});

describe('the addresses whose label color changed between two readings', () => {
  const alert = (name: string): ReferenceItem => ({ name, status: { kind: 'alert', reasons: ['onSubtaskBranch'], defaultBranch: 'main' } });
  const upToDate = (name: string): ReferenceItem => ({ name, status: { kind: 'upToDate', defaultBranch: 'main', shallow: false } });
  const paths = (before: ReferenceItem[], after: ReferenceItem[]): string[] =>
    changedLabelColors(buildReferenceView(before).rows, buildReferenceView(after).rows).map((address) => address.path);

  it('names the row that went into alert', () => {
    expect(paths([upToDate('billing-api')], [alert('billing-api')])).toEqual(['/referenceAlert:billing-api']);
  });

  it('names the row that left the alert', () => {
    expect(paths([alert('billing-api')], [upToDate('billing-api')])).toEqual(['/referenceAlert:billing-api']);
  });

  it('names the row of a Reference that left the list while in alert, and the one that came to it in alert', () => {
    expect(paths([alert('billing-api')], [alert('web-app')])).toEqual(['/referenceAlert:billing-api', '/referenceAlert:web-app']);
  });

  it('names nothing when the same rows are in alert', () => {
    expect(paths([alert('billing-api'), upToDate('web-app')], [alert('billing-api'), upToDate('web-app')])).toEqual([]);
  });

  describe('with rows whose label has one of two colors', () => {
    type Colors = [id: string, labelColor: string | undefined][];
    const [model] = buildReferenceView([alert('billing-api')]).rows;
    const rowsOf = (colors: Colors): Row[] => (model ? colors.map(([id, labelColor]) => ({ ...model, id, labelColor })) : []);
    const between = (before: Colors, after: Colors): string[] => changedLabelColors(rowsOf(before), rowsOf(after)).map((address) => address.path);

    it('names the row whose label went from the attention color to the error color, and the one that went from the error color to the attention color', () => {
      expect(between([['a', 'list.warningForeground'], ['b', 'list.errorForeground']], [['a', 'list.errorForeground'], ['b', 'list.warningForeground']])).toEqual(['/a', '/b']);
    });

    it('names the rows that got a color or lost it, and nothing for a row that kept its color', () => {
      expect(between([['a', undefined], ['b', 'list.errorForeground'], ['c', 'list.warningForeground']], [['a', 'list.warningForeground'], ['b', undefined], ['c', 'list.warningForeground']])).toEqual(['/b', '/a']);
    });
  });
});

describe('the contextValue of a row', () => {
  const row = (kind: Row['kind'], compare: { reference: string; title: string } | undefined): Row => ({
    id: kind,
    kind,
    label: '',
    highlights: [],
    description: '',
    icon: 'file',
    iconColor: undefined,
    labelColor: undefined,
    file: undefined,
    diff: undefined,
    copy: { file: '/ws/a.ts', lineCount: 1, compare },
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
  });

  it('is the kind of the row', () => {
    expect(contextValueOf(row('copyReference', undefined))).toBe('copyReference');
    expect(contextValueOf(row('changedFile', undefined))).toBe('changedFile');
  });

  it('tells the four kinds of Sub-task apart, so that the menus can put the button Pull only on the one that is behind its remote branch, and no button on the one with an action running', () => {
    expect(['subtask', 'subtask.behindRemote', 'subtask.running', 'subtask.noWorktree'].map((kind) => contextValueOf(row(kind as Row['kind'], undefined)))).toEqual(['subtask', 'subtask.behindRemote', 'subtask.running', 'subtask.noWorktree']);
  });

  it('adds the mark .install to the kind of a Sub-task whose button Install applies, so that the menus can put the button on it whatever else the row has', () => {
    const install = { worktree: '/ws/z-tickets/ACME-100/ACME-101/billing-api', repo: 'billing-api', shortKey: '101', command: 'yarn install --frozen-lockfile' };
    expect((['subtask', 'subtask.behindRemote', 'subtask.shallow'] as const).map((kind) => contextValueOf({ ...row(kind, undefined), install }))).toEqual(['subtask.install', 'subtask.behindRemote.install', 'subtask.shallow.install']);
  });

  it('adds the mark .merging to the kind of a Sub-task whose button Abort update applies, before the mark .install, so that the menus can put the button on it whatever else the row has', () => {
    const abortUpdate = { worktree: '/ws/z-tickets/ACME-200/ACME-201/web-app', repo: 'web-app', shortKey: '201', extra: false };
    const install = { worktree: abortUpdate.worktree, repo: 'web-app', shortKey: '201', command: 'npm ci' };
    expect((['subtask', 'subtask.shallow'] as const).map((kind) => contextValueOf({ ...row(kind, undefined), abortUpdate }))).toEqual(['subtask.merging', 'subtask.shallow.merging']);
    expect(contextValueOf({ ...row('subtask', undefined), abortUpdate, install })).toBe('subtask.merging.install');
  });

  it('adds the mark .finish to the kind of a Sub-task whose button Finish update applies, after .merging and before .install', () => {
    const abortUpdate = { worktree: '/ws/z-tickets/ACME-200/ACME-201/web-app', repo: 'web-app', shortKey: '201', extra: false };
    const install = { worktree: abortUpdate.worktree, repo: 'web-app', shortKey: '201', command: 'npm ci' };
    expect((['subtask', 'subtask.shallow'] as const).map((kind) => contextValueOf({ ...row(kind, undefined), abortUpdate, finishUpdate: abortUpdate }))).toEqual(['subtask.merging.finish', 'subtask.shallow.merging.finish']);
    expect(contextValueOf({ ...row('subtask', undefined), abortUpdate, finishUpdate: abortUpdate, install })).toBe('subtask.merging.finish.install');
  });

  it('adds the mark .update to the kind of a Sub-task whose button Update applies, after .finish and before .install', () => {
    const update = { worktree: '/ws/z-tickets/ACME-200/ACME-201/web-app', repo: 'web-app', shortKey: '201', extra: false };
    const install = { worktree: update.worktree, repo: 'web-app', shortKey: '201', command: 'npm ci' };
    expect((['subtask', 'subtask.behindRemote'] as const).map((kind) => contextValueOf({ ...row(kind, undefined), update }))).toEqual(['subtask.update', 'subtask.behindRemote.update']);
    expect(contextValueOf({ ...row('subtask.behindRemote', undefined), update, install })).toBe('subtask.behindRemote.update.install');
  });

  it('adds the mark .commit to the kind of a Sub-task whose buttons of the Commit apply, after .update and before .install', () => {
    const update = { worktree: '/ws/z-tickets/ACME-100/ACME-101/billing-api', repo: 'billing-api', shortKey: '101', extra: false };
    const commit = { worktree: update.worktree, repo: 'billing-api', shortKey: '101', subtaskKey: 'ACME-101', doneLines: [] };
    const install = { worktree: update.worktree, repo: 'billing-api', shortKey: '101', command: 'yarn install --frozen-lockfile' };
    expect((['subtask', 'subtask.behindRemote', 'subtask.shallow'] as const).map((kind) => contextValueOf({ ...row(kind, undefined), commit }))).toEqual(['subtask.commit', 'subtask.behindRemote.commit', 'subtask.shallow.commit']);
    expect(contextValueOf({ ...row('subtask', undefined), update, commit })).toBe('subtask.update.commit');
    expect(contextValueOf({ ...row('subtask.behindRemote', undefined), update, commit, install })).toBe('subtask.behindRemote.update.commit.install');
    expect(contextValueOf({ ...row('subtask', undefined), commit, install })).toBe('subtask.commit.install');
  });

  it('adds the mark .push to the kind of a Sub-task whose button Push applies, after .install, the last of the marks', () => {
    const push = { worktree: '/ws/z-tickets/ACME-200/ACME-201/web-app', repo: 'web-app', shortKey: '201', extra: false };
    const update = push;
    const commit = { worktree: push.worktree, repo: 'web-app', shortKey: '201', subtaskKey: 'ACME-201', doneLines: [] };
    const install = { worktree: push.worktree, repo: 'web-app', shortKey: '201', command: 'npm ci' };
    expect((['subtask', 'subtask.behindRemote', 'subtask.shallow'] as const).map((kind) => contextValueOf({ ...row(kind, undefined), push }))).toEqual(['subtask.push', 'subtask.behindRemote.push', 'subtask.shallow.push']);
    expect(contextValueOf({ ...row('subtask', undefined), install, push })).toBe('subtask.install.push');
    expect(contextValueOf({ ...row('subtask.behindRemote', undefined), update, commit, install, push })).toBe('subtask.behindRemote.update.commit.install.push');
  });

  it('adds the mark .undo to the kind of a Sub-task whose button Undo update applies, after .finish and before .update and .install', () => {
    const undoUpdate = { worktree: '/ws/z-tickets/ACME-100/ACME-101/billing-api', repo: 'billing-api', shortKey: '101', extra: false };
    const install = { worktree: undoUpdate.worktree, repo: 'billing-api', shortKey: '101', command: 'yarn install --frozen-lockfile' };
    expect((['subtask', 'subtask.behindRemote'] as const).map((kind) => contextValueOf({ ...row(kind, undefined), undoUpdate }))).toEqual(['subtask.undo', 'subtask.behindRemote.undo']);
    expect(contextValueOf({ ...row('subtask', undefined), undoUpdate, update: undoUpdate, install })).toBe('subtask.undo.update.install');
  });

  it('is the kind of a copy of a Sub-task that has the copy of the Reference to compare with', () => {
    expect(contextValueOf(row('copySubtask', { reference: '/ref/a.ts', title: 'a.ts (REF ↔ 101)' }))).toBe('copySubtask');
  });

  it('says there is no Reference in a copy of a Sub-task that has none, so that the button that compares can be left out', () => {
    expect(contextValueOf(row('copySubtask', undefined))).toBe('copySubtask.noReference');
  });
});


describe('the parent of a row', () => {
  const { rows } = buildReferenceView(items);
  const [alert, group] = rows;
  const inGroup = group?.children[0];

  it('gives no parent to a row of the first level', () => {
    expect(alert && parentRow(rows, alert)).toBeUndefined();
    expect(group && parentRow(rows, group)).toBeUndefined();
  });

  it('gives a row inside another the row it is in, found by its id in the rows given', () => {
    expect(inGroup && parentRow(rows, { ...inGroup })).toBe(group);
  });
});
