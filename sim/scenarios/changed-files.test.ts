import { beforeEach, describe, expect, it } from 'vitest';
import manifest from '../../package.json';
import { collectWorkbench, findRow } from '../host/snapshot.ts';
import { host } from '../vscode/host.ts';
import { changedFiles } from './changed-files.ts';
import { scenarios } from './index.ts';

describe('the changed-files scenario', () => {
  beforeEach(() => {
    host.reset();
    host.loadConfigurationDefaults(manifest);
  });

  it('is on the list of scenarios, so that pnpm shot captures it', () => {
    expect(scenarios.map((scenario) => scenario.id)).toContain('changed-files');
  });

  it('shows the Sub-task ACME-101 open, with the two changed files after the branch, the pull request and the plan, in alphabetical order', async () => {
    await changedFiles.setup();
    const rows = (await collectWorkbench(manifest)).containers[0]?.views[1]?.rows ?? [];
    const subtask = findRow(rows, '101 billing-api');
    expect(subtask).toMatchObject({ description: '↓3 ●2', collapsible: 'expanded' });
    expect(subtask?.children.map((row) => [row.label, row.contextValue])).toEqual([
      ['ACME-101-late-fee', 'branch'],
      ['PR #220', 'pr'],
      ['Plan', 'plan'],
      ['src/late-fee.test.ts', 'changedFile'],
      ['src/late-fee.ts', 'changedFile'],
    ]);
  });

  it('gives each changed file the icon of a file, no description and no tooltip, and the badge 01 in the blue of the Story', async () => {
    await changedFiles.setup();
    const rows = (await collectWorkbench(manifest)).containers[0]?.views[1]?.rows ?? [];
    for (const label of ['src/late-fee.test.ts', 'src/late-fee.ts']) {
      expect(findRow(rows, label), label).toMatchObject({ icon: 'file', description: '', tooltip: '', badge: '01', labelColor: 'ticketree.storyBlue', collapsible: 'none' });
    }
  });

  it('points each changed file to the file in the worktree of ACME-101', async () => {
    await changedFiles.setup();
    const rows = (await collectWorkbench(manifest)).containers[0]?.views[1]?.rows ?? [];
    expect(['src/late-fee.test.ts', 'src/late-fee.ts'].map((label) => findRow(rows, label)?.resource)).toEqual([
      'file:///workspace/z-tickets/ACME-100/ACME-101/billing-api/src/late-fee.test.ts',
      'file:///workspace/z-tickets/ACME-100/ACME-101/billing-api/src/late-fee.ts',
    ]);
  });

  it('puts the mouse over src/late-fee.ts, so that the picture shows its one button, diff, which says Open diff', async () => {
    await changedFiles.setup();
    const rows = (await collectWorkbench(manifest)).containers[0]?.views[1]?.rows ?? [];
    const row = findRow(rows, 'src/late-fee.ts');
    expect(changedFiles.hover).toEqual([{ view: 'ticketree.stories', path: row?.path }]);
    expect(row?.actions).toEqual([{ command: 'ticketree.openDiff', title: 'Open diff', icon: 'diff' }]);
  });

  it('gives the click on the row the command of the button', async () => {
    await changedFiles.setup();
    const rows = (await collectWorkbench(manifest)).containers[0]?.views[1]?.rows ?? [];
    expect(findRow(rows, 'src/late-fee.ts')?.command).toBe('ticketree.openDiff');
  });
});
