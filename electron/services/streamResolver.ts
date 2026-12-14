import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { LocalMediaServer } from './mediaServer';

export interface ResolvedStream {
  title: string;
  streamUrl: string;
  duration: number;
  isHls: boolean;
  provider: 'youtube' | 'bilibili' | 'stream';
  artist?: string;
  thumbnail?: string;
}

export type CookieSourceMode = 'none' | 'browser' | 'file';

export type SupportedBrowser =
  | 'edge'
  | 'chrome'
  | 'firefox'
  | 'brave'
  | 'opera'
  | 'vivaldi';

export interface CookieAuthConfig {
  mode: CookieSourceMode;
  browser: SupportedBrowser;
  cookiesFilePath: string;
}

const DEFAULT_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

function detectProvider(url: string): ResolvedStream['provider'] {
  if (/bilibili\.com|b23\.tv/i.test(url)) return 'bilibili';
  if (/youtube\.com|youtu\.be/i.test(url)) return 'youtube';
  return 'stream';
}

function findYtDlpBinary(): string {
  const candidates = [
    path.join(process.resourcesPath ?? '', 'bin', process.platform === 'win32' ? 'yt-dlp.exe' : 'yt-dlp'),
    path.join(process.cwd(), 'bin', process.platform === 'win32' ? 'yt-dlp.exe' : 'yt-dlp'),
  ];
  for (const c of candidates) {
    if (c && fs.existsSync(c)) return c;
  }
  return process.platform === 'win32' ? 'yt-dlp.exe' : 'yt-dlp';
}

interface YtDlpJson {
  title?: string;
  track?: string;
  artist?: string;
  uploader?: string;
  channel?: string;
  thumbnail?: string;
  url?: string;
  duration?: number;
  protocol?: string;
  ext?: string;
  http_headers?: Record<string, string>;
  requested_formats?: Array<{
    url?: string;
    protocol?: string;
    http_headers?: Record<string, string>;
  }>;
}

export async function resolveOnlineStream(
  rawUrl: string,
  mediaServer: LocalMediaServer,
  cookieAuth?: CookieAuthConfig
): Promise<ResolvedStream> {
  const trimmed = rawUrl.trim();
  const provider = detectProvider(trimmed);

  // Direct media links (.mp4 / .webm / .m3u8) can bypass yt-dlp and go straight through local CORS proxy
  if (/\.(mp4|webm|m3u8)(\?.*)?$/i.test(trimmed)) {
    const isHls = /\.m3u8(\?.*)?$/i.test(trimmed);
    const headers: Record<string, string> = { 'User-Agent': DEFAULT_USER_AGENT };
    const proxied = isHls ? trimmed : mediaServer.registerProxy(trimmed, headers);
    return {
      title: path.basename(new URL(trimmed).pathname) || trimmed,
      streamUrl: proxied,
      duration: 0,
      isHls,
      provider,
    };
  }

  const ytDlpBin = findYtDlpBinary();
  // Strictly prefer H.264 (avc1) <=1080p + AAC/M4A so Chromium decodes 100% via GPU
  // without HEVC 10-bit black screens (Bilibili 4K) or broken AV1 mid-stream seeking (YouTube)
  const formatSelector =
    provider === 'bilibili'
      ? 'bestvideo[height<=1080][vcodec^=avc]+bestaudio[ext=m4a]/bestvideo[height<=1080][vcodec^=avc]+bestaudio/best[height<=1080][vcodec^=avc][acodec!=none]/bestvideo[height<=1080][ext=mp4]+bestaudio[ext=m4a]/best[ext=mp4]/best'
      : 'bestvideo[height<=1080][vcodec^=avc1]+bestaudio[ext=m4a]/bestvideo[height<=1080][vcodec^=avc]+bestaudio/best[height<=1080][vcodec^=avc][acodec!=none]/bestvideo[height<=1080][ext=mp4]+bestaudio[ext=m4a]/best';

  const args = [
    '--dump-single-json',
    '--no-playlist',
    '--no-warnings',
    '-f',
    formatSelector,
  ];

  if (provider === 'bilibili') {
    args.push('--referer', 'https://www.bilibili.com/', '--user-agent', DEFAULT_USER_AGENT);
  }

  // Optional user-configured authentication cookies
  if (cookieAuth?.mode === 'browser' && cookieAuth.browser) {
    args.push('--cookies-from-browser', cookieAuth.browser);
  } else if (
    cookieAuth?.mode === 'file' &&
    cookieAuth.cookiesFilePath &&
    fs.existsSync(cookieAuth.cookiesFilePath)
  ) {
    args.push('--cookies', cookieAuth.cookiesFilePath);
  }

  args.push(trimmed);

  const runYtDlp = () =>
    new Promise<YtDlpJson>((resolve, reject) => {
      const proc = spawn(ytDlpBin, args, {
        stdio: ['ignore', 'pipe', 'pipe'],
        windowsHide: true,
        env: { ...process.env, PYTHONIOENCODING: 'utf-8' },
      });
      if (proc.pid) {
        try {
          os.setPriority(proc.pid, os.constants.priority.PRIORITY_BELOW_NORMAL);
        } catch {
          // Ignore priority error
        }
      }
      let stdout = '';
      let stderr = '';
      let settled = false;
      const timer = setTimeout(() => {
        if (!settled) {
          settled = true;
          if (!proc.killed) proc.kill('SIGTERM');
          reject(new Error('yt-dlp timed out while resolving stream URL (25s).'));
        }
      }, 25000);

      proc.stdout.on('data', (chunk: Buffer) => {
        stdout += chunk.toString('utf8');
      });
      proc.stderr.on('data', (chunk: Buffer) => {
        stderr += chunk.toString('utf8');
      });

      proc.on('error', (err) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        reject(
          new Error(
            `yt-dlp not found (${err.message}). Install yt-dlp in PATH or place it in ./bin/.`
          )
        );
      });

      proc.on('close', (code) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (code !== 0) {
          reject(new Error(stderr.trim() || `yt-dlp exited with code ${code}`));
          return;
        }
        try {
          resolve(JSON.parse(stdout) as YtDlpJson);
        } catch (e) {
          reject(new Error(`Failed to parse yt-dlp metadata: ${(e as Error).message}`));
        }
      });
    });

  // Auto-retry once on transient YouTube/Bilibili handshake or edge hiccup so 1-click deck import always succeeds
  let info: YtDlpJson;
  try {
    info = await runYtDlp();
  } catch {
    await new Promise((r) => setTimeout(r, 400));
    info = await runYtDlp();
  }

  const headers: Record<string, string> = {
    'User-Agent': DEFAULT_USER_AGENT,
    ...(info.http_headers ?? info.requested_formats?.[0]?.http_headers ?? {}),
  };

  // Enforce Bilibili anti-hotlink Referer
  if (provider === 'bilibili') {
    headers['Referer'] = 'https://www.bilibili.com/';
  }

  const metaArtist = info.artist || info.channel || info.uploader || '';
  const metaThumb = info.thumbnail || '';

  // Case 1: Separate 1080p DASH video + audio streams -> zero-transcode real-time FFmpeg muxer
  if (
    info.requested_formats &&
    info.requested_formats.length >= 2 &&
    info.requested_formats[0]?.url &&
    info.requested_formats[1]?.url
  ) {
    const streamUrl = mediaServer.registerDashMux(
      info.requested_formats[0].url,
      info.requested_formats[1].url,
      headers
    );
    return {
      title: info.title ?? trimmed,
      streamUrl,
      duration: Number(info.duration ?? 0),
      isHls: false,
      provider,
      artist: metaArtist || undefined,
      thumbnail: metaThumb || undefined,
    };
  }

  // Case 2: Single muxed progressive MP4/WebM or HLS stream
  const directUrl = info.url ?? info.requested_formats?.[0]?.url;
  if (!directUrl) {
    throw new Error('yt-dlp returned no playable stream URL.');
  }

  const protocol = info.protocol ?? info.requested_formats?.[0]?.protocol ?? '';
  const isHls = protocol.includes('m3u8') || /\.m3u8(\?.*)?$/i.test(directUrl);

  // Always route through LocalMediaServer so Chromium WebGL gets clean CORS headers & Range seeking
  const streamUrl = mediaServer.registerProxy(directUrl, headers);

  return {
    title: info.title ?? trimmed,
    streamUrl,
    duration: Number(info.duration ?? 0),
    isHls,
    provider,
    artist: metaArtist || undefined,
    thumbnail: metaThumb || undefined,
  };
}
