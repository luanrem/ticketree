import { describe, expect, it } from 'vitest';
import { type HookFacts, hooksMissing } from './hooks.ts';

const WORKTREE = '/workspace/z-tickets/ACME-100/ACME-101/billing-api';

/** A worktree of a repo that has hooks of Husky in its last commit, with the generated folder and the path of the hooks told by the test. */
const husky = (huskyGenerated: boolean, hooksPath: string | undefined): HookFacts => ({ huskyCommitted: true, huskyGenerated, hooksPath });

describe('whether the commit hooks are missing in a worktree', () => {
  describe('a repo with .husky in its last commit', () => {
    it.each<[string, boolean, string | undefined, boolean]>([
      ['the generated folder and core.hooksPath = .husky/_ (Husky 9)', true, '.husky/_', false],
      ['the generated folder and core.hooksPath = .husky (Husky 5 to 8)', true, '.husky', false],
      ['the generated folder and core.hooksPath = .husky/_/, with a slash at the end', true, '.husky/_/', false],
      ['the generated folder and core.hooksPath = .husky/, with a slash at the end', true, '.husky/', false],
      ['the generated folder and core.hooksPath = the absolute path of .husky/_ of the worktree', true, `${WORKTREE}/.husky/_`, false],
      ['the generated folder and core.hooksPath = the absolute path of .husky of the worktree, with a slash at the end', true, `${WORKTREE}/.husky/`, false],
      ['no generated folder, with core.hooksPath = .husky/_', false, '.husky/_', true],
      ['no generated folder and no core.hooksPath', false, undefined, true],
      ['the generated folder and no core.hooksPath', true, undefined, true],
      ['the generated folder and core.hooksPath = .git/hooks', true, '.git/hooks', true],
      ['the generated folder and core.hooksPath = /dev/null', true, '/dev/null', true],
      ['the generated folder and core.hooksPath = the absolute path of .husky/_ of another worktree', true, '/workspace/z-tickets/ACME-200/ACME-201/web-app/.husky/_', true],
      ['the generated folder and core.hooksPath = .husky/_/pre-commit, inside the generated folder', true, '.husky/_/pre-commit', true],
    ])('says %s: missing is %s', (_name, huskyGenerated, hooksPath, missing) => {
      expect(hooksMissing(husky(huskyGenerated, hooksPath), WORKTREE)).toBe(missing);
    });

    it('compares an absolute core.hooksPath with the folder of the worktree given with a slash at the end', () => {
      expect(hooksMissing(husky(true, `${WORKTREE}/.husky/_`), `${WORKTREE}/`)).toBe(false);
    });
  });

  describe('a repo without .husky in its last commit', () => {
    it.each<[string, boolean, string | undefined]>([
      ['with the generated folder and core.hooksPath = .husky/_', true, '.husky/_'],
      ['with the generated folder and no core.hooksPath', true, undefined],
      ['without the generated folder, with core.hooksPath = .husky/_', false, '.husky/_'],
      ['without the generated folder and without core.hooksPath, as ACME-202 of shared-types', false, undefined],
      ['with core.hooksPath = /dev/null', false, '/dev/null'],
    ])('never says the hooks are missing, %s', (_name, huskyGenerated, hooksPath) => {
      expect(hooksMissing({ huskyCommitted: false, huskyGenerated, hooksPath }, WORKTREE)).toBe(false);
    });
  });
});
