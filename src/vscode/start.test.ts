import { beforeEach, describe, expect, it } from 'vitest';
import { host } from '../../sim/vscode/host.ts';
import { start } from './start.ts';

describe('start', () => {
  beforeEach(() => host.reset());

  it('wires the extension without error and registers nothing yet', () => {
    const context = host.createContext();
    expect(() => start(context)).not.toThrow();
    expect(host.views).toEqual([]);
    expect(host.statusBarItems).toEqual([]);
  });
});
