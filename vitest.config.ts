import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';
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
    include: ['src/**/*.test.ts', 'sim/**/*.test.ts', 'scripts/**/*.test.ts', 'test/**/*.test.ts'],
    // The only place for the time limits of the tests; no test file sets its own.
    // Building the example workspace takes about 85 s on a 2-core machine under load, and more when test files run side by side.
    testTimeout: 300_000,
    hookTimeout: 900_000,
  },
});
