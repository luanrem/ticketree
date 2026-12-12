import { beforeEach, describe, expect, it } from 'vitest';
import manifest from '../../package.json';
import { collectWorkbench, findRow, type RowSnapshot } from '../host/snapshot.ts';
import { host } from '../vscode/host.ts';
import { scenarios } from './index.ts';
import { referenceShallow } from './reference-shallow.ts';
import { openedRows } from './types.ts';

describe('the reference-shallow scenario', () => {
  beforeEach(() => {
    host.reset();
    host.loadConfigurationDefaults(manifest);
  });

  const reference = async (): Promise<RowSnapshot[]> => (await collectWorkbench(manifest, { toggled: new Set(openedRows(referenceShallow)) })).containers[0]?.views[2]?.rows ?? [];

  it('is on the list of scenarios, so that pnpm shot captures it', () => {
    expect(scenarios.map((scenario) => scenario.id)).toContain('reference-shallow');
  });

  it('opens the group up to date and has the mouse over the row of docs-site, and over no other row', async () => {
    await referenceShallow.setup();
    const rows = await reference();
    expect(findRow(rows, 'up to date')).toMatchObject({ path: '1', collapsible: 'expanded' });
    expect(referenceShallow.hover).toEqual([{ view: 'ticketree.reference', path: findRow(rows, 'docs-site')?.path }]);
  });

  it('shows docs-site as main · shallow, with its one button, cloud-download Unshallow, and billing-api as main, with none', async () => {
    await referenceShallow.setup();
    const rows = await reference();
    expect(findRow(rows, 'docs-site')).toMatchObject({ contextValue: 'referenceRepo.shallow', icon: 'lock', description: 'main · shallow' });
    expect(findRow(rows, 'docs-site')?.actions.map(({ title, icon }) => [title, icon])).toEqual([['Unshallow', 'cloud-download']]);
    expect(findRow(rows, 'billing-api')?.actions).toEqual([]);
  });
});
