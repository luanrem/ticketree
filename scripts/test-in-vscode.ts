// Runs the test inside a real VS Code. Run with `pnpm test:vscode`; it is not part of `pnpm test`, because it
// downloads VS Code. On Linux without a screen, run it as `xvfb-run -a pnpm test:vscode`.
//
// It builds the extension, builds the example workspace in a temporary folder, bundles the test, and hands over to
// `vscode-test` (@vscode/test-cli), which reads .vscode-test.mjs.

import { build } from 'esbuild';
import { spawn } from 'node:child_process';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildExtension } from './build.ts';
import { buildSandbox } from './sandbox.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

/** dist/test-in-vscode/: VS Code loads the test as CommonJS, and its Node cannot run TypeScript. */
async function buildTest(): Promise<void> {
  await build({
    entryPoints: [join(root, 'test-in-vscode/stories.test.ts')],
    outdir: join(root, 'dist/test-in-vscode'),
    outExtension: { '.js': '.cjs' },
    bundle: true,
    platform: 'node',
    format: 'cjs',
    target: 'node20',
    external: ['vscode'],
    sourcemap: true,
    logLevel: 'warning',
  });
}

/**
 * A VS Code user folder with `editor.formatOnSave` on, which is how the owner's window was when the settings file stayed
 * unsaved (feature 07). It lives here and not in the sandbox, so `pnpm sandbox` keeps building the same workspace.
 */
async function buildUserData(folder: string): Promise<string> {
  await mkdir(join(folder, 'User'), { recursive: true });
  await writeFile(join(folder, 'User/settings.json'), `${JSON.stringify({ 'editor.formatOnSave': true }, null, 2)}\n`);
  return folder;
}

function runVscodeTest(workspace: string, userData: string): Promise<number> {
  return new Promise((resolve, reject) => {
    const child = spawn('pnpm', ['exec', 'vscode-test'], {
      cwd: root,
      stdio: 'inherit',
      env: { ...process.env, TICKETREE_TEST_WORKSPACE: workspace, TICKETREE_TEST_USER_DATA: userData },
    });
    child.on('error', reject);
    child.on('close', (code) => resolve(code ?? 1));
  });
}

// Not in the project's .sandbox/: that one may be the one the owner is looking at.
const temporary = await mkdtemp(join(tmpdir(), 'ticketree-vscode-test-'));
try {
  await buildExtension();
  await buildTest();
  const sandbox = await buildSandbox(join(temporary, 'sandbox'));
  const userData = await buildUserData(join(temporary, 'user-data'));
  process.exitCode = await runVscodeTest(sandbox.workspace, userData);
} finally {
  await rm(temporary, { recursive: true, force: true });
}
