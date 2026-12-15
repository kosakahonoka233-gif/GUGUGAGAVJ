import http from 'node:http';
import https from 'node:https';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';

export interface ProxyEntry {
  targetUrl: string;
  headers: Record<string, string>;
}

export interface LocalEntry {
  filePath: string;
  needsRemux: boolean;
}

export interface MuxEntry {
  videoUrl: string;
  audioUrl: string;
  headers: Record<string, string>;
  /** Local bounded-Range proxy URLs used when upstream CDN rejects open-ended FFmpeg GET/Range (e.g., Bilibili Akamai/UPOS) */
  ffmpegVideoUrl?: string;
  ffmpegAudioUrl?: string;
  cachePath?: string;
  cacheReady: boolean;
  cacheProc?: ChildProcessWithoutNullStreams | null;
}

function isBoundedRangeCdn(url: string, headers: Record<string, string>): boolean {
  if (/bilivideo\.(?:com|cn)|akamaized\.net|szbdyd\.com|biliapi\.net/i.test(url)) {
    return true;
  }
  const ref = headers['Referer'] || headers['referer'] || '';
  return /bilibili\.com/i.test(ref);
}

const NATIVE_EXTS = new Set([
  '.mp4',
  '.webm',
  '.m4v',
  '.ogg',
  '.ogv',
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  '.gif',
  '.bmp',
  '.svg',
]);

const MIME_MAP: Record<string, string> = {
  '.mp4': 'video/mp4',
  '.m4v': 'video/mp4',
  '.webm': 'video/webm',
  '.ogg': 'video/ogg',
  '.ogv': 'video/ogg',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.bmp': 'image/bmp',
  '.svg': 'image/svg+xml',
};

function resolveFfmpegPath(): string {
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const rawPath = require('ffmpeg-static') as string | null;
    if (rawPath) {
      const unpacked = rawPath.replace('app.asar', 'app.asar.unpacked');
      if (fs.existsSync(unpacked)) return unpacked;
      if (fs.existsSync(rawPath)) return rawPath;
    }
  } catch {
    // Fallback to system PATH ffmpeg
  }
  return 'ffmpeg';
}

export class LocalMediaServer {
  private server: http.Server | null = null;
  private port = 0;
  private proxyTokens = new Map<string, ProxyEntry>();
  private localTokens = new Map<string, LocalEntry>();
  private muxTokens = new Map<string, MuxEntry>();
  private activeFfmpeg = new Set<ChildProcessWithoutNullStreams>();
  private cacheDir = path.join(os.tmpdir(), 'gugugaga-vj-cache');
  private cachedFilesOrder: string[] = [];
  private cacheDelayTimers = new Set<NodeJS.Timeout>();
  private cacheQueue: Array<{ token: string; entry: MuxEntry }> = [];
  private cacheRunning = false;

  private static readonly MAX_CACHE_FILES = 8;

  private ensureCacheDir(): void {
    try {
      fs.mkdirSync(this.cacheDir, { recursive: true });
    } catch {
      // Ignore dir creation race
    }
  }

  private pruneDiskCache(): void {
    while (this.cachedFilesOrder.length > LocalMediaServer.MAX_CACHE_FILES) {
      const oldFile = this.cachedFilesOrder.shift();
      if (oldFile && fs.existsSync(oldFile)) {
        try {
          fs.unlinkSync(oldFile);
        } catch {
          // Ignore file-in-use cleanup error
        }
      }
    }
  }

  async start(): Promise<number> {
    if (this.server && this.port > 0) return this.port;

    return new Promise((resolve, reject) => {
      const server = http.createServer((req, res) => {
        this.handleRequest(req, res);
      });

      server.on('error', reject);
      server.listen(0, '127.0.0.1', () => {
        const addr = server.address();
        if (addr && typeof addr === 'object') {
          this.port = addr.port;
          this.server = server;
          resolve(this.port);
        } else {
          reject(new Error('Failed to bind local media server'));
        }
      });
    });
  }

  private static readonly MAX_TOKENS = 32;

  private pruneMap<T>(map: Map<string, T>): void {
    while (map.size >= LocalMediaServer.MAX_TOKENS) {
      const oldestKey = map.keys().next().value;
      if (oldestKey !== undefined) map.delete(oldestKey);
      else break;
    }
  }

  registerProxy(targetUrl: string, headers: Record<string, string>): string {
    this.pruneMap(this.proxyTokens);
    const token = crypto.randomBytes(12).toString('hex');
    this.proxyTokens.set(token, { targetUrl, headers });
    return `http://127.0.0.1:${this.port}/proxy?id=${token}`;
  }

  registerDashMux(
    videoUrl: string,
    audioUrl: string,
    headers: Record<string, string>
  ): string {
    this.pruneMap(this.muxTokens);
    const token = crypto.randomBytes(12).toString('hex');
    const useLocalChunkProxy =
      isBoundedRangeCdn(videoUrl, headers) || isBoundedRangeCdn(audioUrl, headers);
    const ffmpegVideoUrl = useLocalChunkProxy
      ? this.registerProxy(videoUrl, headers)
      : videoUrl;
    const ffmpegAudioUrl = useLocalChunkProxy
      ? this.registerProxy(audioUrl, headers)
      : audioUrl;

    const entry: MuxEntry = {
      videoUrl,
      audioUrl,
      headers,
      ffmpegVideoUrl,
      ffmpegAudioUrl,
      cacheReady: false,
      cacheProc: null,
    };
    this.muxTokens.set(token, entry);
    // Delay & serialize background zero-transcode SSD cache so newly loaded decks never
    // compete with initial playback handshake while getting full native byte-range seeking
    // ready within seconds.
    const delayTimer = setTimeout(() => {
      this.cacheDelayTimers.delete(delayTimer);
      if (!this.muxTokens.has(token) || entry.cacheReady || entry.cacheProc) return;
      this.enqueueBackgroundDashCache(token, entry);
    }, 1200);
    this.cacheDelayTimers.add(delayTimer);
    return `http://127.0.0.1:${this.port}/mux?id=${token}`;
  }

  private enqueueBackgroundDashCache(token: string, entry: MuxEntry): void {
    this.cacheQueue.push({ token, entry });
    if (!this.cacheRunning) {
      this.drainBackgroundDashCacheQueue();
    }
  }

  private drainBackgroundDashCacheQueue(): void {
    if (this.cacheRunning) return;
    while (this.cacheQueue.length > 0) {
      const next = this.cacheQueue.shift()!;
      if (!this.muxTokens.has(next.token) || next.entry.cacheReady || next.entry.cacheProc) {
        continue;
      }
      this.cacheRunning = true;
      this.startBackgroundDashCache(next.token, next.entry, () => {
        this.cacheRunning = false;
        this.drainBackgroundDashCacheQueue();
      });
      return;
    }
  }

  private startBackgroundDashCache(
    token: string,
    entry: MuxEntry,
    onDone: () => void
  ): void {
    this.ensureCacheDir();
    const ffmpegBin = resolveFfmpegPath();
    const tmpOut = path.join(this.cacheDir, `${token}.part.mp4`);
    const finalOut = path.join(this.cacheDir, `${token}.mp4`);
    const headerLines = Object.entries(entry.headers)
      .map(([k, v]) => `${k}: ${v}`)
      .join('\r\n');
    const headerArg = headerLines ? `${headerLines}\r\n` : '';

    const vInput = entry.ffmpegVideoUrl ?? entry.videoUrl;
    const aInput = entry.ffmpegAudioUrl ?? entry.audioUrl;
    const isLocalProxy = vInput.startsWith('http://127.0.0.1:');

    const args: string[] = ['-y', '-loglevel', 'error', '-fflags', '+genpts+discardcorrupt'];
    if (!isLocalProxy) {
      args.push('-reconnect', '1', '-reconnect_delay_max', '3', '-rw_timeout', '15000000');
      if (headerArg) args.push('-headers', headerArg);
    }
    args.push('-i', vInput);

    if (!isLocalProxy) {
      args.push('-reconnect', '1', '-reconnect_delay_max', '3', '-rw_timeout', '15000000');
      if (headerArg) args.push('-headers', headerArg);
    }
    args.push('-i', aInput);

    args.push(
      '-map',
      '0:v:0',
      '-map',
      '1:a:0',
      '-c:v',
      'copy',
      '-c:a',
      'copy',
      '-movflags',
      '+faststart',
      '-f',
      'mp4',
      tmpOut
    );

    const proc = spawn(ffmpegBin, args, {
      stdio: ['pipe', 'pipe', 'pipe'],
      windowsHide: true,
    });
    proc.stdout.resume();
    proc.stderr.resume();
    if (proc.pid) {
      try {
        os.setPriority(proc.pid, os.constants.priority.PRIORITY_LOW);
      } catch {
        try {
          os.setPriority(proc.pid, os.constants.priority.PRIORITY_BELOW_NORMAL);
        } catch {
          // Ignore priority error
        }
      }
    }
    entry.cacheProc = proc;
    this.activeFfmpeg.add(proc);

    let finished = false;
    const finishOnce = () => {
      if (finished) return;
      finished = true;
      onDone();
    };

    proc.on('close', (code) => {
      this.activeFfmpeg.delete(proc);
      entry.cacheProc = null;
      if (code === 0 && fs.existsSync(tmpOut) && fs.statSync(tmpOut).size > 32768) {
        try {
          fs.renameSync(tmpOut, finalOut);
          entry.cachePath = finalOut;
          entry.cacheReady = true;
          this.cachedFilesOrder.push(finalOut);
          this.pruneDiskCache();
        } catch {
          // Ignore rename race
        }
      } else {
        try {
          if (fs.existsSync(tmpOut)) fs.unlinkSync(tmpOut);
        } catch {
          // Ignore cleanup
        }
      }
      finishOnce();
    });

    proc.on('error', () => {
      this.activeFfmpeg.delete(proc);
      entry.cacheProc = null;
      finishOnce();
    });
  }

  registerLocalFile(filePath: string): { url: string; needsRemux: boolean } {
    this.pruneMap(this.localTokens);
    const ext = path.extname(filePath).toLowerCase();
    const needsRemux = !NATIVE_EXTS.has(ext);
    const token = crypto.randomBytes(12).toString('hex');
    this.localTokens.set(token, { filePath, needsRemux });
    return {
      url: `http://127.0.0.1:${this.port}/local?id=${token}`,
      needsRemux,
    };
  }

  private setCorsHeaders(res: http.ServerResponse): void {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Range, Content-Type');
    res.setHeader('Access-Control-Expose-Headers', 'Content-Length, Content-Range, Accept-Ranges');
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
  }

  private handleRequest(req: http.IncomingMessage, res: http.ServerResponse): void {
    // Disable TCP Nagle coalescing on localhost streams to prevent 40-200ms chunk stalls on Windows
    req.socket?.setNoDelay(true);
    this.setCorsHeaders(res);

    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }

    const parsed = new URL(req.url ?? '/', `http://127.0.0.1:${this.port}`);
    const token = parsed.searchParams.get('id') ?? '';

    if (parsed.pathname === '/proxy') {
      const entry = this.proxyTokens.get(token);
      if (!entry) {
        res.writeHead(404);
        res.end('Stream token not found');
        return;
      }
      this.serveProxiedStream(entry, req, res);
      return;
    }

    if (parsed.pathname === '/mux-status') {
      const entry = this.muxTokens.get(token);
      if (!entry) {
        res.writeHead(404, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ cacheReady: false }));
        return;
      }
      const ready = Boolean(
        entry.cacheReady && entry.cachePath && fs.existsSync(entry.cachePath)
      );
      res.writeHead(200, {
        'Content-Type': 'application/json',
        'Cache-Control': 'no-store',
      });
      res.end(
        JSON.stringify({
          cacheReady: ready,
          cacheUrl: ready ? `http://127.0.0.1:${this.port}/mux-cache?id=${token}` : null,
        })
      );
      return;
    }

    if (parsed.pathname === '/mux-cache') {
      const entry = this.muxTokens.get(token);
      if (!entry || !entry.cacheReady || !entry.cachePath || !fs.existsSync(entry.cachePath)) {
        res.writeHead(404);
        res.end('Cached MP4 not ready');
        return;
      }
      this.serveNativeFile(entry.cachePath, req, res);
      return;
    }

    if (parsed.pathname === '/mux') {
      const entry = this.muxTokens.get(token);
      if (!entry) {
        res.writeHead(404);
        res.end('Mux token not found');
        return;
      }
      const startSec = Number(parsed.searchParams.get('start') ?? '0');
      this.serveMuxedDash(
        entry,
        Number.isFinite(startSec) ? Math.max(0, startSec) : 0,
        req,
        res
      );
      return;
    }

    if (parsed.pathname === '/local') {
      const entry = this.localTokens.get(token);
      if (!entry || !fs.existsSync(entry.filePath)) {
        res.writeHead(404);
        res.end('Local file not found');
        return;
      }
      const startSec = Number(parsed.searchParams.get('start') ?? '0');
      if (entry.needsRemux) {
        this.serveRemuxedFile(entry.filePath, Number.isFinite(startSec) ? Math.max(0, startSec) : 0, req, res);
      } else {
        this.serveNativeFile(entry.filePath, req, res);
      }
      return;
    }

    res.writeHead(404);
    res.end('Not Found');
  }

  private fetchBoundedChunk(
    urlStr: string,
    headers: Record<string, string>,
    start: number,
    end: number,
    redirectsLeft = 4
  ): Promise<{
    res: http.IncomingMessage;
    status: number;
    total: number;
    contentType: string;
  }> {
    return new Promise((resolve, reject) => {
      const target = new URL(urlStr);
      const transport = target.protocol === 'https:' ? https : http;
      const outHeaders: Record<string, string> = {
        ...headers,
        Range: `bytes=${start}-${end}`,
      };
      const req = transport.request(
        target,
        { method: 'GET', headers: outHeaders, timeout: 15000 },
        (upRes) => {
          const status = upRes.statusCode ?? 0;
          if (
            (status === 301 || status === 302 || status === 307 || status === 308) &&
            upRes.headers.location &&
            redirectsLeft > 0
          ) {
            upRes.resume();
            const nextUrl = new URL(upRes.headers.location, target).toString();
            this.fetchBoundedChunk(nextUrl, headers, start, end, redirectsLeft - 1).then(
              resolve,
              reject
            );
            return;
          }
          if (status !== 206 && status !== 200) {
            upRes.resume();
            reject(new Error(`Upstream HTTP ${status}`));
            return;
          }
          const cr = String(upRes.headers['content-range'] ?? '');
          const m = /bytes\s+(\d+)-(\d+)\/(\d+)/i.exec(cr);
          const total = m
            ? parseInt(m[3], 10)
            : parseInt(String(upRes.headers['content-length'] ?? '0'), 10);
          const contentType = String(upRes.headers['content-type'] ?? 'video/mp4');
          resolve({ res: upRes, status, total, contentType });
        }
      );
      req.on('timeout', () => {
        req.destroy(new Error('Upstream chunk timeout'));
      });
      req.on('error', reject);
      req.end();
    });
  }

  /**
   * Streams Bilibili overseas Akamai (`upos-hz-mirrorakam.akamaized.net`) & UPOS (`bilivideo.com`)
   * media in bounded 2MB `Range: bytes=start-end` chunks. Both CDNs reject open-ended GET /
   * `Range: bytes=0-` with HTTP 403 / 567, whereas bounded Range chunks return HTTP 206 100% reliably.
   */
  private async serveBoundedChunkedProxy(
    entry: ProxyEntry,
    clientReq: http.IncomingMessage,
    clientRes: http.ServerResponse
  ): Promise<void> {
    const CHUNK_SIZE = 2 * 1024 * 1024; // 2MB bounded Range chunks
    let reqStart = 0;
    let reqEnd = Number.POSITIVE_INFINITY;
    const hasClientRange = Boolean(clientReq.headers.range);
    if (clientReq.headers.range) {
      const m = /bytes=(\d*)-(\d*)/.exec(clientReq.headers.range);
      if (m?.[1]) reqStart = parseInt(m[1], 10);
      if (m?.[2]) reqEnd = parseInt(m[2], 10);
    }

    let closed = false;
    let activeUp: http.IncomingMessage | null = null;
    clientReq.on('close', () => {
      closed = true;
      if (activeUp) {
        activeUp.destroy();
        activeUp = null;
      }
    });

    const fetchWithRetry = async (start: number, end: number) => {
      let lastErr: unknown = null;
      for (let attempt = 0; attempt < 3; attempt++) {
        if (closed) throw new Error('Client closed');
        try {
          return await this.fetchBoundedChunk(entry.targetUrl, entry.headers, start, end);
        } catch (err) {
          lastErr = err;
          await new Promise((r) => setTimeout(r, 200 * (attempt + 1)));
        }
      }
      throw lastErr;
    };

    try {
      const firstEnd = Math.min(reqEnd, reqStart + CHUNK_SIZE - 1);
      const first = await fetchWithRetry(reqStart, firstEnd);
      if (closed) {
        first.res.destroy();
        return;
      }

      const total = first.total;
      if (total > 0 && reqStart >= total) {
        first.res.resume();
        clientRes.writeHead(416, { 'Content-Range': `bytes */${total}` });
        clientRes.end();
        return;
      }

      const finalEnd = total > 0 ? Math.min(reqEnd, total - 1) : firstEnd;
      const respLen = Math.max(0, finalEnd - reqStart + 1);

      if (hasClientRange && total > 0) {
        clientRes.writeHead(206, {
          'Content-Type': first.contentType,
          'Content-Range': `bytes ${reqStart}-${finalEnd}/${total}`,
          'Content-Length': respLen,
          'Accept-Ranges': 'bytes',
        });
      } else {
        const hdrs: Record<string, string | number> = {
          'Content-Type': first.contentType,
          'Accept-Ranges': 'bytes',
        };
        if (total > 0) hdrs['Content-Length'] = total;
        clientRes.writeHead(200, hdrs);
      }

      if ((clientReq.method ?? 'GET').toUpperCase() === 'HEAD') {
        first.res.destroy();
        clientRes.end();
        return;
      }

      const pipeChunk = (upRes: http.IncomingMessage): Promise<void> =>
        new Promise((resolve, reject) => {
          activeUp = upRes;
          upRes.on('data', (chunk: Buffer) => {
            if (closed || clientRes.writableEnded) {
              upRes.destroy();
              return;
            }
            if (!clientRes.write(chunk)) {
              upRes.pause();
              clientRes.once('drain', () => {
                if (!closed && !upRes.destroyed) upRes.resume();
              });
            }
          });
          upRes.on('end', () => {
            activeUp = null;
            resolve();
          });
          upRes.on('error', (err) => {
            activeUp = null;
            reject(err);
          });
        });

      await pipeChunk(first.res);
      let cursor =
        first.status === 200 ? finalEnd + 1 : Math.min(firstEnd, finalEnd) + 1;
      while (!closed && !clientRes.writableEnded && total > 0 && cursor <= finalEnd) {
        const nextEnd = Math.min(finalEnd, cursor + CHUNK_SIZE - 1);
        const next = await fetchWithRetry(cursor, nextEnd);
        if (closed) {
          next.res.destroy();
          break;
        }
        await pipeChunk(next.res);
        cursor = nextEnd + 1;
      }

      if (!closed && !clientRes.writableEnded) {
        clientRes.end();
      }
    } catch (err) {
      if (!clientRes.headersSent) {
        clientRes.writeHead(502);
        clientRes.end(`Upstream proxy error: ${err instanceof Error ? err.message : String(err)}`);
      } else if (!clientRes.writableEnded) {
        clientRes.end();
      }
    }
  }

  private serveProxiedStream(
    entry: ProxyEntry,
    clientReq: http.IncomingMessage,
    clientRes: http.ServerResponse,
    redirectsLeft = 4
  ): void {
    if (isBoundedRangeCdn(entry.targetUrl, entry.headers)) {
      void this.serveBoundedChunkedProxy(entry, clientReq, clientRes);
      return;
    }

    const target = new URL(entry.targetUrl);
    const transport = target.protocol === 'https:' ? https : http;

    const outHeaders: Record<string, string> = {
      ...entry.headers,
    };
    if (clientReq.headers.range) {
      outHeaders['Range'] = clientReq.headers.range;
    }

    const upstream = transport.request(
      target,
      { method: clientReq.method ?? 'GET', headers: outHeaders },
      (upRes) => {
        const status = upRes.statusCode ?? 200;
        if (
          (status === 301 || status === 302 || status === 307 || status === 308) &&
          upRes.headers.location &&
          redirectsLeft > 0
        ) {
          upRes.resume();
          const nextUrl = new URL(upRes.headers.location, target).toString();
          this.serveProxiedStream(
            { targetUrl: nextUrl, headers: entry.headers },
            clientReq,
            clientRes,
            redirectsLeft - 1
          );
          return;
        }

        const passHeaders: Record<string, string | string[]> = {};
        const forwardKeys = [
          'content-type',
          'content-length',
          'content-range',
          'accept-ranges',
        ];
        for (const k of forwardKeys) {
          const val = upRes.headers[k];
          if (val !== undefined) passHeaders[k] = val;
        }

        clientRes.writeHead(status, passHeaders);
        upRes.pipe(clientRes);
      }
    );

    upstream.on('error', (err) => {
      if (!clientRes.headersSent) {
        clientRes.writeHead(502);
        clientRes.end(`Upstream proxy error: ${err.message}`);
      }
    });

    clientReq.on('close', () => {
      upstream.destroy();
    });

    upstream.end();
  }

  private serveNativeFile(
    filePath: string,
    req: http.IncomingMessage,
    res: http.ServerResponse
  ): void {
    const stat = fs.statSync(filePath);
    const totalSize = stat.size;
    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME_MAP[ext] ?? 'video/mp4';
    const range = req.headers.range;

    if (range) {
      const match = /bytes=(\d*)-(\d*)/.exec(range);
      const start = match?.[1] ? parseInt(match[1], 10) : 0;
      const end = match?.[2] ? Math.min(parseInt(match[2], 10), totalSize - 1) : totalSize - 1;

      if (start >= totalSize || end < start) {
        res.writeHead(416, { 'Content-Range': `bytes */${totalSize}` });
        res.end();
        return;
      }

      res.writeHead(206, {
        'Content-Range': `bytes ${start}-${end}/${totalSize}`,
        'Accept-Ranges': 'bytes',
        'Content-Length': end - start + 1,
        'Content-Type': contentType,
      });
      const stream = fs.createReadStream(filePath, {
        start,
        end,
        highWaterMark: 256 * 1024,
      });
      req.on('close', () => stream.destroy());
      stream.on('error', () => {
        if (!res.writableEnded) res.end();
      });
      stream.pipe(res);
    } else {
      res.writeHead(200, {
        'Content-Length': totalSize,
        'Accept-Ranges': 'bytes',
        'Content-Type': contentType,
      });
      const stream = fs.createReadStream(filePath, { highWaterMark: 256 * 1024 });
      req.on('close', () => stream.destroy());
      stream.on('error', () => {
        if (!res.writableEnded) res.end();
      });
      stream.pipe(res);
    }
  }

  private serveRemuxedFile(
    filePath: string,
    startSeconds: number,
    req: http.IncomingMessage,
    res: http.ServerResponse
  ): void {
    const ffmpegBin = resolveFfmpegPath();
    const args: string[] = [
      '-loglevel',
      'error',
      '-probesize',
      '256k',
      '-analyzeduration',
      '200000',
      '-fflags',
      '+nobuffer+genpts+discardcorrupt',
      '-flags',
      'low_delay',
    ];

    if (startSeconds > 0) {
      args.push('-ss', startSeconds.toFixed(2));
    }

    // Stream-copy video into fragmented MP4 for zero-transcode hardware playback in Chromium
    args.push('-i', filePath, '-map', '0:v:0', '-map', '0:a:0?', '-c:v', 'copy');
    if (startSeconds > 0) {
      args.push('-af', 'aresample=async=1:first_pts=0', '-c:a', 'aac', '-b:a', '160k');
    } else {
      args.push('-c:a', 'aac', '-b:a', '160k');
    }
    args.push(
      '-avoid_negative_ts',
      'make_zero',
      '-max_interleave_delta',
      '0',
      '-movflags',
      'frag_keyframe+empty_moov+default_base_moof',
      '-f',
      'mp4',
      'pipe:1'
    );

    res.writeHead(200, {
      'Content-Type': 'video/mp4',
      'Cache-Control': 'no-store',
    });

    const proc = spawn(ffmpegBin, args, {
      stdio: ['pipe', 'pipe', 'pipe'],
      windowsHide: true,
    });
    proc.stderr.resume();
    this.activeFfmpeg.add(proc);

    proc.stdout.pipe(res);

    const cleanup = () => {
      this.activeFfmpeg.delete(proc);
      if (!proc.killed) {
        proc.kill('SIGTERM');
      }
    };

    proc.on('close', cleanup);
    proc.on('error', () => {
      cleanup();
      if (!res.headersSent) {
        res.writeHead(500);
      }
      res.end();
    });
    req.on('close', cleanup);
  }

  private serveMuxedDash(
    entry: MuxEntry,
    startSeconds: number,
    req: http.IncomingMessage,
    res: http.ServerResponse,
    attempt = 0
  ): void {
    // Fast path: once background zero-transcode SSD cache finishes, serve directly from local disk
    // -> 0% network drop risk, instant seek/loop, zero CDN stalls during live VJ shows!
    if (entry.cacheReady && entry.cachePath && fs.existsSync(entry.cachePath)) {
      if (startSeconds <= 0.01) {
        this.serveNativeFile(entry.cachePath, req, res);
      } else {
        this.serveRemuxedFile(entry.cachePath, startSeconds, req, res);
      }
      return;
    }

    const ffmpegBin = resolveFfmpegPath();
    const headerLines = Object.entries(entry.headers)
      .map(([k, v]) => `${k}: ${v}`)
      .join('\r\n');
    const headerArg = headerLines ? `${headerLines}\r\n` : '';

    const vInput = entry.ffmpegVideoUrl ?? entry.videoUrl;
    const aInput = entry.ffmpegAudioUrl ?? entry.audioUrl;
    const isLocalProxy = vInput.startsWith('http://127.0.0.1:');

    const args: string[] = [
      '-loglevel',
      'error',
      '-fflags',
      '+genpts+discardcorrupt',
    ];
    args.push('-thread_queue_size', '1024');
    if (!isLocalProxy) {
      args.push(
        '-reconnect',
        '1',
        '-reconnect_delay_max',
        '3',
        '-rw_timeout',
        '15000000'
      );
      if (headerArg) args.push('-headers', headerArg);
    }
    if (startSeconds > 0) args.push('-ss', startSeconds.toFixed(2));
    args.push('-i', vInput);

    args.push('-thread_queue_size', '1024');
    if (!isLocalProxy) {
      args.push(
        '-reconnect',
        '1',
        '-reconnect_delay_max',
        '3',
        '-rw_timeout',
        '15000000'
      );
      if (headerArg) args.push('-headers', headerArg);
    }
    if (startSeconds > 0) args.push('-ss', startSeconds.toFixed(2));
    args.push('-i', aInput);

    // Zero-transcode H.264 DASH video + audio muxing into fragmented MP4:
    // Use pure stream copy (-c:a copy) for AAC/M4A audio even on seeks for instant startup;
    // only transcode when upstream audio is WebM/Opus/Vorbis (incompatible with MP4 container).
    const audioNeedsTranscode = /(?:mime=audio(?:%2F|\/)webm|\.webm(?:\?|$)|opus|vorbis)/i.test(
      entry.audioUrl
    );
    args.push('-map', '0:v:0', '-map', '1:a:0', '-c:v', 'copy');
    if (audioNeedsTranscode) {
      args.push('-af', 'aresample=async=1:first_pts=0', '-c:a', 'aac', '-b:a', '160k');
    } else {
      args.push('-c:a', 'copy');
    }
    args.push(
      '-avoid_negative_ts',
      'make_zero',
      '-movflags',
      'frag_keyframe+empty_moov+default_base_moof',
      '-f',
      'mp4',
      'pipe:1'
    );

    const proc = spawn(ffmpegBin, args, {
      stdio: ['pipe', 'pipe', 'pipe'],
      windowsHide: true,
    });
    proc.stderr.resume();
    this.activeFfmpeg.add(proc);

    let sentHeader = false;
    let clientClosed = false;

    const cleanup = () => {
      this.activeFfmpeg.delete(proc);
      if (!proc.killed) proc.kill('SIGTERM');
    };

    const onClientClose = () => {
      clientClosed = true;
      cleanup();
    };
    req.once('close', onClientClose);

    // Hold HTTP 200 until FFmpeg actually emits valid MP4 bytes;
    // if YouTube/Bilibili CDN drops handshake with 0 bytes, auto-retry up to 2 times!
    proc.stdout.on('data', (chunk: Buffer) => {
      if (clientClosed) return;
      if (!sentHeader) {
        sentHeader = true;
        res.writeHead(200, {
          'Content-Type': 'video/mp4',
          'Cache-Control': 'no-store',
        });
      }
      if (!res.writableEnded) {
        const ok = res.write(chunk);
        if (!ok) {
          proc.stdout.pause();
          res.once('drain', () => {
            if (!clientClosed && !proc.killed) proc.stdout.resume();
          });
        }
      }
    });

    proc.on('close', () => {
      this.activeFfmpeg.delete(proc);
      req.removeListener('close', onClientClose);
      if (clientClosed) return;

      if (!sentHeader && attempt < 2) {
        setTimeout(() => {
          if (!clientClosed && !res.writableEnded) {
            this.serveMuxedDash(entry, startSeconds, req, res, attempt + 1);
          }
        }, 350);
        return;
      }

      if (!sentHeader && !res.headersSent) {
        res.writeHead(502);
      }
      if (!res.writableEnded) {
        res.end();
      }
    });

    proc.on('error', () => {
      cleanup();
      req.removeListener('close', onClientClose);
      if (!clientClosed && !res.headersSent) {
        res.writeHead(500);
      }
      if (!clientClosed && !res.writableEnded) {
        res.end();
      }
    });
  }

  stop(): void {
    for (const t of this.cacheDelayTimers) {
      clearTimeout(t);
    }
    this.cacheDelayTimers.clear();
    this.cacheQueue = [];
    this.cacheRunning = false;
    for (const proc of this.activeFfmpeg) {
      if (!proc.killed) proc.kill('SIGTERM');
    }
    this.activeFfmpeg.clear();
    try {
      if (fs.existsSync(this.cacheDir)) {
        fs.rmSync(this.cacheDir, { recursive: true, force: true });
      }
    } catch {
      // Ignore cache cleanup error on shutdown
    }
    this.server?.close();
    this.server = null;
    this.port = 0;
  }
}
