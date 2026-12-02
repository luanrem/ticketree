import { beforeEach, describe, expect, it } from 'vitest';
import manifest from '../../package.json';
import { collectWorkbench } from '../host/snapshot.ts';
import { host } from '../vscode/host.ts';
import { scenarios } from './index.ts';
import { restrictedMode } from './restricted-mode.ts';

describe('the restricted-mode scenario', () => {
  beforeEach(() => {
    host.reset();
    host.loadConfigurationDefaults(manifest);
  });

  it('is on the list of scenarios, so that pnpm shot captures it', () => {
    expect(scenarios.map((scenario) => scenario.id)).toContain('restricted-mode');
  });

  it('shows the Ticketree container with the Where am I, Stories and Reference views, in that order', async () => {
    await restrictedMode.setup();
    const container = (await collectWorkbench(manifest)).containers[0];
    expect([container?.title, container?.views.map((view) => view.name)]).toEqual(['Ticketree', ['Where am I', 'Stories', 'Reference']]);
  });

  it('shows in the three views the text of Restricted Mode and, below it, the button Manage Workspace Trust, and nothing else', async () => {
    await restrictedMode.setup();
    const views = (await collectWorkbench(manifest)).containers[0]?.views ?? [];
    for (const view of views) {
      expect(view, view.name).toMatchObject({
        rows: [],
        message: '',
        description: '',
        badge: 0,
        welcome: [{ text: 'Ticketree is off in Restricted Mode.' }, { text: 'Manage Workspace Trust', command: 'workbench.trust.manage' }],
      });
    }
  });

  it('shows no counter on the icon, no item of the status bar and no warning', async () => {
    await restrictedMode.setup();
    const workbench = await collectWorkbench(manifest);
    expect([workbench.containers[0]?.badge, workbench.statusLeft, workbench.statusRight, workbench.messages]).toEqual([0, [], [], []]);
  });
});
