import { beforeEach, describe, expect, it } from 'vitest';
import manifest from '../../package.json';
import { collectWorkbench, findRow, type RowSnapshot } from '../host/snapshot.ts';
import { host } from '../vscode/host.ts';
import { scenarios } from './index.ts';
import { prStatus } from './pr-status.ts';

/** The Stories view as the capture draws it. */
async function stories(): Promise<RowSnapshot[]> {
  return (await collectWorkbench(manifest)).containers[0]?.views[1]?.rows ?? [];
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

  it('shows 201 with its draft #58 and its checks failing, with no color and the button Open', async () => {
    await prStatus.setup();
    expect(shown(rowOf(await stories(), '201 web-app', 'PR #58'))).toEqual([
      'pr',
      'git-pull-request-draft',
      '',
      'PR #58',
      'draft · CI failing',
      'ACME-201: filter the invoice list',
      'ticketree.openLink',
      [['Open', 'link-external']],
    ]);
  });

  it('shows 102 open, with a worktree of web-app on a branch with no pull request, and shows it no PR, dimmed, with no tooltip, the button Create PR and no click', async () => {
    await prStatus.setup();
    expect(findRow(await stories(), '102 web-app')?.collapsible).toBe('expanded');
    expect(shown(rowOf(await stories(), '102 web-app', 'no PR'))).toEqual(['pr.none', 'git-pull-request', 'disabledForeground', 'no PR', '', '', '', [['Create PR', 'git-pull-request-create']]]);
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

  it('draws the row of #220 and the row no PR as if the mouse were over them, so that the capture shows the buttons Open and Create PR', async () => {
    await prStatus.setup();
    expect(prStatus.hover).toEqual([
      { view: 'ticketree.stories', path: rowOf(await stories(), '101 billing-api', 'PR #220')?.path },
      { view: 'ticketree.stories', path: rowOf(await stories(), '102 web-app', 'no PR')?.path },
    ]);
  });
});
