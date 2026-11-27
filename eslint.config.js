import js from '@eslint/js';
import tseslint from 'typescript-eslint';

// Node built-ins, with and without the `node:` prefix.
const nodeBuiltins = ['node:*', 'fs', 'fs/*', 'path', 'os', 'child_process', 'url', 'util', 'crypto', 'http', 'https', 'stream', 'events'];

const noImports = (paths, patterns, message) => ({
  'no-restricted-imports': ['error', { paths: paths.map((name) => ({ name, message })), patterns: [{ group: patterns, message }] }],
});

export default tseslint.config(
  { ignores: ['dist/**', 'shots/**', '.sandbox/**', 'node_modules/**'] },
  js.configs.recommended,
  ...tseslint.configs.recommendedTypeChecked,
  {
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    rules: {
      '@typescript-eslint/consistent-type-imports': 'error',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
      eqeqeq: ['error', 'always'],
    },
  },
  { files: ['**/*.js', '**/*.mjs'], ...tseslint.configs.disableTypeChecked },

  // The three layers (docs/adr/0003). The linter enforces the direction of the imports.
  {
    files: ['src/core/**/*.ts'],
    ignores: ['**/*.test.ts'],
    rules: noImports(
      ['vscode'],
      [...nodeBuiltins, '**/node/**', '**/vscode/**', '**/sim/**'],
      'src/core is pure: no vscode, no Node, no adapters. Ask for what you need through a port.',
    ),
  },
  {
    files: ['src/node/**/*.ts'],
    ignores: ['**/*.test.ts'],
    rules: noImports(['vscode'], ['**/vscode/**', '**/sim/**'], 'src/node talks to disk, git and gh. It never imports vscode.'),
  },
  {
    files: ['src/vscode/**/*.ts'],
    ignores: ['**/*.test.ts'],
    rules: noImports([], [...nodeBuiltins, '**/node/**', '**/sim/**'], 'src/vscode also runs in the simulator, in a browser: no Node and no adapters.'),
  },
  {
    files: ['sim/**/*.ts'],
    ignores: ['**/*.test.ts'],
    rules: noImports([], [...nodeBuiltins, '**/src/node/**'], 'The simulator runs in a browser: no Node and no adapters.'),
  },
  {
    // The imitation of the vscode module mirrors an API full of `any`.
    files: ['sim/vscode/**/*.ts'],
    rules: {
      '@typescript-eslint/no-explicit-any': 'off',
      '@typescript-eslint/no-unsafe-argument': 'off',
      '@typescript-eslint/no-unsafe-assignment': 'off',
      '@typescript-eslint/no-unsafe-return': 'off',
      '@typescript-eslint/no-unsafe-call': 'off',
      '@typescript-eslint/no-unsafe-member-access': 'off',
    },
  },
);
