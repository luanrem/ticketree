import { beforeEach, describe, expect, it } from 'vitest';
import manifest from '../../package.json';
import { collectWorkbench, findRow, type RowSnapshot } from '../host/snapshot.ts';
import { host } from '../vscode/host.ts';
import { addSubtaskFromPr } from './add-subtask-from-pr.ts';
import { scenarios } from './index.ts';

/** The Stories view as the capture draws it. */
async function stories(): Promise<RowSnapshot[]> {
  return (await collectWorkbench(manifest)).containers[0]?.views[1]?.rows ?? [];
}

describe('the add-subtask-from-pr scenario', () => {
  beforeEach(() => {
    host.reset();
    host.loadConfigurationDefaults(manifest);
  });

  it('is on the list of scenarios, so that pnpm shot captures it', () => {
    expect(scenarios.map((scenario) => scenario.id)).toContain('add-subtask-from-pr');
  });

  it('draws the Story 200 open, with the row 201 web-app, no worktree, before 202 shared-types', async () => {
    await addSubtaskFromPr.setup();
    const story = findRow(await stories(), '200 Invoice list filters');
    expect(story?.collapsible).toBe('expanded');
    const subtasks = (story?.children ?? []).filter((row) => row.contextValue.startsWith('subtask'));
    expect(subtasks.map((row) => [row.label, row.description])).toEqual([
      ['201 web-app', 'no worktree'],
      ['202 shared-types', '⇣4 from remote'],
    ]);
  });

  it('draws the row 201 web-app selected, and no other row', async () => {
    await addSubtaskFromPr.setup();
    const selected = (rows: RowSnapshot[]): string[] => rows.flatMap((row) => [...(row.selected ? [row.label] : []), ...selected(row.children)]);
    expect(selected(await stories())).toEqual(['201 web-app']);
  });

  it('shows no notice: the selected row is the confirmation', async () => {
    await addSubtaskFromPr.setup();
    expect(host.messages).toEqual([]);
  });
});
