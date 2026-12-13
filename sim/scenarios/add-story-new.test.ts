import { beforeEach, describe, expect, it } from 'vitest';
import manifest from '../../package.json';
import { collectWorkbench, type RowSnapshot } from '../host/snapshot.ts';
import { host } from '../vscode/host.ts';
import { addStoryNew } from './add-story-new.ts';
import { scenarios } from './index.ts';

/** The first level of the Stories view as the capture draws it. */
async function stories(): Promise<RowSnapshot[]> {
  return (await collectWorkbench(manifest)).containers[0]?.views[1]?.rows ?? [];
}

describe('the add-story-new scenario', () => {
  beforeEach(() => {
    host.reset();
    host.loadConfigurationDefaults(manifest);
  });

  it('is on the list of scenarios, so that pnpm shot captures it', () => {
    expect(scenarios.map((scenario) => scenario.id)).toContain('add-story-new');
  });

  it('shows the row 400, with no title, between the Story 300 and Other folders', async () => {
    await addStoryNew.setup();
    expect((await stories()).map((row) => row.label)).toEqual(['100 Late fees on invoices', '200 Invoice list filters', '300 Export invoices to CSV', '400', 'Other folders']);
  });

  it('draws the row 400 as a Story with no issue file: no description, only the key in the tooltip, closed, with the icon in pink', async () => {
    await addStoryNew.setup();
    const row = (await stories()).find((row) => row.label === '400');
    expect(row && [row.contextValue, row.description, row.tooltip, row.collapsible, row.iconColor]).toEqual(['story', '', 'ACME-400', 'collapsed', 'ticketree.storyPink']);
  });
});
