import { SYNC_ALL } from './sync-repos.ts';

/**
 * The notice a command of Ticketree shows while the workspace is not trusted (DESIGN.md C11): the sentence of the three views, and the button that opens the
 * trust screen of VS Code, as the button of the views does.
 */
export const RESTRICTED_MODE_NOTICE = {
  text: 'Ticketree is off in Restricted Mode.',
  button: 'Manage Workspace Trust',
  /** The command of VS Code itself that the button calls. */
  buttonCommand: 'workbench.trust.manage',
} as const;

/**
 * The commands that answer with the notice while the workspace is not trusted: the ones VS Code still shows then, in the palette or as a button, so that a click
 * never ends in VS Code saying the command was not found. Once the trust is granted, they do what they always do.
 */
export const RESTRICTED_MODE_COMMANDS: readonly string[] = [SYNC_ALL.command];
