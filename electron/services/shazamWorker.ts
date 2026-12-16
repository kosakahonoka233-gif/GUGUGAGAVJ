import os from 'node:os';
import {
  recognizeAudioWav,
  searchAnisongVideos,
  shutdownShazamDaemon,
  warmupShazamDaemon,
  type AnisongVideoCandidate,
  type ShazamTrackInfo,
} from './shazamService';
import type { CookieAuthConfig } from './streamResolver';

export type ShazamWorkerPayload =
  | { type: 'warmup' }
  | { type: 'shutdown-daemon' }
  | { type: 'recognize'; wavBytes: Uint8Array }
  | {
      type: 'search';
      title: string;
      artist: string;
      customQuery?: string;
      cookieAuth?: CookieAuthConfig;
      album?: string;
      songSeconds?: number;
    };

export type ShazamWorkerRequest = ShazamWorkerPayload & { id: number };

export type ShazamWorkerResponse =
  | { id: number; ok: true; data: ShazamTrackInfo | AnisongVideoCandidate[] | boolean }
  | { id: number; ok: false; error: string };

// Always run background recognition & search below normal OS priority so live
// WebGL rendering, Chromium GPU decode, and LocalMediaServer I/O always win CPU.
try {
  os.setPriority(process.pid, os.constants.priority.PRIORITY_BELOW_NORMAL);
} catch {
  // Ignore OS priority errors
}

const parentPort = process.parentPort;

if (parentPort) {
  parentPort.on('message', (event) => {
    const req = event.data as ShazamWorkerRequest | undefined;
    if (!req || typeof req.id !== 'number') return;

    void (async () => {
      try {
        if (req.type === 'warmup') {
          warmupShazamDaemon();
          parentPort.postMessage({ id: req.id, ok: true, data: true } satisfies ShazamWorkerResponse);
          return;
        }

        if (req.type === 'shutdown-daemon') {
          shutdownShazamDaemon();
          parentPort.postMessage({ id: req.id, ok: true, data: true } satisfies ShazamWorkerResponse);
          return;
        }

        if (req.type === 'recognize') {
          const bytes =
            req.wavBytes instanceof Uint8Array
              ? req.wavBytes
              : new Uint8Array(req.wavBytes as ArrayBufferLike);
          const result = await recognizeAudioWav(bytes);
          parentPort.postMessage({
            id: req.id,
            ok: true,
            data: result,
          } satisfies ShazamWorkerResponse);
          return;
        }

        if (req.type === 'search') {
          const results = await searchAnisongVideos(
            req.title,
            req.artist,
            req.customQuery,
            req.cookieAuth,
            req.album ?? '',
            req.songSeconds
          );
          parentPort.postMessage({
            id: req.id,
            ok: true,
            data: results,
          } satisfies ShazamWorkerResponse);
          return;
        }
      } catch (err) {
        parentPort.postMessage({
          id: req.id,
          ok: false,
          error: err instanceof Error ? err.message : String(err),
        } satisfies ShazamWorkerResponse);
      }
    })();
  });
}

process.on('exit', () => {
  shutdownShazamDaemon();
});
