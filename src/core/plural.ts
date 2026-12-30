/** A count with its noun, `1 commit` or `3 commits`: the singular only for exactly one. The words come from the caller, so a noun that does not just take an `s` is told as it is. */
export function plural(count: number, one: string, other: string): string {
  return count === 1 ? `1 ${one}` : `${count} ${other}`;
}
