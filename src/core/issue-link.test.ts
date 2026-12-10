import { describe, expect, it } from 'vitest';
import { isHttpAddress, issueAddress, resolveIssueUrlBase } from './issue-link.ts';

describe('isHttpAddress', () => {
  it.each([
    ['https://tracker.example/browse/', true],
    ['http://tracker.example/browse/', true],
    ['HTTPS://tracker.example/browse/', true],
    ['  https://tracker.example/browse/  ', true],
    ['https://tracker.example', true],
    ['tracker.example/browse/', false],
    ['ftp://tracker.example/', false],
    ['https://', false],
    ['  https://  ', false],
    ['https:///browse/', false],
    ['', false],
  ])('says whether %j is an http or https address with a host: %s', (value, expected) => {
    expect(isHttpAddress(value)).toBe(expected);
  });
});

describe('resolveIssueUrlBase', () => {
  it('takes an http or https address as the issue URL base, without the spaces around it', () => {
    expect(resolveIssueUrlBase('  https://tracker.example/browse/  ')).toEqual({ issueUrlBase: 'https://tracker.example/browse/', outputLine: undefined });
  });

  it('takes an address that starts with HTTPS in capitals', () => {
    expect(resolveIssueUrlBase('HTTPS://tracker.example/browse/')).toEqual({ issueUrlBase: 'HTTPS://tracker.example/browse/', outputLine: undefined });
  });

  it.each([[''], ['   '], [undefined], [42]])('takes an empty value, or one that is not a text, %j, as not configured, with no line for the output channel', (value) => {
    expect(resolveIssueUrlBase(value)).toEqual({ issueUrlBase: undefined, outputLine: undefined });
  });

  it.each([['tracker.example/browse/'], ['ftp://tracker.example/'], ['https://']])('takes %j as not configured, and says why in a line for the output channel', (value) => {
    expect(resolveIssueUrlBase(value)).toEqual({ issueUrlBase: undefined, outputLine: `ticketree.issueUrlBase is not an http or https address: ${value}` });
  });

  it('says the value without the spaces around it in the line for the output channel', () => {
    expect(resolveIssueUrlBase(' tracker.example/browse/ ').outputLine).toBe('ticketree.issueUrlBase is not an http or https address: tracker.example/browse/');
  });
});

describe('issueAddress', () => {
  it.each([['https://tracker.example/browse'], ['https://tracker.example/browse/'], ['https://tracker.example/browse//']])(
    'puts one slash between the issue URL base %j and the whole key',
    (base) => {
      expect(issueAddress(base, 'ACME-100')).toBe('https://tracker.example/browse/ACME-100');
    },
  );

  it('gives the same address for an issue URL base with spaces around it, with or without the slash at the end, once resolved', () => {
    for (const value of ['  https://tracker.example/browse  ', ' https://tracker.example/browse/ ']) {
      const { issueUrlBase } = resolveIssueUrlBase(value);
      expect(issueUrlBase && issueAddress(issueUrlBase, 'ACME-100')).toBe('https://tracker.example/browse/ACME-100');
    }
  });
});
