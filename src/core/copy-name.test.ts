import { describe, expect, it } from 'vitest';
import { copyNameOf } from './copy-name.ts';
import { parseIssueKey, type IssueKey } from './issue-key.ts';
import type { Worktree } from './stories.ts';

const key = parseIssueKey('ACME-101') as IssueKey;
const worktree = (name: string): Worktree => ({ name, path: `/workspace/z-tickets/ACME-100/ACME-101/${name}`, branch: { kind: 'branch', name: 'ACME-101-late-fee' } });
const BILLING = worktree('billing-api');
const WEB = worktree('web-app');

describe('copyNameOf', () => {
  it.each([
    ['the short key alone for the primary worktree', BILLING, BILLING, '101'],
    ['the short key and the repo for an extra worktree', BILLING, WEB, '101/web-app'],
    ['the short key alone for the copy left alone, which is the primary', WEB, WEB, '101'],
  ])('gives %s', (_what, primary, copy, name) => {
    expect(copyNameOf({ key, worktree: primary }, copy)).toBe(name);
  });
});
