import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { readRepoUrl } from './gh-repo-url.ts';

const recorded = (name: string): string => readFileSync(join(import.meta.dirname, '../../fixtures/gh', name), 'utf8');

describe('reading the address of the repo that gh gives', () => {
  it('reads the recorded answer of shared-types as its address on GitHub', () => {
    expect(readRepoUrl(recorded('repo-view-shared-types.json'))).toEqual({ kind: 'url', url: 'https://github.example/acme/shared-types' });
  });

  it('reads the address of an answer that has other fields besides it', () => {
    expect(readRepoUrl(JSON.stringify({ name: 'shared-types', url: 'https://github.example/acme/shared-types' }))).toEqual({ kind: 'url', url: 'https://github.example/acme/shared-types' });
  });

  it.each([
    ['a text that is not JSON', 'no repo found'],
    ['an empty text', ''],
    ['JSON null', 'null'],
    ['a list', '[]'],
    ['an object without url', '{}'],
    ['an object whose url is empty', JSON.stringify({ url: '' })],
    ['an object whose url is only spaces', JSON.stringify({ url: '  ' })],
    ['an object whose url is not a text', JSON.stringify({ url: 7 })],
  ])('reads %s as the failure unexpected answer from gh', (_what, text) => {
    expect(readRepoUrl(text)).toEqual({ kind: 'failed', detail: 'unexpected answer from gh' });
  });
});
