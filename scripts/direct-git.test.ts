import { dirname } from 'node:path';
import { describe, expect, it } from 'vitest';
import { withoutPaperclipLauncher } from './direct-git.ts';
import { realGit } from './slow-merge-tree.ts';

describe('withoutPaperclipLauncher', () => {
  it('drops the folder of the launcher at the start of the PATH', () => {
    expect(withoutPaperclipLauncher('/tmp/paperclip-github-runtime/abc:/usr/bin')).toBe('/usr/bin');
  });

  it('gives a PATH without the launcher as it is', () => {
    expect(withoutPaperclipLauncher('/usr/local/bin:/usr/bin')).toBe('/usr/local/bin:/usr/bin');
  });

  it('drops the launcher in the middle and more than one launcher, keeping the order of the rest', () => {
    expect(withoutPaperclipLauncher('/usr/local/bin:/tmp/paperclip-github-runtime/abc:/usr/bin')).toBe('/usr/local/bin:/usr/bin');
    expect(withoutPaperclipLauncher('/tmp/paperclip-github-runtime/a:/opt/bin:/tmp/paperclip-github-runtime/b:/usr/bin')).toBe('/opt/bin:/usr/bin');
  });

  it('gives an empty PATH for an empty or missing one', () => {
    expect(withoutPaperclipLauncher('')).toBe('');
    expect(withoutPaperclipLauncher(undefined)).toBe('');
  });
});

describe('the PATH of the tests', () => {
  it('finds a git that is not the launcher of Paperclip', () => {
    expect(dirname(realGit(process.env.PATH))).not.toContain('paperclip-github-runtime');
  });
});
