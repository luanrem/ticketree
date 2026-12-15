// The picker of `window.createQuickPick`, with only what the Start and the First run use: the title, the help text, the items with their descriptions, the item marked, the busy
// indicator, accepting and hiding, and, for a picker of many items, the items checked and whether clicking outside closes it. The user is played by the answers a test gives
// (`host.answerQuickPicks`).

import type * as vs from 'vscode';
import { EventEmitter } from './events.ts';

/** The answer of a user who clicks outside the picker: it hides the picker, unless the extension set `ignoreFocusOut`. */
export const CLICK_OUTSIDE = Symbol('click outside');

/**
 * What the test answers a picker: the label of the item accepted with Enter, the labels of the items left checked when a picker of many items is accepted, undefined for Esc,
 * or a click outside.
 */
export type QuickPickAnswer = string | readonly string[] | undefined | typeof CLICK_OUTSIDE;

/** What a picker shows, as the test reads it, and how it was closed. */
export interface ShownQuickPick {
  title: string | undefined;
  placeholder: string | undefined;
  items: { label: string; description: string | undefined }[];
  /** The label of the item the extension marked (`activeItems`); undefined when it marked none. */
  active: string | undefined;
  busy: boolean;
  /** A picker of many items (`canSelectMany`), whose items have a box to check. */
  canSelectMany: boolean;
  /** Clicking outside does not close it (`ignoreFocusOut`). */
  ignoreFocusOut: boolean;
  /** The labels of the items checked (`selectedItems`) of a picker of many items, in the order of the items. */
  checked: string[];
  /** The label of the item accepted, or the labels checked at the accept of a picker of many items, as the test answered it; undefined while open, or when it was hidden with Esc. */
  answer: string | readonly string[] | undefined;
  open: boolean;
}

/**
 * A picker. It shows nothing until `show`. Once shown it takes the next answer of `answers`: undefined is Esc, which hides it, busy or not; a label is Enter on that item,
 * which waits until the picker is not busy and then puts the item in `selectedItems` and fires `onDidAccept`, as VS Code does; it does not hide by itself. A label that no item
 * has is accepted with nothing selected, as Enter on a filter that matches nothing. A list of labels is the user leaving those items checked, and no other, and accepting, as on
 * a picker of many items. A click outside hides it, unless `ignoreFocusOut` is set: then it stays open and takes the next answer. A picker the extension leaves open after an
 * accept takes the next answer. With no answer left, it stays open.
 */
export class FakeQuickPick {
  canSelectMany = false;
  ignoreFocusOut = false;
  private shownSelected: readonly vs.QuickPickItem[] = [];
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
  private readonly answers: QuickPickAnswer[];
  private readonly changed: () => void;

  /** `pickers` gets each picker shown, `answers` are the answers of the test, shared by all the pickers, and `changed` is called when what a picker shows changes. */
  constructor(pickers: ShownQuickPick[], answers: QuickPickAnswer[], changed: () => void) {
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

  /** The items checked of a picker of many items, which the extension sets to check them; or the item accepted. */
  get selectedItems(): readonly vs.QuickPickItem[] {
    return this.shownSelected;
  }

  set selectedItems(items: readonly vs.QuickPickItem[]) {
    this.shownSelected = items;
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
    this.shown = { title: undefined, placeholder: undefined, items: [], active: undefined, busy: false, canSelectMany: false, ignoreFocusOut: false, checked: [], answer: undefined, open: true };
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
      canSelectMany: this.canSelectMany,
      ignoreFocusOut: this.ignoreFocusOut,
      checked: this.canSelectMany ? this.shownItems.filter((item) => this.shownSelected.includes(item)).map(({ label }) => label) : [],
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
    if (next === CLICK_OUTSIDE) {
      if (this.ignoreFocusOut) queueMicrotask(() => this.answer());
      else this.hide();
      return;
    }
    const labels: readonly string[] = typeof next === 'string' ? [next] : next;
    this.shownSelected = this.shownItems.filter(({ label }) => labels.includes(label));
    Object.assign(shown, { answer: next, checked: this.canSelectMany ? this.shownSelected.map(({ label }) => label) : [] });
    this.changed();
    this.accepted.fire();
    // A picker the extension leaves open after the accept takes the next answer, as Enter again would.
    queueMicrotask(() => this.answer());
  }
}
