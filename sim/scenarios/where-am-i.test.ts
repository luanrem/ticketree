import { beforeEach, describe, expect, it } from 'vitest';
import manifest from '../../package.json';
import { collectWorkbench, findRow, type ViewSnapshot } from '../host/snapshot.ts';
import { host } from '../vscode/host.ts';
import { scenarios } from './index.ts';
import { whereAmI } from './where-am-i.ts';

async function view(): Promise<ViewSnapshot> {
  const found = (await collectWorkbench(manifest)).containers[0]?.views.find((candidate) => candidate.id === 'ticketree.whereAmI');
  if (!found) throw new Error('the Where am I view is not in the workbench');
  return found;
}

describe('the where-am-i scenario', () => {
  beforeEach(() => {
    host.reset();
    host.loadConfigurationDefaults(manifest);
  });

  it('is on the list of scenarios, so that pnpm shot captures it', () => {
    expect(scenarios.map((scenario) => scenario.id)).toContain('where-am-i');
  });

  it('shows the view as the sketch of the sidebar in DESIGN.md draws it: 2 copies beside the name, src/late-fee.ts in billing-api, the copy of 101 and then REF', async () => {
    await whereAmI.setup();
    const found = await view();
    expect([found.name, found.description, found.message]).toEqual(['Where am I', '2 copies', '']);
    expect(found.rows.map((row) => [row.contextValue, row.label, row.description, row.collapsible])).toEqual([['activeFile', 'src/late-fee.ts', 'in billing-api', 'expanded']]);
    expect(found.rows[0]?.children.map((row) => [row.contextValue, row.label, row.icon, row.iconColor, row.description])).toEqual([
      ['copySubtask', '101', 'circle-filled', 'ticketree.storyBlue', 'this tab · differs from REF'],
      ['copyReference', 'REF', 'lock', '', 'main · up to date'],
    ]);
  });

  it('draws the row of the file with the badge 01 and the blue of the Story, which the decoration of the file gives it', async () => {
    await whereAmI.setup();
    expect((await view()).rows[0]).toMatchObject({ icon: 'file', badge: '01', labelColor: 'ticketree.storyBlue' });
  });

  it('has no buttons on the rows yet and no mouse over any of them', async () => {
    await whereAmI.setup();
    expect(findRow((await view()).rows, '101')?.actions).toEqual([]);
    expect(whereAmI.hover).toBeUndefined();
  });

  it('puts the view above the Stories view and the Reference view in the container', async () => {
    await whereAmI.setup();
    expect((await collectWorkbench(manifest)).containers[0]?.views.map((found) => found.name)).toEqual(['Where am I', 'Stories', 'Reference']);
  });
});
