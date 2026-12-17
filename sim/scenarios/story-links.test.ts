import { beforeEach, describe, expect, it } from 'vitest';
import manifest from '../../package.json';
import { collectWorkbench, findRow, type RowSnapshot } from '../host/snapshot.ts';
import { host } from '../vscode/host.ts';
import { scenarios } from './index.ts';
import { storyLinks } from './story-links.ts';
import { openedRows } from './types.ts';

/** The Stories view as the capture draws it: with the rows the scenario opens drawn open. */
async function stories(): Promise<RowSnapshot[]> {
  const toggled = new Set(openedRows(storyLinks));
  return (await collectWorkbench(manifest, { toggled })).containers[0]?.views[1]?.rows ?? [];
}

function storyRows(rows: RowSnapshot[], label: string): RowSnapshot[] {
  return findRow(rows, label)?.children ?? [];
}

describe('the story-links scenario', () => {
  beforeEach(() => {
    host.reset();
    host.loadConfigurationDefaults(manifest);
  });

  it('is on the list of scenarios, so that pnpm shot captures it', () => {
    expect(scenarios.map((scenario) => scenario.id)).toContain('story-links');
  });

  it('shows the rows Jira, Doc with the link Late fees design and Notes, open with its three notes, before the Sub-tasks of the Story 100', async () => {
    await storyLinks.setup();
    const rows = storyRows(await stories(), '100 Late fees on invoices');
    expect(rows.map((row) => [row.contextValue, row.icon, row.label, row.description, row.tooltip, row.collapsible])).toEqual([
      ['issueLink', 'link-external', 'Jira', 'ACME-100', 'https://tracker.example/browse/ACME-100', 'none'],
      ['docLink', 'link-external', 'Doc', 'Late fees design', 'https://docs.example/late-fees', 'none'],
      ['notes', 'note', 'Notes', 'spec.md · 2 more', '', 'expanded'],
      ['subtask.commit', 'repo', '101 billing-api', '↓3 ●2', expect.any(String), 'expanded'],
      ['subtask.noWorktree', 'repo', '102 web-app', 'no worktree', expect.any(String), 'collapsed'],
    ]);
    expect(rows[2]?.children.map((row) => [row.contextValue, row.label, row.description])).toEqual([
      ['noteFile', 'spec.md', ''],
      ['noteFile', 'docs/adr/0001-round-late-fees-per-invoice.md', ''],
      ['noteFile', 'notes-kickoff.md', ''],
    ]);
  });

  it('shows the Story 200 with the row Doc not set, with no tooltip, after its row Jira', async () => {
    await storyLinks.setup();
    const rows = storyRows(await stories(), '200 Invoice list filters');
    expect(rows.slice(0, 2).map((row) => [row.label, row.description, row.tooltip])).toEqual([
      ['Jira', 'ACME-200', 'https://tracker.example/browse/ACME-200'],
      ['Doc', 'not set', ''],
    ]);
  });

  it('opens the row Notes of the Story 100, which starts closed, and only that row', async () => {
    await storyLinks.setup();
    const closed = (await collectWorkbench(manifest)).containers[0]?.views[1]?.rows ?? [];
    const notes = storyRows(closed, '100 Late fees on invoices').find((row) => row.label === 'Notes');
    expect(notes?.collapsible).toBe('collapsed');
    expect(storyLinks.opened).toEqual([{ view: 'ticketree.stories', path: notes?.path }]);
  });

  it('puts the mouse over the row Doc of the Story 100, so that the picture shows its pencil, which says Set doc link…', async () => {
    await storyLinks.setup();
    const doc = storyRows(await stories(), '100 Late fees on invoices').find((row) => row.label === 'Doc');
    expect(storyLinks.hover).toEqual([{ view: 'ticketree.stories', path: doc?.path }]);
    expect(doc?.actions).toEqual([{ command: 'ticketree.setDocLink', title: 'Set doc link…', icon: 'edit' }]);
  });
});
