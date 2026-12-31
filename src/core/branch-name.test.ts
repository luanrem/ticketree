import { describe, expect, it } from 'vitest';
import { branchNameAnswer, DEFAULT_BRANCH_NAME_TEMPLATE, proposedBranchName, resolveBranchNameTemplate } from './branch-name.ts';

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

describe('branchNameAnswer, what the box of the name says under it', () => {
  const clone = ['main', 'ACME-201-invoice-filters', 'ACME-102-show-late-fee'];
  const remote = { names: ['main', 'ACME-301-export-csv', 'export-totals', 'ACME-501-new-page'], shallow: false };
  const shallow = { ...remote, shallow: true };
  const refused = (text: string) => ({ kind: 'refused', text });
  const onRemote = (name: string) => ({ kind: 'remote', text: `Branch ${name} is on the remote. Press Enter to start on it.` });
  const fresh = { kind: 'new' };

  it.each([
    ['empty', ''],
    ['only spaces', '   '],
  ])('refuses a name %s with Enter a branch name.', (_name, typed) => {
    expect(branchNameAnswer(typed, clone, remote)).toEqual(refused('Enter a branch name.'));
  });

  it.each([
    ['a name the clone has', 'ACME-201-invoice-filters', 'ACME-201-invoice-filters'],
    ['the default of the clone, which the remote has too', 'main', 'main'],
    ['a name the clone has, with the spaces of the ends', '  ACME-102-show-late-fee ', 'ACME-102-show-late-fee'],
  ])('refuses %s with Branch {name} already exists.', (_name, typed, name) => {
    expect(branchNameAnswer(typed, clone, remote)).toEqual(refused(`Branch ${name} already exists.`));
  });

  it('refuses a name of the clone before it looks at the remote: in a shallow clone too, and with a search that failed', () => {
    expect(branchNameAnswer('main', clone, shallow)).toEqual(refused('Branch main already exists.'));
    expect(branchNameAnswer('main', clone, undefined)).toEqual(refused('Branch main already exists.'));
  });

  it.each([
    ['a name only the remote has', 'export-totals'],
    ['the same name, with the spaces of the ends', '  export-totals '],
  ])('answers %s with the information to press Enter', (_name, typed) => {
    expect(branchNameAnswer(typed, clone, remote)).toEqual(onRemote('export-totals'));
  });

  it('refuses a name only the remote has, in a shallow clone, with the reason of the step of the branch', () => {
    expect(branchNameAnswer('ACME-501-new-page', clone, shallow)).toEqual(refused('Branch ACME-501-new-page is on the remote, but not available: shallow clone.'));
  });

  it('compares the exact name, capitals included: Export-Totals is not export-totals, and is a new branch', () => {
    expect(branchNameAnswer('Export-Totals', clone, remote)).toEqual(fresh);
    expect(branchNameAnswer('MAIN', clone, remote)).toEqual(fresh);
  });

  it.each([
    ['a name neither has', 'ACME-301-csv-export-endpoint'],
    ['a name that only contains the name of the remote', 'export-totals-2'],
  ])('answers %s with a new branch', (_name, typed) => {
    expect(branchNameAnswer(typed, clone, remote)).toEqual(fresh);
  });

  it('makes a new branch of the name of the remote when the search of the remote failed, which gives no branches of the remote', () => {
    expect(branchNameAnswer('export-totals', clone, undefined)).toEqual(fresh);
  });
});
