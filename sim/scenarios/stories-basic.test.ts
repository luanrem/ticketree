import { beforeEach, describe, expect, it } from 'vitest';
import manifest from '../../package.json';
import { collectWorkbench } from '../host/snapshot.ts';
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

  it('shows the Ticketree container with the Stories view and its four rows', async () => {
    await storiesBasic.setup();
    const [container] = (await collectWorkbench(manifest)).containers;
    expect(container).toMatchObject({ title: 'Ticketree', views: [{ name: 'Stories' }] });
    expect(container?.views[0]?.rows.map((row) => [row.label, row.description, row.collapsible])).toEqual([
      ['100 Late fees on invoices', '', 'none'],
      ['200 Invoice list filters', '', 'none'],
      ['300 Export invoices to CSV', '', 'none'],
      ['Other folders', '(3)', 'collapsed'],
    ]);
  });
});
