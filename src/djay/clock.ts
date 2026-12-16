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
  reposition: boolean, sinceSeek: number
) {
  const error = Math.abs(drift);
  if (!playing) return { seek: error > 0.07 && sinceSeek >= 300, speed: 1 };
  if (error < 0.08) return { seek: false, speed: 1 };
  const fast = !serverSeek && buffered;
  const seek = (reposition && error > 0.32 && sinceSeek >= 300) ||
    (fast && error > 0.4 && sinceSeek >= 500) ||
    (!serverSeek && error > 2 && sinceSeek >= 4000);
  const speed = seek ? 1 : 1 + Math.min(0.1, Math.max(-0.1, drift * 0.25));
  return { seek, speed };
}
