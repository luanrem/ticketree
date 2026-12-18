import { beforeEach, describe, expect, it } from 'vitest';
import manifest from '../../package.json';
import { collectWorkbench, findRow, type RowSnapshot } from '../host/snapshot.ts';
import { host } from '../vscode/host.ts';
import { scenarios } from './index.ts';
import { pushConfirmAlpha } from './push-confirm-alpha.ts';

describe('the push-confirm-alpha scenario', () => {
  beforeEach(() => {
    host.reset();
    host.loadConfigurationDefaults(manifest);
  });

  const stories = async (): Promise<RowSnapshot[]> => (await collectWorkbench(manifest)).containers[0]?.views[1]?.rows ?? [];

  it('is on the list of scenarios, so that pnpm shot captures it', () => {
    expect(scenarios.map((scenario) => scenario.id)).toContain('push-confirm-alpha');
  });

  it('draws the confirmation of the Push of ACME-201 open: Push ACME-201-invoice-filters to origin?, the alpha line of 1.4.0-alpha.2 after 2 commits not on the remote yet., and the button Push', async () => {
    await pushConfirmAlpha.setup();
    expect((await collectWorkbench(manifest)).messages).toEqual([
      {
        index: 0,
        severity: 'warning',
        text: 'Push ACME-201-invoice-filters to origin?',
        detail: '2 commits not on the remote yet.\nVersion 1.4.0-alpha.2 contains "alpha": this push may publish a package.',
        modal: true,
        buttons: ['Push'],
      },
    ]);
  });

  it('leaves the row 201 web-app as it was, with the button Push before Sync this repo, and the mouse over it', async () => {
    await pushConfirmAlpha.setup();
    const row = findRow(await stories(), '201 web-app');
    expect(row?.description).toContain('↑2');
    expect(row?.actions.map(({ title, icon }) => [title, icon])).toContainEqual(['Push', 'repo-push']);
    expect(pushConfirmAlpha.hover).toEqual([{ view: 'ticketree.stories', path: row?.path }]);
  });
});
