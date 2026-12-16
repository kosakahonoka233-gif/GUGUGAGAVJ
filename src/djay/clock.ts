import type { DeckId } from '../types/vj';

// Reuse each panel's native, remux and cache-aware seek paths. Keep the OSC
// clock out of React state so a time update doesn't rerender every deck.
interface Clock {
  source: string;
  time: () => number;
  busy: () => boolean;
  serverSeek: () => boolean;
  seek: (seconds: number) => void;
}
export const clocks = new Map<DeckId, Clock>();

// A remux seek starts a fresh FFmpeg job. Chasing its startup latency with
// more seeks starves the decoder. Catch up at a bounded rate instead.
export function correction(
  drift: number, playing: boolean, serverSeek: boolean, buffered: boolean,
  reposition: boolean, sinceSeek: number, stableMs = Infinity
) {
  const error = Math.abs(drift);
  if (!playing) {
    const seek = serverSeek
      ? error > 0.2 && stableMs >= 250 && sinceSeek >= 1500
      : error > 0.07 && sinceSeek >= 300;
    return { seek, speed: 1 };
  }
  if (error < 0.08) return { seek: false, speed: 1 };
  const fast = !serverSeek && buffered;
  const seek = (reposition && error > 0.32 && sinceSeek >= 300) ||
    (fast && error > 0.4 && sinceSeek >= 500) ||
    (!serverSeek && error > 2 && sinceSeek >= 4000) ||
    (serverSeek && error > 6 && sinceSeek >= 8000);
  // Avoid publishing a different rate to React on every OSC tick.
  const steps = Math.min(5, Math.max(-5, Math.round(drift * 12.5)));
  const speed = seek ? 1 : 1 + steps * 0.02;
  return { seek, speed };
}
