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
