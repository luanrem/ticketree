import { describe, expect, it } from 'vitest';
import { readIssueFile } from './issue-file.ts';

const BLANK = { summary: '', status: '', key: '', type: '', parent: '', fetchedOn: '' };

describe('readIssueFile', () => {
  it('reads the fields of an issue file written with bold names', () => {
    const text = [
      'Fetched from Jira on 2026-11-20',
      '',
      '**Key:** ACME-100',
      '**Type:** Story',
      '**Parent:** PLAT-12',
      '**Status:** In Progress',
      '**Assignee:** Sam Rivera',
      '**Summary:** Late fees on invoices',
      '',
      '## Description',
    ].join('\n');
    expect(readIssueFile(text)).toEqual({
      summary: 'Late fees on invoices',
      status: 'In Progress',
      key: 'ACME-100',
      type: 'Story',
      parent: 'PLAT-12',
      fetchedOn: '2026-11-20',
    });
  });

  it('reads a field written without bold', () => {
    expect(readIssueFile('Summary: Late fees\nType: Story')).toMatchObject({ summary: 'Late fees', type: 'Story' });
  });

  it('reads a field with the bold closing before the colon', () => {
    expect(readIssueFile('**Summary**: Late fees')).toMatchObject({ summary: 'Late fees' });
  });

  it('reads an issue file saved with Windows line endings', () => {
    expect(readIssueFile('Fetched from Jira on 2026-11-20\r\n**Type:** Story\r\n**Summary:** Late fees\r\n')).toMatchObject({
      fetchedOn: '2026-11-20',
      type: 'Story',
      summary: 'Late fees',
    });
  });

  it('keeps the first line when a field appears twice', () => {
    expect(readIssueFile('**Summary:** first\n**Summary:** second')).toMatchObject({ summary: 'first' });
  });

  it('leaves a missing field blank', () => {
    expect(readIssueFile('**Type:** Story')).toEqual({ ...BLANK, type: 'Story' });
  });

  it('leaves a field with no value blank', () => {
    expect(readIssueFile('**Summary:**\n**Type:** Story')).toMatchObject({ summary: '', type: 'Story' });
  });

  it('does not take a longer word that starts with the field name for the field', () => {
    expect(readIssueFile('**Typeface:** Serif\nKeywords: a, b')).toEqual(BLANK);
  });

  it('does not read a field name that is only mentioned inside a line', () => {
    expect(readIssueFile('The Summary: of this is long')).toEqual(BLANK);
  });

  it('gives blank fields for an empty file', () => {
    expect(readIssueFile('')).toEqual(BLANK);
  });

  it('gives blank fields for text that is not an issue file', () => {
    expect(readIssueFile('\u0000\u0001 binary � junk\n\n\n')).toEqual(BLANK);
  });

  it('leaves the date blank when there is no fetch line', () => {
    expect(readIssueFile('Fetched from somewhere\n**Type:** Story')).toMatchObject({ fetchedOn: '' });
  });
});
