import { describe, expect, it } from 'vitest';
import { createExampleGit } from './example-git.ts';
import { EXAMPLE_REFERENCES } from './example-references.ts';

describe('the example git, fetching as the sandbox does', () => {
  const git = createExampleGit('/workspace');

  it('fails the fetch of legacy-reports, whose remote is gone, with the first line of the error and the rest of it', async () => {
    const result = await git.fetch('/workspace/legacy-reports');
    if (result.kind !== 'failed') throw new Error('the fetch of legacy-reports should have failed');
    expect(result.detail).toMatch(/^fatal: '.*missing\.git' does not appear to be a git repository$/);
    expect(result.output.split('\n')[0]).toBe(result.detail);
    expect(result.output.split('\n').length).toBeGreaterThan(1);
  });

  it('fetches the other five Reference, and the worktrees', async () => {
    const others = EXAMPLE_REFERENCES.filter(({ name }) => name !== 'legacy-reports');
    expect(others).toHaveLength(5);
    for (const { name } of others) expect(await git.fetch(`/workspace/${name}`), name).toEqual({ kind: 'fetched' });
    expect(await git.fetch('/workspace/z-tickets/ACME-200/ACME-201/web-app')).toEqual({ kind: 'fetched' });
  });

  it('previews the conflict of ACME-201 in the two files of the sandbox, and ACME-101 as clean once it is committed', async () => {
    expect(await git.previewConflicts('/workspace/z-tickets/ACME-200/ACME-201/web-app', 'main')).toEqual({ kind: 'conflict', files: ['src/invoices/filters.tsx', 'src/invoices/list.tsx'] });
    expect(await git.previewConflicts('/workspace/z-tickets/ACME-100/ACME-101/billing-api', 'main')).toEqual({ kind: 'clean' });
  });
});
