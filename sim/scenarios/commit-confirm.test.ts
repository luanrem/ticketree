import { beforeEach, describe, expect, it } from 'vitest';
import manifest from '../../package.json';
import { collectWorkbench, findRow, type RowSnapshot } from '../host/snapshot.ts';
import { host } from '../vscode/host.ts';
import { commitConfirm } from './commit-confirm.ts';
import { scenarios } from './index.ts';

describe('the commit-confirm scenario', () => {
  beforeEach(() => {
    host.reset();
    host.loadConfigurationDefaults(manifest);
  });

  const stories = async (): Promise<RowSnapshot[]> => (await collectWorkbench(manifest)).containers[0]?.views[1]?.rows ?? [];

  it('is on the list of scenarios, so that pnpm shot captures it', () => {
    expect(scenarios.map((scenario) => scenario.id)).toContain('commit-confirm');
  });

  it('draws the confirmation of the Commit of ACME-101 open: Commit 2 files in billing-api?, the message, the two staged files, and the button Commit', async () => {
    await commitConfirm.setup();
    expect((await collectWorkbench(manifest)).messages).toEqual([
      {
        index: 0,
        severity: 'warning',
        text: 'Commit 2 files in billing-api?',
        detail: 'ACME-101: calculate the late fee\nsrc/late-fee.test.ts\nsrc/late-fee.ts',
        modal: true,
        buttons: ['Commit'],
      },
    ]);
  });

  it('leaves the row 101 billing-api as it was, ↓3 ●2 with the buttons Commit, Copy command and Sync this repo, and the mouse over it', async () => {
    await commitConfirm.setup();
    const row = findRow(await stories(), '101 billing-api');
    expect(row).toMatchObject({ description: '↓3 ●2', contextValue: 'subtask.commit' });
    expect(row?.actions.map(({ title, icon }) => [title, icon])).toEqual([
      ['Commit', 'git-commit'],
      ['Copy command', 'copy'],
      ['Sync this repo', 'sync'],
    ]);
    expect(commitConfirm.hover).toEqual([{ view: 'ticketree.stories', path: row?.path }]);
  });
});
