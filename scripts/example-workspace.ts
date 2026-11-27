// The example Stories folder (fixtures/workspace/) as a module for code that cannot read the disk:
// the simulator runs in a browser, and its tests should see the same files it draws.
// `import files from 'virtual:example-workspace'` gives every file as `path -> text`, with paths
// relative to fixtures/workspace (`z-tickets/ACME-100/ticket.md`). Vitest and esbuild both load it
// from here, so they cannot disagree.

import type { Plugin } from 'esbuild';
import { readdir, readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const EXAMPLE_WORKSPACE_MODULE = 'virtual:example-workspace';

const folder = join(dirname(fileURLToPath(import.meta.url)), '..', 'fixtures', 'workspace');

async function readFiles(directory: string, prefix: string, into: Record<string, string>): Promise<void> {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = prefix === '' ? entry.name : `${prefix}/${entry.name}`;
    if (entry.isDirectory()) await readFiles(join(directory, entry.name), path, into);
    else into[path] = await readFile(join(directory, entry.name), 'utf8');
  }
}

/** The source of the virtual module: a default export with every file. */
export async function exampleWorkspaceSource(): Promise<string> {
  const files: Record<string, string> = {};
  await readFiles(folder, '', files);
  return `export default ${JSON.stringify(files)};`;
}

/** The plugin for Vitest (Vite). */
export function exampleWorkspaceVitePlugin(): { name: string; resolveId(id: string): string | undefined; load(id: string): Promise<string | undefined> } {
  const resolved = `\0${EXAMPLE_WORKSPACE_MODULE}`;
  return {
    name: 'example-workspace',
    resolveId: (id) => (id === EXAMPLE_WORKSPACE_MODULE ? resolved : undefined),
    load: async (id) => (id === resolved ? await exampleWorkspaceSource() : undefined),
  };
}

/** The plugin for esbuild. */
export function exampleWorkspaceEsbuildPlugin(): Plugin {
  return {
    name: 'example-workspace',
    setup(build) {
      build.onResolve({ filter: /^virtual:example-workspace$/ }, () => ({ path: EXAMPLE_WORKSPACE_MODULE, namespace: 'example-workspace' }));
      build.onLoad({ filter: /.*/, namespace: 'example-workspace' }, async () => ({ contents: await exampleWorkspaceSource(), loader: 'js' }));
    },
  };
}
