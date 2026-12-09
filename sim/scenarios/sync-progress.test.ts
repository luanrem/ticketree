import { beforeEach, describe, expect, it } from 'vitest';
import manifest from '../../package.json';
import { collectWorkbench } from '../host/snapshot.ts';
import { host } from '../vscode/host.ts';
import { scenarios } from './index.ts';
import { syncProgress } from './sync-progress.ts';

describe('the sync-progress scenario', () => {
  beforeEach(() => {
    host.reset();
    host.loadConfigurationDefaults(manifest);
  });

  it('is on the list of scenarios, so that pnpm shot captures it', () => {
    expect(scenarios.map((scenario) => scenario.id)).toContain('sync-progress');
  });

  it('shows the bar of progress in the views Stories and Reference, and not in Where am I', async () => {
    await syncProgress.setup();
    const views = (await collectWorkbench(manifest)).containers[0]?.views ?? [];
    expect(views.map((view) => [view.name, view.progress])).toEqual([
      ['Where am I', false],
      ['Stories', true],
      ['Reference', true],
    ]);
  });

  it('shows the fetch item, on the right of the status bar, as $(sync~spin) Syncing 2 of 6, with no color and no tooltip', async () => {
    await syncProgress.setup();
    const { statusRight } = await collectWorkbench(manifest);
    expect(statusRight).toHaveLength(1);
    expect(statusRight[0]).toMatchObject({
      text: '$(sync~spin) Syncing 2 of 6',
      parts: [{ kind: 'icon', id: 'sync', spin: true }, { kind: 'text' }],
      tooltip: '',
      color: '',
      background: '',
      command: 'ticketree.syncAll',
    });
  });

  it('keeps one bar of progress open in Stories and in Reference while the round goes on', async () => {
    await syncProgress.setup();
    expect(host.progressRequests).toEqual([
      { viewId: 'ticketree.stories', open: true },
      { viewId: 'ticketree.reference', open: true },
    ]);
  });
});
