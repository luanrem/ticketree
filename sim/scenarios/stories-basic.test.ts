import { beforeEach, describe, expect, it } from 'vitest';
import manifest from '../../package.json';
import { collectWorkbench, type RowSnapshot } from '../host/snapshot.ts';
import { host } from '../vscode/host.ts';
import { scenarios } from './index.ts';
import { storiesBasic } from './stories-basic.ts';

describe('the stories-basic scenario', () => {
  beforeEach(() => {
    host.reset();
    host.loadConfigurationDefaults(manifest);
  });

  it('is on the list of scenarios, so that pnpm shot captures it', () => {
    expect(scenarios.map((scenario) => scenario.id)).toContain('stories-basic');
  });

  it('shows the Ticketree container with the Stories view and the Stories with their Sub-tasks and branches', async () => {
    await storiesBasic.setup();
    const [container] = (await collectWorkbench(manifest)).containers;
    expect(container).toMatchObject({ title: 'Ticketree', views: [{ name: 'Stories' }] });
    const tree = (rows: RowSnapshot[], depth = 0): string[] =>
      rows.flatMap((row) => [`${'  '.repeat(depth)}${row.label} | ${row.description} | ${row.collapsible}`, ...tree(row.children, depth + 1)]);
    expect(tree(container?.views[0]?.rows ?? [])).toEqual([
      '100 Late fees on invoices |  | expanded',
      '  101 billing-api |  | expanded',
      '    ACME-101-late-fee |  | none',
      '  102 web-app | no worktree | none',
      '200 Invoice list filters |  | expanded',
      '  201 web-app |  | expanded',
      '    ACME-201-invoice-filters |  | none',
      '  202 shared-types |  | expanded',
      '    ACME-202-filter-types |  | none',
      '300 Export invoices to CSV |  | collapsed',
      'Other folders | (3) | collapsed',
    ]);
  });
});
