import { beforeEach, describe, expect, it } from 'vitest';
import { createExampleDisk } from '../../sim/ports/example-disk.ts';
import { createExampleGit } from '../../sim/ports/example-git.ts';
import { host } from '../../sim/vscode/host.ts';
import { start } from './start.ts';

describe('start', () => {
  beforeEach(() => host.reset());

  it('wires the extension without error and registers the Stories view and nothing else', () => {
    const context = host.createContext();
    expect(() => start(context, { disk: createExampleDisk('/workspace'), git: createExampleGit('/workspace') })).not.toThrow();
    expect(host.views.map((view) => view.viewId)).toEqual(['ticketree.stories']);
    expect(host.statusBarItems).toEqual([]);
  });

  it('hands what it registered to the context, so that deactivating disposes it', () => {
    const context = host.createContext();
    start(context, { disk: createExampleDisk('/workspace'), git: createExampleGit('/workspace') });
    for (const subscription of context.subscriptions) subscription.dispose();
    expect(host.views).toEqual([]);
  });
});
