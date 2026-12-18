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

describe('the example gh, by the address of a pull request', () => {
  const gh = createExampleGh();

  it('answers for the address of the pull request #58 with its recorded answer, in any folder', async () => {
    expect(await gh.readPr('/tmp/sandbox/z-tickets', 'https://github.example/acme/web-app/pull/58')).toEqual({
      kind: 'pr',
      pr: { number: 58, title: 'ACME-201: filter the invoice list', branch: 'ACME-201-invoice-filters', fork: false },
    });
  });

  it('fails with HTTP 404: Not Found for an address with no recorded answer', async () => {
    expect(await gh.readPr('/workspace/z-tickets', 'https://github.example/acme/web-app/pull/999')).toEqual({ kind: 'failed', detail: 'HTTP 404: Not Found' });
  });
});

describe('the example gh, by the address of the repo of a worktree', () => {
  it('answers for a worktree of shared-types with its recorded address, in any folder', async () => {
    const gh = createExampleGh();
    expect(await gh.repoUrl('/workspace/z-tickets/ACME-200/ACME-202/shared-types')).toEqual({ kind: 'url', url: 'https://github.example/acme/shared-types' });
    expect(await gh.repoUrl('/tmp/sandbox/z-tickets/ACME-200/ACME-202/shared-types')).toEqual({ kind: 'url', url: 'https://github.example/acme/shared-types' });
  });

  it('fails with HTTP 404: Not Found for a repo with no recorded answer', async () => {
    expect(await createExampleGh().repoUrl('/workspace/z-tickets/ACME-200/ACME-201/web-app')).toEqual({ kind: 'failed', detail: 'HTTP 404: Not Found' });
  });

  it('fails with the given error for a worktree of a failing repo', async () => {
    expect(await createExampleGh({ 'shared-types': 'HTTP 403: Forbidden' }).repoUrl('/workspace/z-tickets/ACME-200/ACME-202/shared-types')).toEqual({ kind: 'failed', detail: 'HTTP 403: Forbidden' });
  });
});
