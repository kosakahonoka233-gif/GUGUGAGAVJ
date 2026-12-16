import { utilityProcess, type UtilityProcess } from 'electron';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  recognizeAudioWav as recognizeDirect,
  searchAnisongVideos as searchDirect,
  shutdownShazamDaemon as shutdownDirect,
  warmupShazamDaemon as warmupDirect,
  type AnisongVideoCandidate,
  type ShazamTrackInfo,
} from './shazamService';
import type { CookieAuthConfig } from './streamResolver';
import type {
  ShazamWorkerPayload,
  ShazamWorkerRequest,
  ShazamWorkerResponse,
} from './shazamWorker';

interface PendingCall {
  resolve: (data: unknown) => void;
  reject: (err: Error) => void;
  timer: NodeJS.Timeout;
}

/**
 * Isolates all Shazam audio fingerprinting & YouTube/Bilibili/Wikipedia searches
 * inside a dedicated low-priority Electron UtilityProcess.
 *
 * Keeps Electron's Main Process (and LocalMediaServer serving live playing videos)
 * 100% free of JSON parsing, Brotli decompression, libuv threadpool contention,
 * and V8 GC pauses.
 */
class ShazamWorkerClient {
  private child: UtilityProcess | null = null;
  private nextId = 1;
  private pending = new Map<number, PendingCall>();
  private workerAvailable = true;

  private resolveWorkerPath(): string | null {
    const candidate = path.join(__dirname, 'shazamWorker.js');
    return fs.existsSync(candidate) ? candidate : null;
  }

  private rejectAllPending(reason: string): void {
    for (const [id, entry] of this.pending.entries()) {
      clearTimeout(entry.timer);
      entry.reject(new Error(reason));
      this.pending.delete(id);
    }
  }

  private ensureWorker(): UtilityProcess | null {
    if (!this.workerAvailable) return null;
    if (this.child) return this.child;

    const workerPath = this.resolveWorkerPath();
    if (!workerPath) {
      this.workerAvailable = false;
      return null;
    }

    try {
      const child = utilityProcess.fork(workerPath, [], {
        serviceName: 'GUGUGAGAVJ Shazam & Search Worker',
        env: {
          ...process.env,
          GUGUGAGA_RESOURCES_PATH: process.resourcesPath ?? '',
          GUGUGAGA_APP_CWD: process.cwd(),
        },
      });

      child.on('spawn', () => {
        if (child.pid) {
          try {
            os.setPriority(child.pid, os.constants.priority.PRIORITY_BELOW_NORMAL);
          } catch {
            // Ignore OS priority errors
          }
        }
      });

      child.on('message', (msg: unknown) => {
        const res = msg as ShazamWorkerResponse | undefined;
        if (!res || typeof res.id !== 'number') return;
        const entry = this.pending.get(res.id);
        if (!entry) return;
        clearTimeout(entry.timer);
        this.pending.delete(res.id);
        if (res.ok) {
          entry.resolve(res.data);
        } else {
          entry.reject(new Error(res.error || 'Shazam worker request failed'));
        }
      });

      child.on('exit', () => {
        if (this.child === child) {
          this.child = null;
          this.rejectAllPending('Shazam background worker exited');
        }
      });

      this.child = child;
      return child;
    } catch {
      this.workerAvailable = false;
      return null;
    }
  }

  private callWorker<T>(
    reqBody: ShazamWorkerPayload,
    timeoutMs: number
  ): Promise<T> {
    const child = this.ensureWorker();
    if (!child) {
      return Promise.reject(new Error('Shazam worker unavailable'));
    }

    const id = this.nextId++;
    return new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error('Shazam worker request timed out'));
      }, timeoutMs);

      this.pending.set(id, {
        resolve: (val) => resolve(val as T),
        reject,
        timer,
      });

      try {
        child.postMessage({ id, ...reqBody } as ShazamWorkerRequest);
      } catch (err) {
        clearTimeout(timer);
        this.pending.delete(id);
        reject(err instanceof Error ? err : new Error(String(err)));
      }
    });
  }

  warmup(): void {
    const child = this.ensureWorker();
    if (!child) {
      warmupDirect();
      return;
    }
    void this.callWorker<boolean>({ type: 'warmup' }, 15000).catch(() => {});
  }

  shutdownDaemon(): void {
    if (!this.child) {
      shutdownDirect();
      return;
    }
    void this.callWorker<boolean>({ type: 'shutdown-daemon' }, 5000).catch(() => {});
  }

  async recognizeAudioWav(wavBytes: Uint8Array): Promise<ShazamTrackInfo> {
    const child = this.ensureWorker();
    if (!child) {
      return recognizeDirect(wavBytes);
    }
    try {
      return await this.callWorker<ShazamTrackInfo>(
        { type: 'recognize', wavBytes },
        30000
      );
    } catch (err) {
      if (!this.workerAvailable) {
        return recognizeDirect(wavBytes);
      }
      throw err;
    }
  }

  async searchAnisongVideos(
    title: string,
    artist: string,
    customQuery?: string,
    cookieAuth?: CookieAuthConfig,
    album = '',
    songSeconds = 0
  ): Promise<AnisongVideoCandidate[]> {
    const child = this.ensureWorker();
    if (!child) {
      return searchDirect(title, artist, customQuery, cookieAuth, album, songSeconds);
    }
    try {
      return await this.callWorker<AnisongVideoCandidate[]>(
        {
          type: 'search',
          title,
          artist,
          customQuery,
          cookieAuth,
          album,
          songSeconds,
        },
        30000
      );
    } catch (err) {
      if (!this.workerAvailable) {
        return searchDirect(title, artist, customQuery, cookieAuth, album, songSeconds);
      }
      throw err;
    }
  }

  stop(): void {
    shutdownDirect();
    const child = this.child;
    this.child = null;
    this.rejectAllPending('App shutting down');
    if (child) {
      try {
        child.postMessage({ id: this.nextId++, type: 'shutdown-daemon' } satisfies ShazamWorkerRequest);
      } catch {
        // Ignore
      }
      try {
        child.kill();
      } catch {
        // Ignore
      }
    }
  }
}

export const shazamWorkerClient = new ShazamWorkerClient();
