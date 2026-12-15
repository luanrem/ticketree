import { beforeEach, describe, expect, it } from 'vitest';
import * as vscode from 'vscode';
import { host } from './host.ts';
import { CLICK_OUTSIDE } from './quick-pick.ts';

const REPOS = ['admin-tools', 'billing-api', 'web-app'].map((label) => ({ label, description: '' }));

/** Shows a picker as the extension does, and resolves with the label of the item accepted, or undefined when it is hidden first. */
function choose(setUp: (quickPick: vscode.QuickPick<vscode.QuickPickItem>) => void = () => undefined): { quickPick: vscode.QuickPick<vscode.QuickPickItem>; chosen: Promise<string | undefined> } {
  const quickPick = vscode.window.createQuickPick();
  quickPick.title = 'Start 102';
  quickPick.placeholder = 'Pick the repo';
  quickPick.items = REPOS;
  setUp(quickPick);
  const chosen = new Promise<string | undefined>((resolve) => {
    quickPick.onDidAccept(() => {
      resolve(quickPick.selectedItems[0]?.label);
      quickPick.hide();
    });
    quickPick.onDidHide(() => resolve(undefined));
  });
  quickPick.show();
  return { quickPick, chosen };
}

describe('the picker of window.createQuickPick', () => {
  beforeEach(() => host.reset());

  it('shows nothing until show is called', () => {
    vscode.window.createQuickPick();
    expect(host.quickPicks).toEqual([]);
  });

  it('keeps what the picker was given: the title, the help text, the items with their descriptions and the item marked', () => {
    choose((quickPick) => {
      quickPick.items = [{ label: 'admin-tools', description: 'shallow' }, ...REPOS.slice(1)];
      quickPick.activeItems = [quickPick.items[2] as vscode.QuickPickItem];
    });
    expect(host.quickPicks.map(({ title, placeholder, items, active, busy, open }) => ({ title, placeholder, items, active, busy, open }))).toEqual([
      {
        title: 'Start 102',
        placeholder: 'Pick the repo',
        items: [
          { label: 'admin-tools', description: 'shallow' },
          { label: 'billing-api', description: '' },
          { label: 'web-app', description: '' },
        ],
        active: 'web-app',
        busy: false,
        open: true,
      },
    ]);
  });

  it('has no item marked when the extension marks none', () => {
    choose();
    expect(host.quickPicks[0]?.active).toBeUndefined();
  });

  it('accepts the item whose label the test answers: the extension gets it in selectedItems, at onDidAccept', async () => {
    host.answerQuickPicks('billing-api');
    const { chosen } = choose();
    await expect(chosen).resolves.toBe('billing-api');
    expect(host.quickPicks.map(({ answer, open }) => [answer, open])).toEqual([['billing-api', false]]);
  });

  it('answers undefined for Esc: the picker hides, with nothing accepted', async () => {
    host.answerQuickPicks(undefined);
    const { chosen } = choose();
    await expect(chosen).resolves.toBeUndefined();
    expect(host.quickPicks.map(({ answer, open }) => [answer, open])).toEqual([[undefined, false]]);
  });

  it('accepts with nothing selected an answer that no item has, as Enter does on a filter that matches nothing', async () => {
    host.answerQuickPicks('mobile-app');
    const { chosen } = choose();
    await expect(chosen).resolves.toBeUndefined();
  });

  it('gives each picker the next answer, in order', async () => {
    host.answerQuickPicks('web-app', 'admin-tools');
    await expect(choose().chosen).resolves.toBe('web-app');
    await expect(choose().chosen).resolves.toBe('admin-tools');
  });

  it('gives the next answer to a picker the extension leaves open after an accept, as Enter again would', async () => {
    host.answerQuickPicks('admin-tools', 'web-app');
    const quickPick = vscode.window.createQuickPick();
    quickPick.items = REPOS;
    const accepted: (string | undefined)[] = [];
    const chosen = new Promise<string | undefined>((resolve) => {
      quickPick.onDidAccept(() => {
        const label = quickPick.selectedItems[0]?.label;
        accepted.push(label);
        // The extension leaves the picker open on admin-tools, as the Start does on a branch that is not available.
        if (label === 'admin-tools') return;
        resolve(label);
        quickPick.hide();
      });
    });
    quickPick.show();
    await expect(chosen).resolves.toBe('web-app');
    expect(accepted).toEqual(['admin-tools', 'web-app']);
  });

  it('leaves open, with no answer left, a picker the extension leaves open after an accept', async () => {
    host.answerQuickPicks('admin-tools');
    const quickPick = vscode.window.createQuickPick();
    quickPick.items = REPOS;
    quickPick.show();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(host.quickPicks.map(({ answer, open }) => [answer, open])).toEqual([['admin-tools', true]]);
  });

  it('waits, while it is busy, to accept an item, and accepts it once it is not busy', async () => {
    host.answerQuickPicks('web-app');
    const { quickPick, chosen } = choose((picker) => {
      picker.busy = true;
      picker.items = [];
    });
    await Promise.resolve();
    expect(host.quickPicks[0]).toMatchObject({ busy: true, open: true, items: [] });
    quickPick.items = REPOS;
    quickPick.busy = false;
    await expect(chosen).resolves.toBe('web-app');
  });

  it('lets Esc hide a picker that is busy', async () => {
    host.answerQuickPicks(undefined);
    const { chosen } = choose((picker) => (picker.busy = true));
    await expect(chosen).resolves.toBeUndefined();
  });

  it('leaves a picker open, with no answer, while the test has given it none', async () => {
    choose();
    await Promise.resolve();
    expect(host.quickPicks.map(({ answer, open }) => [answer, open])).toEqual([[undefined, true]]);
  });

  it('hides the picker, and says so, when the extension disposes of it', () => {
    const { quickPick } = choose();
    let hidden = 0;
    quickPick.onDidHide(() => (hidden += 1));
    quickPick.dispose();
    expect([hidden, host.quickPicks[0]?.open]).toEqual([1, false]);
  });

  it('forgets the pickers and the answers on reset', async () => {
    host.answerQuickPicks('left over');
    host.reset();
    choose();
    await Promise.resolve();
    expect(host.quickPicks.map((picker) => picker.open)).toEqual([true]);
  });

  it('lets a scenario wait for an open picker that shows what it wants, once the extension gives it, and not for a closed one', async () => {
    const waited = host.untilQuickPick((picker) => picker.placeholder === 'Pick the branch');
    const { quickPick } = choose();
    quickPick.hide();
    const second = vscode.window.createQuickPick();
    second.show();
    second.placeholder = 'Pick the branch';
    await expect(waited).resolves.toMatchObject({ placeholder: 'Pick the branch', open: true });
  });

  it('gives at once the open picker that already shows what the scenario wants', async () => {
    choose();
    await expect(host.untilQuickPick((picker) => picker.placeholder === 'Pick the repo')).resolves.toMatchObject({ title: 'Start 102' });
  });
});

describe('the picker of many items of window.createQuickPick', () => {
  beforeEach(() => host.reset());

  /** Shows a picker of many items as the first use does, with the items the extension checks, and resolves with the labels checked at the accept, or undefined when it is hidden first. */
  function chooseMany(checked: string[], ignoreFocusOut = true): Promise<string[] | undefined> {
    const quickPick = vscode.window.createQuickPick();
    quickPick.title = 'Choose Reference repos';
    quickPick.canSelectMany = true;
    quickPick.ignoreFocusOut = ignoreFocusOut;
    quickPick.items = REPOS.map(({ label }) => ({ label }));
    quickPick.selectedItems = quickPick.items.filter(({ label }) => checked.includes(label));
    const chosen = new Promise<string[] | undefined>((resolve) => {
      quickPick.onDidAccept(() => {
        resolve(quickPick.selectedItems.map(({ label }) => label));
        quickPick.hide();
      });
      quickPick.onDidHide(() => resolve(undefined));
    });
    quickPick.show();
    return chosen;
  }

  it('keeps that it takes many items, that clicking outside does not close it, and the items the extension checked', () => {
    void chooseMany(['admin-tools', 'web-app']);
    expect(host.quickPicks.map(({ canSelectMany, ignoreFocusOut, checked }) => ({ canSelectMany, ignoreFocusOut, checked }))).toEqual([
      { canSelectMany: true, ignoreFocusOut: true, checked: ['admin-tools', 'web-app'] },
    ]);
  });

  it('says a picker of one item takes one, closes when clicked outside, and has nothing checked', () => {
    vscode.window.createQuickPick().show();
    expect(host.quickPicks.map(({ canSelectMany, ignoreFocusOut, checked }) => ({ canSelectMany, ignoreFocusOut, checked }))).toEqual([{ canSelectMany: false, ignoreFocusOut: false, checked: [] }]);
  });

  it('accepts with the items whose labels the test answers checked: the extension gets them in selectedItems, at onDidAccept', async () => {
    host.answerQuickPicks(['billing-api', 'web-app']);
    await expect(chooseMany(['admin-tools', 'billing-api', 'web-app'])).resolves.toEqual(['billing-api', 'web-app']);
    expect(host.quickPicks.map(({ answer, checked, open }) => ({ answer, checked, open }))).toEqual([{ answer: ['billing-api', 'web-app'], checked: ['billing-api', 'web-app'], open: false }]);
  });

  it('accepts with nothing checked an empty answer', async () => {
    host.answerQuickPicks([]);
    await expect(chooseMany(['admin-tools'])).resolves.toEqual([]);
  });

  it('stays open when clicked outside with ignoreFocusOut, and takes the next answer', async () => {
    host.answerQuickPicks(CLICK_OUTSIDE, ['web-app']);
    await expect(chooseMany(['web-app'])).resolves.toEqual(['web-app']);
  });

  it('hides when clicked outside without ignoreFocusOut, with nothing accepted', async () => {
    host.answerQuickPicks(CLICK_OUTSIDE, ['web-app']);
    await expect(chooseMany(['web-app'], false)).resolves.toBeUndefined();
    expect(host.quickPicks.map(({ open }) => open)).toEqual([false]);
  });
});
