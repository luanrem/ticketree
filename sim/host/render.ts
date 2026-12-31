// Draws a workbench snapshot as HTML. It only draws: every decision about what to show is
// already in the snapshot. Measures and colours come from sim/workbench.css and sim/theme.css.

import { colorVariable, type Action } from './manifest.ts';
import type { InputBoxSnapshot, MessageSnapshot, QuickPickSnapshot, RowSnapshot, StatusItemSnapshot, ViewSnapshot, WorkbenchSnapshot } from './snapshot.ts';

export interface RenderHandlers {
  toggle(view: string, path: string): void;
  run(command: string, args: unknown[]): void;
  answer(index: number, choice: string | undefined): void;
}

export interface RenderOptions {
  /** Rows drawn as if the mouse were over them. */
  hover?: { view: string; path: string }[];
  /** Where the extension's files (such as the activity bar icon) are served from. */
  assetBase?: string;
}

type Child = Node | string | false | undefined;

function el(tag: string, attributes: Record<string, string | false | undefined>, ...children: Child[]): HTMLElement {
  const element = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) {
    if (value !== undefined && value !== false && value !== '') element.setAttribute(name, value);
  }
  for (const child of children) {
    if (child !== undefined && child !== false) element.append(child);
  }
  return element;
}

/** A theme colour id becomes its CSS variable; a CSS colour stays as it is. */
function cssColor(color: string): string {
  if (color === '') return '';
  return /^(#|rgb|hsl)/.test(color) ? color : `var(${colorVariable(color)})`;
}

function codicon(id: string, options: { spin?: boolean; color?: string; className?: string } = {}): HTMLElement {
  const classes = ['codicon', `codicon-${id}`, options.spin ? 'codicon-modifier-spin' : '', options.className ?? ''].filter(Boolean).join(' ');
  const color = cssColor(options.color ?? '');
  return el('span', { class: classes, style: color && `color:${color}`, 'aria-hidden': 'true' });
}

function actionButton(action: Action, handlers: RenderHandlers): HTMLElement {
  const button = action.icon
    ? el('span', { class: 'action', title: action.title, role: 'button', 'data-command': action.command }, codicon(action.icon))
    : el('span', { class: 'action is-text', title: action.title, role: 'button', 'data-command': action.command }, action.title);
  button.addEventListener('click', (event) => {
    event.stopPropagation();
    handlers.run(action.command, []);
  });
  return button;
}

function highlighted(label: string, highlights: [number, number][]): Child[] {
  const parts: Child[] = [];
  let position = 0;
  for (const [start, end] of [...highlights].sort((a, b) => a[0] - b[0])) {
    if (start > position) parts.push(label.slice(position, start));
    parts.push(el('span', { class: 'hl' }, label.slice(start, end)));
    position = end;
  }
  if (position < label.length) parts.push(label.slice(position));
  return parts;
}

function renderRows(view: ViewSnapshot, rows: RowSnapshot[], depth: number, handlers: RenderHandlers, options: RenderOptions): HTMLElement[] {
  return rows.flatMap((row) => {
    const hovered = options.hover?.some((hover) => hover.view === view.id && hover.path === row.path) ?? false;
    const twistie =
      row.collapsible === 'none'
        ? el('span', { class: 'twistie' })
        : codicon(row.collapsible === 'expanded' ? 'chevron-down' : 'chevron-right', { className: 'twistie' });
    const labelColor = cssColor(row.labelColor);
    const element = el(
      'div',
      {
        class: ['row', hovered && 'is-hover', row.selected && 'is-selected'].filter(Boolean).join(' '),
        style: `--depth:${depth}`,
        title: row.tooltip,
        role: 'treeitem',
        'data-view': view.id,
        'data-path': row.path,
        'data-context': row.contextValue,
        'aria-expanded': row.collapsible === 'none' ? undefined : String(row.collapsible === 'expanded'),
      },
      twistie,
      row.icon !== '' && codicon(row.icon, { spin: row.iconSpin, color: row.iconColor, className: 'row-icon' }),
      el('span', { class: 'row-label', style: labelColor && `color:${labelColor}` }, ...highlighted(row.label, row.highlights)),
      row.description !== '' && el('span', { class: 'row-description' }, row.description),
      row.actions.length > 0 && el('span', { class: 'row-actions' }, ...row.actions.map((action) => actionButton(action, handlers))),
      row.badge !== '' && el('span', { class: 'row-badge', style: labelColor && `color:${labelColor}` }, row.badge),
    );
    element.addEventListener('click', () => {
      if (row.collapsible !== 'none') handlers.toggle(view.id, row.path);
      if (row.command !== '') handlers.run(row.command, row.commandArguments);
    });
    return [element, ...renderRows(view, row.children, depth + 1, handlers, options)];
  });
}

function renderView(view: ViewSnapshot, handlers: RenderHandlers, options: RenderOptions): HTMLElement {
  const body = el('div', { class: 'view-body', role: 'tree' });
  // A view with no provider shows its welcome content when the manifest has some that applies (`shouldShowWelcome` of the TreeViewPane).
  if (!view.registered && view.welcome.length === 0) {
    body.append(el('p', { class: 'view-note is-missing' }, 'There is no data provider registered that can provide view data.'));
  } else if (view.rows.length > 0) {
    body.append(...renderRows(view, view.rows, 0, handlers, options));
  } else if (view.message !== '') {
    body.append(el('p', { class: 'view-note' }, view.message));
  } else {
    for (const line of view.welcome) {
      if (line.command === undefined) {
        body.append(el('p', { class: 'view-note' }, line.text));
        continue;
      }
      const command = line.command;
      const button = el('span', { class: 'view-button', role: 'button', 'data-command': command }, line.text);
      button.addEventListener('click', () => handlers.run(command, []));
      body.append(button);
    }
  }
  return el(
    'section',
    { class: 'view', 'data-view': view.id },
    el(
      'header',
      { class: 'view-header' },
      codicon('chevron-down', { className: 'twistie' }),
      el('span', { class: 'view-name' }, view.name),
      view.description !== '' && el('span', { class: 'view-description' }, view.description),
      el('span', { class: 'view-actions' }, ...view.titleActions.map((action) => actionButton(action, handlers))),
    ),
    // The bar of progress sits on the top edge of the body, as in VS Code, and takes no room: the rows do not move when it comes and goes.
    view.progress && el('div', { class: 'view-progress', role: 'progressbar', 'aria-label': 'In progress' }),
    body,
  );
}

function renderStatusItem(item: StatusItemSnapshot, handlers: RenderHandlers): HTMLElement {
  const color = cssColor(item.color);
  const element = el(
    'div',
    { class: 'status-item', title: item.tooltip, style: color && `color:${color}`, 'data-status': item.id },
    ...item.parts.map((part) => (part.kind === 'icon' ? codicon(part.id, { spin: part.spin }) : el('span', {}, part.text))),
  );
  if (item.command !== '') element.addEventListener('click', () => handlers.run(item.command, []));
  return element;
}

const SEVERITY_ICON = { info: 'info', warning: 'warning', error: 'error' } as const;

function messageButtons(message: MessageSnapshot, handlers: RenderHandlers, withCancel: boolean): HTMLElement {
  const buttons = message.buttons.map((label, index) => {
    const button = el('span', { class: index === 0 ? 'message-button is-primary' : 'message-button', role: 'button' }, label);
    button.addEventListener('click', () => handlers.answer(message.index, label));
    return button;
  });
  if (withCancel) {
    const cancel = el('span', { class: 'message-button', role: 'button' }, 'Cancel');
    cancel.addEventListener('click', () => handlers.answer(message.index, undefined));
    buttons.unshift(cancel);
  }
  return el('div', { class: 'message-buttons' }, ...buttons);
}

function renderToast(message: MessageSnapshot, handlers: RenderHandlers): HTMLElement {
  return el(
    'div',
    { class: `toast is-${message.severity}`, role: 'status' },
    el('div', { class: 'toast-text' }, codicon(SEVERITY_ICON[message.severity]), el('span', {}, message.text)),
    message.buttons.length > 0 && messageButtons(message, handlers, false),
  );
}

function renderDialog(message: MessageSnapshot, handlers: RenderHandlers): HTMLElement {
  return el(
    'div',
    { class: 'overlay' },
    el(
      'div',
      { class: `dialog is-${message.severity}`, role: 'dialog' },
      codicon(SEVERITY_ICON[message.severity]),
      el(
        'div',
        {},
        el('div', { class: 'dialog-title' }, message.text),
        message.detail !== '' && el('div', { class: 'dialog-detail' }, message.detail),
      ),
      messageButtons(message, handlers, true),
    ),
  );
}

/** The box to check of an item of a picker of many items, or of the header, which checks them all: with the check mark when it is checked. */
function checkbox(checked: boolean, label: string): HTMLElement {
  return el('span', { class: checked ? 'quick-input-checkbox is-checked' : 'quick-input-checkbox', role: 'checkbox', 'aria-checked': String(checked), 'aria-label': label }, checked && codicon('check'));
}

/**
 * The picker at the top of the window: the title, the box with the help text, the bar of the busy indicator, which the capture shows still, and the items, with the one marked.
 * A picker of many items has, as VS Code draws it, the box that checks them all before the box of the text, the count of the checked items and `OK` after it, and a box to
 * check before each item.
 */
function renderQuickPick(quickPick: QuickPickSnapshot): HTMLElement {
  const box = el('div', { class: 'quick-input-box' }, el('span', { class: 'quick-input-placeholder' }, quickPick.placeholder));
  return el(
    'div',
    { class: 'quick-input', role: 'dialog', 'aria-label': quickPick.title },
    quickPick.title !== '' && el('div', { class: 'quick-input-title' }, quickPick.title),
    quickPick.canSelectMany
      ? el(
          'div',
          { class: 'quick-input-header is-many' },
          checkbox(quickPick.items.length > 0 && quickPick.checked.length === quickPick.items.length, 'Toggle all'),
          box,
          el('span', { class: 'quick-input-count' }, `${quickPick.checked.length} Selected`),
          el('span', { class: 'message-button is-primary quick-input-ok', role: 'button' }, 'OK'),
        )
      : el('div', { class: 'quick-input-header' }, box),
    quickPick.busy && el('div', { class: 'quick-input-progress', role: 'progressbar', 'aria-label': 'In progress' }),
    quickPick.items.length > 0 &&
      el(
        'div',
        { class: 'quick-input-list', role: 'listbox', 'aria-multiselectable': quickPick.canSelectMany && 'true' },
        ...quickPick.items.map((item) => {
          const marked = item.label === quickPick.active;
          return el(
            'div',
            { class: marked ? 'quick-input-item is-active' : 'quick-input-item', role: 'option', 'aria-selected': String(marked) },
            quickPick.canSelectMany && checkbox(quickPick.checked.includes(item.label), item.label),
            el('span', { class: 'quick-input-label' }, item.label),
            item.description !== '' && el('span', { class: 'quick-input-description' }, item.description),
          );
        }),
      ),
  );
}

/**
 * The box of text at the top of the window, in the frame of the picker: the title, the field with the text typed (or, with none, its placeholder), the help text under it and, under
 * that, the message of validation with the border of its severity.
 */
function renderInputBox(box: InputBoxSnapshot): HTMLElement {
  const field = el('div', { class: 'quick-input-box' }, box.text !== '' ? el('span', { class: 'quick-input-text' }, box.text) : el('span', { class: 'quick-input-placeholder' }, box.placeholder));
  return el(
    'div',
    { class: 'quick-input', role: 'dialog', 'aria-label': box.title },
    box.title !== '' && el('div', { class: 'quick-input-title' }, box.title),
    el('div', { class: 'quick-input-header' }, field),
    box.prompt !== '' && el('div', { class: 'quick-input-prompt' }, box.prompt),
    box.message !== undefined && el('div', { class: `quick-input-validation is-${box.message.severity}`, role: 'alert' }, box.message.text),
  );
}

/** Replaces the content of `root` with the drawing of `snapshot`. */
export function renderWorkbench(root: HTMLElement, snapshot: WorkbenchSnapshot, handlers: RenderHandlers, options: RenderOptions = {}): void {
  const active = snapshot.containers[0];

  const activity = el(
    'div',
    { class: 'wb-activity' },
    ...snapshot.containers.map((container, index) =>
      el(
        'div',
        { class: index === 0 ? 'ab-item is-active' : 'ab-item', title: container.title, 'data-container': container.id },
        /^[a-z0-9-]+$/.test(container.icon)
          ? codicon(container.icon)
          : el('span', { class: 'ab-mask', style: `--icon:url("${options.assetBase ?? ''}${container.icon}")` }),
        container.badge > 0 && el('span', { class: 'ab-badge' }, String(container.badge)),
      ),
    ),
  );

  const sidebar = el(
    'div',
    { class: 'wb-sidebar' },
    el('div', { class: 'sb-title' }, active?.title ?? ''),
    ...(active?.views ?? []).map((view) => renderView(view, handlers, options)),
  );

  const editor = el(
    'div',
    { class: 'wb-editor' },
    el(
      'div',
      { class: 'tabs', role: 'tablist' },
      ...snapshot.tabs.map((tab) => {
        const color = cssColor(tab.labelColor);
        return el(
          'div',
          { class: tab.active ? 'tab is-active' : 'tab', role: 'tab', title: tab.path, 'data-path': tab.path },
          tab.locked && codicon('lock', { className: 'tab-lock' }),
          el('span', { class: 'tab-label', style: color && `color:${color}` }, tab.label),
          tab.badge !== '' && el('span', { class: 'tab-badge', style: color && `color:${color}` }, tab.badge),
        );
      }),
    ),
  );

  const status = el(
    'div',
    { class: 'wb-status' },
    el('div', { class: 'status-left' }, ...snapshot.statusLeft.map((item) => renderStatusItem(item, handlers))),
    el('div', { class: 'status-right' }, ...snapshot.statusRight.map((item) => renderStatusItem(item, handlers))),
  );

  const toasts = snapshot.messages.filter((message) => !message.modal);
  const dialog = snapshot.messages.find((message) => message.modal);

  root.replaceChildren(
    activity,
    sidebar,
    editor,
    status,
    ...(snapshot.quickPick ? [renderQuickPick(snapshot.quickPick)] : snapshot.inputBox ? [renderInputBox(snapshot.inputBox)] : []),
    ...(toasts.length > 0 ? [el('div', { class: 'toasts' }, ...toasts.map((message) => renderToast(message, handlers)))] : []),
    ...(dialog ? [renderDialog(dialog, handlers)] : []),
  );
}
