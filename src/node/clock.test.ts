import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createSystemClock } from './clock.ts';

describe('the clock of the machine', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(Date.UTC(2026, 11, 3, 12, 0, 0));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('says the time of the machine, in milliseconds since 1970', () => {
    const clock = createSystemClock();
    expect(clock.now()).toBe(Date.UTC(2026, 11, 3, 12, 0, 0));
    vi.advanceTimersByTime(1500);
    expect(clock.now()).toBe(Date.UTC(2026, 11, 3, 12, 0, 1, 500));
  });

  it('calls a timer once, after the time it was given', () => {
    const calls: number[] = [];
    const clock = createSystemClock();
    clock.after(60_000, () => calls.push(clock.now()));
    vi.advanceTimersByTime(59_999);
    expect(calls).toEqual([]);
    vi.advanceTimersByTime(1);
    vi.advanceTimersByTime(120_000);
    expect(calls).toEqual([Date.UTC(2026, 11, 3, 12, 1, 0)]);
  });

  it('does not call a timer that was cancelled', () => {
    const calls: string[] = [];
    createSystemClock().after(1000, () => calls.push('late')).cancel();
    vi.advanceTimersByTime(5000);
    expect(calls).toEqual([]);
  });
});
