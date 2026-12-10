// For the tests that turn the extension on in a sandbox: they turn every one of them off, and wait for its work, before they delete it.

import type * as vscode from 'vscode';
import { start, type Ports, type TestApi } from '../src/vscode/start.ts';

/** What `createTurnedOn` gives back. */
export interface TurnedOn {
  /** Turns the extension on, as `start` does, and keeps it to turn it off later. A function and not a method: tests hand it on. */
  start: (context: vscode.ExtensionContext, ports: Ports) => TestApi;
  /** Turns off every extension turned on until now, as VS Code does, and resolves when the work each one left running has ended. */
  turnOff(): Promise<void>;
}

export function createTurnedOn(): TurnedOn {
  let running: { context: vscode.ExtensionContext; api: TestApi }[] = [];
  return {
    start: (context, ports) => {
      const api = start(context, ports);
      running.push({ context, api });
      return api;
    },
    async turnOff() {
      const turningOff = running;
      running = [];
      for (const { context } of turningOff) for (const subscription of context.subscriptions) subscription.dispose();
      await Promise.all(turningOff.map(({ api }) => api.workFinished()));
    },
  };
}
