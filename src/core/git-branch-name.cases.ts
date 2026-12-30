/**
 * The names the rules of `git-branch-name.ts` are checked with, in the core test and, against `git check-ref-format --branch`, in the sandbox test. Test support: the product never
 * imports it.
 */

/** Names the rules take: each is accepted by `git check-ref-format --branch`. */
export const VALID_BRANCH_NAMES: readonly string[] = [
  'export-totals',
  'ACME-302-export-totals',
  'feature/acme-302-export',
  'export-totals/src/app',
  'relatório',
  'fix-totals-2',
  'a.b',
  'a@b',
  'a/-b',
  'a]b',
  'a{b',
  'a#b',
];

/** Names the rules refuse, with the rule each breaks. Each is refused by `git check-ref-format --branch` too, but `@`, which only the rules refuse (see `ONLY_THE_RULES_REFUSE`). */
export const INVALID_BRANCH_NAMES: ReadonlyArray<readonly [rule: string, name: string]> = [
  ['an empty name', ''],
  ['a space', 'export totals'],
  ['two dots', 'a..b'],
  ['.lock at the end', 'x.lock'],
  ['.lock at the end of a part', 'a/x.lock/b'],
  ['a colon', 'a:b'],
  ['a tilde', 'a~b'],
  ['a caret', 'a^b'],
  ['a question mark', 'a?b'],
  ['an asterisk', 'a*b'],
  ['an open bracket', 'a[b'],
  ['a backslash', 'a\\b'],
  ['a tab, a control character', 'a\tb'],
  ['a new line, a control character', 'a\nb'],
  ['DEL, a control character', 'a\u007fb'],
  ['@{', 'a@{b'],
  ['@{ at the start', '@{u}'],
  ['@ alone', '@'],
  ['a hyphen at the start', '-x'],
  ['a dot at the start', '.x'],
  ['a dot at the start of a part', 'a/.b'],
  ['a dot at the end', 'a.'],
  ['a slash at the start', '/a'],
  ['a slash at the end', 'a/'],
  ['two slashes', 'a//b'],
  ['HEAD', 'HEAD'],
];

/** The names the rules refuse and `git check-ref-format --branch` takes: git refuses `@` as the name of a reference (`git check-ref-format @`), but not as a branch. */
export const ONLY_THE_RULES_REFUSE: readonly string[] = ['@'];
