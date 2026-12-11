import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { branchPrOf } from './branch-pr.ts';
import { readPrList } from './gh-pr-list.ts';
import type { CheckResult, PullRequest } from './ports.ts';

/** A pull request of billing-api with number `number`, open and with no checks unless the fields say otherwise. */
function pr(number: number, fields: Partial<PullRequest> = {}): PullRequest {
  return { number, title: `ACME-101: change ${number}`, state: 'OPEN', isDraft: false, url: `https://github.example/acme/billing-api/pull/${number}`, isCrossRepository: false, checks: [], ...fields };
}

const fork = (number: number, fields: Partial<PullRequest> = {}): PullRequest => pr(number, { isCrossRepository: true, ...fields });

/** The recorded answer of gh for the branch of a Sub-task, read as the adapter reads it. */
function recorded(name: string): PullRequest[] {
  const reading = readPrList(readFileSync(join(import.meta.dirname, '../../fixtures/gh', name), 'utf8'));
  if (reading.kind !== 'list') throw new Error(`the recorded answer ${name} is not a list`);
  return reading.prs;
}

describe('the pull request of a branch', () => {
  it('is #220, open, with CI passing, for the recorded answer of ACME-101', () => {
    expect(branchPrOf(recorded('pr-list-acme-101.json'))).toEqual({
      number: 220,
      title: 'ACME-101: add late fee calculation',
      url: 'https://github.example/acme/billing-api/pull/220',
      state: 'open',
      checks: 'passing',
    });
  });

  it('is #58, draft, with CI failing, for the recorded answer of ACME-201', () => {
    expect(branchPrOf(recorded('pr-list-acme-201.json'))).toMatchObject({ number: 58, state: 'draft', checks: 'failing' });
  });

  it('is none for the recorded answer of ACME-202, an empty list', () => {
    expect(branchPrOf(recorded('pr-list-acme-202.json'))).toBeUndefined();
  });

  describe('which pull request counts', () => {
    it.each<[string, PullRequest[], number | undefined]>([
      ['an empty list is no pull request', [], undefined],
      ['a list with only forks is no pull request', [fork(230), fork(231, { state: 'MERGED' })], undefined],
      ['the only pull request counts', [pr(220)], 220],
      ['with one closed and one open, the open one counts', [pr(210, { state: 'CLOSED' }), pr(230)], 230],
      ['with the open one older than the closed one, the open one still counts', [pr(240, { state: 'CLOSED' }), pr(220)], 220],
      ['a draft counts as open', [pr(250, { state: 'CLOSED' }), pr(220, { isDraft: true })], 220],
      ['with no open one, #220 merged wins over #210 closed, as the higher number is the one created last', [pr(210, { state: 'CLOSED' }), pr(220, { state: 'MERGED' })], 220],
      ['with no open one, #230 closed wins over #220 merged', [pr(220, { state: 'MERGED' }), pr(230, { state: 'CLOSED' })], 230],
      ['an open one from a fork is left out, and #220 merged of the own repo counts', [fork(240), pr(220, { state: 'MERGED' })], 220],
      ['a fork with a higher number is left out when nothing is open', [fork(240, { state: 'CLOSED' }), pr(220, { state: 'CLOSED' })], 220],
      ['with two open ones, for different bases, the higher number counts', [pr(220), pr(225, { isDraft: true })], 225],
    ])('%s', (_case, prs, number) => {
      expect(branchPrOf(prs)?.number).toBe(number);
    });
  });

  describe('the state', () => {
    it.each<[string, Partial<PullRequest>, string]>([
      ['OPEN with isDraft is draft', { state: 'OPEN', isDraft: true }, 'draft'],
      ['OPEN without isDraft is open', { state: 'OPEN', isDraft: false }, 'open'],
      ['MERGED is merged', { state: 'MERGED' }, 'merged'],
      ['CLOSED is closed', { state: 'CLOSED' }, 'closed'],
      ['MERGED with isDraft is still merged', { state: 'MERGED', isDraft: true }, 'merged'],
      ['CLOSED with isDraft is still closed', { state: 'CLOSED', isDraft: true }, 'closed'],
    ])('%s', (_case, fields, state) => {
      expect(branchPrOf([pr(220, fields)])?.state).toBe(state);
    });

    it('gives a merged pull request with its address, to open it', () => {
      expect(branchPrOf([pr(220, { state: 'MERGED', checks: ['passing'] })])).toEqual({
        number: 220,
        title: 'ACME-101: change 220',
        url: 'https://github.example/acme/billing-api/pull/220',
        state: 'merged',
        checks: 'passing',
      });
    });

    it('gives a closed pull request with no checks with no result of CI, and its address, to open it', () => {
      expect(branchPrOf([pr(220, { state: 'CLOSED', checks: [] })])).toEqual({
        number: 220,
        title: 'ACME-101: change 220',
        url: 'https://github.example/acme/billing-api/pull/220',
        state: 'closed',
        checks: undefined,
      });
    });
  });

  describe('the result of the checks', () => {
    it.each<[string, CheckResult[], string | undefined]>([
      ['one failing and one running is failing', ['failing', 'running'], 'failing'],
      ['none failing and one running is running', ['passing', 'running'], 'running'],
      ['all passing is passing', ['passing', 'passing'], 'passing'],
      ['one cancelled and one passing is failing', ['passing', 'failing'], 'failing'],
      ['only running is running', ['running'], 'running'],
      ['an empty list adds nothing', [], undefined],
    ])('%s', (_case, checks, result) => {
      expect(branchPrOf([pr(220, { checks })])?.checks).toBe(result);
    });
  });
});
