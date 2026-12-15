import { beforeEach, describe, expect, it } from 'vitest';
import manifest from '../../package.json';
import { collectWorkbench, findRow, type RowSnapshot } from '../host/snapshot.ts';
import { host } from '../vscode/host.ts';
import { scenarios } from './index.ts';
import { startPickBranch } from './start-pick-branch.ts';
import { openedRows } from './types.ts';

describe('the start-pick-branch scenario', () => {
  beforeEach(() => {
    host.reset();
    host.loadConfigurationDefaults(manifest);
  });

  /** The Stories view as the capture draws it, with the rows the scenario opens. */
  const stories = async (): Promise<RowSnapshot[]> => (await collectWorkbench(manifest, { toggled: new Set(openedRows(startPickBranch)) })).containers[0]?.views[1]?.rows ?? [];

  it('is on the list of scenarios, so that pnpm shot captures it', () => {
    expect(scenarios.map((scenario) => scenario.id)).toContain('start-pick-branch');
  });

  it('draws the step of the branch of Start 301 in billing-api: the branch of the remote with the key, then Create a new branch, none marked', async () => {
    await startPickBranch.setup();
    expect((await collectWorkbench(manifest)).quickPick).toEqual({
      title: 'Start 301',
      placeholder: 'Pick the branch',
      items: [
        { label: 'ACME-301-export-csv', description: 'on the remote' },
        { label: 'Create a new branch', description: 'from origin/main' },
      ],
      active: '',
      busy: false,
      canSelectMany: false,
      checked: [],
    });
  });

  it('picked billing-api in the step of the repo, where nothing was marked', async () => {
    await startPickBranch.setup();
    expect(host.quickPicks.map(({ placeholder, active, answer, open }) => ({ placeholder, active, answer, open }))).toEqual([
      { placeholder: 'Pick the repo', active: undefined, answer: 'billing-api', open: false },
      { placeholder: 'Pick the branch', active: undefined, answer: undefined, open: true },
    ]);
  });

  it('draws the Story 300 open, with its row 301 as it was, no worktree', async () => {
    await startPickBranch.setup();
    const rows = await stories();
    expect(findRow(rows, '300 Export invoices to CSV')?.collapsible).toBe('expanded');
    expect(findRow(rows, '301')).toMatchObject({ description: 'no worktree', contextValue: 'subtask.noWorktree' });
  });

  it('shows no notice and starts nothing: the step waits for the user', async () => {
    await startPickBranch.setup();
    await new Promise((resolve) => setTimeout(resolve, 50));
    const workbench = await collectWorkbench(manifest);
    expect(workbench.messages).toEqual([]);
    expect(workbench.quickPick?.placeholder).toBe('Pick the branch');
  });
});
