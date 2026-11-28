import { describe, expect, it } from 'vitest';
import { customTabLabel } from './tab-label.ts';

const FOLDER = { name: 'workspace', path: '/disk/workspace' };
const LATE_FEE = '/disk/workspace/z-tickets/ACME-100/ACME-101/billing-api/src/late-fee.ts';
const label = (patterns: unknown, path = LATE_FEE, folder: typeof FOLDER | undefined = FOLDER): string | undefined => customTabLabel(patterns, { path, folder });

describe('the tab label that workbench.editor.customLabels.patterns gives', () => {
  it('gives a file under the folder of the workspace the label of the pattern that starts with the name of that folder', () => {
    expect(label({ 'workspace/z-tickets/ACME-100/ACME-101/billing-api/**': '${filename}.${extname} · 101' })).toBe('late-fee.ts · 101');
  });

  it('gives nothing to a file that no pattern matches, or when there is no pattern', () => {
    expect(label({ 'workspace/z-tickets/ACME-100/ACME-101/web-app/**': '${filename} · 101' })).toBeUndefined();
    expect(label({})).toBeUndefined();
    expect(label(undefined)).toBeUndefined();
  });

  it('does not match a relative pattern against the path on the disk, only against the name of the folder of the workspace and what is below it', () => {
    expect(label({ 'disk/workspace/**': 'ws' })).toBeUndefined();
    expect(label({ 'z-tickets/**': 'ws' })).toBeUndefined();
  });

  it('matches a pattern that starts with a slash against the whole path of the file', () => {
    expect(label({ '/disk/workspace/z-tickets/**': 'abs-${filename}' })).toBe('abs-late-fee');
  });

  it('matches against the whole path when the file is under no folder of the workspace', () => {
    expect(label({ '/other/**': 'x-${filename}' }, '/other/a.ts', undefined)).toBe('x-a');
  });

  it('lets the pattern with the heavier path win: a folder counts 100, a name with a wildcard 50, * 10 and ** 1', () => {
    expect(label({ 'workspace/z-tickets/**': 'short', 'workspace/z-tickets/ACME-100/ACME-101/billing-api/**': 'long' })).toBe('long');
    expect(label({ 'workspace/z-tickets/ACME-100/ACME-101/billing-api/**': 'long', 'workspace/z-tickets/**': 'short' })).toBe('long');
    expect(label({ 'workspace/**': 'wild', 'workspace/z-tickets/ACME-100/ACME-101/billing-api/src/late-fee.ts': 'exact' })).toBe('exact');
  });

  it('matches without caring about upper and lower case', () => {
    expect(label({ 'WORKSPACE/Z-Tickets/**': 'ci' })).toBe('ci');
  });

  it('skips a template with no letter or digit, and a value that is not text', () => {
    expect(label({ 'workspace/**': '-' })).toBeUndefined();
    expect(label({ 'workspace/**': '·' })).toBeUndefined();
    expect(label({ 'workspace/**': 5 })).toBeUndefined();
  });

  it.each([
    ['the name up to the first dot and what comes after it', '/disk/workspace/a/report.min.js', '${filename}|${extname}', 'report|min.js'],
    ['a name with no dot as the name, and leaves ${extname} as it is', '/disk/workspace/a/Makefile', '${filename}.${extname} · 101', 'Makefile.${extname} · 101'],
    ['the leading dots as part of the name', '/disk/workspace/a/.gitignore', '${filename}|${extname}', '.gitignore|${extname}'],
    ['the extension of a hidden file with one', '/disk/workspace/a/.eslintrc.json', '${filename}|${extname}', '.eslintrc|json'],
  ])('reads %s', (_what, path, template, expected) => {
    expect(label({ 'workspace/**': template }, path)).toBe(expected);
  });
});
