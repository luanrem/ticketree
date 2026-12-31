import { beforeEach, describe, expect, it } from 'vitest';
import manifest from '../../package.json';
import { collectWorkbench, findRow, type RowSnapshot } from '../host/snapshot.ts';
import { host } from '../vscode/host.ts';
import { scenarios } from './index.ts';
import { startNameRemoteBranch } from './start-name-remote-branch.ts';
import { openedRows } from './types.ts';

describe('the start-name-remote-branch scenario', () => {
  beforeEach(() => {
    host.reset();
    host.loadConfigurationDefaults(manifest);
  });

  /** The Stories view as the capture draws it, with the rows the scenario opens. */
  const stories = async (): Promise<RowSnapshot[]> => (await collectWorkbench(manifest, { toggled: new Set(openedRows(startNameRemoteBranch)) })).containers[0]?.views[1]?.rows ?? [];

  it('is on the list of scenarios, so that pnpm shot captures it', () => {
    expect(scenarios.map((scenario) => scenario.id)).toContain('start-name-remote-branch');
  });

  it('draws the box of the name of Start 303 with export-totals typed, and under it the information that the Enter starts on the branch of the remote', async () => {
    await startNameRemoteBranch.setup();
    const workbench = await collectWorkbench(manifest);
    expect(workbench.quickPick).toBeUndefined();
    expect(workbench.inputBox).toEqual({
      title: 'Start 303',
      prompt: 'Name the new branch, made from origin/main, or type a branch of the remote',
      placeholder: '',
      text: 'export-totals',
      message: { text: 'Branch export-totals is on the remote. Press Enter to start on it.', severity: 'info' },
    });
  });

  it('picked billing-api in the step of the repo, where nothing was marked, and has not pressed the Enter', async () => {
    await startNameRemoteBranch.setup();
    expect(host.quickPicks.map(({ placeholder, answer }) => ({ placeholder, answer }))).toEqual([
      { placeholder: 'Pick the repo', answer: 'billing-api' },
      { placeholder: 'Looking for branches of ACME-303 on the remote…', answer: undefined },
    ]);
    expect(host.inputBoxes.map(({ answer, open }) => ({ answer, open }))).toEqual([{ answer: undefined, open: true }]);
  });

  it('draws the Story 300 open, with its row 303 as it was, no worktree, and starts nothing', async () => {
    await startNameRemoteBranch.setup();
    await new Promise((resolve) => setTimeout(resolve, 50));
    const rows = await stories();
    expect(findRow(rows, '300 Export invoices to CSV')?.collapsible).toBe('expanded');
    expect(findRow(rows, '303')).toMatchObject({ description: expect.stringContaining('no worktree') as string, contextValue: 'subtask.noWorktree' });
    expect((await collectWorkbench(manifest)).messages).toEqual([]);
  });
});
