import { describe, expect, it } from 'vitest';
import { globMatches } from '../../sim/vscode/glob.ts';
import { planReferenceLocks, type ReferenceLocksInput } from './reference-locks.ts';
import type { ReferenceFindings } from './reference-repos.ts';

const BILLING = 'billing-api/**';
const WEB = 'web-app/**';
const BOTH: ReferenceFindings = { repos: ['billing-api', 'web-app'], failed: [] };
const LOCKS: Record<string, boolean> = { [BILLING]: true, [WEB]: true };

const registryOf = (entries: Record<string, boolean>): Map<string, boolean> => new Map(Object.entries(entries));
const inputOf = (over: Partial<ReferenceLocksInput> = {}): ReferenceLocksInput => ({ references: BOTH, current: undefined, registered: new Map(), ...over });

describe('planReferenceLocks', () => {
  it('locks each Reference that git confirmed as a repo and registers it, when the settings and the registry are empty', () => {
    const plan = planReferenceLocks(inputOf());
    expect(plan.readonlyInclude).toEqual(LOCKS);
    expect(Object.fromEntries(plan.registry)).toEqual(LOCKS);
    expect([plan.settingsChanged, plan.registryChanged]).toEqual([true, true]);
  });

  it('writes a pattern that covers every file of the folder of the repo, and only of that folder', () => {
    const [pattern] = Object.keys(planReferenceLocks(inputOf({ references: { repos: ['billing-api'], failed: [] } })).readonlyInclude ?? {});
    expect(pattern).toBeDefined();
    expect(globMatches(pattern ?? '', 'billing-api/src/late-fee.ts')).toBe(true);
    expect(globMatches(pattern ?? '', 'billing-api/README.md')).toBe(true);
    expect(globMatches(pattern ?? '', 'billing-api-old/src/late-fee.ts')).toBe(false);
    expect(globMatches(pattern ?? '', 'z-tickets/ACME-100/ACME-101/billing-api/src/late-fee.ts')).toBe(false);
    expect(globMatches(pattern ?? '', 'web-app/src/index.ts')).toBe(false);
  });

  it('keeps an entry of the extension that is intact, and writes neither the settings nor the registry', () => {
    const plan = planReferenceLocks(inputOf({ current: { ...LOCKS }, registered: registryOf(LOCKS) }));
    expect(plan.readonlyInclude).toEqual(LOCKS);
    expect([plan.settingsChanged, plan.registryChanged]).toEqual([false, false]);
  });

  it('adds the lock of a new repo and leaves the others as they were', () => {
    const plan = planReferenceLocks(inputOf({ current: { [BILLING]: true }, registered: registryOf({ [BILLING]: true }) }));
    expect(plan.readonlyInclude).toEqual(LOCKS);
    expect(Object.fromEntries(plan.registry)).toEqual(LOCKS);
  });

  it('takes the lock of a repo that left the list out of the settings and the registry, and leaves the other', () => {
    const plan = planReferenceLocks(inputOf({ references: { repos: ['web-app'], failed: [] }, current: { ...LOCKS }, registered: registryOf(LOCKS) }));
    expect(plan.readonlyInclude).toEqual({ [WEB]: true });
    expect(plan.registry.has(BILLING)).toBe(false);
    expect([plan.settingsChanged, plan.registryChanged]).toEqual([true, true]);
  });

  it('leaves the settings with no value at all when the last lock is the one that goes', () => {
    const plan = planReferenceLocks(inputOf({ references: { repos: [], failed: [] }, current: { [BILLING]: true }, registered: registryOf({ [BILLING]: true }) }));
    expect(plan.readonlyInclude).toBeUndefined();
    expect(plan.settingsChanged).toBe(true);
  });

  it('leaves alone the entries of the user, whatever they hold, when it adds and when it takes out', () => {
    const mine = { 'notes/**': true, 'vendor/**': false, 'odd/**': 'yes' };
    const plan = planReferenceLocks(inputOf({ references: { repos: ['web-app'], failed: [] }, current: { ...mine, ...LOCKS }, registered: registryOf(LOCKS) }));
    expect(plan.readonlyInclude).toEqual({ ...mine, [WEB]: true });
  });

  it('lets the entry of the user for exactly billing-api/** stand, and neither writes nor registers its own', () => {
    const plan = planReferenceLocks(inputOf({ current: { [BILLING]: false } }));
    expect(plan.readonlyInclude?.[BILLING]).toBe(false);
    expect(plan.registry.has(BILLING)).toBe(false);
    expect(plan.registry.has(WEB)).toBe(true);
  });

  it('lets the entry of the user stand even when it is true, as the extension would write, and does not register it', () => {
    const plan = planReferenceLocks(inputOf({ current: { [BILLING]: true } }));
    expect(plan.registry.has(BILLING)).toBe(false);
    expect(plan.readonlyInclude?.[BILLING]).toBe(true);
  });

  it('makes a lock of the extension that was changed to false by hand a lock of the user: it is still false, and stays after the repo leaves the list', () => {
    const first = planReferenceLocks(inputOf({ current: { ...LOCKS, [BILLING]: false }, registered: registryOf(LOCKS) }));
    expect(first.readonlyInclude?.[BILLING]).toBe(false);
    expect(first.registry.has(BILLING)).toBe(false);
    expect([first.settingsChanged, first.registryChanged]).toEqual([false, true]);

    const gone = planReferenceLocks(inputOf({ references: { repos: ['web-app'], failed: [] }, current: first.readonlyInclude, registered: first.registry }));
    expect(gone.readonlyInclude).toEqual({ [BILLING]: false, [WEB]: true });
  });

  it('brings back a lock of the extension that was deleted by hand while the repo is in the list', () => {
    const plan = planReferenceLocks(inputOf({ current: { [WEB]: true }, registered: registryOf(LOCKS) }));
    expect(plan.readonlyInclude).toEqual(LOCKS);
    expect([plan.settingsChanged, plan.registryChanged]).toEqual([true, false]);
  });

  it('forgets a registered lock that is no longer in the settings and whose repo is gone, without touching the settings', () => {
    const plan = planReferenceLocks(inputOf({ references: { repos: ['web-app'], failed: [] }, current: { [WEB]: true }, registered: registryOf(LOCKS) }));
    expect([plan.settingsChanged, plan.registryChanged]).toEqual([false, true]);
    expect(plan.registry.has(BILLING)).toBe(false);
  });

  it('leaves the lock of a Reference whose reading failed as it was, and creates none for it', () => {
    const plan = planReferenceLocks(inputOf({ references: { repos: ['web-app'], failed: ['billing-api', 'docs-site'] }, current: { [BILLING]: true, [WEB]: true }, registered: registryOf(LOCKS) }));
    expect(plan.readonlyInclude).toEqual(LOCKS);
    expect(Object.keys(plan.readonlyInclude ?? {})).not.toContain('docs-site/**');
    expect([plan.settingsChanged, plan.registryChanged]).toEqual([false, false]);
  });

  it('does not bring back the lock that a Reference whose reading failed had lost, nor forget it', () => {
    const plan = planReferenceLocks(inputOf({ references: { repos: ['web-app'], failed: ['billing-api'] }, current: { [WEB]: true }, registered: registryOf(LOCKS) }));
    expect(plan.readonlyInclude).toEqual({ [WEB]: true });
    expect(plan.registry.get(BILLING)).toBe(true);
    expect([plan.settingsChanged, plan.registryChanged]).toEqual([false, false]);
  });

  it('leaves the locks as they were while the list was not read', () => {
    const plan = planReferenceLocks(inputOf({ references: undefined, current: { ...LOCKS }, registered: registryOf(LOCKS) }));
    expect(plan.readonlyInclude).toEqual(LOCKS);
    expect([plan.settingsChanged, plan.registryChanged]).toEqual([false, false]);
  });

  it('takes the locks out when the list is empty', () => {
    const plan = planReferenceLocks(inputOf({ references: { repos: [], failed: [] }, current: { ...LOCKS }, registered: registryOf(LOCKS) }));
    expect(plan.readonlyInclude).toBeUndefined();
  });

  it('does not touch the settings when their value is not an object, which it does not understand', () => {
    const plan = planReferenceLocks(inputOf({ current: 'not an object' }));
    expect([plan.settingsChanged, plan.registryChanged]).toEqual([false, false]);
  });
});
