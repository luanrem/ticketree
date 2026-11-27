import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

// In tests, `import ... from 'vscode'` resolves to the imitation in sim/vscode.
export default defineConfig({
  resolve: {
    alias: {
      vscode: fileURLToPath(new URL('./sim/vscode/index.ts', import.meta.url)),
    },
  },
  test: {
    include: ['src/**/*.test.ts', 'sim/**/*.test.ts', 'scripts/**/*.test.ts', 'test/**/*.test.ts'],
    testTimeout: 30_000,
  },
});
