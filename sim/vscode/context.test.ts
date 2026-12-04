import { beforeEach, describe, expect, it } from 'vitest';
import { host } from './host.ts';

describe('the context of the extension', () => {
  beforeEach(() => host.reset());

  it('has a workspaceState that keeps what was updated, and forgets a key updated to undefined', async () => {
    const { workspaceState } = host.createContext();
    expect(workspaceState.get('time')).toBeUndefined();
    expect(workspaceState.get('time', 7)).toBe(7);
    await workspaceState.update('time', 42);
    expect(workspaceState.get('time')).toBe(42);
    expect(workspaceState.keys()).toEqual(['time']);
    await workspaceState.update('time', undefined);
    expect(workspaceState.keys()).toEqual([]);
  });

  it('gives each new window its own workspaceState, and the same one to a window opened again on the workspace of an earlier one', async () => {
    const first = host.createContext();
    await first.workspaceState.update('time', 42);
    expect(host.createContext().workspaceState.get('time')).toBeUndefined();
    const reopened = host.createContext('/extension', first);
    expect(reopened.workspaceState.get('time')).toBe(42);
    expect(reopened.globalState.get('time')).toBeUndefined();
    expect(reopened.subscriptions).toEqual([]);
  });
});
