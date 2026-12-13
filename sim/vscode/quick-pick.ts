// The picker of `window.createQuickPick`, with only what the Start uses: the title, the help text, the items with their descriptions, the item marked, the busy indicator,
// accepting and hiding. The user is played by the answers a test gives (`host.answerQuickPicks`).

import type * as vs from 'vscode';
import { EventEmitter } from './events.ts';

/** What a picker shows, as the test reads it, and how it was closed. */
export interface ShownQuickPick {
  title: string | undefined;
  placeholder: string | undefined;
  items: { label: string; description: string | undefined }[];
  /** The label of the item the extension marked (`activeItems`); undefined when it marked none. */
  active: string | undefined;
  busy: boolean;
  /** The label of the item accepted, as the test answered it; undefined while open, or when it was hidden with Esc. */
  answer: string | undefined;
  open: boolean;
}

/**
 * A picker of one item. It shows nothing until `show`. Once shown it takes the next answer of `answers`: undefined is Esc, which hides it, busy or not; a label is Enter on that item,
 * which waits until the picker is not busy and then puts the item in `selectedItems` and fires `onDidAccept`, as VS Code does; it does not hide by itself. A label that no item
 * has is accepted with nothing selected, as Enter on a filter that matches nothing. A picker the extension leaves open after an accept takes the next answer. With no answer left,
 * it stays open.
 */
export class FakeQuickPick {
  selectedItems: readonly vs.QuickPickItem[] = [];
  private shownTitle: string | undefined;
  private shownPlaceholder: string | undefined;
  private shownActive: readonly vs.QuickPickItem[] = [];
  private shownItems: readonly vs.QuickPickItem[] = [];
  private isBusy = false;
  private shown: ShownQuickPick | undefined;
  private readonly accepted = new EventEmitter<void>();
  private readonly hidden = new EventEmitter<void>();
  readonly onDidAccept = this.accepted.event;
  readonly onDidHide = this.hidden.event;
  private readonly pickers: ShownQuickPick[];
  private readonly answers: (string | undefined)[];
  private readonly changed: () => void;

  /** `pickers` gets each picker shown, `answers` are the answers of the test, shared by all the pickers, and `changed` is called when what a picker shows changes. */
  constructor(pickers: ShownQuickPick[], answers: (string | undefined)[], changed: () => void) {
    this.pickers = pickers;
    this.answers = answers;
    this.changed = changed;
  }

  get title(): string | undefined {
    return this.shownTitle;
  }

  set title(title: string | undefined) {
    this.shownTitle = title;
    this.update();
  }

  get placeholder(): string | undefined {
    return this.shownPlaceholder;
  }

  set placeholder(placeholder: string | undefined) {
    this.shownPlaceholder = placeholder;
    this.update();
  }

  get activeItems(): readonly vs.QuickPickItem[] {
    return this.shownActive;
  }

  set activeItems(items: readonly vs.QuickPickItem[]) {
    this.shownActive = items;
    this.update();
  }

  get items(): readonly vs.QuickPickItem[] {
    return this.shownItems;
  }

  set items(items: readonly vs.QuickPickItem[]) {
    this.shownItems = items;
    this.update();
  }

  get busy(): boolean {
    return this.isBusy;
  }

  set busy(busy: boolean) {
    this.isBusy = busy;
    this.update();
  }

  show(): void {
    if (this.shown) return;
    this.shown = { title: undefined, placeholder: undefined, items: [], active: undefined, busy: false, answer: undefined, open: true };
    this.pickers.push(this.shown);
    this.update();
  }

  hide(): void {
    if (!this.shown?.open) return;
    this.shown.open = false;
    this.changed();
    this.hidden.fire();
  }

  dispose(): void {
    this.hide();
  }

  /** Writes what the picker shows for the test, and gives it the next answer when it can take one. The answer comes after the code that changed the picker, as a user's would. */
  private update(): void {
    const shown = this.shown;
    if (!shown?.open) return;
    Object.assign(shown, {
      title: this.shownTitle,
      placeholder: this.shownPlaceholder,
      items: this.shownItems.map(({ label, description }) => ({ label, description })),
      active: this.shownActive[0]?.label,
      busy: this.isBusy,
    });
    this.changed();
    queueMicrotask(() => this.answer());
  }

  private answer(): void {
    const shown = this.shown;
    if (!shown?.open || this.answers.length === 0) return;
    const next = this.answers[0];
    if (next !== undefined && this.isBusy) return;
    this.answers.shift();
    if (next === undefined) {
      this.hide();
      return;
    }
    const item = this.shownItems.find(({ label }) => label === next);
    this.selectedItems = item ? [item] : [];
    shown.answer = next;
    this.changed();
    this.accepted.fire();
    // A picker the extension leaves open after the accept takes the next answer, as Enter again would.
    queueMicrotask(() => this.answer());
  }
}
