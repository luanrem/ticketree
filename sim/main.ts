// The simulator page: a toolbar to pick a scenario and a theme, and the simulated window.
// `pnpm shot` drives this same toolbar, so every scenario listed here ends up in an image.

import * as vscode from 'vscode';
import extensionManifest from '../package.json';
import { contributedColors, type Manifest, type Theme } from './host/manifest.ts';
import { renderWorkbench } from './host/render.ts';
import { collectWorkbench } from './host/snapshot.ts';
import { scenarios } from './scenarios/index.ts';
import { openedRows, type Scenario } from './scenarios/types.ts';
import { host } from './vscode/host.ts';

const THEMES: Theme[] = ['dark', 'light'];

function must<T>(value: T | null | undefined, what: string): T {
  if (value === null || value === undefined) throw new Error(`The simulator page has no ${what}`);
  return value;
}

const toolbar = must(document.getElementById('toolbar'), 'toolbar');
const workbench = must(document.getElementById('workbench'), 'workbench');
const toggled = new Set<string>();

let current: Scenario = must(scenarios[0], 'scenario');
let theme: Theme = 'dark';
let appliedColors: string[] = [];
let renderQueued = false;

function manifestOf(scenario: Scenario): Manifest {
  return scenario.manifest ?? (extensionManifest);
}

function applyTheme(): void {
  document.documentElement.dataset.theme = theme;
  for (const name of appliedColors) workbench.style.removeProperty(name);
  const colors = contributedColors(manifestOf(current), theme);
  for (const [name, value] of Object.entries(colors)) workbench.style.setProperty(name, value);
  appliedColors = Object.keys(colors);
  for (const button of toolbar.querySelectorAll<HTMLElement>('[data-theme-option]')) {
    button.setAttribute('aria-pressed', String(button.dataset.themeOption === theme));
  }
}

async function render(): Promise<void> {
  const snapshot = await collectWorkbench(manifestOf(current), { toggled });
  renderWorkbench(
    workbench,
    snapshot,
    {
      toggle: (view, path) => {
        const key = `${view}:${path}`;
        if (!toggled.delete(key)) toggled.add(key);
        queueRender();
      },
      run: (command, args) => {
        void Promise.resolve(vscode.commands.executeCommand(command, ...args)).catch((error: unknown) => console.error(error));
      },
      answer: (index, choice) => {
        const message = host.messages[index];
        if (message) host.answer(message, choice);
      },
    },
    current.hover ? { hover: current.hover } : {},
  );
}

/** Draws again after the current burst of changes. While a drawing is pending, the body says so. */
function queueRender(): void {
  if (renderQueued) return;
  renderQueued = true;
  document.body.dataset.pending = '1';
  setTimeout(() => {
    renderQueued = false;
    void render().finally(() => {
      if (!renderQueued) document.body.dataset.pending = '';
    });
  }, 0);
}

async function open(scenario: Scenario): Promise<void> {
  document.body.dataset.ready = '';
  current = scenario;
  toggled.clear();
  for (const key of openedRows(scenario)) toggled.add(key);
  host.reset();
  host.loadConfigurationDefaults(manifestOf(scenario));
  for (const button of toolbar.querySelectorAll<HTMLElement>('[data-scenario]')) {
    button.setAttribute('aria-pressed', String(button.dataset.scenario === scenario.id));
  }
  applyTheme();
  await scenario.setup();
  await render();
  document.body.dataset.ready = scenario.id;
}

function button(label: string, attribute: string, value: string, onClick: () => void): HTMLButtonElement {
  const element = document.createElement('button');
  element.type = 'button';
  element.textContent = label;
  element.setAttribute(attribute, value);
  element.setAttribute('aria-pressed', 'false');
  element.addEventListener('click', onClick);
  return element;
}

const scenarioGroup = document.createElement('div');
scenarioGroup.className = 'group';
for (const scenario of scenarios) {
  scenarioGroup.append(button(scenario.title, 'data-scenario', scenario.id, () => void open(scenario)));
}

const themeGroup = document.createElement('div');
themeGroup.className = 'group';
for (const option of THEMES) {
  themeGroup.append(
    button(option, 'data-theme-option', option, () => {
      theme = option;
      applyTheme();
    }),
  );
}

toolbar.append(scenarioGroup, themeGroup);
host.onDidChange(queueRender);
void open(current);
