import { describe, expect, it } from 'vitest';
import type { ReferenceItem } from './reference-view.ts';
import { buildReferenceView } from './reference-view.ts';
import { labelColorAt, rowAddress } from './row.ts';

const items: ReferenceItem[] = [
  { name: 'admin-tools', status: { kind: 'alert', reasons: ['onSubtaskBranch'], defaultBranch: 'master' } },
  { name: 'billing-api', status: { kind: 'upToDate', defaultBranch: 'main', shallow: false } },
];

describe('the address of a row', () => {
  const { rows } = buildReferenceView(items);
  const [alert, group] = rows;
  const inGroup = group?.children[0];

  it('has the scheme ticketree, and the address of a row differs from that of every other row', () => {
    const addresses = [alert, group, inGroup].map((row) => (row ? rowAddress(row) : undefined));
    expect(addresses.map((address) => address?.scheme)).toEqual(['ticketree', 'ticketree', 'ticketree']);
    expect(new Set(addresses.map((address) => address?.path)).size).toBe(3);
  });

  it('gives the color of the label of the row that has the address', () => {
    expect(labelColorAt(rows, alert ? rowAddress(alert) : { scheme: '', path: '' })).toBe('list.errorForeground');
  });

  it('gives no color for a row whose label has none, at any depth', () => {
    expect(labelColorAt(rows, group ? rowAddress(group) : { scheme: '', path: '' })).toBeUndefined();
    expect(labelColorAt(rows, inGroup ? rowAddress(inGroup) : { scheme: '', path: '' })).toBeUndefined();
  });

  it('gives no color for an address of no row, or of another scheme', () => {
    expect(labelColorAt(rows, { scheme: 'ticketree', path: '/referenceAlert:missing' })).toBeUndefined();
    expect(labelColorAt(rows, { scheme: 'file', path: alert ? rowAddress(alert).path : '' })).toBeUndefined();
  });
});
