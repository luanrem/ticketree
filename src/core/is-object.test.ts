import { describe, expect, it } from 'vitest';
import { isObject } from './is-object.ts';

describe('isObject', () => {
  it.each([
    ['an object', { repo: 'web-app' }, true],
    ['an empty object', {}, true],
    ['null', null, false],
    ['a list', ['web-app'], false],
    ['a text', 'web-app', false],
    ['a number', 3, false],
    ['undefined', undefined, false],
  ])('says whether %s is a JSON object', (_what, value, expected) => {
    expect(isObject(value)).toBe(expected);
  });
});
