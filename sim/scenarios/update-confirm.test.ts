import { beforeEach, describe, expect, it } from 'vitest';
import manifest from '../../package.json';
import { collectWorkbench, findRow, type RowSnapshot } from '../host/snapshot.ts';
import { host } from '../vscode/host.ts';
import { scenarios } from './index.ts';
import { updateConfirm } from './update-confirm.ts';

describe('the update-confirm scenario', () => {
  beforeEach(() => {
    host.reset();
    host.loadConfigurationDefaults(manifest);
  });

  const stories = async (): Promise<RowSnapshot[]> => (await collectWorkbench(manifest)).containers[0]?.views[1]?.rows ?? [];

  it('is on the list of scenarios, so that pnpm shot captures it', () => {
    expect(scenarios.map((scenario) => scenario.id)).toContain('update-confirm');
  });

  it('draws the confirmation of the Update of ACME-101 committed open: Update 101 with main?, the commits that come in, no conflicts expected, and the button Update', async () => {
    await updateConfirm.setup();
    expect((await collectWorkbench(manifest)).messages).toEqual([
      { index: 0, severity: 'warning', text: 'Update 101 with main?', detail: 'Merges 3 commits from origin/main into ACME-101-late-fee.\nNo conflicts expected.', modal: true, buttons: ['Update'] },
    ]);
  });

  it('leaves the row 101 billing-api as it was, ↓3 · no conflicts ↑1 with the button Update, and the mouse over it', async () => {
    await updateConfirm.setup();
    const row = findRow(await stories(), '101 billing-api');
    expect(row).toMatchObject({ description: '↓3 · no conflicts ↑1', contextValue: 'subtask.update.push' });
    expect(row?.actions.map(({ title, icon }) => [title, icon])).toEqual([
      ['Update', 'git-merge'],
      ['Push', 'repo-push'],
      ['Sync this repo', 'sync'],
    ]);
    expect(updateConfirm.hover).toEqual([{ view: 'ticketree.stories', path: row?.path }]);
  });
});
