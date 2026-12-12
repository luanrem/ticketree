import { beforeEach, describe, expect, it } from 'vitest';
import manifest from '../../package.json';
import { collectWorkbench, findRow, type RowSnapshot } from '../host/snapshot.ts';
import { host } from '../vscode/host.ts';
import { scenarios } from './index.ts';
import { syncNoAccess } from './sync-no-access.ts';
import { openedRows } from './types.ts';

function tree(rows: RowSnapshot[], depth = 0): string[] {
  return rows.flatMap((row) => [`${'  '.repeat(depth)}${row.label} | ${row.description}`, ...tree(row.children, depth + 1)]);
}

describe('the sync-no-access scenario', () => {
  beforeEach(() => {
    host.reset();
    host.loadConfigurationDefaults(manifest);
  });

  async function reference() {
    const toggled = new Set(openedRows(syncNoAccess));
    const views = (await collectWorkbench(manifest, { toggled })).containers[0]?.views ?? [];
    const view = views.find(({ name }) => name === 'Reference');
    if (!view) throw new Error('no Reference view');
    return view;
  }

  it('is on the list of scenarios, so that pnpm shot captures it', () => {
    expect(scenarios.map((scenario) => scenario.id)).toContain('sync-no-access');
  });

  it('says 4 up to date, 2 need action in the Reference view, after the Sync', async () => {
    await syncNoAccess.setup();
    expect((await reference()).description).toBe('4 up to date, 2 need action');
  });

  it('puts admin-tools and legacy-reports in alert at the top, with legacy-reports saying no access, and the four up to date in the open group below', async () => {
    await syncNoAccess.setup();
    expect(tree((await reference()).rows)).toEqual([
      'admin-tools | on a Sub-task branch',
      'legacy-reports | no access',
      'up to date | (4)',
      '  billing-api | main',
      '  docs-site | main · shallow',
      '  shared-types | main',
      '  web-app | main',
    ]);
  });

  it('gives the row of legacy-reports the first line of the error of git as the last line of its tooltip', async () => {
    await syncNoAccess.setup();
    expect(findRow((await reference()).rows, 'legacy-reports')?.tooltip).toBe("no access\nfatal: '/sandbox/remotes/missing.git' does not appear to be a git repository");
  });

  it('gives the row of legacy-reports the button question with the tooltip Diagnose, and no other row of the view a button but the Unshallow of docs-site, the shallow clone', async () => {
    await syncNoAccess.setup();
    const walk = (rows: RowSnapshot[]): RowSnapshot[] => rows.flatMap((row) => [row, ...walk(row.children)]);
    const withButtons = walk((await reference()).rows).filter((row) => row.actions.length > 0);
    expect(withButtons.map((row) => [row.label, row.actions])).toEqual([
      ['legacy-reports', [{ command: 'ticketree.diagnose', title: 'Diagnose', icon: 'question' }]],
      ['docs-site', [{ command: 'ticketree.unshallow', title: 'Unshallow', icon: 'cloud-download' }]],
    ]);
  });

  it('draws the row of legacy-reports as if the mouse were over it, so that the capture shows the button Diagnose', async () => {
    await syncNoAccess.setup();
    const row = findRow((await reference()).rows, 'legacy-reports');
    expect(syncNoAccess.hover).toEqual([{ view: 'ticketree.reference', path: row?.path }]);
  });

  it('shows no message and no bar of progress after the Sync, and the fetch item at fetched just now', async () => {
    await syncNoAccess.setup();
    expect(host.messages).toEqual([]);
    const { containers, statusRight } = await collectWorkbench(manifest);
    expect(statusRight.map(({ text }) => text)).toEqual(['fetched just now']);
    expect((containers[0]?.views ?? []).map((view) => view.progress)).toEqual([false, false, false]);
  });
});
