/** A timer that was set and may be cancelled; it fires once. */
export interface Timer {
  /** Stops the timer if it has not fired yet. After it fired, or when called again, it does nothing. */
  cancel(): void;
}

/** The time, as the core sees it: it reads no clock by itself. The entry point builds the real one; the tests, one that moves when the test says. */
export interface Clock {
  /** The time now, in milliseconds since 1970. */
  now(): number;
  /** Calls `callback` once, after this many milliseconds. */
  after(milliseconds: number, callback: () => void): Timer;
}
