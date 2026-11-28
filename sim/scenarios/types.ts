import type { Manifest } from '../host/manifest.ts';

export interface Scenario {
  /** Also the name of the image file: lowercase letters, digits and hyphens. */
  id: string;
  /** What the button in the simulator's toolbar says. */
  title: string;
  /** The manifest the workbench reads. Leave it out to use the extension's own package.json. */
  manifest?: Manifest;
  /** Sets the stage and starts the extension against the imitation of vscode. */
  setup(): void | Promise<void>;
  /** Rows drawn as if the mouse were over them, to show their buttons. */
  hover?: { view: string; path: string }[];
  /** Rows that start closed and are drawn open, as if the user had opened them. A row the scenario lists that starts open would be drawn closed. */
  opened?: { view: string; path: string }[];
}

/** The rows the scenario opens, written as the simulator keeps the rows a user toggled: `viewId:path` (sim/host/snapshot.ts, `toggled`). */
export function openedRows(scenario: Scenario): string[] {
  return (scenario.opened ?? []).map(({ view, path }) => `${view}:${path}`);
}
