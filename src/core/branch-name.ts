/** The template of the name of a new branch when the setting `ticketree.branchNameTemplate` is not set (docs/reference/settings.md). */
export const DEFAULT_BRANCH_NAME_TEMPLATE = '{key}-{slug}';

/** How many words of the title the slug keeps. */
const SLUG_WORDS = 4;

/** The template of the setting: a text, without the spaces of the ends; empty, only spaces or not a text is the default. */
export function resolveBranchNameTemplate(raw: unknown): string {
  return typeof raw === 'string' && raw.trim() !== '' ? raw.trim() : DEFAULT_BRANCH_NAME_TEMPLATE;
}

/**
 * The slug of the title of a Sub-task: without the repo label at its start (`[web-app] `), without accents, in lower case, with a hyphen for each run of what is no letter and no
 * digit, no hyphen at the ends, and only its first four words. No title gives an empty slug.
 */
function slugOf(title: string | undefined): string {
  const words = (title ?? '')
    .replace(/^\s*\[[^\]]*\]/, '')
    // The letter is kept and its accent dropped: `ç` is `c` followed by a mark once decomposed.
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((word) => word !== '');
  return words.slice(0, SLUG_WORDS).join('-');
}

/**
 * The name proposed for the new branch of a Sub-task: the template with `{key}` as the whole key and `{slug}` as the start of the title (`ACME-102-show-late-fee`). Any other text
 * between braces stays as it is. With no title, the slug is empty: `ACME-102-`.
 */
export function proposedBranchName(key: string, title: string | undefined, template: string): string {
  const slug = slugOf(title);
  // One pass, so that a key or a slug is never read again as a placeholder.
  return template.replace(/\{(key|slug)\}/g, (_whole, name: string) => (name === 'key' ? key : slug));
}

/**
 * What the box of the name of the new branch says under it (DESIGN.md C12), or undefined when the name is accepted. The name counts without the spaces of its ends: empty is
 * `Enter a branch name.`, a name the clone already has among its branches is `Branch {name} already exists.`, and a name the remote has is `Branch {name} already exists on the remote.`.
 * The branches of the remote are undefined when the search of the remote failed: then no name is refused for being on the remote.
 */
export function branchNameRefusal(typed: string, cloneBranches: readonly string[], remoteBranches?: readonly string[]): string | undefined {
  const name = typed.trim();
  if (name === '') return 'Enter a branch name.';
  if (cloneBranches.includes(name)) return `Branch ${name} already exists.`;
  if (remoteBranches?.includes(name)) return `Branch ${name} already exists on the remote.`;
  return undefined;
}
