import { beforeEach, describe, expect, it } from 'vitest';
import manifest from '../../package.json';
import { collectWorkbench } from '../host/snapshot.ts';
import { host } from '../vscode/host.ts';
import { scenarios } from './index.ts';
import { restrictedModeSync } from './restricted-mode-sync.ts';

describe('the restricted-mode-sync scenario', () => {
  beforeEach(() => {
    host.reset();
    host.loadConfigurationDefaults(manifest);
  });

  it('is on the list of scenarios, after restricted-mode, so that pnpm shot captures it', () => {
    const ids = scenarios.map((scenario) => scenario.id);
    expect(ids).toContain('restricted-mode-sync');
    expect(ids.indexOf('restricted-mode-sync')).toBeGreaterThan(ids.indexOf('restricted-mode'));
  });

  it('shows in the three views the text of Restricted Mode and, below it, the button Manage Workspace Trust, and nothing else', async () => {
    await restrictedModeSync.setup();
    const views = (await collectWorkbench(manifest)).containers[0]?.views ?? [];
    expect(views.map((view) => view.name)).toEqual(['Where am I', 'Stories', 'Reference']);
    for (const view of views) {
      expect(view, view.name).toMatchObject({
        rows: [],
        message: '',
        badge: 0,
        welcome: [{ text: 'Ticketree is off in Restricted Mode.' }, { text: 'Manage Workspace Trust', command: 'workbench.trust.manage' }],
      });
    }
  });

  it('shows only the button sync, Sync all repos, in the title of the Stories view', async () => {
    await restrictedModeSync.setup();
    const stories = (await collectWorkbench(manifest)).containers[0]?.views.find((view) => view.name === 'Stories');
    expect(stories?.titleActions).toEqual([{ command: 'ticketree.syncAll', title: 'Sync all repos', icon: 'sync' }]);
  });

  it('shows the blue notice of information Ticketree is off in Restricted Mode., with no modal and the button Manage Workspace Trust, after the click on the button sync', async () => {
    await restrictedModeSync.setup();
    const { messages, statusLeft, statusRight } = await collectWorkbench(manifest);
    expect(messages.map(({ severity, text, detail, modal, buttons }) => ({ severity, text, detail, modal, buttons }))).toEqual([
      { severity: 'info', text: 'Ticketree is off in Restricted Mode.', detail: '', modal: false, buttons: ['Manage Workspace Trust'] },
    ]);
    expect([statusLeft, statusRight]).toEqual([[], []]);
  });
});
