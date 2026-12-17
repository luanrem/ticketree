import { beforeEach, describe, expect, it } from 'vitest';
import manifest from '../../package.json';
import { collectWorkbench } from '../host/snapshot.ts';
import { host } from '../vscode/host.ts';
import { scenarios } from './index.ts';
import { updatePickerEmpty } from './update-picker-empty.ts';

describe('the update-picker-empty scenario', () => {
  beforeEach(() => {
    host.reset();
    host.loadConfigurationDefaults(manifest);
  });

  it('is on the list of scenarios, so that pnpm shot captures it', () => {
    expect(scenarios.map((scenario) => scenario.id)).toContain('update-picker-empty');
  });

  it('draws the picker of the Story 100 open with no item, and the help text that counts the worktree left out, Nothing to update · 1 not available (local changes)', async () => {
    await updatePickerEmpty.setup();
    expect((await collectWorkbench(manifest)).quickPick).toEqual({
      title: 'Update 100 with the default branch',
      placeholder: 'Nothing to update · 1 not available (local changes)',
      items: [],
      active: '',
      busy: false,
      canSelectMany: true,
      checked: [],
    });
  });

  it('shows no confirmation and no notice: nothing can be chosen', async () => {
    await updatePickerEmpty.setup();
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect((await collectWorkbench(manifest)).messages).toEqual([]);
  });
});
