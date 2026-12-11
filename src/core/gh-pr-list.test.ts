import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { readPrList, UNEXPECTED_GH_ANSWER } from './gh-pr-list.ts';

const recorded = (name: string): string => readFileSync(join(import.meta.dirname, '../../fixtures/gh', name), 'utf8');

/** A pull request of the list, as `gh pr list --json` writes it, with the fields a test does not care about filled in. */
function answerPr(fields: Record<string, unknown> = {}): Record<string, unknown> {
  return { isCrossRepository: false, isDraft: false, number: 7, state: 'OPEN', statusCheckRollup: [], title: 'ACME-101: a change', url: 'https://github.example/acme/billing-api/pull/7', ...fields };
}

const answerOf = (...prs: unknown[]): string => JSON.stringify(prs);

/** The results of the checks of the one pull request of an answer with these checks. */
function checksOf(...checks: unknown[]): unknown {
  const reading = readPrList(answerOf(answerPr({ statusCheckRollup: checks })));
  return reading.kind === 'list' ? reading.prs[0]?.checks : reading;
}

const checkRun = (status: string, conclusion: string): Record<string, unknown> => ({ __typename: 'CheckRun', name: 'test', status, conclusion });
const statusContext = (state: string): Record<string, unknown> => ({ __typename: 'StatusContext', context: 'ci/build', state });

describe('reading the list of pull requests that gh gives for a branch', () => {
  it('reads the recorded answer of ACME-101 as the open pull request #220 with two checks passing', () => {
    expect(readPrList(recorded('pr-list-acme-101.json'))).toEqual({
      kind: 'list',
      prs: [
        {
          number: 220,
          title: 'ACME-101: add late fee calculation',
          state: 'OPEN',
          isDraft: false,
          url: 'https://github.example/acme/billing-api/pull/220',
          isCrossRepository: false,
          checks: ['passing', 'passing'],
        },
      ],
    });
  });

  it('reads the recorded answer of ACME-201 as the draft pull request #58 with one check passing and one failing', () => {
    expect(readPrList(recorded('pr-list-acme-201.json'))).toEqual({
      kind: 'list',
      prs: [
        {
          number: 58,
          title: 'ACME-201: filter the invoice list',
          state: 'OPEN',
          isDraft: true,
          url: 'https://github.example/acme/web-app/pull/58',
          isCrossRepository: false,
          checks: ['passing', 'failing'],
        },
      ],
    });
  });

  it('reads the recorded answer of ACME-202, a branch with no pull request, as an empty list', () => {
    expect(readPrList(recorded('pr-list-acme-202.json'))).toEqual({ kind: 'list', prs: [] });
  });

  it('reads a pull request from another repo, a fork, as one', () => {
    expect(readPrList(answerOf(answerPr({ isCrossRepository: true })))).toMatchObject({ prs: [{ isCrossRepository: true }] });
  });

  it.each([['OPEN'], ['MERGED'], ['CLOSED']])('reads the state %s', (state) => {
    expect(readPrList(answerOf(answerPr({ state })))).toMatchObject({ prs: [{ state }] });
  });

  it('reads a pull request with no checks as one with an empty list of checks', () => {
    expect(checksOf()).toEqual([]);
  });

  it('reads a pull request without title, draft flag, fork flag or checks, which only number, url and state make one, with an empty title, not a draft, from its own repo and with no checks', () => {
    expect(readPrList(JSON.stringify([{ number: 7, state: 'OPEN', url: 'https://github.example/acme/billing-api/pull/7' }]))).toEqual({
      kind: 'list',
      prs: [{ number: 7, title: '', state: 'OPEN', isDraft: false, url: 'https://github.example/acme/billing-api/pull/7', isCrossRepository: false, checks: [] }],
    });
  });

  describe('the answer gh gives and the extension does not understand is the failure unexpected answer from gh', () => {
    it.each([
      ['a text that is not JSON', 'no pull requests found'],
      ['an empty text', ''],
      ['JSON that is not a list', JSON.stringify(answerPr())],
      ['JSON null', 'null'],
      ['a list with an item that is not an object', answerOf(7)],
      ['a pull request without number', answerOf(answerPr({ number: undefined }))],
      ['a pull request whose number is not a number', answerOf(answerPr({ number: '220' }))],
      ['a pull request without url', answerOf(answerPr({ url: undefined }))],
      ['a pull request without state', answerOf(answerPr({ state: undefined }))],
      ['a pull request with an unknown state', answerOf(answerPr({ state: 'DRAFT' }))],
      ['a list where only the second pull request is strange', answerOf(answerPr(), answerPr({ state: 'REOPENED' }))],
    ])('%s', (_case, text) => {
      expect(readPrList(text)).toEqual({ kind: 'failed', detail: UNEXPECTED_GH_ANSWER });
    });

    it('says it with the text of DESIGN.md', () => {
      expect(UNEXPECTED_GH_ANSWER).toBe('unexpected answer from gh');
    });
  });

  describe('the result of each check', () => {
    it.each([
      ['a check run that succeeded', checkRun('COMPLETED', 'SUCCESS'), 'passing'],
      ['a check run that was skipped', checkRun('COMPLETED', 'SKIPPED'), 'passing'],
      ['a check run that was neutral', checkRun('COMPLETED', 'NEUTRAL'), 'passing'],
      ['a check run that failed', checkRun('COMPLETED', 'FAILURE'), 'failing'],
      ['a check run that was cancelled', checkRun('COMPLETED', 'CANCELLED'), 'failing'],
      ['a check run that timed out', checkRun('COMPLETED', 'TIMED_OUT'), 'failing'],
      ['a check run that requires an action', checkRun('COMPLETED', 'ACTION_REQUIRED'), 'failing'],
      ['a check run that failed to start', checkRun('COMPLETED', 'STARTUP_FAILURE'), 'failing'],
      ['a check run with an unknown conclusion', checkRun('COMPLETED', 'SOMETHING_NEW'), 'failing'],
      ['a check run with no conclusion', { __typename: 'CheckRun', status: 'COMPLETED' }, 'failing'],
      ['a check run in progress', checkRun('IN_PROGRESS', ''), 'running'],
      ['a check run queued', checkRun('QUEUED', ''), 'running'],
      ['a check run with no status', { __typename: 'CheckRun', conclusion: 'SUCCESS' }, 'running'],
      ['a commit status that succeeded', statusContext('SUCCESS'), 'passing'],
      ['a commit status pending', statusContext('PENDING'), 'running'],
      ['a commit status expected', statusContext('EXPECTED'), 'running'],
      ['a commit status that failed', statusContext('FAILURE'), 'failing'],
      ['a commit status in error', statusContext('ERROR'), 'failing'],
      ['a commit status with an unknown state', statusContext('SOMETHING_NEW'), 'failing'],
      ['a check of an unknown kind', { __typename: 'SomethingNew', status: 'IN_PROGRESS', state: 'SUCCESS' }, 'failing'],
      ['a check that is not an object', 'SUCCESS', 'failing'],
    ])('%s is %s', (_case, check, result) => {
      expect(checksOf(check)).toEqual([result]);
    });

    it('counts an unknown result of a check as failing, not as an unexpected answer', () => {
      expect(readPrList(answerOf(answerPr({ statusCheckRollup: [checkRun('COMPLETED', 'SOMETHING_NEW')] })))).toMatchObject({ kind: 'list', prs: [{ checks: ['failing'] }] });
    });

    it('keeps the order in which gh gives the checks', () => {
      expect(checksOf(checkRun('IN_PROGRESS', ''), checkRun('COMPLETED', 'FAILURE'), statusContext('SUCCESS'))).toEqual(['running', 'failing', 'passing']);
    });
  });
});
