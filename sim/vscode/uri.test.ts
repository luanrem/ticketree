import { describe, expect, it } from 'vitest';
import { Uri } from './types.ts';

describe('the imitation of Uri.from', () => {
  it('builds an address from its parts, with the parts that are left out empty', () => {
    const uri = Uri.from({ scheme: 'ticketree', path: '/referenceAlert:admin-tools' });
    expect(uri).toMatchObject({ scheme: 'ticketree', authority: '', path: '/referenceAlert:admin-tools', query: '', fragment: '' });
  });

  it('gives the path as the file system path, and a string that Uri.parse reads back as the same address', () => {
    const uri = Uri.from({ scheme: 'ticketree', authority: 'rows', path: '/a', query: 'q=1', fragment: 'f' });
    expect(uri.fsPath).toBe('/a');
    expect(Uri.parse(uri.toString())).toMatchObject({ scheme: 'ticketree', authority: 'rows', path: '/a', query: 'q=1', fragment: 'f' });
  });
});
