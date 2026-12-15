import { beforeEach, describe, expect, it } from 'vitest';
import manifest from '../../package.json';
import { collectWorkbench } from '../host/snapshot.ts';
import { host } from '../vscode/host.ts';
import { firstRunReferencePick } from './first-run-reference-pick.ts';
import { scenarios } from './index.ts';

const SIX = ['admin-tools', 'billing-api', 'docs-site', 'legacy-reports', 'shared-types', 'web-app'];

describe('the first-run-reference-pick scenario', () => {
  beforeEach(() => {
    host.reset();
    host.loadConfigurationDefaults(manifest);
  });

  it('is on the list of scenarios, so that pnpm shot captures it', () => {
    expect(scenarios.map((scenario) => scenario.id)).toContain('first-run-reference-pick');
  });

  it('draws the picker Choose Reference repos open, with its help text and the six repos of the sandbox in order, only the name, all checked', async () => {
    await firstRunReferencePick.setup();
    expect((await collectWorkbench(manifest)).quickPick).toEqual({
      title: 'Choose Reference repos',
      placeholder: 'Checked repos get a lock and follow their default branch',
      items: SIX.map((label) => ({ label, description: '' })),
      active: '',
      busy: false,
      canSelectMany: true,
      checked: SIX,
    });
  });

  it('shows no notice: the picker waits for the user, and the Reference view is still empty', async () => {
    await firstRunReferencePick.setup();
    await new Promise((resolve) => setTimeout(resolve, 50));
    const workbench = await collectWorkbench(manifest);
    expect(workbench.messages).toEqual([]);
    expect(workbench.quickPick?.title).toBe('Choose Reference repos');
    expect(workbench.containers[0]?.views[2]?.welcome[0]).toEqual({ text: 'No Reference repos configured.' });
  });
});
