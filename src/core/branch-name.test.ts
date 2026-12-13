import { describe, expect, it } from 'vitest';
import { branchNameRefusal, DEFAULT_BRANCH_NAME_TEMPLATE, proposedBranchName, resolveBranchNameTemplate } from './branch-name.ts';

describe('proposedBranchName, with the template {key}-{slug}', () => {
  it.each([
    ['Show late fee', 'ACME-102', 'ACME-102-show-late-fee'],
    ['[web-app] Show late fee', 'ACME-102', 'ACME-102-show-late-fee'],
    ['[billing-api] CSV export endpoint', 'ACME-301', 'ACME-301-csv-export-endpoint'],
    ['Calculate the late fee of an overdue invoice', 'ACME-102', 'ACME-102-calculate-the-late-fee'],
    ['Cobrança em atraso', 'ACME-102', 'ACME-102-cobranca-em-atraso'],
  ])('gives the title %s of %s the name %s', (title, key, name) => {
    expect(proposedBranchName(key, title, DEFAULT_BRANCH_NAME_TEMPLATE)).toBe(name);
  });

  it('gives a Sub-task with no title the key and the hyphen only: ACME-102-', () => {
    expect(proposedBranchName('ACME-102', undefined, DEFAULT_BRANCH_NAME_TEMPLATE)).toBe('ACME-102-');
    expect(proposedBranchName('ACME-102', '', DEFAULT_BRANCH_NAME_TEMPLATE)).toBe('ACME-102-');
  });

  it('takes a run of anything that is no letter and no digit, and the hyphens of the ends, as one hyphen between words', () => {
    expect(proposedBranchName('ACME-102', '  Show -- the "late" fee!  ', DEFAULT_BRANCH_NAME_TEMPLATE)).toBe('ACME-102-show-the-late-fee');
  });

  it('takes the repo label off only at the start of the title', () => {
    expect(proposedBranchName('ACME-102', 'Show [web-app] fee', DEFAULT_BRANCH_NAME_TEMPLATE)).toBe('ACME-102-show-web-app-fee');
  });
});

describe('proposedBranchName, with another template', () => {
  it('puts the key and the slug where feature/{key}-{slug} says: feature/ACME-102-show-late-fee', () => {
    expect(proposedBranchName('ACME-102', '[web-app] Show late fee', 'feature/{key}-{slug}')).toBe('feature/ACME-102-show-late-fee');
  });

  it('leaves any other text between braces as it is, and fills each {key} and {slug} it has', () => {
    expect(proposedBranchName('ACME-102', 'Show late fee', '{team}/{key}/{slug}-{key}')).toBe('{team}/ACME-102/show-late-fee-ACME-102');
  });
});

describe('resolveBranchNameTemplate, the setting ticketree.branchNameTemplate', () => {
  it.each([
    ['empty', ''],
    ['only spaces', '   '],
    ['not a text', 42],
    ['not set', undefined],
  ])('takes the default {key}-{slug} for a value %s', (_name, value) => {
    expect(resolveBranchNameTemplate(value)).toBe('{key}-{slug}');
  });

  it('takes a template that is set, without the spaces of the ends', () => {
    expect(resolveBranchNameTemplate(' feature/{key}-{slug} ')).toBe('feature/{key}-{slug}');
  });
});

describe('branchNameRefusal, what the box of the name says under it', () => {
  const clone = ['main', 'ACME-201-invoice-filters', 'ACME-102-show-late-fee'];

  it.each([
    ['empty', ''],
    ['only spaces', '   '],
  ])('refuses a name %s with Enter a branch name.', (_name, typed) => {
    expect(branchNameRefusal(typed, clone)).toBe('Enter a branch name.');
  });

  it('refuses a name that already exists in the clone with Branch {name} already exists.', () => {
    expect(branchNameRefusal('ACME-201-invoice-filters', clone)).toBe('Branch ACME-201-invoice-filters already exists.');
  });

  it('takes the name without the spaces of the ends, in the refusal too', () => {
    expect(branchNameRefusal('  main ', clone)).toBe('Branch main already exists.');
    expect(branchNameRefusal('  ACME-102-other ', clone)).toBeUndefined();
  });

  it('accepts a name that the clone does not have', () => {
    expect(branchNameRefusal('ACME-102-show-the-fee', clone)).toBeUndefined();
  });

  describe('with the branches of the remote, when the search of the remote worked', () => {
    const remote = ['main', 'ACME-301-export-csv'];

    it.each([
      ['a name that only the remote has', 'ACME-301-export-csv', 'Branch ACME-301-export-csv already exists on the remote.'],
      ['the same name, with the spaces of the ends', ' ACME-301-export-csv  ', 'Branch ACME-301-export-csv already exists on the remote.'],
      ['a name both have, which the clone refuses first', 'main', 'Branch main already exists.'],
      ['an empty name', ' ', 'Enter a branch name.'],
      ['a name neither has', 'ACME-301-csv-export-endpoint', undefined],
    ])('refuses %s', (_name, typed, refusal) => {
      expect(branchNameRefusal(typed, clone, remote)).toBe(refusal);
    });

    it('accepts a name of the remote when the search failed, which gives no branches of the remote', () => {
      expect(branchNameRefusal('ACME-301-export-csv', clone, undefined)).toBeUndefined();
    });
  });
});
