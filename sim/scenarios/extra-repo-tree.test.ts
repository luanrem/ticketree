import { beforeEach, describe, expect, it } from 'vitest';
import manifest from '../../package.json';
import { collectWorkbench } from '../host/snapshot.ts';
import { host } from '../vscode/host.ts';
import { extraRepoTree } from './extra-repo-tree.ts';
import { scenarios } from './index.ts';
import { openedRows } from './types.ts';

describe('the extra-repo-tree scenario', () => {
  beforeEach(() => {
    host.reset();
    host.loadConfigurationDefaults(manifest);
  });

  it('is on the list of scenarios, so that pnpm shot captures it', () => {
    expect(scenarios.map((scenario) => scenario.id)).toContain('extra-repo-tree');
  });

  it('draws the Story 200 closed, so that the Reference view fits in the page', () => {
    expect(openedRows(extraRepoTree)).toEqual(['ticketree.stories:1']);
  });

  it('shows the two rows of 101 in the Story 100, the primary first, and then 102', async () => {
    await extraRepoTree.setup();
    const workbench = await collectWorkbench(manifest);
    const story = workbench.containers[0]?.views[1]?.rows[0];
    expect(story?.children.filter((row) => /^\d+ /.test(row.label)).map((row) => row.label)).toEqual(['101 billing-api', '101 web-app', '102 web-app']);
  });

  it('shows the two tabs, late-fee.ts · 101 and invoice.tsx · 101/web-app, with the same badge in the blue of the Story', async () => {
    await extraRepoTree.setup();
    const workbench = await collectWorkbench(manifest);
    expect(workbench.tabs).toEqual([
      { path: '/workspace/z-tickets/ACME-100/ACME-101/billing-api/src/late-fee.ts', label: 'late-fee.ts · 101', labelColor: 'ticketree.storyBlue', badge: '01', locked: false, active: false },
      { path: '/workspace/z-tickets/ACME-100/ACME-101/web-app/src/invoice.tsx', label: 'invoice.tsx · 101/web-app', labelColor: 'ticketree.storyBlue', badge: '01', locked: false, active: true },
    ]);
  });

  it('shows the file item for the active file of the extra: 101 · web-app', async () => {
    await extraRepoTree.setup();
    const workbench = await collectWorkbench(manifest);
    expect(workbench.statusLeft.map(({ text }) => text)).toEqual(['$(circle-filled) 101 · web-app']);
  });
});
