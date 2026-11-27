// Text that may carry icons, as in a status bar item: "$(lock) REF · billing-api".

export type TextPart = { kind: 'text'; text: string } | { kind: 'icon'; id: string; spin: boolean };

export function parseCodiconText(text: string): TextPart[] {
  const parts: TextPart[] = [];
  let last = 0;
  for (const match of text.matchAll(/\$\(([a-z0-9-]+)(~spin)?\)/g)) {
    if (match.index > last) parts.push({ kind: 'text', text: text.slice(last, match.index) });
    parts.push({ kind: 'icon', id: match[1] ?? '', spin: match[2] !== undefined });
    last = match.index + match[0].length;
  }
  if (last < text.length) parts.push({ kind: 'text', text: text.slice(last) });
  return parts;
}

/** The id and the spin of an icon written as "sync" or "loading~spin". */
export function parseIconId(value: string): { id: string; spin: boolean } {
  const spin = value.endsWith('~spin');
  return { id: spin ? value.slice(0, -'~spin'.length) : value, spin };
}
