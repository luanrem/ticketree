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
 * What the box of the name of the new branch answers for a name typed (DESIGN.md C12): a refusal, in error, which keeps the box open; the information that the name is a branch of the
 * remote, which the Enter then starts on; or a new branch, with no text.
 */
export type NameAnswer = { kind: 'refused'; text: string } | { kind: 'remote'; text: string } | { kind: 'new' };

/**
 * The answer of the box of the name to a name typed, the first that holds in this order: empty, `Enter a branch name.`; a name the clone already has among its branches (the default
 * and the one the Reference is on among them), `Branch {name} already exists.`; a name the remote has, in a shallow clone, `Branch {name} is on the remote, but not available: shallow
 * clone.`; a name the remote has, the information `Branch {name} is on the remote. Press Enter to start on it.`; the rest is a new branch. The name counts without the spaces of its
 * ends and by its exact name, capitals included. The remote is undefined when the search of the remote failed: then only the first two hold.
 */
export function branchNameAnswer(typed: string, cloneBranches: readonly string[], remote: { names: readonly string[]; shallow: boolean } | undefined): NameAnswer {
  const name = typed.trim();
  if (name === '') return { kind: 'refused', text: 'Enter a branch name.' };
  if (cloneBranches.includes(name)) return { kind: 'refused', text: `Branch ${name} already exists.` };
  if (remote?.names.includes(name) !== true) return { kind: 'new' };
  if (remote.shallow) return { kind: 'refused', text: `Branch ${name} is on the remote, but not available: shallow clone.` };
  return { kind: 'remote', text: `Branch ${name} is on the remote. Press Enter to start on it.` };
}
