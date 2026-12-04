import { beforeEach, describe, expect, it } from 'vitest';
import manifest from '../../package.json';
import { collectWorkbench, findRow, type RowSnapshot } from '../host/snapshot.ts';
import { host } from '../vscode/host.ts';
import { pullRunning } from './pull-running.ts';
import { scenarios } from './index.ts';

describe('the pull-running scenario', () => {
  beforeEach(() => {
    host.reset();
    host.loadConfigurationDefaults(manifest);
  });

  const stories = async (): Promise<RowSnapshot[]> => (await collectWorkbench(manifest)).containers[0]?.views[1]?.rows ?? [];

  it('is on the list of scenarios, so that pnpm shot captures it', () => {
    expect(scenarios.map((scenario) => scenario.id)).toContain('pull-running');
  });

  it('has the mouse over the row 202 shared-types, and over no other row', async () => {
    await pullRunning.setup();
    expect(pullRunning.hover).toEqual([{ view: 'ticketree.stories', path: '1/1' }]);
    expect(findRow(await stories(), '202 shared-types')?.path).toBe('1/1');
  });

  it('shows the row 202 shared-types in pulling…, with the icon loading~spin spinning for the capture to freeze, in the attention color of the reading', async () => {
    await pullRunning.setup();
    const rows = await stories();
    expect(findRow(rows, '200 Invoice list filters')?.collapsible).toBe('expanded');
    expect(findRow(rows, '202 shared-types')).toMatchObject({ icon: 'loading', iconSpin: true, description: 'pulling…', labelColor: 'list.warningForeground', contextValue: 'subtask.running' });
  });

  it('gives the row 202 no button, neither Pull nor Sync this repo, and leaves the row 201, which is not pulling, with its own', async () => {
    await pullRunning.setup();
    const rows = await stories();
    expect(findRow(rows, '202 shared-types')?.actions).toEqual([]);
    expect(findRow(rows, '201 web-app')?.actions.map(({ title }) => title)).toEqual(['Sync this repo']);
  });

  it('does not end the Pull: the row is still in pulling… after the scenario has had time to settle', async () => {
    await pullRunning.setup();
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(findRow(await stories(), '202 shared-types')).toMatchObject({ icon: 'loading', description: 'pulling…' });
  });
});
