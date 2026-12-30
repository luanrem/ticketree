import { describe, expect, it } from 'vitest';
import { INVALID_BRANCH_NAMES, VALID_BRANCH_NAMES } from './git-branch-name.cases.ts';
import { isGitBranchName } from './git-branch-name.ts';

describe('isGitBranchName, the rules of git for the name of a branch', () => {
  it.each(VALID_BRANCH_NAMES)('takes %j', (name) => {
    expect(isGitBranchName(name)).toBe(true);
  });

  it.each(INVALID_BRANCH_NAMES)('refuses a name with %s: %j', (_rule, name) => {
    expect(isGitBranchName(name)).toBe(false);
  });
});
