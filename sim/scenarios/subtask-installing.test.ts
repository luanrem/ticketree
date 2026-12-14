import { beforeEach, describe, expect, it } from 'vitest';
import manifest from '../../package.json';
import { collectWorkbench, findRow, type RowSnapshot } from '../host/snapshot.ts';
import { host } from '../vscode/host.ts';
import { scenarios } from './index.ts';
import { subtaskInstalling } from './subtask-installing.ts';

describe('the subtask-installing scenario', () => {
  beforeEach(() => {
    host.reset();
    host.loadConfigurationDefaults(manifest);
  });

  const stories = async (): Promise<RowSnapshot[]> => (await collectWorkbench(manifest)).containers[0]?.views[1]?.rows ?? [];

  it('is on the list of scenarios, after subtask-hooks-missing, so that pnpm shot captures it', () => {
    const ids = scenarios.map((scenario) => scenario.id);
    expect(ids.indexOf('subtask-installing')).toBe(ids.indexOf('subtask-hooks-missing') + 1);
  });

  it('has the mouse over the row 102 web-app, and over no other row', async () => {
    await subtaskInstalling.setup();
    expect(subtaskInstalling.hover).toEqual([{ view: 'ticketree.stories', path: findRow(await stories(), '102 web-app')?.path }]);
  });

  it('shows 102 web-app right after its Start, with the icon loading~spin, installing…, the kind subtask.running and no button', async () => {
    await subtaskInstalling.setup();
    expect(findRow(await stories(), '102 web-app')).toMatchObject({ icon: 'loading', iconSpin: true, description: 'installing…', contextValue: 'subtask.running', actions: [] });
  });

  it('shows 102 web-app open, as the Start leaves it, with the new branch ACME-102-show-late-fee below it', async () => {
    await subtaskInstalling.setup();
    const row = findRow(await stories(), '102 web-app');
    expect(row?.collapsible).toBe('expanded');
    expect(row?.children.map((child) => [child.contextValue, child.label])).toContainEqual(['branch', 'ACME-102-show-late-fee']);
  });

  it('shows no notice, and leaves the output channel closed', async () => {
    await subtaskInstalling.setup();
    expect(host.messages).toEqual([]);
    expect(host.outputShown('Ticketree')).toBe(false);
  });
});
