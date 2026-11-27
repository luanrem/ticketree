import type * as vscode from 'vscode';

/**
 * Wires the extension to VS Code. Features register their views, commands and items here.
 *
 * It takes everything it needs as arguments, so the simulator can call it with example data
 * and the imitation of vscode. The first feature adds a second argument with the ports.
 */
export function start(_context: vscode.ExtensionContext): void {
  // No feature yet.
}
