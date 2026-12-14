import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { readPrView } from './gh-pr-view.ts';

const recorded = (name: string): string => readFileSync(join(import.meta.dirname, '../../fixtures/gh', name), 'utf8');

/** The answer of `gh pr view --json number,title,headRefName,isCrossRepository`, with the fields a test does not care about filled in. */
const answerOf = (fields: Record<string, unknown> = {}): string =>
  JSON.stringify({ headRefName: 'ACME-201-invoice-filters', isCrossRepository: false, number: 58, title: 'ACME-201: filter the invoice list', ...fields });

describe('reading the pull request that gh gives for an address', () => {
  it('reads the recorded answer of the pull request #58 as the number 58, the title ACME-201: filter the invoice list, the branch ACME-201-invoice-filters and no fork', () => {
    expect(readPrView(recorded('pr-view-58.json'))).toEqual({
      kind: 'pr',
      pr: { number: 58, title: 'ACME-201: filter the invoice list', branch: 'ACME-201-invoice-filters', fork: false },
    });
  });

  it('reads the branch of a fork with the name the pull request gives it', () => {
    expect(readPrView(answerOf({ headRefName: 'patch-1' }))).toMatchObject({ pr: { branch: 'patch-1' } });
  });

  it('reads a pull request without title, which the number and the branch make one, with an empty title', () => {
    expect(readPrView(JSON.stringify({ number: 58, headRefName: 'fix-totals' }))).toEqual({ kind: 'pr', pr: { number: 58, title: '', branch: 'fix-totals', fork: false } });
  });

  it('reads a pull request whose isCrossRepository is true as one from a fork', () => {
    expect(readPrView(answerOf({ headRefName: 'fix-invoice-filters', isCrossRepository: true }))).toMatchObject({ pr: { branch: 'fix-invoice-filters', fork: true } });
  });

  it.each([
    ['false', false],
    ['missing', undefined],
    ['the text "yes"', 'yes'],
    ['the number 1', 1],
    ['null', null],
  ])('reads a pull request whose isCrossRepository is %s as one of the repo itself, with no failure', (_what, isCrossRepository) => {
    expect(readPrView(answerOf({ isCrossRepository }))).toEqual({
      kind: 'pr',
      pr: { number: 58, title: 'ACME-201: filter the invoice list', branch: 'ACME-201-invoice-filters', fork: false },
    });
  });

  it.each([
    ['a text that is not JSON', 'no pull request found'],
    ['an empty text', ''],
    ['JSON null', 'null'],
    ['a list, as gh pr list gives', JSON.stringify([JSON.parse(answerOf())])],
    ['a pull request without number', answerOf({ number: undefined })],
    ['a pull request whose number is not a number', answerOf({ number: '58' })],
    ['a pull request without branch', answerOf({ headRefName: undefined })],
    ['a pull request whose branch is empty', answerOf({ headRefName: '' })],
    ['a pull request whose branch is not a text', answerOf({ headRefName: 7 })],
    ['a pull request from a fork without branch', answerOf({ headRefName: undefined, isCrossRepository: true })],
  ])('reads %s as the failure unexpected answer from gh', (_what, text) => {
    expect(readPrView(text)).toEqual({ kind: 'failed', detail: 'unexpected answer from gh' });
  });
});
