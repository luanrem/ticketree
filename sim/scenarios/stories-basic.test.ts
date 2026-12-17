import { beforeEach, describe, expect, it } from 'vitest';
import manifest from '../../package.json';
import { collectWorkbench, findRow, type RowSnapshot } from '../host/snapshot.ts';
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

  it('shows the Ticketree container with the Where am I view, empty, the Stories view, the Reference view with no Reference repos configured, and the Stories with their Sub-tasks, indicators and branches', async () => {
    await storiesBasic.setup();
    const [container] = (await collectWorkbench(manifest)).containers;
    expect(container).toMatchObject({ title: 'Ticketree', views: [{ name: 'Where am I', rows: [] }, { name: 'Stories' }, { name: 'Reference', rows: [] }] });
    const tree = (rows: RowSnapshot[], depth = 0): string[] =>
      rows.flatMap((row) => [`${'  '.repeat(depth)}${row.label} | ${row.description} | ${row.collapsible}`, ...tree(row.children, depth + 1)]);
    expect(tree(container?.views[1]?.rows ?? [])).toEqual([
      '100 Late fees on invoices |  | expanded',
      '  Doc | not set | none',
      '  Notes | spec.md · 2 more | collapsed',
      '  101 billing-api | ↓3 ●2 | expanded',
      '    ACME-101-late-fee |  | none',
      '    PR #220 | open · CI passing | none',
      '    Plan | 0 of 4 done · next 01 | none',
      '    src/late-fee.test.ts |  | none',
      '    src/late-fee.ts |  | none',
      '  102 web-app | no worktree | collapsed',
      '200 Invoice list filters |  | expanded',
      '  Doc | not set | none',
      '  Notes | spec.md | collapsed',
      '  201 web-app | ↓5 · conflict in 2 files ↑2 | expanded',
      '    ACME-201-invoice-filters |  | none',
      '    PR #58 | draft · CI failing | none',
      '    Plan | 1 of 3 done · next 02 | none',
      '  202 shared-types | ⇣4 from remote | expanded',
      '    ACME-202-filter-types |  | none',
      '    no PR |  | none',
      '    Plan | 0 of 1 done · next 01 | none',
      '300 Export invoices to CSV |  | collapsed',
      'Other folders | (3) | collapsed',
    ]);
  });

  it('shows the Stories 100, 200 and 300 in blue, purple and teal, their Sub-tasks with a worktree in the color of the Story and the one with none faded', async () => {
    await storiesBasic.setup();
    const rows = (await collectWorkbench(manifest)).containers[0]?.views[1]?.rows ?? [];
    const colors = (list: RowSnapshot[]): string[][] => list.map((row) => [row.label, row.iconColor, ...row.children.map((child) => `${child.label}: ${child.iconColor}`)]);
    expect(colors(rows.slice(0, 3))).toEqual([
      ['100 Late fees on invoices', 'ticketree.storyBlue', 'Doc: ', 'Notes: ', '101 billing-api: ticketree.storyBlue', '102 web-app: disabledForeground'],
      ['200 Invoice list filters', 'ticketree.storyPurple', 'Doc: ', 'Notes: ', '201 web-app: ticketree.storyPurple', '202 shared-types: ticketree.storyPurple'],
      ['300 Export invoices to CSV', 'ticketree.storyTeal'],
    ]);
  });

  it('puts the mouse over the Story 100 and the Sub-tasks 101 billing-api and 102 web-app, so that the picture shows their buttons: sync, which say Sync this Story and Sync this repo, git-commit and copy, which say Commit and Copy command, and play, which says Start', async () => {
    await storiesBasic.setup();
    const rows = (await collectWorkbench(manifest)).containers[0]?.views[1]?.rows ?? [];
    const story = findRow(rows, '100 Late fees on invoices');
    const row = findRow(rows, '101 billing-api');
    const noWorktree = findRow(rows, '102 web-app');
    expect(storiesBasic.hover).toEqual([
      { view: 'ticketree.stories', path: story?.path },
      { view: 'ticketree.stories', path: row?.path },
      { view: 'ticketree.stories', path: noWorktree?.path },
    ]);
    expect(story?.actions[0]).toEqual({ command: 'ticketree.syncStory', title: 'Sync this Story', icon: 'sync' });
    expect(row?.actions).toEqual([
      { command: 'ticketree.commit', title: 'Commit', icon: 'git-commit' },
      { command: 'ticketree.copyCommitCommand', title: 'Copy command', icon: 'copy' },
      { command: 'ticketree.syncSubtask', title: 'Sync this repo', icon: 'sync' },
    ]);
    expect(noWorktree?.actions).toEqual([{ command: 'ticketree.startSubtask', title: 'Start', icon: 'play' }]);
  });
});
