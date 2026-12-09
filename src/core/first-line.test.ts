import { describe, expect, it } from 'vitest';
import { firstLineOf, firstLineOfFailure, firstLineOfRefusal } from './first-line.ts';

describe('the first line of an error', () => {
  it('gives the first line of a message of two lines', () => {
    expect(firstLineOf(new Error('EACCES: permission denied\nmore detail'))).toBe('EACCES: permission denied');
  });

  it('skips the blank lines a message starts with', () => {
    expect(firstLineOf(new Error('\n\n  \nfatal: not a git repository\nmore'))).toBe('fatal: not a git repository');
  });

  it('breaks the lines at a carriage return and a line feed, and trims the spaces at both ends', () => {
    expect(firstLineOf(new Error('  Cannot open it. \r\nsecond line'))).toBe('Cannot open it.');
  });

  it('gives an empty text for a message that is empty or has only blank lines', () => {
    expect([firstLineOf(new Error('')), firstLineOf(new Error(' \n\r\n\t'))]).toEqual(['', '']);
  });

  it('gives the first line of the text of a string', () => {
    expect(firstLineOf('plain text\nmore')).toBe('plain text');
  });

  it('gives the text of a number', () => {
    expect(firstLineOf(42)).toBe('42');
  });

  it('gives the text of undefined', () => {
    expect(firstLineOf(undefined)).toBe('undefined');
  });

  it('gives the first line of the text an object gives for itself', () => {
    expect(firstLineOf({ toString: () => '\n  from toString \nmore' })).toBe('from toString');
  });
});

const FAST_FORWARD_HINTS = [
  "hint: Diverging branches can't be fast-forwarded, you need to either:",
  'hint:',
  'hint: \tgit merge --no-ff',
  'hint:',
  'hint: or:',
  'hint:',
  'hint: \tgit rebase',
  'hint:',
  'hint: Disable this message with "git config advice.diverging false"',
].join('\n');

describe('the first line of a refusal of git', () => {
  it.each([
    ['hints before the error', `${FAST_FORWARD_HINTS}\nfatal: Not possible to fast-forward, aborting.`, 'fatal: Not possible to fast-forward, aborting.'],
    [
      'an error with no hints, and the files in the lines below',
      'error: The following untracked working tree files would be overwritten by merge:\n\tdocs/filters.md\nPlease move or remove them before you merge.\nAborting',
      'error: The following untracked working tree files would be overwritten by merge:',
    ],
    ['nothing but hints', 'hint: one\nhint:\nhint: two', 'git failed'],
    ['nothing at all', '', 'git failed'],
    ['nothing but blank lines', '  \n\r\n\t', 'git failed'],
    ['a hint with a space before it', '  hint: one\n \t hint: two\n  fatal: refused', 'fatal: refused'],
    ['lines that end in a carriage return and a line feed', 'hint: one\r\n\r\n  fatal: refused \r\nAborting\r\n', 'fatal: refused'],
    ['a user and a token in an address', "hint: one\nfatal: unable to access 'https://user:token@example.test/shared-types.git/': Could not resolve host", "fatal: unable to access 'https://example.test/shared-types.git/': Could not resolve host"],
  ])('gives the first line that is not blank and not a hint, with no space at its ends, for %s', (_name, output, line) => {
    expect(firstLineOfRefusal(output)).toBe(line);
  });

  it('takes the user and the token out of the address of the only line', () => {
    expect(firstLineOfRefusal('https://user:token@example.test/shared-types.git')).toBe('https://example.test/shared-types.git');
  });
});

describe('the first line of a failure', () => {
  it.each([
    [
      'an error of two lines, with a user and a token in the address of the first',
      new Error("fatal: unable to access 'https://user:token@example.test/web-app.git/'\nhint: check the address"),
      "fatal: unable to access 'https://example.test/web-app.git/'",
    ],
    ['a first line that is blank', new Error('  \n\nEACCES: permission denied\nmore'), 'EACCES: permission denied'],
    ['lines that end in a carriage return and a line feed', new Error('  Cannot open it. \r\nsecond line'), 'Cannot open it.'],
    ['a value that is not an Error, with a secret in it', 'https://user:token@example.test/web-app.git\nmore', 'https://example.test/web-app.git'],
    ['a message that is empty', new Error(''), ''],
    ['a message with only blank lines', new Error(' \n\r\n\t'), ''],
  ])('gives the first line with text, trimmed, with no user and no password in an address, for %s', (_name, error, line) => {
    expect(firstLineOfFailure(error)).toBe(line);
  });

  it('takes the secret out of an address in a line that is not the first one with text, and is not what it gives', () => {
    expect(firstLineOfFailure(new Error('\nfirst\nhttps://user:token@example.test/web-app.git'))).toBe('first');
  });
});
