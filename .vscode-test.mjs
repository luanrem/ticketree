import { defineConfig } from '@vscode/test-cli';
import process from 'node:process';

// The test inside VS Code. `pnpm test:vscode` (scripts/test-in-vscode.ts) builds what this reads and sets the workspace.
export default defineConfig({
  files: 'dist/test-in-vscode/*.test.cjs',
  // The example workspace the script builds in a temporary folder.
  workspaceFolder: process.env.TICKETREE_TEST_WORKSPACE,
  // The user folder the script builds, with `editor.formatOnSave` on. Without it VS Code uses a shared one in .vscode-test/.
  launchArgs: process.env.TICKETREE_TEST_USER_DATA ? [`--user-data-dir=${process.env.TICKETREE_TEST_USER_DATA}`] : [],
  mocha: { ui: 'tdd', timeout: 60_000 },
});
