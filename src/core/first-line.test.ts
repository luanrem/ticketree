import { describe, expect, it } from 'vitest';
import { firstLineOf } from './first-line.ts';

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

  it('gives the first line of the text of a value that is not an Error', () => {
    expect([firstLineOf('plain text\nmore'), firstLineOf(42), firstLineOf(undefined), firstLineOf({ toString: () => '\n  from toString \nmore' })]).toEqual([
      'plain text',
      '42',
      'undefined',
      'from toString',
    ]);
  });
});
