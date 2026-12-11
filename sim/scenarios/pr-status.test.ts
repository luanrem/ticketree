import { beforeEach, describe, expect, it } from 'vitest';
import manifest from '../../package.json';
import { collectWorkbench, findRow, type RowSnapshot } from '../host/snapshot.ts';
import { host } from '../vscode/host.ts';
import { scenarios } from './index.ts';
import { prStatus } from './pr-status.ts';
import { openedRows } from './types.ts';

/** The Stories view as the capture draws it: with the rows the scenario opens drawn open. */
async function stories(): Promise<RowSnapshot[]> {
  const toggled = new Set(openedRows(prStatus));
  return (await collectWorkbench(manifest, { toggled })).containers[0]?.views[1]?.rows ?? [];
}

/** The row with this label among the rows of the Sub-task with this label. */
function rowOf(rows: RowSnapshot[], subtask: string, label: string): RowSnapshot | undefined {
  return findRow(findRow(rows, subtask)?.children ?? [], label);
}

/** What a row of pull request shows and does. */
function shown(row: RowSnapshot | undefined) {
  return row && [row.contextValue, row.icon, row.iconColor, row.label, row.description, row.tooltip, row.command, row.actions.map(({ title, icon }) => [title, icon])];
}

describe('the pr-status scenario', () => {
  beforeEach(() => {
    host.reset();
    host.loadConfigurationDefaults(manifest);
  });

  it('is on the list of scenarios, so that pnpm shot captures it', () => {
    expect(scenarios.map((scenario) => scenario.id)).toContain('pr-status');
  });

  it('shows 101 with its pull request #220 open and its checks passing, with the button Open', async () => {
    await prStatus.setup();
    expect(shown(rowOf(await stories(), '101 billing-api', 'PR #220'))).toEqual([
      'pr',
      'git-pull-request',
      'testing.iconPassed',
      'PR #220',
      'open · CI passing',
      'ACME-101: add late fee calculation',
      'ticketree.openLink',
      [['Open', 'link-external']],
    ]);
  });

  it('shows 201 with its draft #58 and its checks failing, with no color', async () => {
    await prStatus.setup();
    const row = rowOf(await stories(), '201 web-app', 'PR #58');
    expect([row?.contextValue, row?.icon, row?.iconColor, row?.description, row?.command]).toEqual(['pr', 'git-pull-request-draft', '', 'draft · CI failing', 'ticketree.openLink']);
  });

  it('opens 102, with a worktree of web-app on a branch with no pull request, and shows it no PR, dimmed, with no tooltip, no button and no click', async () => {
    await prStatus.setup();
    expect(findRow(await stories(), '102 web-app')?.collapsible).toBe('expanded');
    expect(shown(rowOf(await stories(), '102 web-app', 'no PR'))).toEqual(['pr.none', 'git-pull-request', 'disabledForeground', 'no PR', '', '', '', []]);
  });

  it('shows 202 with no access, in the error color, with the error of gh for shared-types in the tooltip, no button and no click', async () => {
    await prStatus.setup();
    expect(shown(rowOf(await stories(), '202 shared-types', 'PR'))).toEqual(['pr.noAccess', 'git-pull-request', 'list.errorForeground', 'PR', 'no access', 'HTTP 404: Not Found', '', []]);
  });

  it('writes the failure of gh for shared-types to the output channel, and shows no message', async () => {
    await prStatus.setup();
    expect(host.outputLines('Ticketree')).toContain('/workspace/z-tickets/ACME-200/ACME-202/shared-types: HTTP 404: Not Found');
    expect(host.messages).toEqual([]);
  });

  it('draws the row of #220 as if the mouse were over it, so that the capture shows the button Open', async () => {
    await prStatus.setup();
    expect(prStatus.hover).toEqual([{ view: 'ticketree.stories', path: rowOf(await stories(), '101 billing-api', 'PR #220')?.path }]);
  });
});
