import { beforeEach, describe, expect, it } from 'vitest';
import manifest from '../../package.json';
import { collectWorkbench, findRow, type RowSnapshot } from '../host/snapshot.ts';
import { host } from '../vscode/host.ts';
import { scenarios } from './index.ts';
import { startPickRepo } from './start-pick-repo.ts';

describe('the start-pick-repo scenario', () => {
  beforeEach(() => {
    host.reset();
    host.loadConfigurationDefaults(manifest);
  });

  const stories = async (): Promise<RowSnapshot[]> => (await collectWorkbench(manifest)).containers[0]?.views[1]?.rows ?? [];

  it('is on the list of scenarios, so that pnpm shot captures it', () => {
    expect(scenarios.map((scenario) => scenario.id)).toContain('start-pick-repo');
  });

  it('draws the step of the repo of Start 102 open, with the six repos of the sandbox in order and web-app marked', async () => {
    await startPickRepo.setup();
    expect((await collectWorkbench(manifest)).quickPick).toEqual({
      title: 'Start 102',
      placeholder: 'Pick the repo',
      items: [
        { label: 'admin-tools', description: '' },
        { label: 'billing-api', description: '' },
        { label: 'docs-site', description: 'shallow' },
        { label: 'legacy-reports', description: '' },
        { label: 'shared-types', description: '' },
        { label: 'web-app', description: '' },
      ],
      active: 'web-app',
      busy: false,
      canSelectMany: false,
      checked: [],
    });
  });

  it('leaves the row 102 web-app as it was, no worktree, with the mouse over it to show the button Start', async () => {
    await startPickRepo.setup();
    const row = findRow(await stories(), '102 web-app');
    expect(row).toMatchObject({ description: 'no worktree', contextValue: 'subtask.noWorktree' });
    expect(row?.actions.map(({ title }) => title)).toContain('Start');
    expect(startPickRepo.hover).toEqual([{ view: 'ticketree.stories', path: row?.path }]);
  });

  it('shows no notice and starts nothing: the step waits for the user', async () => {
    await startPickRepo.setup();
    await new Promise((resolve) => setTimeout(resolve, 50));
    const workbench = await collectWorkbench(manifest);
    expect(workbench.messages).toEqual([]);
    expect(workbench.quickPick?.title).toBe('Start 102');
  });
});
