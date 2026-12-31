import { beforeEach, describe, expect, it } from 'vitest';
import manifest from '../../package.json';
import { collectWorkbench, type RowSnapshot } from '../host/snapshot.ts';
import { host } from '../vscode/host.ts';
import { scenarios } from './index.ts';
import { setTitleStory } from './set-title-story.ts';

/** The first level of the Stories view as the capture draws it. */
async function stories(): Promise<RowSnapshot[]> {
  return (await collectWorkbench(manifest)).containers[0]?.views[1]?.rows ?? [];
}

describe('the set-title-story scenario', () => {
  beforeEach(() => {
    host.reset();
    host.loadConfigurationDefaults(manifest);
  });

  it('is on the list of scenarios, so that pnpm shot captures it', () => {
    expect(scenarios.map((scenario) => scenario.id)).toContain('set-title-story');
  });

  it('shows the row 400 Late fee rules between the Story 300 and Other folders', async () => {
    await setTitleStory.setup();
    expect((await stories()).map((row) => row.label)).toEqual(['100 Late fees on invoices', '200 Invoice list filters', '300 Export invoices to CSV', '400 Late fee rules', 'Other folders']);
  });

  it('draws the row 400 as a Story with no issue file: no description, only the key and the title in the tooltip, closed, with the icon in pink', async () => {
    await setTitleStory.setup();
    const row = (await stories()).find((row) => row.label === '400 Late fee rules');
    expect(row && [row.contextValue, row.description, row.tooltip, row.collapsible, row.iconColor]).toEqual(['story', '', 'ACME-400 Late fee rules', 'collapsed', 'ticketree.storyPink']);
  });

  it('shows no warning', async () => {
    await setTitleStory.setup();
    await stories();
    expect(host.messages).toEqual([]);
  });
});
