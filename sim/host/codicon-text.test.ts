import { describe, expect, it } from 'vitest';
import { parseCodiconText, parseIconId } from './codicon-text.ts';

describe('parseCodiconText', () => {
  it('keeps plain text whole', () => {
    expect(parseCodiconText('fetched 4 min ago')).toEqual([{ kind: 'text', text: 'fetched 4 min ago' }]);
  });

  it('splits icons from text, in order', () => {
    expect(parseCodiconText('$(lock) REF · billing-api')).toEqual([
      { kind: 'icon', id: 'lock', spin: false },
      { kind: 'text', text: ' REF · billing-api' },
    ]);
  });

  it('reads the spin modifier', () => {
    expect(parseCodiconText('$(sync~spin) Syncing 7 of 13')).toEqual([
      { kind: 'icon', id: 'sync', spin: true },
      { kind: 'text', text: ' Syncing 7 of 13' },
    ]);
  });

  it('returns nothing for empty text', () => {
    expect(parseCodiconText('')).toEqual([]);
  });
});

describe('parseIconId', () => {
  it('separates the id from the spin modifier', () => {
    expect(parseIconId('loading~spin')).toEqual({ id: 'loading', spin: true });
    expect(parseIconId('repo')).toEqual({ id: 'repo', spin: false });
  });
});
