// The rule of `workbench.editor.customLabels.patterns`, as docs/reference/vscode-api.md describes it from the code of VS Code
// (`customEditorLabelService.ts`). Only the variables the extension writes are implemented: `${filename}` and `${extname}`.

import { globMatches } from './glob.ts';

/** The file of a tab and the folder of the workspace that holds it, if any. Paths have `/` as the separator. */
export interface LabelledFile {
  path: string;
  folder: { name: string; path: string } | undefined;
}

// A folder counts 100, a name with a wildcard 50, `*` 10 and `**` 1; the pattern with the larger sum is tried first.
function weight(pattern: string): number {
  let sum = 0;
  for (const fragment of pattern.split('/')) {
    if (fragment === '**') sum += 1;
    else if (fragment === '*') sum += 10;
    else if (fragment.includes('*') || fragment.includes('?')) sum += 50;
    else if (fragment !== '') sum += 100;
  }
  return sum;
}

// A name is what comes before the first dot, keeping the dots the name starts with; the extension is all that follows that dot.
function withoutLeadingDots(name: string): string {
  return name.replace(/^\.+/, '');
}

function applyTemplate(template: string, path: string): string {
  const base = path.split('/').pop() ?? '';
  return template.replace(/\$\{(filename|extname)\}/g, (match, variable: string) => {
    const found = variable === 'filename' ? /^\.*[^.]*/.exec(base)?.[0] : withoutLeadingDots(base).split('.').slice(1).join('.');
    return found ? found : match;
  });
}

/** The label the patterns give the file; undefined when none matches. Patterns that are not `pattern: text` with a letter or a digit in the text are skipped. */
export function customTabLabel(patterns: unknown, file: LabelledFile): string | undefined {
  if (typeof patterns !== 'object' || patterns === null) return undefined;
  const usable = Object.entries(patterns).filter((entry): entry is [string, string] => typeof entry[1] === 'string' && /[a-zA-Z0-9]/.test(entry[1]));
  // The sort is stable, so patterns of the same weight keep the order of the setting.
  usable.sort((a, b) => weight(b[0]) - weight(a[0]));

  const folder = file.folder;
  const inside = folder !== undefined && file.path.startsWith(`${folder.path.replace(/\/+$/, '')}/`);
  const relative = inside ? `${folder.name}/${file.path.slice(folder.path.replace(/\/+$/, '').length + 1)}` : file.path;
  for (const [pattern, template] of usable) {
    const subject = pattern.startsWith('/') ? file.path : relative;
    if (globMatches(pattern.toLowerCase(), subject.toLowerCase())) return applyTemplate(template, file.path);
  }
  return undefined;
}
