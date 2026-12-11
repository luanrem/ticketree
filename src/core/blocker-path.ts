/** A path that starts at a root: `/…`, `\…` or a drive letter, `C:…`. */
const ABSOLUTE = /^([/\\]|[A-Za-z]:)/;

/**
 * The file a blocker by path points to, from the folder of the Sub-task whose plan ticket writes it (docs/reference/file-formats.md):
 * `../ACME-101/tickets/02-expose-late-fee-in-api.md`, in ACME-102, is the 02 of ACME-101. Undefined for an absolute path, and for one that goes
 * out of the Stories folder at any point, which is never read.
 */
export function blockerPath(subtaskFolder: string, storiesFolder: string, written: string): string | undefined {
  if (ABSOLUTE.test(written) || !subtaskFolder.startsWith(`${storiesFolder}/`)) return undefined;
  const parts = subtaskFolder.slice(storiesFolder.length + 1).split('/');
  for (const part of written.split('/')) {
    if (part === '' || part === '.') continue;
    if (part !== '..') parts.push(part);
    else if (parts.pop() === undefined) return undefined;
  }
  return parts.length === 0 ? undefined : `${storiesFolder}/${parts.join('/')}`;
}
