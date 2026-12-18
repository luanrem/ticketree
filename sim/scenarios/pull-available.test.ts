import { beforeEach, describe, expect, it } from 'vitest';
import manifest from '../../package.json';
import { collectWorkbench, findRow, type RowSnapshot } from '../host/snapshot.ts';
import { host } from '../vscode/host.ts';
import { pullAvailable } from './pull-available.ts';
import { scenarios } from './index.ts';

describe('the pull-available scenario', () => {
  beforeEach(() => {
    host.reset();
    host.loadConfigurationDefaults(manifest);
  });

  const stories = async (): Promise<RowSnapshot[]> => (await collectWorkbench(manifest)).containers[0]?.views[1]?.rows ?? [];

  it('is on the list of scenarios, so that pnpm shot captures it', () => {
    expect(scenarios.map((scenario) => scenario.id)).toContain('pull-available');
  });

  it('has the mouse over the row 202 shared-types, and over no other row', async () => {
    await pullAvailable.setup();
    expect(pullAvailable.hover).toEqual([{ view: 'ticketree.stories', path: findRow(await stories(), '202 shared-types')?.path }]);
  });

  it('shows the Story 200 open, with 202 shared-types ⇣4 from remote, in the attention color', async () => {
    await pullAvailable.setup();
    const rows = await stories();
    expect(findRow(rows, '200 Invoice list filters')?.collapsible).toBe('expanded');
    expect(findRow(rows, '202 shared-types')).toMatchObject({ description: '⇣4 from remote', labelColor: 'list.warningForeground' });
  });

  it('gives the row 202 the buttons Pull and Sync this repo, in that order, and the row 201, which has no ⇣ and is behind main, only Update and Sync this repo', async () => {
    await pullAvailable.setup();
    const rows = await stories();
    expect(findRow(rows, '202 shared-types')?.actions.map(({ title, icon }) => [title, icon])).toEqual([
      ['Pull', 'repo-pull'],
      ['Sync this repo', 'sync'],
    ]);
    expect(findRow(rows, '201 web-app')?.actions.map(({ title }) => title)).toEqual(['Update', 'Push', 'Sync this repo']);
  });
});
