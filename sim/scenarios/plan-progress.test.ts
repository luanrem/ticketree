import { beforeEach, describe, expect, it } from 'vitest';
import manifest from '../../package.json';
import { collectWorkbench, findRow, type RowSnapshot } from '../host/snapshot.ts';
import { host } from '../vscode/host.ts';
import { scenarios } from './index.ts';
import { planProgress } from './plan-progress.ts';
import { openedRows } from './types.ts';

/** The Stories view as the capture draws it: with the rows the scenario opens drawn open. */
async function stories(): Promise<RowSnapshot[]> {
  const toggled = new Set(openedRows(planProgress));
  return (await collectWorkbench(manifest, { toggled })).containers[0]?.views[1]?.rows ?? [];
}

/** The row Plan of the Sub-task with this label. */
function planOf(rows: RowSnapshot[], subtask: string): RowSnapshot | undefined {
  return findRow(findRow(rows, subtask)?.children ?? [], 'Plan');
}

describe('the plan-progress scenario', () => {
  beforeEach(() => {
    host.reset();
    host.loadConfigurationDefaults(manifest);
  });

  it('is on the list of scenarios, so that pnpm shot captures it', () => {
    expect(scenarios.map((scenario) => scenario.id)).toContain('plan-progress');
  });

  it('shows the plan of 101 under way, with its next plan ticket 01 in the tooltip', async () => {
    await planProgress.setup();
    const plan = planOf(await stories(), '101 billing-api');
    expect([plan?.contextValue, plan?.icon, plan?.description, plan?.tooltip, plan?.collapsible]).toEqual([
      'plan',
      'checklist',
      '0 of 4 done · next 01',
      '01: Calculate the late fee of an overdue invoice',
      'none',
    ]);
  });

  it('opens 102, with no worktree, whose plan is blocked by the plan ticket 02 of 101, with its blocked-by line in the tooltip', async () => {
    await planProgress.setup();
    const subtask = findRow(await stories(), '102 web-app');
    expect([subtask?.contextValue, subtask?.collapsible]).toEqual(['subtask.noWorktree', 'expanded']);
    const plan = planOf(await stories(), '102 web-app');
    expect([plan?.description, plan?.tooltip]).toEqual([
      '1 of 2 done · blocked',
      '02: Read the late fee from the invoice resource\n**Blocked by:** `../ACME-101/tickets/02-expose-late-fee-in-api.md`',
    ]);
  });

  it('opens 102, which starts closed, and only that row', async () => {
    await planProgress.setup();
    const closed = (await collectWorkbench(manifest)).containers[0]?.views[1]?.rows ?? [];
    const subtask = findRow(closed, '102 web-app');
    expect(subtask?.collapsible).toBe('collapsed');
    expect(planProgress.opened).toEqual([{ view: 'ticketree.stories', path: subtask?.path }]);
  });

  it('shows the plan of 201 complete, with the title of its last plan ticket in the tooltip', async () => {
    await planProgress.setup();
    const plan = planOf(await stories(), '201 web-app');
    expect([plan?.description, plan?.tooltip]).toEqual(['3 of 3 done', '03: Show an empty state when no invoice matches']);
  });
});
