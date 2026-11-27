import { describe, expect, it } from 'vitest';
import { evaluateWhen } from './when.ts';

describe('evaluateWhen', () => {
  const keys = { view: 'ticketree.stories', viewItem: 'subtask.worktree', ready: true, count: 0 };

  it('is true when there is no clause', () => {
    expect(evaluateWhen(undefined, keys)).toBe(true);
    expect(evaluateWhen('  ', keys)).toBe(true);
  });

  it.each([
    ['view == ticketree.stories', true],
    ['view == ticketree.reference', false],
    ['view != ticketree.reference', true],
    ["viewItem == 'subtask.worktree'", true],
    ['viewItem =~ /^subtask/', true],
    ['viewItem =~ /^story$/', false],
    ['ready', true],
    ['!ready', false],
    ['count', false],
    ['missing', false],
    ['true', true],
    ['false || ready', true],
    ['view == ticketree.stories && viewItem =~ /worktree$/', true],
    ['view == ticketree.stories && viewItem == story', false],
    ['view == nope || viewItem == nope || ready', true],
    ['!(view == nope) && (missing || ready)', true],
  ])('%s is %s', (clause, expected) => {
    expect(evaluateWhen(clause, keys)).toBe(expected);
  });

  it('refuses a clause it cannot read, instead of guessing', () => {
    expect(() => evaluateWhen('view ==', keys)).toThrow(/Cannot read the when clause/);
    expect(() => evaluateWhen('(view == a', keys)).toThrow(/Cannot read the when clause/);
    expect(() => evaluateWhen('view == a b', keys)).toThrow(/Cannot read the when clause/);
  });
});
