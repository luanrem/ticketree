import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildSandbox, type Sandbox } from '../../scripts/sandbox.ts';
import { INVALID_BRANCH_NAMES, ONLY_THE_RULES_REFUSE, VALID_BRANCH_NAMES } from '../core/git-branch-name.cases.ts';
import { isGitBranchName } from '../core/git-branch-name.ts';

describe('the rules of the name of a branch, checked against git check-ref-format --branch', () => {
  let folder: string;
  let sandbox: Sandbox;

  beforeAll(async () => {
    folder = await mkdtemp(join(tmpdir(), 'ticketree-git-branch-name-'));
    sandbox = await buildSandbox(join(folder, 'sandbox'));
  });

  afterAll(async () => {
    await rm(folder, { recursive: true, force: true });
  });

  /** Whether git takes the name: `git check-ref-format --branch`, in a clone of the sandbox, whose git has no configuration of the machine, and with no network. */
  async function gitTakes(name: string): Promise<boolean> {
    return sandbox.git(sandbox.reference('web-app'), 'check-ref-format', '--branch', name).then(
      () => true,
      () => false,
    );
  }

  it.each(VALID_BRANCH_NAMES)('git takes %j, as the rules do', async (name) => {
    expect(await gitTakes(name)).toBe(true);
    expect(isGitBranchName(name)).toBe(true);
  });

  it.each(INVALID_BRANCH_NAMES.filter(([, name]) => !ONLY_THE_RULES_REFUSE.includes(name)))('git refuses a name with %s, %j, as the rules do', async (_rule, name) => {
    expect(await gitTakes(name)).toBe(false);
    expect(isGitBranchName(name)).toBe(false);
  });

  it.each(ONLY_THE_RULES_REFUSE)('git takes %j as a branch, though it refuses it as the name of a reference, and the rules refuse it', async (name) => {
    expect(await gitTakes(name)).toBe(true);
    expect(isGitBranchName(name)).toBe(false);
    await expect(sandbox.git(sandbox.reference('web-app'), 'check-ref-format', name)).rejects.toThrow();
  });
});
