import { describe, expect, it } from 'vitest';
import { createFocusReturn } from './focus-return.ts';

describe('the return of the focus to the window', () => {
  it('is not a return when the window loses the focus', () => {
    const watch = createFocusReturn(true);
    expect(watch.returned(false)).toBe(false);
  });

  it('is a return when the window gets the focus after losing it', () => {
    const watch = createFocusReturn(true);
    watch.returned(false);
    expect(watch.returned(true)).toBe(true);
  });

  it('is a return when the window that started without the focus gets it', () => {
    const watch = createFocusReturn(false);
    expect(watch.returned(true)).toBe(true);
  });

  it('is not a return when only the activity changed and the window was already focused', () => {
    const watch = createFocusReturn(true);
    expect(watch.returned(true)).toBe(false);
    expect(watch.returned(true)).toBe(false);
  });

  it('is not a return when only the activity changed and the window was already without the focus', () => {
    const watch = createFocusReturn(false);
    expect(watch.returned(false)).toBe(false);
  });

  it('is not a return when the activity changes after the focus came back', () => {
    const watch = createFocusReturn(true);
    watch.returned(false);
    watch.returned(true);
    expect(watch.returned(true)).toBe(false);
  });

  it('counts two returns when the focus was lost in between', () => {
    const watch = createFocusReturn(true);
    const answers = [false, true, false, true].map((focused) => watch.returned(focused));
    expect(answers).toEqual([false, true, false, true]);
  });
});
