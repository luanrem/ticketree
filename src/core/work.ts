/**
 * The work the extension leaves running on its ports: every read and write of the disk, every `git`, every `gh` and every install. Turning the extension off stops
 * it from starting more, and `finished` waits for what was already running, so that the folder it works in can be deleted after.
 */
export interface Work {
  /** The port, with each of its calls counted while it runs. After `stop`, a call reaches nothing and its promise never settles. */
  track<P extends object>(port: P): P;
  /** From now on, no call reaches a port. */
  stop(): void;
  /** Resolves when every call made until now has answered or failed, and the calls those started too. */
  finished(): Promise<void>;
}

export function createWork(): Work {
  const running = new Set<Promise<unknown>>();
  let stopped = false;
  return {
    track<P extends object>(port: P): P {
      return new Proxy(port, {
        get(target, name, receiver) {
          const value: unknown = Reflect.get(target, name, receiver);
          if (typeof value !== 'function') return value;
          return (...args: unknown[]): unknown => {
            // A promise that never settles, rather than one that fails: the caller of an extension that is off reports nothing.
            if (stopped) return new Promise(() => undefined);
            const result = (value as (...a: unknown[]) => unknown).apply(target, args);
            const call = Promise.resolve(result);
            running.add(call);
            const done = () => running.delete(call);
            void call.then(done, done);
            return result;
          };
        },
      });
    },
    stop() {
      stopped = true;
    },
    async finished() {
      // A call that answers may start another before the wait is over; that one counts too.
      while (running.size > 0) await Promise.allSettled([...running]);
    },
  };
}
