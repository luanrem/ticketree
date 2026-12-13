import { compareNames } from './issue-key.ts';

/**
 * Whether a branch of the remote has the key of a Sub-task (GLOSSARY.md, "Key branch"): the whole key somewhere in its name, with no regard to case, and no digit right after it, so
 * that `ACME-10` has `feature/acme-10-fix` and not `ACME-101-late-fee`. Any place of the key counts, so a name that has another key first is still looked at to its end.
 */
export function hasKey(branch: string, key: string): boolean {
  const name = branch.toLowerCase();
  const wanted = key.toLowerCase();
  for (let at = name.indexOf(wanted); at !== -1; at = name.indexOf(wanted, at + 1)) {
    if (!/[0-9]/.test(name.charAt(at + wanted.length))) return true;
  }
  return false;
}

/** The key branches of a Sub-task among the branches of the remote, in alphabetical order, as the Explorer orders names. */
export function keyBranches(branches: readonly string[], key: string): string[] {
  return branches.filter((branch) => hasKey(branch, key)).sort(compareNames);
}
