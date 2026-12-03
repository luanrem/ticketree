import { describe, expect, it } from 'vitest';
import { createManualClock } from './manual-clock.ts';

describe('the manual clock', () => {
  it('stands still until it is advanced, and says the time it was given', async () => {
    const clock = createManualClock(1000);
    expect(clock.now()).toBe(1000);
    await clock.advance(250);
    expect(clock.now()).toBe(1250);
  });

  it('calls a timer once when its time comes, with the time of the timer on the clock, and not before', async () => {
    const clock = createManualClock(0);
    const called: number[] = [];
    clock.after(100, () => called.push(clock.now()));
    await clock.advance(99);
    expect(called).toEqual([]);
    await clock.advance(1);
    await clock.advance(500);
    expect(called).toEqual([100]);
  });

  it('calls the timers in the order of their time, and a timer that a timer sets falls due on the same advance when its time is inside it', async () => {
    const clock = createManualClock(0);
    const called: string[] = [];
    clock.after(30, () => called.push('c'));
    clock.after(10, () => {
      called.push('a');
      clock.after(10, () => called.push('b'));
    });
    await clock.advance(40);
    expect(called).toEqual(['a', 'b', 'c']);
  });

  it('does not call a timer that was cancelled, and counts the timers that are still set', async () => {
    const clock = createManualClock(0);
    const called: string[] = [];
    const cancelled = clock.after(10, () => called.push('cancelled'));
    clock.after(20, () => called.push('kept'));
    expect(clock.pending()).toBe(2);
    cancelled.cancel();
    cancelled.cancel();
    expect(clock.pending()).toBe(1);
    await clock.advance(30);
    expect(called).toEqual(['kept']);
    expect(clock.pending()).toBe(0);
  });
});
