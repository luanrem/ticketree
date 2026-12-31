import { beforeEach, describe, expect, it } from 'vitest';
import manifest from '../../package.json';
import { collectWorkbench } from '../host/snapshot.ts';
import { host } from '../vscode/host.ts';
import { scenarios } from './index.ts';
import { setTitleBox } from './set-title-box.ts';

describe('the set-title-box scenario', () => {
  beforeEach(() => {
    host.reset();
    host.loadConfigurationDefaults(manifest);
  });

  it('is on the list of scenarios, so that pnpm shot captures it', () => {
    expect(scenarios.map((scenario) => scenario.id)).toContain('set-title-box');
  });

  it('draws the box Set title of 400, with the help text and Late fee rules typed, no placeholder and no message', async () => {
    await setTitleBox.setup();
    const workbench = await collectWorkbench(manifest);
    expect(workbench.quickPick).toBeUndefined();
    expect(workbench.inputBox).toEqual({ title: 'Set title of 400', prompt: 'Title shown for ACME-400. Empty removes it.', placeholder: '', text: 'Late fee rules', message: undefined });
  });

  it('has not pressed the Enter: nothing is saved, and the row 400 behind the box has no title', async () => {
    await setTitleBox.setup();
    expect(host.inputBoxes.map(({ answer, open }) => ({ answer, open }))).toEqual([{ answer: undefined, open: true }]);
    const rows = (await collectWorkbench(manifest)).containers[0]?.views[1]?.rows ?? [];
    expect(rows.map((row) => row.label)).toEqual(['100 Late fees on invoices', '200 Invoice list filters', '300 Export invoices to CSV', '400', 'Other folders']);
    expect((await collectWorkbench(manifest)).messages).toEqual([]);
  });
});
