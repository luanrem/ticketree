import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const CORE = import.meta.dirname;

/** The pieces that nearly every module of the core imports, so a cycle through one of them reaches almost everything. */
const ROOTS = ['first-line.ts', 'output-lines.ts'];

/** `import … from './x.ts'`, `export … from './x.ts'` and `import './x.ts'`, with `import type` and `export type` counted: a cycle of types alone becomes a cycle of values when a word changes. */
const RELATIVE_IMPORT = /\b(?:import|export)\s[^'";]*?from\s*'(\.{1,2}\/[^']+)'|\bimport\s*'(\.{1,2}\/[^']+)'/g;

function importsOf(file: string): string[] {
  const code = readFileSync(file, 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('\n')
    .filter((line) => !line.trim().startsWith('//'))
    .join('\n');
  const found: string[] = [];
  for (const match of code.matchAll(RELATIVE_IMPORT)) {
    const target = resolve(dirname(file), match[1] ?? match[2] ?? '');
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
