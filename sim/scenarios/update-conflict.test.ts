import { beforeEach, describe, expect, it } from 'vitest';
import manifest from '../../package.json';
import { collectWorkbench, findRow, type RowSnapshot } from '../host/snapshot.ts';
import { host } from '../vscode/host.ts';
import { scenarios } from './index.ts';
import { updateConflict } from './update-conflict.ts';

describe('the update-conflict scenario', () => {
  beforeEach(() => {
    host.reset();
    host.loadConfigurationDefaults(manifest);
  });

  const stories = async (): Promise<RowSnapshot[]> => (await collectWorkbench(manifest)).containers[0]?.views[1]?.rows ?? [];

  it('is on the list of scenarios, so that pnpm shot captures it', () => {
    expect(scenarios.map((scenario) => scenario.id)).toContain('update-conflict');
  });

  it('has the mouse over the row 201 web-app, and over no other row', async () => {
    await updateConflict.setup();
    expect(updateConflict.hover).toEqual([{ view: 'ticketree.stories', path: findRow(await stories(), '201 web-app')?.path }]);
  });

  it('shows 201 web-app with merging · conflict in 2 files ↑2, in the color of error, and the files in conflict in its tooltip', async () => {
    await updateConflict.setup();
    const row = findRow(await stories(), '201 web-app');
    expect(row).toMatchObject({ description: 'merging · conflict in 2 files ↑2', labelColor: 'list.errorForeground' });
    expect(row?.tooltip).toContain('Update in progress: 2 files in conflict\nsrc/invoices/filters.tsx\nsrc/invoices/list.tsx\n2 commits not pushed');
  });

  it('shows the button Abort update with the icon close on 201 web-app, before Sync this repo, and not Pull', async () => {
    await updateConflict.setup();
    expect(findRow(await stories(), '201 web-app')?.actions.map(({ title, icon }) => [title, icon])).toEqual([
      ['Abort update', 'close'],
      ['Sync this repo', 'sync'],
    ]);
  });

  it('shows only the two files in conflict under 201 web-app, with no button, and not the file main brought', async () => {
    await updateConflict.setup();
    const files = findRow(await stories(), '201 web-app')?.children.filter((child) => child.contextValue === 'changedFile.conflicted') ?? [];
    expect(files.map((child) => [child.label, child.actions])).toEqual([
      ['src/invoices/filters.tsx', []],
      ['src/invoices/list.tsx', []],
    ]);
    expect(findRow(await stories(), 'docs/CHANGELOG.md')).toBeUndefined();
  });

  it('leaves the other Sub-tasks as the example has them', async () => {
    await updateConflict.setup();
    const rows = await stories();
    expect(['101 billing-api', '202 shared-types'].map((label) => findRow(rows, label)?.description)).toEqual(['↓3 ●2', '⇣4 from remote']);
  });
});
