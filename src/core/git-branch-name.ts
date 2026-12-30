/**
 * Whether git takes the text as the name of a branch: the rules of `git check-ref-format --branch`, written here so that deciding does not call git. No part between slashes starts
 * with a dot or ends in `.lock`; no `..`, no `@{`, no control character nor space, `~`, `^`, `:`, `?`, `*`, `[` or `\`; no slash at the start or the end, nor two in a row; no dot at
 * the end; no hyphen at the start; not empty, not `@` and not `HEAD`. `@` is git's own refusal as the name of a reference, which `--branch` does not repeat.
 */
export function isGitBranchName(name: string): boolean {
  if (name === '' || name === '@' || name === 'HEAD') return false;
  if (name.startsWith('-') || name.endsWith('.') || name.includes('..') || name.includes('@{')) return false;
  // eslint-disable-next-line no-control-regex -- the control characters are what the rule refuses
  if (/[\u0000- \u007f~^:?*[\\]/.test(name)) return false;
  return name.split('/').every((part) => part !== '' && !part.startsWith('.') && !part.endsWith('.lock'));
}
