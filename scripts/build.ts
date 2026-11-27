// Builds the extension and the simulator page. Run with `pnpm build`.

import { build } from 'esbuild';
import { cp, mkdir, rm } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { exampleWorkspaceEsbuildPlugin } from './example-workspace.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');

/** dist/extension.cjs: what VS Code loads. `vscode` stays external, VS Code provides it. */
export async function buildExtension(): Promise<string> {
  const outfile = join(dist, 'extension.cjs');
  await build({
    entryPoints: [join(root, 'src/extension.ts')],
    outfile,
    bundle: true,
    platform: 'node',
    format: 'cjs',
    target: 'node20',
    external: ['vscode'],
    sourcemap: true,
    logLevel: 'warning',
  });
  return outfile;
}

/** dist/sim/: a static page. Here `vscode` is the imitation in sim/vscode. */
export async function buildSimulator(): Promise<string> {
  const out = join(dist, 'sim');
  await rm(out, { recursive: true, force: true });
  await mkdir(out, { recursive: true });
  await build({
    entryPoints: [join(root, 'sim/main.ts'), join(root, 'sim/styles.css')],
    outdir: out,
    bundle: true,
    platform: 'browser',
    format: 'esm',
    target: 'es2022',
    alias: { vscode: join(root, 'sim/vscode/index.ts') },
    plugins: [exampleWorkspaceEsbuildPlugin()],
    sourcemap: true,
    logLevel: 'warning',
  });
  await cp(join(root, 'sim/index.html'), join(out, 'index.html'));
  await cp(join(root, 'media'), join(out, 'media'), { recursive: true });
  const codicons = join(root, 'node_modules/@vscode/codicons/dist');
  await cp(join(codicons, 'codicon.css'), join(out, 'codicon.css'));
  await cp(join(codicons, 'codicon.ttf'), join(out, 'codicon.ttf'));
  return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await buildExtension();
  await buildSimulator();
  console.log('Built dist/extension.cjs and dist/sim/');
}
