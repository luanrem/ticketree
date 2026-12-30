import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

const CORE = import.meta.dirname;

/**
 * The modules a cycle must not go through. `first-line.ts` and `output-lines.ts` are the pieces that nearly every module of the core imports, so a cycle through one of them reaches almost
 * everything. The other four are the group of the Stories, whose reading `stories.ts` makes with the files of `primary-repos.ts` and `pr-branches.ts`, and whose worktrees `pr-watch.ts` takes: a
 * cycle among them would make the order in which they are loaded matter.
 */
const ROOTS = ['first-line.ts', 'output-lines.ts', 'stories.ts', 'primary-repos.ts', 'pr-branches.ts', 'pr-watch.ts'];

/** The relative addresses that a text of code imports, as they are written, in the order they come: `import … from './x.ts'`, `export … from './x.ts'` and `import './x.ts'`, with `import type` and `export type` counted: a cycle of types alone becomes a cycle of values when a word changes. A dynamic `import()` is not counted. */
function relativeImportsIn(text: string): string[] {
  const source = ts.createSourceFile('imports.ts', text, ts.ScriptTarget.Latest);
  const found: string[] = [];
  for (const statement of source.statements) {
    if (!ts.isImportDeclaration(statement) && !ts.isExportDeclaration(statement)) continue;
    const address = statement.moduleSpecifier;
    if (address !== undefined && ts.isStringLiteral(address) && /^\.{1,2}\//.test(address.text)) found.push(address.text);
  }
  return found;
}

function importsOf(file: string): string[] {
  const found: string[] = [];
  for (const address of relativeImportsIn(readFileSync(file, 'utf8'))) {
    const target = resolve(dirname(file), address);
    if (target.startsWith(`${CORE}/`) && existsSync(target)) found.push(target);
  }
  return found;
}

/** The shortest chain of imports that leaves `root` and comes back to it, or none. */
function cycleThrough(root: string): string[] | undefined {
  const from = join(CORE, root);
  const reached = new Map<string, string[]>();
  const queue: string[] = [];
  const visit = (file: string, path: string[]): string[] | undefined => {
    for (const target of importsOf(file)) {
      if (target === from) return [...path, target];
      if (reached.has(target)) continue;
      reached.set(target, [...path, target]);
      queue.push(target);
    }
    return undefined;
  };
  const first = visit(from, [from]);
  if (first) return first;
  for (let next = queue.shift(); next !== undefined; next = queue.shift()) {
    const cycle = visit(next, reached.get(next) ?? []);
    if (cycle) return cycle;
  }
  return undefined;
}

describe('the imports of the core', () => {
  it.each(ROOTS)('has no cycle that goes through %s', (root) => {
    const cycle = cycleThrough(root);
    expect(cycle?.map((file) => relative(CORE, file)).join(' -> ') ?? 'no cycle').toBe('no cycle');
  });
});

describe('the reading of the imports', () => {
  it('finds an export from that comes after a template text that has /** and before a comment', () => {
    const code = ['const glob = `${repo}/**`;', "export { stateDir } from './state-dir.ts';", '/** The note of the next line. */', 'export const one = 1;'].join('\n');
    expect(relativeImportsIn(code)).toEqual(['./state-dir.ts']);
  });
});
