import { getToken } from './api';

export type RealtimeEvent = { id: number; topic: string; payload: any; created_at: string };

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * The server holds the request open and answers the moment something changes, so
 * the screens no longer ask on a fixed timer. A dropped connection (sleeping
 * laptop, a redeploy) is retried with a growing delay and resumes from the last
 * event it saw, so nothing that happened in between is lost.
 */
export function startRealtime(topics: string[], onEvents: (events: RealtimeEvent[]) => void): () => void {
  let stopped = false;
  let cursor = 0;
  let delay = 1000;

  const loop = async () => {
    while (!stopped) {
      const token = getToken();
      if (!token) {
        await sleep(3000);
        continue;
      }
      // A background tab does not need to keep a request open; the cursor catches up
      // as soon as the screen is visible again.
      if (typeof document !== 'undefined' && document.hidden) {
        await sleep(4000);
        continue;
      }
      try {
        const res = await fetch(
          `/api/realtime/poll?since=${cursor}&topics=${encodeURIComponent(topics.join(','))}`,
          { headers: { authorization: `Bearer ${token}` } },
        );
        if (res.status === 401) {
          await sleep(5000);
          continue;
        }
        if (!res.ok) throw new Error(`realtime ${res.status}`);
        const data = await res.json();
        if (typeof data.cursor === 'number' && data.cursor > cursor) cursor = data.cursor;
        if (Array.isArray(data.events) && data.events.length && !stopped) onEvents(data.events);
        delay = 1000;
      } catch {
        await sleep(delay);
        delay = Math.min(15000, delay * 2);
      }
    }
  };

  loop();
  return () => {
    stopped = true;
  };
}
