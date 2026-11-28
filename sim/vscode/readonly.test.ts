import { describe, expect, it } from 'vitest';
import { isReadonlyFile } from './readonly.ts';

const FOLDER = { name: 'workspace', path: '/disk/workspace' };
const file = (path: string, folder: typeof FOLDER | undefined = FOLDER) => ({ path, folder });

describe('the files that files.readonlyInclude locks', () => {
  it('locks a file under the folder of a pattern that is relative to the folder of the workspace', () => {
    expect(isReadonlyFile({ 'billing-api/**': true }, file('/disk/workspace/billing-api/src/late-fee.ts'))).toBe(true);
    expect(isReadonlyFile({ 'billing-api/**': true }, file('/disk/workspace/billing-api/README.md'))).toBe(true);
  });

  it('does not lock a file that the pattern does not cover: another folder, a folder with a longer name, the same name deeper down', () => {
    const patterns = { 'billing-api/**': true };
    expect(isReadonlyFile(patterns, file('/disk/workspace/web-app/src/index.ts'))).toBe(false);
    expect(isReadonlyFile(patterns, file('/disk/workspace/billing-api-old/src/late-fee.ts'))).toBe(false);
    expect(isReadonlyFile(patterns, file('/disk/workspace/z-tickets/ACME-100/ACME-101/billing-api/src/late-fee.ts'))).toBe(false);
  });

  it('does not start a relative pattern with the name of the folder of the workspace, as a tab label does', () => {
    expect(isReadonlyFile({ 'workspace/billing-api/**': true }, file('/disk/workspace/billing-api/src/late-fee.ts'))).toBe(false);
  });

  it('does not lock a file when the entry says false, and locks it with another entry that says true', () => {
    expect(isReadonlyFile({ 'billing-api/**': false }, file('/disk/workspace/billing-api/a.ts'))).toBe(false);
    expect(isReadonlyFile({ 'billing-api/**': false, 'billing-api/src/**': true }, file('/disk/workspace/billing-api/src/a.ts'))).toBe(true);
  });

  it('matches a pattern that starts with a slash against the whole path of the file', () => {
    expect(isReadonlyFile({ '/disk/workspace/billing-api/**': true }, file('/disk/workspace/billing-api/a.ts'))).toBe(true);
    expect(isReadonlyFile({ '/disk/other/**': true }, file('/disk/workspace/billing-api/a.ts'))).toBe(false);
  });

  it('matches a file under no folder of the workspace only by an absolute pattern', () => {
    expect(isReadonlyFile({ 'billing-api/**': true }, file('/disk/other/billing-api/a.ts', undefined))).toBe(false);
    expect(isReadonlyFile({ '/disk/other/**': true }, file('/disk/other/billing-api/a.ts', undefined))).toBe(true);
  });

  it('tells case apart, as the paths of a Linux disk do', () => {
    expect(isReadonlyFile({ 'Billing-API/**': true }, file('/disk/workspace/billing-api/a.ts'))).toBe(false);
  });

  it('locks nothing with no pattern, or with a value that is not an object', () => {
    for (const patterns of [undefined, null, 'billing-api/**', ['billing-api/**'], 5]) {
      expect(isReadonlyFile(patterns, file('/disk/workspace/billing-api/a.ts'))).toBe(false);
    }
  });

  it('counts only an entry whose value is true', () => {
    expect(isReadonlyFile({ 'billing-api/**': 'yes' }, file('/disk/workspace/billing-api/a.ts'))).toBe(false);
  });
});
