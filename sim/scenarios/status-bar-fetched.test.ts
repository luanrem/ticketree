import { beforeEach, describe, expect, it } from 'vitest';
import manifest from '../../package.json';
import { collectWorkbench } from '../host/snapshot.ts';
import { host } from '../vscode/host.ts';
import { scenarios } from './index.ts';
import { statusBarFetched } from './status-bar-fetched.ts';

describe('the status-bar-fetched scenario', () => {
  beforeEach(() => {
    host.reset();
    host.loadConfigurationDefaults(manifest);
  });

  it('is on the list of scenarios, so that pnpm shot captures it', () => {
    expect(scenarios.map((scenario) => scenario.id)).toContain('status-bar-fetched');
  });

  it('shows the fetch item on the right of the status bar as fetched 4 min ago, with no color, the tooltip Sync all repos and the click Sync all repos', async () => {
    await statusBarFetched.setup();
    const { statusRight } = await collectWorkbench(manifest);
    expect(statusRight).toHaveLength(1);
    expect(statusRight[0]).toMatchObject({ text: 'fetched 4 min ago', parts: [{ kind: 'text' }], tooltip: 'Sync all repos', color: '', background: '', command: 'ticketree.syncAll' });
  });

  it('shows the file item of the open file on the left, so that the whole status bar is drawn', async () => {
    await statusBarFetched.setup();
    const { statusLeft } = await collectWorkbench(manifest);
    expect(statusLeft.map(({ text }) => text)).toEqual(['$(circle-filled) 101 · billing-api · ↓3 ●2 · PR #220 open']);
  });
});
