import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';
import { withoutPaperclipLauncher } from './scripts/direct-git.ts';
import { exampleWorkspaceVitePlugin } from './scripts/example-workspace.ts';

// In tests, `import ... from 'vscode'` resolves to the imitation in sim/vscode.
export default defineConfig({
  plugins: [exampleWorkspaceVitePlugin()],
  resolve: {
    alias: {
      vscode: fileURLToPath(new URL('./sim/vscode/index.ts', import.meta.url)),
    },
  },
  test: {
    // The tests call the real git, not the Paperclip launcher: it is slow and drops the fixed author and dates of the example workspace.
    env: { PATH: withoutPaperclipLauncher(process.env.PATH) },
    include: ['src/**/*.test.ts', 'sim/**/*.test.ts', 'scripts/**/*.test.ts', 'test/**/*.test.ts'],
    // The only place for the time limits of the tests; no test file sets its own.
    // Each is 5 times the slowest one measured, rounded up to the minute. Slowest test: 8.1 s in a Paperclip run on a 2-core machine,
    // 6.2 s on the GitHub check (turn-off.test.ts). Slowest hook: 1.6 s in the Paperclip run (a beforeAll that builds the example
    // workspace); the GitHub log gives no hook times, but no test file there takes more than 7.2 s with its hooks.
    // A vi.waitFor inside a test waits less than these limits, so that its failure shows the last error of the expect, not "timed out".
    testTimeout: 60_000,
    hookTimeout: 60_000,
  },
});
