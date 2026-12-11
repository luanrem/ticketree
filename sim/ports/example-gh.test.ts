import { describe, expect, it } from 'vitest';
import { createExampleGh } from './example-gh.ts';

describe('the example gh', () => {
  const gh = createExampleGh();

  it('answers for the branch of ACME-101 with the recorded open pull request #220', async () => {
    const reading = await gh.listBranchPrs('/workspace/z-tickets/ACME-100/ACME-101/billing-api', 'ACME-101-late-fee');
    expect(reading.kind === 'list' && reading.prs.map((pr) => [pr.number, pr.state, pr.isDraft])).toEqual([[220, 'OPEN', false]]);
  });

  it('answers for the branch of ACME-201 with the recorded draft #58, in any folder', async () => {
    const reading = await gh.listBranchPrs('/tmp/sandbox/z-tickets/ACME-200/ACME-201/web-app', 'ACME-201-invoice-filters');
    expect(reading.kind === 'list' && reading.prs.map((pr) => [pr.number, pr.isDraft])).toEqual([[58, true]]);
  });

  it('answers for the branch of ACME-202 with the recorded empty list', async () => {
    expect(await gh.listBranchPrs('/workspace/z-tickets/ACME-200/ACME-202/shared-types', 'ACME-202-filter-types')).toEqual({ kind: 'list', prs: [] });
  });

  it('answers for a branch with no recorded answer with an empty list', async () => {
    expect(await gh.listBranchPrs('/workspace/z-tickets/ACME-100/ACME-102/web-app', 'ACME-102-totals')).toEqual({ kind: 'list', prs: [] });
  });
});

describe('the example gh with a failing repo', () => {
  const gh = createExampleGh({ 'shared-types': 'HTTP 404: Not Found' });

  it('fails with the given error for a worktree of that repo, whatever the branch', async () => {
    expect(await gh.listBranchPrs('/workspace/z-tickets/ACME-200/ACME-202/shared-types', 'ACME-202-filter-types')).toEqual({ kind: 'failed', detail: 'HTTP 404: Not Found' });
  });

  it('answers for a worktree of another repo with its recorded list', async () => {
    const reading = await gh.listBranchPrs('/workspace/z-tickets/ACME-200/ACME-201/web-app', 'ACME-201-invoice-filters');
    expect(reading.kind === 'list' && reading.prs.map((pr) => pr.number)).toEqual([58]);
  });
});
