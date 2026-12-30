import * as vscode from 'vscode';

/** An item of a step, as the core gives it: one that is not available is shown, and picking it does nothing. */
export interface StepOption {
  label: string;
  description: string;
  available?: boolean;
}

/** A picker of one item that is shown (DESIGN.md C12): the picker itself, the label of the item accepted, or undefined for Esc, and the labels of the items that picking does nothing. */
export interface ShownPicker {
  quickPick: vscode.QuickPick<vscode.QuickPickItem>;
  chosen: Promise<string | undefined>;
  unavailable: Set<string>;
}

/**
 * Shows a picker of one item with this title, and resolves `chosen` with the label of the item accepted, or undefined when it is hidden, by Esc or by VS Code. An item that is not
 * available is not accepted: the picker stays open.
 */
export function showPicker(title: string, help: string): ShownPicker {
  const quickPick = vscode.window.createQuickPick();
  quickPick.title = title;
  quickPick.placeholder = help;
  const unavailable = new Set<string>();
  const chosen = new Promise<string | undefined>((resolve) => {
    quickPick.onDidAccept(() => {
      const [item] = quickPick.selectedItems;
      // Enter on a filter that matches nothing accepts no item, and Enter on an item that is not available picks nothing: the picker stays open.
      if (item === undefined || unavailable.has(item.label)) return;
      resolve(item.label);
      quickPick.dispose();
    });
    // After an accept the promise is already resolved.
    quickPick.onDidHide(() => {
      resolve(undefined);
      quickPick.dispose();
    });
  });
  quickPick.show();
  return { quickPick, chosen, unavailable };
}

/** Gives the picker the items of a step and its help text, with the item the core marked, if any, and the items the core says are not available. */
export function showOptions({ quickPick, unavailable }: ShownPicker, help: string, options: readonly StepOption[], picked?: string): void {
  for (const { label, available } of options) if (available === false) unavailable.add(label);
  quickPick.placeholder = help;
  quickPick.items = options.map(({ label, description }) => ({ label, description }));
  const marked = quickPick.items.find(({ label }) => label === picked);
  if (marked) quickPick.activeItems = [marked];
  quickPick.busy = false;
}
