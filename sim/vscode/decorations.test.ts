import { beforeEach, describe, expect, it } from 'vitest';
import * as vscode from 'vscode';
import { askDecorations, decorationOf, listenToChangedAddresses } from './decorations.ts';
import { host } from './host.ts';

const LATE_FEE = vscode.Uri.from({ scheme: 'ticketree', path: '/subtask:ACME-100/ACME-101' });
const FILTERS = vscode.Uri.from({ scheme: 'ticketree', path: '/subtask:ACME-200/ACME-201' });
const TYPES = vscode.Uri.from({ scheme: 'ticketree', path: '/subtask:ACME-200/ACME-202' });

/** A provider that gives every address the color it holds now, or nothing with none, and counts what it was asked, by address. */
function countingProvider(color: string | undefined) {
  const changed = new vscode.EventEmitter<vscode.Uri | vscode.Uri[] | undefined>();
  const asked: string[] = [];
  const provider = {
    color,
    asked,
    changed,
    onDidChangeFileDecorations: changed.event,
    provideFileDecoration(uri: vscode.Uri) {
      asked.push(uri.path);
      return provider.color === undefined ? undefined : new vscode.FileDecoration(undefined, undefined, new vscode.ThemeColor(provider.color));
    },
  };
  return provider;
}

describe('the decorations the window keeps, as VS Code keeps them', () => {
  beforeEach(() => host.reset());

  it('asks the provider once for each address, and gives the kept decoration after that', async () => {
    const provider = countingProvider('list.warningForeground');
    vscode.window.registerFileDecorationProvider(provider);
    await decorationOf(LATE_FEE);
    await decorationOf(FILTERS);
    provider.color = 'list.errorForeground';

    expect((await decorationOf(LATE_FEE))?.color).toEqual(new vscode.ThemeColor('list.warningForeground'));
    expect(provider.asked).toEqual([LATE_FEE.path, FILTERS.path]);
  });

  it('asks again only the addresses the event of the provider brought, a list or a single one', async () => {
    const provider = countingProvider('list.warningForeground');
    vscode.window.registerFileDecorationProvider(provider);
    for (const uri of [LATE_FEE, FILTERS, TYPES]) await decorationOf(uri);
    provider.color = 'list.errorForeground';

    provider.changed.fire([LATE_FEE]);
    provider.changed.fire(TYPES);
    const colors = await Promise.all([LATE_FEE, FILTERS, TYPES].map(async (uri) => (await decorationOf(uri))?.color));

    expect(colors).toEqual(['list.errorForeground', 'list.warningForeground', 'list.errorForeground'].map((id) => new vscode.ThemeColor(id)));
    expect(provider.asked.slice(3)).toEqual([LATE_FEE.path, TYPES.path]);
  });

  it('asks again every address after an event with no address', async () => {
    const provider = countingProvider('list.warningForeground');
    vscode.window.registerFileDecorationProvider(provider);
    for (const uri of [LATE_FEE, FILTERS]) await decorationOf(uri);
    provider.color = 'list.errorForeground';

    provider.changed.fire(undefined);
    const colors = await Promise.all([LATE_FEE, FILTERS].map(async (uri) => (await decorationOf(uri))?.color));

    expect(colors).toEqual([new vscode.ThemeColor('list.errorForeground'), new vscode.ThemeColor('list.errorForeground')]);
    expect(provider.asked.slice(2)).toEqual([LATE_FEE.path, FILTERS.path]);
  });

  it('keeps the decorations of each provider apart: the event of one does not make the window ask the other again', async () => {
    // The first one decorates nothing, so the second one is asked too.
    const first = countingProvider(undefined);
    const second = countingProvider('list.errorForeground');
    vscode.window.registerFileDecorationProvider(first);
    vscode.window.registerFileDecorationProvider(second);
    await decorationOf(LATE_FEE);
    await decorationOf(LATE_FEE);

    second.changed.fire(undefined);
    await decorationOf(LATE_FEE);

    expect([first.asked, second.asked]).toEqual([[LATE_FEE.path], [LATE_FEE.path, LATE_FEE.path]]);
  });

  describe('with a provider that fails the first time it is asked', () => {
    /** A provider that fails the first question, by throwing or by rejecting, and gives its color after that. */
    function failingOnce(fail: 'throws' | 'rejects') {
      const asked: string[] = [];
      return {
        asked,
        provideFileDecoration(uri: vscode.Uri): vscode.ProviderResult<vscode.FileDecoration> {
          asked.push(uri.path);
          if (asked.length > 1) return new vscode.FileDecoration(undefined, undefined, new vscode.ThemeColor('list.warningForeground'));
          if (fail === 'throws') throw new Error('the provider failed');
          return Promise.reject(new Error('the provider failed'));
        },
      };
    }

    for (const fail of ['throws', 'rejects'] as const) {
      it(`gives no decoration from it, keeps nothing, and asks again the next time, when it ${fail}`, async () => {
        const provider = failingOnce(fail);
        vscode.window.registerFileDecorationProvider(provider);

        const first = await decorationOf(LATE_FEE);
        const second = await decorationOf(LATE_FEE);

        expect(first).toBeUndefined();
        expect(second?.color).toEqual(new vscode.ThemeColor('list.warningForeground'));
        expect(provider.asked).toEqual([LATE_FEE.path, LATE_FEE.path]);
      });

      it(`gives the decoration of the next provider when it ${fail}`, async () => {
        vscode.window.registerFileDecorationProvider(failingOnce(fail));
        vscode.window.registerFileDecorationProvider(countingProvider('list.errorForeground'));

        expect((await decorationOf(LATE_FEE))?.color).toEqual(new vscode.ThemeColor('list.errorForeground'));
      });
    }
  });

  it('asks every provider now, in the order they were registered, past the kept decorations, for the tests that ask as VS Code does after an event', async () => {
    const first = countingProvider(undefined);
    const second = countingProvider('list.warningForeground');
    vscode.window.registerFileDecorationProvider(first);
    vscode.window.registerFileDecorationProvider(second);
    await decorationOf(LATE_FEE);
    second.color = 'list.errorForeground';

    const decorations = await askDecorations(LATE_FEE);

    expect(decorations.map((decoration) => decoration?.color)).toEqual([undefined, new vscode.ThemeColor('list.errorForeground')]);
    expect([first.asked, second.asked]).toEqual([
      [LATE_FEE.path, LATE_FEE.path],
      [LATE_FEE.path, LATE_FEE.path],
    ]);
    expect((await decorationOf(LATE_FEE))?.color).toEqual(new vscode.ThemeColor('list.warningForeground'));
  });

  it('gathers, as text, the addresses the events of every provider bring, a single one or a list, and none for an event with no address', () => {
    const first = countingProvider('list.warningForeground');
    const second = countingProvider('list.errorForeground');
    vscode.window.registerFileDecorationProvider(first);
    vscode.window.registerFileDecorationProvider(second);

    const changed = listenToChangedAddresses();
    first.changed.fire(LATE_FEE);
    second.changed.fire([FILTERS, TYPES]);
    first.changed.fire(undefined);

    expect(changed).toEqual([LATE_FEE.toString(), FILTERS.toString(), TYPES.toString()]);
  });

  it('asks the window to draw again when a provider says a decoration changed', () => {
    const provider = countingProvider('list.warningForeground');
    vscode.window.registerFileDecorationProvider(provider);
    let drawn = 0;
    host.onDidChange(() => drawn++);

    provider.changed.fire([LATE_FEE]);

    expect(drawn).toBe(1);
  });

  it('gives no decoration from a provider that was disposed', async () => {
    const provider = countingProvider('list.warningForeground');
    const registration = vscode.window.registerFileDecorationProvider(provider);
    await decorationOf(LATE_FEE);

    registration.dispose();

    expect(await decorationOf(LATE_FEE)).toBeUndefined();
  });
});
