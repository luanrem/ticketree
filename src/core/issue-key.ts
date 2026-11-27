/** An issue key split in parts: `ACME-100` has the short key `100`. */
export interface IssueKey {
  key: string;
  prefix: string;
  number: number;
  shortKey: string;
}

const ISSUE_KEY = /^([A-Z][A-Z0-9]*)-(\d+)$/;

/** Reads a folder or file name as an issue key; undefined when the name is not one. */
export function parseIssueKey(name: string): IssueKey | undefined {
  const match = ISSUE_KEY.exec(name);
  if (!match) return undefined;
  const [, prefix = '', digits = ''] = match;
  return { key: name, prefix, number: Number(digits), shortKey: digits };
}

// The order of the VS Code Explorer: case-insensitive, numbers by value, punctuation before letters.
const explorerOrder = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });

/** Compares two names in the order the Explorer shows them. */
export function compareNames(a: string, b: string): number {
  return explorerOrder.compare(a, b);
}
