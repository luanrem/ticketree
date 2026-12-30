import { beforeEach, describe, expect, it } from 'vitest';
import manifest from '../../package.json';
import { collectWorkbench, findRow, type RowSnapshot } from '../host/snapshot.ts';
import { host } from '../vscode/host.ts';
import { scenarios } from './index.ts';
import { subtaskHooksMissing } from './subtask-hooks-missing.ts';

describe('the subtask-hooks-missing scenario', () => {
  beforeEach(() => {
    host.reset();
    host.loadConfigurationDefaults(manifest);
  });

  const stories = async (): Promise<RowSnapshot[]> => (await collectWorkbench(manifest)).containers[0]?.views[1]?.rows ?? [];

  it('is on the list of scenarios, so that pnpm shot captures it', () => {
    expect(scenarios.map((scenario) => scenario.id)).toContain('subtask-hooks-missing');
  });

  it('has the mouse over the row 101 billing-api, and over no other row', async () => {
    await subtaskHooksMissing.setup();
    expect(subtaskHooksMissing.hover).toEqual([{ view: 'ticketree.stories', path: findRow(await stories(), '101 billing-api')?.path }]);
  });

  it('shows 101 billing-api ↓3 ●2 hooks missing, in the attention color', async () => {
    await subtaskHooksMissing.setup();
    expect(findRow(await stories(), '101 billing-api')).toMatchObject({ description: '↓3 ●2 hooks missing', labelColor: 'list.warningForeground', contextValue: 'subtask.commit.install' });
  });

  it('gives the row 101 the buttons Install, Commit, Copy command and Sync this repo, in that order, and the row 201, whose hooks are installed, the buttons Update, Push and Sync this repo, in that order', async () => {
    await subtaskHooksMissing.setup();
    const rows = await stories();
    expect(findRow(rows, '101 billing-api')?.actions.map(({ title, icon }) => [title, icon])).toEqual([
      ['Install', 'desktop-download'],
      ['Commit', 'git-commit'],
      ['Copy command', 'copy'],
      ['Sync this repo', 'sync'],
    ]);
    expect(findRow(rows, '201 web-app')?.actions.map(({ title }) => title)).toEqual(['Update', 'Push', 'Sync this repo']);
  });
});
