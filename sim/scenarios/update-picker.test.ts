import { beforeEach, describe, expect, it } from 'vitest';
import manifest from '../../package.json';
import { collectWorkbench } from '../host/snapshot.ts';
import { host } from '../vscode/host.ts';
import { scenarios } from './index.ts';
import { updatePicker } from './update-picker.ts';

describe('the update-picker scenario', () => {
  beforeEach(() => {
    host.reset();
    host.loadConfigurationDefaults(manifest);
  });

  it('is on the list of scenarios, so that pnpm shot captures it', () => {
    expect(scenarios.map((scenario) => scenario.id)).toContain('update-picker');
  });

  it('draws the picker of the Story 200 open, with its title, the help text Pick worktrees and two items, 201 web-app unchecked and 202 shared-types checked, in order of number', async () => {
    await updatePicker.setup();
    expect((await collectWorkbench(manifest)).quickPick).toEqual({
      title: 'Update 200 with the default branch',
      placeholder: 'Pick worktrees',
      items: [
        { label: '201 web-app', description: '↓5 · conflict in 2 files' },
        { label: '202 shared-types', description: '↓2 · no conflicts' },
      ],
      active: '',
      busy: false,
      canSelectMany: true,
      checked: ['202 shared-types'],
    });
  });

  it('shows no confirmation and no notice: the picker waits for the user, and nothing is merged', async () => {
    await updatePicker.setup();
    await new Promise((resolve) => setTimeout(resolve, 50));
    const workbench = await collectWorkbench(manifest);
    expect(workbench.messages).toEqual([]);
    expect(workbench.quickPick?.title).toBe('Update 200 with the default branch');
  });
});
