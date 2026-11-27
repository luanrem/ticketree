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
}
