import { describe, expect, it } from 'vitest';
import { COMPARE_COPY, COMPARE_WITH_REFERENCE, OPEN_COPY, OPEN_IN_REFERENCE, REFERENCE_COPY_KEY, targetLine } from './copy-target.ts';

describe('targetLine', () => {
  it.each<[string, number | undefined, number | undefined, number]>([
    ['the line of the cursor, when the copy has it', 1, 4, 1],
    ['the first line, with the cursor on it', 0, 4, 0],
    ['the last line, with the cursor on it', 3, 4, 3],
    ['the last line of the copy, with the cursor on a line after the end of it', 9, 4, 3],
    ['the last line of a copy with a single line, with the cursor on a line after it', 5, 1, 0],
    ['the first line, with no text editor active', undefined, 4, 0],
    ['the first line, with no text editor active and a copy that was not read', undefined, undefined, 0],
    ['the line of the cursor, with a copy that could not be read', 7, undefined, 7],
  ])('gives %s', (_name, cursor, lineCount, expected) => {
    expect(targetLine(cursor, lineCount)).toBe(expected);
  });
});

describe('the commands of the buttons of a copy', () => {
  it('have the tooltips of DESIGN.md C4 and different ids', () => {
    expect([OPEN_COPY.title, COMPARE_COPY.title]).toEqual(['Open', 'Compare with Reference']);
    expect(OPEN_COPY.command).not.toBe(COMPARE_COPY.command);
  });
});

describe('the commands at the top of the editor', () => {
  it('have the titles of DESIGN.md C7, ids of their own and a key of the context of their own', () => {
    expect([OPEN_IN_REFERENCE.title, COMPARE_WITH_REFERENCE.title]).toEqual(['Open in Reference', 'Compare with Reference']);
    expect(new Set([OPEN_COPY.command, COMPARE_COPY.command, OPEN_IN_REFERENCE.command, COMPARE_WITH_REFERENCE.command]).size).toBe(4);
    expect(REFERENCE_COPY_KEY).toMatch(/^ticketree\./);
  });
});
