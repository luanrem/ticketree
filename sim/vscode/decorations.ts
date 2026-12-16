// The decorations of the addresses, kept as VS Code keeps them: each provider is asked once for an address, and again only for the
// addresses its `onDidChangeFileDecorations` brings, or for all of them when the event brings none. A change the provider does not tell
// stays out of the screen, as in VS Code. Several providers for one address: the first one that gives a decoration wins; merging them is not imitated.

import type * as vs from 'vscode';
import { state } from './state.ts';

const noCancellation = {
  isCancellationRequested: false,
  onCancellationRequested: () => ({ dispose: () => undefined }),
} as unknown as vs.CancellationToken;

/** Keeps the provider and forgets what it gave for the addresses its event brings. Returns what takes it out. */
export function keepDecorations(provider: vs.FileDecorationProvider): () => void {
  const kept = new Map<string, Promise<vs.FileDecoration | null | undefined>>();
  state.decorationProviders.set(provider, kept);
  const listening = provider.onDidChangeFileDecorations?.((change) => {
    if (change === undefined) kept.clear();
    else for (const uri of Array.isArray(change) ? change : [change]) kept.delete(uri.toString());
    state.changed.fire();
  });
  return () => {
    listening?.dispose();
    state.decorationProviders.delete(provider);
  };
}

/** The decoration the window shows for the address: the kept one of each provider, or what the provider gives when it is asked. */
export async function decorationOf(uri: vs.Uri): Promise<vs.FileDecoration | undefined> {
  for (const [provider, kept] of state.decorationProviders) {
    const key = uri.toString();
    let asked = kept.get(key);
    if (!asked) {
      asked = Promise.resolve(provider.provideFileDecoration(uri, noCancellation));
      kept.set(key, asked);
    }
    const decoration = await asked;
    if (decoration) return decoration;
  }
  return undefined;
}
