import { beforeEach, describe, expect, it } from 'vitest';
import manifest from '../../package.json';
import { collectWorkbench, findRow, type RowSnapshot } from '../host/snapshot.ts';
import { host } from '../vscode/host.ts';
import { scenarios } from './index.ts';
import { openedRows } from './types.ts';
import { unshallowRunning } from './unshallow-running.ts';

describe('the unshallow-running scenario', () => {
  beforeEach(() => {
    host.reset();
    host.loadConfigurationDefaults(manifest);
  });

  const reference = async (): Promise<RowSnapshot[]> => (await collectWorkbench(manifest, { toggled: new Set(openedRows(unshallowRunning)) })).containers[0]?.views[2]?.rows ?? [];

  it('is on the list of scenarios, so that pnpm shot captures it', () => {
    expect(scenarios.map((scenario) => scenario.id)).toContain('unshallow-running');
  });

  it('shows the row of docs-site in unshallowing…, with the icon loading~spin spinning for the capture to freeze, its label and no button, inside the group up to date, open', async () => {
    await unshallowRunning.setup();
    const rows = await reference();
    expect(findRow(rows, 'up to date')).toMatchObject({ collapsible: 'expanded', description: '(5)' });
    expect(findRow(rows, 'docs-site')).toMatchObject({ contextValue: 'referenceRepo.running', label: 'docs-site', icon: 'loading', iconSpin: true, description: 'unshallowing…', actions: [] });
  });

  it('does not end the Unshallow: the row is still in unshallowing… after the scenario has had time to settle', async () => {
    await unshallowRunning.setup();
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(findRow(await reference(), 'docs-site')).toMatchObject({ icon: 'loading', description: 'unshallowing…' });
  });
});
