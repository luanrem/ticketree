// The decorations of the addresses, kept as VS Code keeps them: each provider is asked once for an address, and again only for the
// addresses its `onDidChangeFileDecorations` brings, or for all of them when the event brings none. A change the provider does not tell
// stays out of the screen, as in VS Code. A provider that throws or rejects gives no decoration that time, and the failure is not kept:
// the next time, it is asked again, as in VS Code. Several providers for one address: the first one that gives a decoration wins; merging them is not imitated.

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
      const asking = new Promise<vs.FileDecoration | null | undefined>((resolve) => {
        resolve(provider.provideFileDecoration(uri, noCancellation));
      }).catch(() => {
        if (kept.get(key) === asking) kept.delete(key);
        return undefined;
      });
      asked = asking;
      kept.set(key, asked);
    }
    const decoration = await asked;
    if (decoration) return decoration;
  }
  return undefined;
}

/** What every provider gives the address when it is asked now, in the order they were registered, past the kept decorations. */
export async function askDecorations(uri: vs.Uri): Promise<(vs.FileDecoration | null | undefined)[]> {
  const decorations: (vs.FileDecoration | null | undefined)[] = [];
  for (const provider of state.decorationProviders.keys()) decorations.push(await provider.provideFileDecoration(uri, noCancellation));
  return decorations;
}

/** The addresses, as text, that the events of every provider bring from now on. An event with no address brings none. */
export function listenToChangedAddresses(): string[] {
  const changed: string[] = [];
  for (const provider of state.decorationProviders.keys()) {
    provider.onDidChangeFileDecorations?.((change) => {
      for (const uri of Array.isArray(change) ? change : [change]) if (uri !== undefined) changed.push(uri.toString());
    });
  }
  return changed;
}
