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
    testTimeout: 30_000,
    // Building the sandbox in a beforeAll takes about 30 s on a slow machine, and more when tests run side by side.
    hookTimeout: 120_000,
  },
});
