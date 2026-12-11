import { beforeEach, describe, expect, it } from 'vitest';
import manifest from '../../package.json';
import { collectWorkbench } from '../host/snapshot.ts';
import { host } from '../vscode/host.ts';
import { fileIdentity } from './file-identity.ts';
import { scenarios } from './index.ts';

describe('the file-identity scenario', () => {
  beforeEach(() => {
    host.reset();
    host.loadConfigurationDefaults(manifest);
  });

  it('is on the list of scenarios, so that pnpm shot captures it', () => {
    expect(scenarios.map((scenario) => scenario.id)).toContain('file-identity');
  });

  it('shows the tree with the colors of the Stories, and three tabs: the active file of ACME-101 and one of ACME-201 with the label of their Sub-task and the badge in the color of their Story, and the spec of the Story with nothing', async () => {
    await fileIdentity.setup();
    const workbench = await collectWorkbench(manifest);
    expect(workbench.containers[0]?.views[1]?.rows.slice(0, 3).map((row) => row.iconColor)).toEqual(['ticketree.storyBlue', 'ticketree.storyPurple', 'ticketree.storyTeal']);
    expect(workbench.tabs).toEqual([
      { path: '/workspace/z-tickets/ACME-100/ACME-101/billing-api/src/late-fee.ts', label: 'late-fee.ts · 101', labelColor: 'ticketree.storyBlue', badge: '01', locked: false, active: true },
      { path: '/workspace/z-tickets/ACME-200/ACME-201/web-app/src/invoices/filters.tsx', label: 'filters.tsx · 201', labelColor: 'ticketree.storyPurple', badge: '01', locked: false, active: false },
      { path: '/workspace/z-tickets/ACME-100/spec.md', label: 'spec.md', labelColor: '', badge: '', locked: false, active: false },
    ]);
  });

  it('shows the file item on the left of the status bar for the active tab: 101 · billing-api and its indicators in the blue of its Story, with the tooltip and no command', async () => {
    await fileIdentity.setup();
    const workbench = await collectWorkbench(manifest);
    expect(workbench.statusLeft).toMatchObject([
      {
        text: '$(circle-filled) 101 · billing-api · ↓3 ●2 · PR #220 open',
        tooltip: 'ACME-101 [billing-api] Calculate late fees',
        color: 'ticketree.storyBlue',
        command: '',
      },
    ]);
    // The fetch item is the one of the right side: the repos of the example were fetched when the page opened, and nothing here is about it.
    expect(workbench.statusRight.map(({ text }) => text)).toEqual(['fetched just now']);
  });
});
