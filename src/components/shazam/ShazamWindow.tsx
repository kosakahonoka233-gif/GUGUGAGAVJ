import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Disc3,
  Mic,
  Search,
  Loader2,
  Music2,
  AlertCircle,
  Check,
  VolumeX,
  Network,
  Radio,
  Globe,
  FolderSearch,
} from 'lucide-react';
import type {
  AnisongCandidate,
  ProLinkDeckState,
  ProLinkSearchQueryPayload,
  ShazamTrackResult,
} from '../../../electron/preload';
import {
  PROLINK_SYNC_CHANNEL,
  type NextCueTrackInfo,
  type ProLinkSyncMessage,
} from '../../engine/TrackSenseManager';
import type { DeckId } from '../../types/vj';
import '../../utils/theme';

const DECK_BUTTONS: { id: DeckId; cls: string }[] = [
  { id: 'A', cls: 'text-neon-cyan border-neon-cyan/50 hover:bg-neon-cyan/20' },
  { id: 'B', cls: 'text-neon-magenta border-neon-magenta/50 hover:bg-neon-magenta/20' },
  { id: 'C', cls: 'text-neon-amber border-neon-amber/50 hover:bg-neon-amber/20' },
  { id: 'D', cls: 'text-neon-violet border-neon-violet/50 hover:bg-neon-violet/20' },
];

const TIER_BADGES: Record<AnisongCandidate['tier'], string> = {
  'NCOP/NCED': 'bg-neon-emerald/25 text-neon-emerald border-neon-emerald',
  'OP/ED': 'bg-neon-emerald/15 text-neon-emerald border-neon-emerald/50',
  LIVE: 'bg-neon-violet/20 text-neon-violet border-neon-violet/60',
  PV: 'bg-neon-cyan/20 text-neon-cyan border-neon-cyan/50',
  MAD: 'bg-neon-magenta/20 text-neon-magenta border-neon-magenta/50',
  VIDEO: 'bg-studio-surface text-slate-400 border-studio-border',
};

/**
 * Preprocesses mic/line-in PCM for ShazamIO (optimized for both quiet studio & loud club PA):
 * 1. Gentle 1st-order high-pass (~70Hz) to strip DC offset & sub-bass PA rumble
 * 2. Keep native sample rate (44.1kHz / 48kHz) for shazamio-core's anti-aliased Rust resampler
 * 3. Strictly linear, distortion-free gain:
 *    - AUTO mode: boosts quiet signals toward ~0.16 RMS (up to 20x) or attenuates loud club PA,
 *      always capped at 0.92 / peak so the waveform stays 100% linear with ZERO clipping/harmonics.
 *    - MANUAL mode: applies user gain (0.2x - 12x), also peak-protected against hard clipping.
 */
function encodeMonoWav(
  rawSamples: Float32Array,
  sampleRate: number,
  autoGain: boolean,
  manualGain: number
): Uint8Array {
  const rc = 1 / (2 * Math.PI * 70);
  const dt = 1 / sampleRate;
  const alpha = rc / (rc + dt);
  const samples = new Float32Array(rawSamples.length);
  let prevIn = 0;
  let prevOut = 0;
  let peak = 0;
  for (let i = 0; i < rawSamples.length; i++) {
    const x = rawSamples[i];
    const y = alpha * (prevOut + x - prevIn);
    samples[i] = y;
    const abs = Math.abs(y);
    if (abs > peak) peak = abs;
    prevIn = x;
    prevOut = y;
  }

  const numBytes = samples.length * 2;
  const buffer = new ArrayBuffer(44 + numBytes);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + numBytes, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, numBytes, true);

  const maxSafeGain = peak > 0.0002 ? Math.min(120, 0.92 / peak) : 1;
  const effectiveGain = autoGain
    ? maxSafeGain
    : Math.min(manualGain, peak > 0.0002 ? 0.95 / peak : manualGain);

  let offset = 44;
  for (let i = 0; i < samples.length; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i] * effectiveGain));
    view.setInt16(offset, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
    offset += 2;
  }

  return new Uint8Array(buffer);
}

const WAV_WORKER_CODE = `
self.onmessage = function (ev) {
  const { chunks, sampleRate, autoGain, manualGain } = ev.data;
  let totalLen = 0;
  for (let i = 0; i < chunks.length; i++) totalLen += chunks[i].length;
  const rc = 1 / (2 * Math.PI * 70);
  const dt = 1 / sampleRate;
  const alpha = rc / (rc + dt);
  const samples = new Float32Array(totalLen);
  let prevIn = 0;
  let prevOut = 0;
  let peak = 0;
  let idx = 0;
  for (let c = 0; c < chunks.length; c++) {
    const chunk = chunks[c];
    for (let i = 0; i < chunk.length; i++) {
      const x = chunk[i];
      const y = alpha * (prevOut + x - prevIn);
      samples[idx++] = y;
      const abs = Math.abs(y);
      if (abs > peak) peak = abs;
      prevIn = x;
      prevOut = y;
    }
  }
  const numBytes = samples.length * 2;
  const buffer = new ArrayBuffer(44 + numBytes);
  const view = new DataView(buffer);
  const writeStr = (offset, str) => {
    for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
  };
  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + numBytes, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, numBytes, true);
  const maxSafeGain = peak > 0.0002 ? Math.min(120, 0.92 / peak) : 1;
  const effectiveGain = autoGain
    ? maxSafeGain
    : Math.min(manualGain, peak > 0.0002 ? 0.95 / peak : manualGain);
  let offset = 44;
  for (let i = 0; i < samples.length; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i] * effectiveGain));
    view.setInt16(offset, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
    offset += 2;
  }
  self.postMessage(buffer, [buffer]);
};
`;

const AUDIO_WORKLET_CODE = `
class ShazamCaptureProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this._buf = new Float32Array(4096);
    this._pos = 0;
  }
  process(inputs) {
    const input = inputs[0] && inputs[0][0];
    if (!input) return true;
    let offset = 0;
    while (offset < input.length) {
      const take = Math.min(input.length - offset, this._buf.length - this._pos);
      this._buf.set(input.subarray(offset, offset + take), this._pos);
      this._pos += take;
      offset += take;
      if (this._pos >= this._buf.length) {
        const out = this._buf;
        let sumSq = 0;
        for (let i = 0; i < out.length; i += 8) {
          const s = out[i];
          sumSq += s * s;
        }
        const rms = Math.sqrt(sumSq / (out.length / 8));
        this._buf = new Float32Array(4096);
        this._pos = 0;
        this.port.postMessage({ samples: out, rms }, [out.buffer]);
      }
    }
    return true;
  }
}
registerProcessor('shazam-capture-processor', ShazamCaptureProcessor);
`;

function encodeMonoWavAsync(
  chunks: Float32Array[],
  sampleRate: number,
  autoGain: boolean,
  manualGain: number
): Promise<Uint8Array> {
  // Clone lightweight slice array so recording can continue without mutating worker inputs
  const snapChunks = chunks.slice();
  if (typeof Worker !== 'undefined' && typeof Blob !== 'undefined') {
    return new Promise<Uint8Array>((resolve) => {
      const blob = new Blob([WAV_WORKER_CODE], { type: 'application/javascript' });
      const url = URL.createObjectURL(blob);
      const worker = new Worker(url);
      const cleanup = () => {
        worker.terminate();
        URL.revokeObjectURL(url);
      };
      worker.onmessage = (ev: MessageEvent<ArrayBuffer>) => {
        cleanup();
        resolve(new Uint8Array(ev.data));
      };
      worker.onerror = () => {
        cleanup();
        const totalLen = snapChunks.reduce((acc, c) => acc + c.length, 0);
        const merged = new Float32Array(totalLen);
        let off = 0;
        for (const c of snapChunks) {
          merged.set(c, off);
          off += c.length;
        }
        resolve(encodeMonoWav(merged, sampleRate, autoGain, manualGain));
      };
      worker.postMessage({ chunks: snapChunks, sampleRate, autoGain, manualGain });
    });
  }

  const totalLen = snapChunks.reduce((acc, c) => acc + c.length, 0);
  const merged = new Float32Array(totalLen);
  let off = 0;
  for (const c of snapChunks) {
    merged.set(c, off);
    off += c.length;
  }
  return Promise.resolve(encodeMonoWav(merged, sampleRate, autoGain, manualGain));
}

function formatDuration(sec: number): string {
  if (!Number.isFinite(sec) || sec <= 0) return '--:--';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

const LISTEN_SECONDS = 12;
const SHAZAM_ONLINE_SEARCH_KEY = 'gugugaga-shazam-online-search-v1';

function loadOnlineSearchPref(): boolean {
  try {
    const saved = localStorage.getItem(SHAZAM_ONLINE_SEARCH_KEY);
    if (saved === 'false') return false;
  } catch {
    // Ignore storage errors
  }
  return true;
}

export const ShazamWindow: React.FC = () => {
  const { t } = useTranslation();
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState('');
  const [muteAppDuringListen, setMuteAppDuringListen] = useState(true);
  const [onlineVideoSearch, setOnlineVideoSearch] = useState<boolean>(loadOnlineSearchPref);
  const onlineVideoSearchRef = useRef(onlineVideoSearch);
  onlineVideoSearchRef.current = onlineVideoSearch;
  const [autoGain, setAutoGain] = useState(true);
  const [manualGain, setManualGain] = useState(2.5);
  const [phase, setPhase] = useState<'idle' | 'listening' | 'matching' | 'searching'>(
    'idle'
  );
  const [progress, setProgress] = useState(0);
  const [inputLevel, setInputLevel] = useState(0);
  const autoGainRef = useRef(autoGain);
  const manualGainRef = useRef(manualGain);
  autoGainRef.current = autoGain;
  manualGainRef.current = manualGain;
  const [track, setTrack] = useState<ShazamTrackResult | null>(null);
  const [customQuery, setCustomQuery] = useState('');
  const [candidates, setCandidates] = useState<AnisongCandidate[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [sentNotice, setSentNotice] = useState<string | null>(null);
  const [prolinkAutoPaused, setProlinkAutoPaused] = useState(false);
  const [prolinkOnAir, setProlinkOnAir] = useState<ProLinkDeckState | null>(null);
  const [prolinkNextCue, setProlinkNextCue] = useState<NextCueTrackInfo | null>(null);

  const stopCaptureRef = useRef<(() => void) | null>(null);
  const syncChannelRef = useRef<BroadcastChannel | null>(null);
  const runAnisongSearchRef = useRef<
    (title: string, artist: string, overrideQuery?: string, album?: string) => Promise<void>
  >(async () => {});

  useEffect(() => {
    const loadInputs = async () => {
      try {
        const all = await navigator.mediaDevices.enumerateDevices();
        setDevices(all.filter((d) => d.kind === 'audioinput'));
      } catch {
        // Ignore device enumeration errors
      }
    };
    void loadInputs();

    let ch: BroadcastChannel | null = null;
    try {
      ch = new BroadcastChannel(PROLINK_SYNC_CHANNEL);
      syncChannelRef.current = ch;
      ch.onmessage = (ev: MessageEvent<ProLinkSyncMessage>) => {
        const msg = ev.data;
        if (msg?.type === 'sync-state') {
          setProlinkAutoPaused(msg.shazamAutoPaused);
          setProlinkOnAir(msg.onAirDeck);
          setProlinkNextCue(msg.nextCue);
        }
      };
      ch.postMessage({ type: 'request-sync' } satisfies ProLinkSyncMessage);
    } catch {
      syncChannelRef.current = null;
    }

    const unsubQuery = window.luminaAPI?.onShazamProLinkQuery(
      (payload: ProLinkSearchQueryPayload) => {
        setTrack({
          found: true,
          title: payload.title,
          artist: payload.artist,
          album: payload.album,
          coverArt: payload.coverArt,
        });
        const q = `${payload.title} ${payload.artist}`.trim();
        setCustomQuery(q);
        void runAnisongSearchRef.current(
          payload.title,
          payload.artist,
          undefined,
          payload.album
        );
      }
    );

    return () => {
      unsubQuery?.();
      ch?.close();
      syncChannelRef.current = null;
      stopCaptureRef.current?.();
    };
  }, []);

  const runAnisongSearch = async (
    title: string,
    artist: string,
    overrideQuery?: string,
    album?: string
  ) => {
    if (!window.luminaAPI?.searchAnisongVideos) return;
    setPhase('searching');
    setError(null);
    try {
      const results = await window.luminaAPI.searchAnisongVideos(
        title,
        artist,
        overrideQuery,
        album
      );
      setCandidates(results);
      if (results.length === 0) {
        setError(t('shazam.noVideos'));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Search failed');
    } finally {
      setPhase('idle');
    }
  };
  runAnisongSearchRef.current = runAnisongSearch;

  const handleListenAndRecognize = async () => {
    if (phase !== 'idle') return;
    setError(null);
    setTrack(null);
    setCandidates([]);
    setProgress(0);
    setPhase('listening');

    const LISTEN_MS = LISTEN_SECONDS * 1000;
    let stream: MediaStream | null = null;
    let ctx: AudioContext | null = null;

    try {
      if (muteAppDuringListen) {
        await window.luminaAPI?.setShazamAppMuted(true);
      }

      stream = await navigator.mediaDevices.getUserMedia({
        audio: selectedDeviceId
          ? {
              deviceId: { exact: selectedDeviceId },
              echoCancellation: false,
              noiseSuppression: false,
              autoGainControl: false,
            }
          : {
              echoCancellation: false,
              noiseSuppression: false,
              autoGainControl: false,
            },
        video: false,
      });

      // Refresh labeled device list only if labels were missing before mic permission was granted
      if (devices.length === 0 || devices.some((d) => !d.label)) {
        const all = await navigator.mediaDevices.enumerateDevices();
        setDevices(all.filter((d) => d.kind === 'audioinput'));
      }

      // Use 'playback' latencyHint so mic capture never contends with mainWindow's
      // 'interactive' DJ audio mixer clock on Windows WASAPI.
      ctx = new AudioContext({ latencyHint: 'playback' });
      const source = ctx.createMediaStreamSource(stream);
      const chunks: Float32Array[] = [];
      let latestRms = 0;
      let captureNode: AudioNode | null = null;
      let silentSink: GainNode | null = null;
      let workletUrl: string | null = null;

      // Prefer off-main-thread AudioWorkletNode; gracefully fall back to ScriptProcessorNode
      if (ctx.audioWorklet && typeof AudioWorkletNode !== 'undefined') {
        try {
          const blob = new Blob([AUDIO_WORKLET_CODE], { type: 'application/javascript' });
          workletUrl = URL.createObjectURL(blob);
          await ctx.audioWorklet.addModule(workletUrl);
          const worklet = new AudioWorkletNode(ctx, 'shazam-capture-processor', {
            numberOfInputs: 1,
            numberOfOutputs: 0,
            channelCount: 1,
          });
          worklet.port.onmessage = (ev: MessageEvent<{ samples: Float32Array; rms: number }>) => {
            chunks.push(ev.data.samples);
            latestRms = ev.data.rms;
          };
          source.connect(worklet);
          captureNode = worklet;
        } catch {
          if (workletUrl) {
            URL.revokeObjectURL(workletUrl);
            workletUrl = null;
          }
          captureNode = null;
        }
      }

      if (!captureNode) {
        const processor = ctx.createScriptProcessor(4096, 1, 1);
        processor.onaudioprocess = (e) => {
          const input = e.inputBuffer.getChannelData(0);
          chunks.push(new Float32Array(input));
          let sumSq = 0;
          for (let i = 0; i < input.length; i += 8) {
            const s = input[i];
            sumSq += s * s;
          }
          latestRms = Math.sqrt(sumSq / Math.max(1, input.length / 8));
        };
        silentSink = ctx.createGain();
        silentSink.gain.value = 0;
        source.connect(processor);
        processor.connect(silentSink);
        silentSink.connect(ctx.destination);
        captureNode = processor;
      }

      const buildWavFromChunksAsync = (sampleRate: number): Promise<Uint8Array> =>
        encodeMonoWavAsync(
          chunks,
          sampleRate,
          autoGainRef.current,
          manualGainRef.current
        );

      // Single combined ~150ms UI timer (instead of 18+ separate setState calls/sec)
      // to minimize React & DWM compositing overhead over the playing main WebGL window.
      const startTs = performance.now();
      const progTimer = window.setInterval(() => {
        const pct = Math.min(100, ((performance.now() - startTs) / LISTEN_MS) * 100);
        setProgress(pct);
        const scaledRms = latestRms * (autoGainRef.current ? 1 : manualGainRef.current);
        const db = scaledRms > 1e-5 ? 20 * Math.log10(scaledRms) : -60;
        const meterPct = Math.max(0, Math.min(100, Math.round(((db + 52) / 50) * 100)));
        setInputLevel(meterPct);
      }, 150);

      // Early-stop at 4.5s: if matched, immediately stop mic & load videos without waiting full 12s.
      // Only 1 probe + 1 final fallback (7.5s apart) so Shazam API is never rate-limited.
      let earlyResult: ShazamTrackResult | null = null;
      let earlyProbeTimer: number | null = null;
      let resolveCapture: (() => void) | null = null;

      await new Promise<void>((resolve) => {
        resolveCapture = resolve;
        const finishTimer = window.setTimeout(resolve, LISTEN_MS);

        earlyProbeTimer = window.setTimeout(async () => {
          if (earlyResult || !ctx) return;
          try {
            const wavSnap = await buildWavFromChunksAsync(ctx.sampleRate);
            const res = await window.luminaAPI?.recognizeShazamWav(wavSnap);
            if (res?.found && !earlyResult) {
              earlyResult = res;
              window.clearTimeout(finishTimer);
              resolveCapture?.();
            }
          } catch {
            // Ignore transient early probe error; full 12s clip will retry
          }
        }, 4500);

        stopCaptureRef.current = () => {
          window.clearTimeout(finishTimer);
          if (earlyProbeTimer !== null) window.clearTimeout(earlyProbeTimer);
          resolve();
        };
      });

      if (earlyProbeTimer !== null) window.clearTimeout(earlyProbeTimer);
      window.clearInterval(progTimer);
      setInputLevel(0);
      stopCaptureRef.current = null;
      captureNode.disconnect();
      silentSink?.disconnect();
      source.disconnect();
      if (workletUrl) URL.revokeObjectURL(workletUrl);
      const sampleRate = ctx.sampleRate;
      await ctx.close();
      ctx = null;
      for (const tr of stream.getTracks()) tr.stop();
      stream = null;

      // Immediately unmute app right after audio capture finishes
      if (muteAppDuringListen) {
        await window.luminaAPI?.setShazamAppMuted(false);
      }

      let result: ShazamTrackResult | undefined = earlyResult ?? undefined;
      if (!result) {
        setPhase('matching');
        const wavBytes = await buildWavFromChunksAsync(sampleRate);
        result = await window.luminaAPI?.recognizeShazamWav(wavBytes);
      }

      if (!result || !result.found) {
        setError(result?.error || t('shazam.notFound'));
        setPhase('idle');
        return;
      }

      setTrack(result);
      try {
        syncChannelRef.current?.postMessage({
          type: 'shazam-track',
          track: {
            title: result.title ?? '',
            artist: result.artist ?? '',
            album: result.album,
            coverArt: result.coverArt,
          },
          ts: Date.now(),
        } satisfies ProLinkSyncMessage);
      } catch {
        // Ignore BroadcastChannel error
      }
      const q = `${result.title ?? ''} ${result.artist ?? ''}`.trim();
      setCustomQuery(q);
      if (onlineVideoSearchRef.current) {
        await runAnisongSearch(result.title ?? '', result.artist ?? '', undefined, result.album);
      } else {
        setCandidates([]);
        setPhase('idle');
        setSentNotice(t('shazam.sentToLocalNotice'));
        setTimeout(() => setSentNotice(null), 2400);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Recognition failed');
      setPhase('idle');
    } finally {
      if (muteAppDuringListen) {
        void window.luminaAPI?.setShazamAppMuted(false);
      }
      if (stream) {
        for (const tr of stream.getTracks()) tr.stop();
      }
      if (ctx) {
        void ctx.close();
      }
    }
  };

  const handleToggleOnlineVideoSearch = () => {
    setOnlineVideoSearch((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(SHAZAM_ONLINE_SEARCH_KEY, String(next));
      } catch {
        // Ignore storage errors
      }
      if (!next) {
        setCandidates([]);
      }
      return next;
    });
  };

  const handleManualSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = customQuery.trim();
    if (!q || phase !== 'idle') return;
    if (!onlineVideoSearch) {
      try {
        syncChannelRef.current?.postMessage({
          type: 'shazam-track',
          track: {
            title: q,
            artist: '',
          },
          ts: Date.now(),
        } satisfies ProLinkSyncMessage);
      } catch {
        // Ignore BroadcastChannel error
      }
      setSentNotice(t('shazam.sentToLocalNotice'));
      setTimeout(() => setSentNotice(null), 2400);
      return;
    }
    // If user re-triggers search with the auto-filled recognized song text, keep structured metadata (title/artist/album)
    const recognizedDefault = track?.found
      ? `${track.title ?? ''} ${track.artist ?? ''}`.trim()
      : '';
    if (track?.found && q === recognizedDefault) {
      void runAnisongSearch(track.title ?? q, track.artist ?? '', undefined, track.album);
    } else {
      void runAnisongSearch(q, '', q);
    }
  };

  const handleImportToDeck = async (deckId: DeckId, cand: AnisongCandidate) => {
    const importMeta = {
      title: track?.found && track.title ? track.title : cand.title,
      artist: track?.found && track.artist ? track.artist : cand.channel,
      artworkDataUrl: (track?.found && track.coverArt) || cand.thumbnail || undefined,
    };
    await window.luminaAPI?.sendShazamToDeck(deckId, cand.url, cand.title, importMeta);
    setSentNotice(t('shazam.sentToDeck', { deck: deckId }));
    setTimeout(() => setSentNotice(null), 2200);
  };

  return (
    <div className="h-screen w-screen bg-studio-bg text-slate-100 flex flex-col p-3 gap-3 select-none overflow-hidden">
      {/* Header */}
      <div className="bg-studio-panel rounded-xl px-3.5 py-2.5 flex items-center justify-between border border-studio-border">
        <div className="flex items-center gap-2">
          <Disc3
            className={`w-5 h-5 text-neon-cyan ${
              phase !== 'idle' ? 'animate-spin' : ''
            }`}
          />
          <div>
            <div className="text-xs font-bold text-white">
              {t('shazam.windowTitle')}
            </div>
            <div className="text-[10px] text-slate-400">
              {t('shazam.priorityHint')}
            </div>
          </div>
        </div>
        {sentNotice && (
          <span className="px-2 py-0.5 rounded bg-neon-emerald/20 border border-neon-emerald/50 text-[10px] font-semibold text-neon-emerald flex items-center gap-1">
            <Check className="w-3 h-3" />
            {sentNotice}
          </span>
        )}
      </div>

      {/* Pro DJ Link Priority Takeover Banner (when CDJ is On-Air, Shazam auto-pauses) */}
      {prolinkAutoPaused && prolinkOnAir?.track && (
        <div className="bg-studio-panel rounded-xl px-3 py-2 border border-red-500/60 space-y-1.5 shrink-0">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-[10px] font-bold text-red-300">
              <Network className="w-3.5 h-3.5 text-neon-cyan shrink-0" />
              <span>{t('prolink.shazamTakeoverTitle')}</span>
            </div>
            <span className="px-1.5 py-0.2 rounded bg-red-500/20 border border-red-500/60 text-[9px] font-mono text-red-300 flex items-center gap-1 shrink-0">
              <Radio className="w-2.5 h-2.5 animate-pulse" />
              CDJ-{prolinkOnAir.deviceId} ON-AIR
            </span>
          </div>
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <div className="min-w-0 flex-1 truncate text-white font-semibold">
              {prolinkOnAir.track.title}{' '}
              <span className="text-slate-400 font-normal">
                — {prolinkOnAir.track.artist}
              </span>
            </div>
            <button
              type="button"
              disabled={phase !== 'idle'}
              onClick={() => {
                const tr = prolinkOnAir.track!;
                setTrack({
                  found: true,
                  title: tr.title,
                  artist: tr.artist,
                  album: tr.album,
                  coverArt: tr.artworkDataUrl ?? undefined,
                });
                setCustomQuery(`${tr.title} ${tr.artist}`.trim());
                void runAnisongSearch(tr.title, tr.artist, undefined, tr.album);
              }}
              className="px-2 py-0.5 rounded bg-neon-cyan/20 border border-neon-cyan/60 text-[10px] font-semibold text-neon-cyan shrink-0 disabled:opacity-50"
            >
              {t('prolink.searchVideoBtn')}
            </button>
          </div>
          {prolinkNextCue && (
            <div className="flex items-center justify-between gap-2 text-[10px] pt-1 border-t border-studio-border/50">
              <div className="min-w-0 flex-1 truncate text-neon-amber">
                <span className="font-mono font-bold mr-1">
                  [{t('prolink.nextCueBadge')} CDJ-{prolinkNextCue.deviceId}]
                </span>
                {prolinkNextCue.title} — {prolinkNextCue.artist}
              </div>
              <button
                type="button"
                disabled={phase !== 'idle'}
                onClick={() => {
                  setTrack({
                    found: true,
                    title: prolinkNextCue.title,
                    artist: prolinkNextCue.artist,
                    album: prolinkNextCue.album,
                    coverArt: prolinkNextCue.artworkDataUrl ?? undefined,
                  });
                  setCustomQuery(
                    `${prolinkNextCue.title} ${prolinkNextCue.artist}`.trim()
                  );
                  void runAnisongSearch(
                    prolinkNextCue.title,
                    prolinkNextCue.artist,
                    undefined,
                    prolinkNextCue.album
                  );
                }}
                className="px-2 py-0.5 rounded bg-neon-amber/20 border border-neon-amber/60 text-[10px] font-semibold text-neon-amber shrink-0 disabled:opacity-50"
              >
                {t('prolink.searchVideoBtn')}
              </button>
            </div>
          )}
        </div>
      )}

      {/* Audio Input & Recognize Trigger */}
      <div className="bg-studio-panel rounded-xl p-3 space-y-2.5 border border-studio-border">
        <div className="flex items-center gap-2 min-w-0">
          <select
            value={selectedDeviceId}
            onChange={(e) => setSelectedDeviceId(e.target.value)}
            className="flex-1 min-w-0 h-8 px-2 rounded-lg bg-studio-bg text-[11px] text-slate-200 focus:outline-none truncate"
          >
            <option value="">{t('shazam.defaultMic')}</option>
            {devices.map((d, idx) => (
              <option key={d.deviceId} value={d.deviceId}>
                {d.label || `Audio Input ${idx + 1}`}
              </option>
            ))}
          </select>

          <button
            type="button"
            disabled={phase !== 'idle'}
            onClick={() => void handleListenAndRecognize()}
            className="h-8 px-3 rounded-lg bg-neon-cyan/20 hover:bg-neon-cyan/30 border border-neon-cyan text-xs font-semibold text-neon-cyan flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-50"
          >
            {phase === 'idle' ? (
              <Mic className="w-3.5 h-3.5" />
            ) : (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            )}
            <span>
              {phase === 'listening'
                ? t('shazam.listening')
                : phase === 'matching'
                ? t('shazam.matching')
                : phase === 'searching'
                ? t('shazam.searching')
                : t('shazam.listenBtn', { sec: LISTEN_SECONDS })}
            </span>
          </button>
        </div>

        {/* Fixed 12s Shazam Native Window (with 4.5s early stop) + YT/Bilibili Toggle + Mute App */}
        <div className="flex items-center justify-between gap-1.5 text-[11px] flex-wrap">
          <span className="text-[10px] font-mono text-slate-400">
            {t('shazam.durationLabel')}: <strong className="text-neon-cyan">12s</strong>
          </span>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleToggleOnlineVideoSearch}
              className={`flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-medium border transition-colors whitespace-nowrap shrink-0 ${
                onlineVideoSearch
                  ? 'bg-neon-cyan/15 border-neon-cyan/50 text-neon-cyan'
                  : 'bg-neon-emerald/15 border-neon-emerald/60 text-neon-emerald'
              }`}
              title={t('shazam.onlineSearchHint')}
            >
              {onlineVideoSearch ? (
                <Globe className="w-3 h-3" />
              ) : (
                <FolderSearch className="w-3 h-3" />
              )}
              <span>
                {onlineVideoSearch
                  ? t('shazam.onlineSearchOn')
                  : t('shazam.onlineSearchOff')}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setMuteAppDuringListen((v) => !v)}
              className={`flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-medium border transition-colors whitespace-nowrap shrink-0 ${
                muteAppDuringListen
                  ? 'bg-neon-amber/20 border-neon-amber/60 text-neon-amber'
                  : 'bg-studio-surface border-studio-border text-slate-400'
              }`}
              title={t('shazam.muteAppHint')}
            >
              <VolumeX className="w-3 h-3" />
              <span>{t('shazam.muteAppLabel')}</span>
            </button>
          </div>
        </div>

        {/* Input Sensitivity Control (AUTO AGC for Club/Room or Manual Gain 0.2x - 12x) */}
        <div className="flex items-center gap-2 text-[10px]">
          <span className="text-slate-400 shrink-0">{t('shazam.gainLabel')}</span>
          <button
            type="button"
            onClick={() => setAutoGain((v) => !v)}
            className={`px-2 py-0.5 rounded font-mono font-bold border shrink-0 transition-colors ${
              autoGain
                ? 'bg-neon-emerald/20 border-neon-emerald/60 text-neon-emerald'
                : 'bg-studio-surface border-studio-border text-slate-400'
            }`}
          >
            {autoGain ? t('shazam.gainAuto') : t('shazam.gainManual')}
          </button>
          <input
            type="range"
            min={0.2}
            max={12}
            step={0.1}
            value={manualGain}
            onChange={(e) => {
              setAutoGain(false);
              setManualGain(Number(e.target.value));
            }}
            className={`flex-1 h-1.5 accent-cyan-400 ${autoGain ? 'opacity-45' : ''}`}
            title={t('shazam.gainHint')}
          />
          <span className="w-10 text-right font-mono text-slate-300 shrink-0">
            {autoGain ? 'AGC' : `${manualGain.toFixed(1)}x`}
          </span>
        </div>

        {/* 10s Listen Progress Bar + Live Logarithmic Input Level Meter */}
        {phase === 'listening' && (
          <div className="space-y-1">
            <div className="h-1.5 w-full rounded-full bg-studio-bg overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-neon-cyan to-neon-magenta transition-all duration-75"
                style={{ width: `${progress}%` }}
              />
            </div>
            <div className="flex items-center gap-1.5">
              <span className="text-[9px] font-mono text-slate-400">IN</span>
              <div className="h-1.5 flex-1 rounded-full bg-studio-bg overflow-hidden">
                <div
                  className={`h-full transition-all duration-75 ${
                    inputLevel > 88
                      ? 'bg-red-500'
                      : inputLevel > 65
                      ? 'bg-neon-amber'
                      : 'bg-neon-emerald'
                  }`}
                  style={{ width: `${inputLevel}%` }}
                />
              </div>
              <span className="text-[9px] font-mono text-slate-400 w-7 text-right">
                {inputLevel}%
              </span>
            </div>
          </div>
        )}

        {/* Editable Anisong Query Bar */}
        <form onSubmit={handleManualSearch} className="flex items-center gap-1.5">
          <input
            type="text"
            value={customQuery}
            onChange={(e) => setCustomQuery(e.target.value)}
            placeholder={t('shazam.searchPlaceholder')}
            className="flex-1 h-7 px-2.5 rounded-lg bg-studio-bg text-[11px] text-slate-200 placeholder:text-slate-500 focus:outline-none"
          />
          <button
            type="submit"
            disabled={phase !== 'idle' || !customQuery.trim()}
            className="h-7 px-2.5 rounded-lg bg-studio-surface text-[11px] font-medium text-slate-200 hover:text-neon-cyan flex items-center gap-1 whitespace-nowrap shrink-0 disabled:opacity-40"
          >
            <Search className="w-3 h-3" />
            <span>{t('shazam.reSearch')}</span>
          </button>
        </form>
      </div>

      {/* Recognized Track Card */}
      {track?.found && (
        <div className="bg-studio-panel rounded-xl p-2.5 border border-studio-border flex items-center gap-3 shrink-0">
          {track.coverArt ? (
            <img
              src={track.coverArt}
              alt={track.title}
              decoding="async"
              className="w-12 h-12 rounded-lg object-cover shrink-0"
            />
          ) : (
            <div className="w-12 h-12 rounded-lg bg-studio-bg flex items-center justify-center shrink-0">
              <Music2 className="w-5 h-5 text-neon-cyan" />
            </div>
          )}
          <div className="min-w-0 flex-1">
            <div className="text-xs font-bold text-white truncate">
              {track.title}
            </div>
            <div className="text-[11px] text-neon-cyan truncate">
              {track.artist}
            </div>
            {track.album && (
              <div className="text-[10px] text-slate-400 truncate">
                {track.album}
              </div>
            )}
          </div>
        </div>
      )}

      {error && (
        <div className="px-3 py-2 rounded-lg bg-red-950/80 border border-red-500/50 text-[11px] text-red-200 flex items-center gap-2 shrink-0">
          <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
          <span className="break-words">{error}</span>
        </div>
      )}

      {/* Ranked 1-5 Anisong Video Candidates (or Local-Only Notice when YT/Bilibili search is OFF) */}
      <div className="flex-1 min-h-0 overflow-y-auto space-y-2 pr-0.5">
        {!onlineVideoSearch && candidates.length === 0 && (
          <div className="rounded-xl bg-studio-panel border border-neon-emerald/40 p-3.5 space-y-2">
            <div className="flex items-center gap-2 text-xs font-bold text-neon-emerald">
              <FolderSearch className="w-4 h-4 shrink-0" />
              <span>{t('shazam.localOnlyBannerTitle')}</span>
            </div>
            <p className="text-[11px] leading-relaxed text-slate-300">
              {t('shazam.localOnlyBannerDesc')}
            </p>
            <button
              type="button"
              onClick={() => void window.luminaAPI?.toggleClipMatchWindow()}
              className="px-2.5 py-1 rounded-lg bg-neon-emerald/15 border border-neon-emerald/50 text-neon-emerald text-[11px] font-semibold hover:bg-neon-emerald/25 transition-colors inline-flex items-center gap-1.5"
            >
              <FolderSearch className="w-3.5 h-3.5" />
              <span>{t('shazam.openLocalMatcherBtn')}</span>
            </button>
          </div>
        )}
        {candidates.map((cand, index) => (
          <div
            key={cand.id}
            className="bg-studio-panel rounded-xl p-2 border border-studio-border flex gap-2.5 items-center"
          >
            {/* Cover Thumbnail */}
            <div className="relative w-28 aspect-video rounded-lg overflow-hidden bg-black shrink-0">
              <img
                src={cand.thumbnail}
                alt={cand.title}
                referrerPolicy="no-referrer"
                loading="lazy"
                decoding="async"
                className="w-full h-full object-cover"
              />
              <span className="absolute top-1 left-1 px-1 py-0.2 rounded bg-black/75 text-[9px] font-mono text-white">
                #{index + 1}
              </span>
              <span
                className={`absolute top-1 right-1 px-1 rounded text-[8px] font-mono font-bold ${
                  cand.platform === 'bilibili'
                    ? 'bg-sky-500/90 text-white'
                    : 'bg-red-600/90 text-white'
                }`}
              >
                {cand.platform === 'bilibili' ? 'BILI' : 'YT'}
              </span>
              <span className="absolute bottom-1 right-1 px-1 rounded bg-black/80 text-[9px] font-mono text-slate-200">
                {formatDuration(cand.duration)}
              </span>
            </div>

            {/* Meta + Send to Deck A/B/C/D */}
            <div className="min-w-0 flex-1 flex flex-col justify-between gap-1.5">
              <div>
                <div className="flex items-center gap-1 mb-0.5 flex-wrap">
                  <span
                    className={`px-1.5 py-0.2 rounded text-[9px] font-mono font-bold border ${TIER_BADGES[cand.tier]}`}
                  >
                    {cand.tier}
                  </span>
                  {cand.isOfficial && (
                    <span className="px-1.5 py-0.2 rounded text-[9px] font-mono font-bold border bg-neon-amber/20 text-neon-amber border-neon-amber/50">
                      {t('shazam.officialBadge')}
                    </span>
                  )}
                  <span className="text-[10px] text-slate-400 truncate">
                    {cand.channel}
                  </span>
                </div>
                <div
                  className="text-[11px] font-medium text-slate-100 line-clamp-2 leading-snug"
                  title={cand.title}
                >
                  {cand.title}
                </div>
              </div>

              <div className="flex items-center gap-1">
                <span className="text-[10px] text-slate-400 mr-0.5">
                  {t('shazam.sendTo')}
                </span>
                {DECK_BUTTONS.map((btn) => (
                  <button
                    key={btn.id}
                    type="button"
                    onClick={() => void handleImportToDeck(btn.id, cand)}
                    className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold border bg-studio-surface transition-colors ${btn.cls}`}
                  >
                    {btn.id}
                  </button>
                ))}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
