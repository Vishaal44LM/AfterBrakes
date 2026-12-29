import axios from 'axios';

/** Worth another try: no answer at all (phone just woke up, weak signal) or the server is starting up. Never a "no" from the server. */
function isPassing(error: unknown) {
  if (axios.isCancel(error) || !axios.isAxiosError(error)) return false;
  const status = error.response?.status;
  return status === undefined || status === 408 || status >= 500;
}

function pause(ms: number, signal?: AbortSignal) {
  return new Promise<void>(resolve => {
    const done = () => {
      clearTimeout(timer);
      window.removeEventListener('online', done);
      signal?.removeEventListener('abort', done);
      resolve();
    };
    const timer = setTimeout(done, ms);
    window.addEventListener('online', done); // back on the internet: no need to wait
    signal?.addEventListener('abort', done);
  });
}

/** Runs a read again a few times before giving up, waiting a little longer each time. Only for requests that change nothing. */
export async function withRetry<T>(run: () => Promise<T>, signal?: AbortSignal, waits = [600, 1800, 4500]): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await run();
    } catch (error) {
      if (attempt >= waits.length || signal?.aborted || !isPassing(error)) throw error;
      await pause(waits[attempt], signal);
      if (signal?.aborted) throw error;
    }
  }
}

/** Keeps the old list when nothing in it changed, so a routine check doesn't redraw the screen. */
export function keepIfSame<T>(next: T) {
  return (prev: T): T => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next);
}
