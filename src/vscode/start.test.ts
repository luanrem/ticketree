import { beforeEach, describe, expect, it } from 'vitest';
import manifest from '../../package.json';
import { createExampleDisk } from '../../sim/ports/example-disk.ts';
import { createExampleGit } from '../../sim/ports/example-git.ts';
import { createExampleGh } from '../../sim/ports/example-gh.ts';
import { createManualClock } from '../../sim/ports/manual-clock.ts';
import { host } from '../../sim/vscode/host.ts';
import { start } from './start.ts';
import { createMemoryInstall } from '../../sim/ports/memory-install.ts';
import { createMemoryClaudeCli } from '../../sim/ports/memory-claude-cli.ts';

describe('start', () => {
  beforeEach(() => host.reset());

  it('wires the extension without error and registers the Stories, Reference and Where am I views and shows no item of the status bar', () => {
    const context = host.createContext();
    expect(() => start(context, { disk: createExampleDisk('/workspace'), git: createExampleGit('/workspace'), gh: createExampleGh(), install: createMemoryInstall(), claudeCli: createMemoryClaudeCli(), clock: createManualClock() })).not.toThrow();
    expect(host.views.map((view) => view.viewId)).toEqual(['ticketree.stories', 'ticketree.reference', 'ticketree.whereAmI']);
    expect(host.statusBarItems.filter((item) => item.visible)).toEqual([]);
  });

  it('returns the keys of the Stories the view shows, for the test inside VS Code', async () => {
    host.setWorkspaceFolders(['/workspace']);
    host.loadConfigurationDefaults(manifest);
    const api = start(host.createContext(), { disk: createExampleDisk('/workspace'), git: createExampleGit('/workspace'), gh: createExampleGh(), install: createMemoryInstall(), claudeCli: createMemoryClaudeCli(), clock: createManualClock() });
    expect(await api.storyKeys()).toEqual(['ACME-100', 'ACME-200', 'ACME-300']);
  });

  it('hands what it registered to the context, so that deactivating disposes it', () => {
    const context = host.createContext();
    start(context, { disk: createExampleDisk('/workspace'), git: createExampleGit('/workspace'), gh: createExampleGh(), install: createMemoryInstall(), claudeCli: createMemoryClaudeCli(), clock: createManualClock() });
    for (const subscription of context.subscriptions) subscription.dispose();
    expect(host.views).toEqual([]);
  });
});
