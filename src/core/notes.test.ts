import { describe, expect, it } from 'vitest';
import { notesOf } from './notes.ts';

describe('notesOf', () => {
  it('puts spec.md first and the rest in the order of the Explorer, and says spec.md · 2 more, with the notes of ACME-100', () => {
    expect(notesOf(['notes-kickoff.md', 'docs/adr/0001-round-late-fees-per-invoice.md', 'spec.md'])).toEqual({
      files: ['spec.md', 'docs/adr/0001-round-late-fees-per-invoice.md', 'notes-kickoff.md'],
      description: 'spec.md · 2 more',
    });
  });

  it('orders spec.md, meeting.md and docs/adr/0001-late-fee-cap.md as spec.md, docs/adr/0001-late-fee-cap.md, meeting.md', () => {
    expect(notesOf(['meeting.md', 'spec.md', 'docs/adr/0001-late-fee-cap.md'])).toEqual({
      files: ['spec.md', 'docs/adr/0001-late-fee-cap.md', 'meeting.md'],
      description: 'spec.md · 2 more',
    });
  });

  it('says only the path of a single note, with no · 0 more', () => {
    expect(notesOf(['spec.md'])).toEqual({ files: ['spec.md'], description: 'spec.md' });
  });

  it('gives no notes for an empty list', () => {
    expect(notesOf([])).toBeUndefined();
  });

  it('puts Spec.md directly in the folder first, ignoring case', () => {
    expect(notesOf(['agenda.md', 'Spec.md'])).toEqual({ files: ['Spec.md', 'agenda.md'], description: 'Spec.md · 1 more' });
  });

  it('does not put a spec.md of a subfolder first: agenda.md and docs/spec.md say agenda.md · 1 more', () => {
    expect(notesOf(['docs/spec.md', 'agenda.md'])).toEqual({ files: ['agenda.md', 'docs/spec.md'], description: 'agenda.md · 1 more' });
  });

  it('shows the whole path of the first note when it is in a subfolder, with no spec.md directly in the folder', () => {
    expect(notesOf(['notes-kickoff.md', 'docs/adr/0001-round-late-fees-per-invoice.md'])).toEqual({
      files: ['docs/adr/0001-round-late-fees-per-invoice.md', 'notes-kickoff.md'],
      description: 'docs/adr/0001-round-late-fees-per-invoice.md · 1 more',
    });
  });

  it('orders the rest as the Explorer does, numbers by their value and letters ignoring case', () => {
    expect(notesOf(['b.md', 'A.md', 'note10.md', 'note9.md', 'tickets/01-draft.md'])?.files).toEqual(['A.md', 'b.md', 'note9.md', 'note10.md', 'tickets/01-draft.md']);
  });
});
