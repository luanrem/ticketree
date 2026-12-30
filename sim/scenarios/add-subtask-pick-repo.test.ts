import { beforeEach, describe, expect, it } from 'vitest';
import manifest from '../../package.json';
import { collectWorkbench, findRow, type RowSnapshot } from '../host/snapshot.ts';
import { host } from '../vscode/host.ts';
import { addSubtaskPickRepo } from './add-subtask-pick-repo.ts';
import { scenarios } from './index.ts';

describe('the add-subtask-pick-repo scenario', () => {
  beforeEach(() => {
    host.reset();
    host.loadConfigurationDefaults(manifest);
  });

  const stories = async (): Promise<RowSnapshot[]> => (await collectWorkbench(manifest)).containers[0]?.views[1]?.rows ?? [];

  it('is on the list of scenarios, so that pnpm shot captures it', () => {
    expect(scenarios.map((scenario) => scenario.id)).toContain('add-subtask-pick-repo');
  });

  it('draws the picker of the repo of export-totals open, with the six repos of the sandbox in order and none marked', async () => {
    await addSubtaskPickRepo.setup();
    expect((await collectWorkbench(manifest)).quickPick).toEqual({
      title: 'Add existing Sub-task to 300',
      placeholder: 'Pick the repo of export-totals',
      items: [
        { label: 'admin-tools', description: '' },
        { label: 'billing-api', description: '' },
        { label: 'docs-site', description: '' },
        { label: 'legacy-reports', description: '' },
        { label: 'shared-types', description: '' },
        { label: 'web-app', description: '' },
      ],
      active: '',
      busy: false,
      canSelectMany: false,
      checked: [],
    });
  });

  it('creates nothing and shows no notice: the picker waits for the user', async () => {
    await addSubtaskPickRepo.setup();
    await new Promise((resolve) => setTimeout(resolve, 50));
    const labels = (rows: RowSnapshot[]): string[] => rows.flatMap((row) => [row.label, ...labels(row.children)]);
    expect(findRow(await stories(), '300 Export invoices to CSV')).toBeDefined();
    expect(labels(await stories()).filter((label) => label.startsWith('302'))).toEqual([]);
    expect((await collectWorkbench(manifest)).messages).toEqual([]);
  });
});
