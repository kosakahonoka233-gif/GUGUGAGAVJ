import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  AlertTriangle,
  Check,
  ExternalLink,
  Film,
  FolderSearch,
  Loader2,
  RefreshCw,
  Search,
} from 'lucide-react';
import type {
  LocalClipEngineStatus,
  LocalClipMatchItem,
  LocalClipSearchResponse,
} from '../../../electron/preload';
import {
  PROLINK_SYNC_CHANNEL,
  type ProLinkSyncMessage,
} from '../../engine/TrackSenseManager';
import type { DeckId } from '../../types/vj';
import { cleanKeywordText, sanitizeTrackQuery } from '../../utils/trackQuerySanitizer';
import '../../utils/theme';

const DEBOUNCE_MS = 500;
const DECK_IDS: DeckId[] = ['A', 'B', 'C', 'D'];

interface ActiveExternalTrack {
  title: string;
  artist: string;
  source: 'prolink' | 'shazam';
  ts?: number;
}

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '—';
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export const LocalClipMatcherWindow: React.FC = () => {
  const { t } = useTranslation();

  const [activeTrack, setActiveTrack] = useState<ActiveExternalTrack | null>(null);
  const [engineStatus, setEngineStatus] = useState<LocalClipEngineStatus | null>(null);
  const [queryInput, setQueryInput] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [response, setResponse] = useState<LocalClipSearchResponse | null>(null);
  const [loadingDeckKey, setLoadingDeckKey] = useState<string | null>(null);
  const [loadedDeckKey, setLoadedDeckKey] = useState<string | null>(null);
  const [loadErr, setLoadErr] = useState<string | null>(null);

  // Per-session renderer cache so revisiting the same track never triggers IPC again
  const resultCacheRef = useRef(new Map<string, LocalClipSearchResponse>());
  const debounceRef = useRef<number | null>(null);
  const reqSeqRef = useRef(0);
  const lastAutoTrackKeyRef = useRef<string>('');

  // Receive live track updates from Main Window (Pro DJ Link On-Air / Next Cue) and Shazam Window
  useEffect(() => {
    let ch: BroadcastChannel | null = null;
    try {
      ch = new BroadcastChannel(PROLINK_SYNC_CHANNEL);
      ch.onmessage = (ev: MessageEvent<ProLinkSyncMessage>) => {
        const msg = ev.data;
        if (msg?.type === 'sync-state') {
          const np = msg.nowPlaying;
          if (np && (np.source === 'prolink' || np.source === 'shazam') && np.title.trim()) {
            setActiveTrack({
              title: np.title.trim(),
              artist: np.artist.trim(),
              source: np.source,
            });
            return;
          }
          if (msg.nextCue?.title?.trim()) {
            setActiveTrack({
              title: msg.nextCue.title.trim(),
              artist: msg.nextCue.artist.trim(),
              source: 'prolink',
            });
          }
        } else if (msg?.type === 'shazam-track' && msg.track?.title?.trim()) {
          setActiveTrack({
            title: msg.track.title.trim(),
            artist: (msg.track.artist || '').trim(),
            source: 'shazam',
            ts: msg.ts ?? Date.now(),
          });
        }
      };
      ch.postMessage({ type: 'request-sync' } satisfies ProLinkSyncMessage);
    } catch {
      ch = null;
    }

    return () => {
      try {
        ch?.close();
      } catch {
        // Ignore close error
      }
    };
  }, []);

  // Check underlying engine (Everything IPC / macOS Spotlight) on mount
  const refreshEngineStatus = useCallback(async () => {
    if (!window.luminaAPI?.checkLocalClipEngine) return null;
    try {
      const st = await window.luminaAPI.checkLocalClipEngine();
      setEngineStatus(st);
      return st;
    } catch {
      return null;
    }
  }, []);

  useEffect(() => {
    void refreshEngineStatus();
  }, [refreshEngineStatus]);

  const executeSearch = useCallback(
    async (opts: {
      title: string;
      artist?: string;
      customQuery?: string;
      bypassCache?: boolean;
    }) => {
      if (!window.luminaAPI?.searchLocalClips) return;
      const sanitized = sanitizeTrackQuery(opts.title, opts.artist);
      const effectiveKey = opts.customQuery
        ? `manual:${cleanKeywordText(opts.customQuery).toLowerCase()}`
        : `track:${sanitized.primaryQuery.toLowerCase()}||${sanitized.fallbackQuery.toLowerCase()}`;

      if (!opts.customQuery && !sanitized.primaryQuery) return;
      if (opts.customQuery && !cleanKeywordText(opts.customQuery)) return;

      if (!opts.bypassCache) {
        const hit = resultCacheRef.current.get(effectiveKey);
        if (hit) {
          setResponse(hit);
          return;
        }
      }

      const seq = ++reqSeqRef.current;
      setIsSearching(true);
      setLoadErr(null);
      try {
        const res = await window.luminaAPI.searchLocalClips(opts);
        if (seq !== reqSeqRef.current) return;
        setResponse(res);
        setEngineStatus((prev) => ({
          platform: prev?.platform ?? (res.engine === 'spotlight' ? 'darwin' : 'win32'),
          engine: res.engine,
          available: res.status !== 'everything_not_running' && res.status !== 'unsupported',
        }));
        if (res.status === 'ok') {
          if (resultCacheRef.current.size >= 40) {
            const oldest = resultCacheRef.current.keys().next().value;
            if (oldest) resultCacheRef.current.delete(oldest);
          }
          resultCacheRef.current.set(effectiveKey, res);
        }
      } catch (err) {
        if (seq !== reqSeqRef.current) return;
        setLoadErr(err instanceof Error ? err.message : String(err));
      } finally {
        if (seq === reqSeqRef.current) {
          setIsSearching(false);
        }
      }
    },
    []
  );

  // Auto-trigger debounced search when activated or when recognized track changes
  useEffect(() => {
    if (!activeTrack) return;
    const trackKey = `${activeTrack.title.toLowerCase()}||${activeTrack.artist.toLowerCase()}||${activeTrack.ts ?? 0}`;
    if (trackKey === lastAutoTrackKeyRef.current) return;
    lastAutoTrackKeyRef.current = trackKey;

    const sanitized = sanitizeTrackQuery(activeTrack.title, activeTrack.artist);
    setQueryInput(sanitized.primaryQuery || activeTrack.title);

    if (debounceRef.current) {
      window.clearTimeout(debounceRef.current);
    }
    const delay = activeTrack.source === 'shazam' ? 120 : DEBOUNCE_MS;
    debounceRef.current = window.setTimeout(() => {
      debounceRef.current = null;
      void executeSearch({
        title: activeTrack.title,
        artist: activeTrack.artist,
      });
    }, delay);

    return () => {
      if (debounceRef.current) {
        window.clearTimeout(debounceRef.current);
        debounceRef.current = null;
      }
    };
  }, [activeTrack, executeSearch]);

  // Clean up pending debounce timer on unmount
  useEffect(() => {
    return () => {
      if (debounceRef.current) {
        window.clearTimeout(debounceRef.current);
        debounceRef.current = null;
      }
    };
  }, []);

  const handleManualSearch = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmed = queryInput.trim();
    if (!trimmed) return;
    if (debounceRef.current) {
      window.clearTimeout(debounceRef.current);
      debounceRef.current = null;
    }
    void executeSearch({
      title: trimmed,
      customQuery: trimmed,
      bypassCache: true,
    });
  };

  const handleRetryEverything = async () => {
    const st = await refreshEngineStatus();
    if (st?.available && queryInput.trim()) {
      void executeSearch({
        title: queryInput.trim(),
        customQuery: queryInput.trim(),
        bypassCache: true,
      });
    }
  };

  const handleLoadToDeck = async (item: LocalClipMatchItem, deckId: DeckId) => {
    if (!window.luminaAPI?.sendLocalClipToDeck) return;
    const key = `${item.filePath}::${deckId}`;
    setLoadingDeckKey(key);
    setLoadErr(null);
    try {
      await window.luminaAPI.sendLocalClipToDeck(deckId, item.filePath);
      setLoadedDeckKey(key);
      window.setTimeout(() => {
        setLoadedDeckKey((cur) => (cur === key ? null : cur));
      }, 1400);
    } catch (err) {
      setLoadErr(err instanceof Error ? err.message : t('clipMatcher.loadFailed'));
    } finally {
      setLoadingDeckKey((cur) => (cur === key ? null : cur));
    }
  };

  const isEverythingDown =
    response?.status === 'everything_not_running' ||
    (engineStatus?.engine === 'everything' && !engineStatus.available);

  const engineBadgeText =
    engineStatus?.engine === 'spotlight' || response?.engine === 'spotlight'
      ? t('clipMatcher.engineSpotlight')
      : isEverythingDown
      ? t('clipMatcher.engineEverythingOffline')
      : t('clipMatcher.engineEverything');

  const deckColorClass: Record<DeckId, string> = {
    A: 'hover:border-neon-cyan hover:text-neon-cyan hover:bg-neon-cyan/20',
    B: 'hover:border-neon-magenta hover:text-neon-magenta hover:bg-neon-magenta/20',
    C: 'hover:border-neon-amber hover:text-neon-amber hover:bg-neon-amber/20',
    D: 'hover:border-neon-violet hover:text-neon-violet hover:bg-neon-violet/20',
  };

  return (
    <div className="h-screen w-screen flex flex-col bg-studio-bg text-slate-100 select-none overflow-hidden">
      {/* Header Bar */}
      <div className="px-3.5 py-2.5 bg-studio-panel border-b border-studio-border flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-neon-emerald/15 border border-neon-emerald/40 flex items-center justify-center shrink-0">
            <FolderSearch className="w-4 h-4 text-neon-emerald" />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-bold tracking-wide text-white truncate">
              {t('clipMatcher.windowTitle')}
            </div>
            <div className="text-[10px] text-slate-400 truncate">
              {t('clipMatcher.dragHint')}
            </div>
          </div>
        </div>

        <span
          className={`px-2 py-0.5 rounded text-[10px] font-mono font-semibold border shrink-0 ${
            isEverythingDown
              ? 'bg-neon-amber/15 border-neon-amber/50 text-neon-amber'
              : 'bg-neon-emerald/15 border-neon-emerald/45 text-neon-emerald'
          }`}
        >
          {engineBadgeText}
        </span>
      </div>

      {/* Editable Keyword Search Bar */}
      <form
        onSubmit={handleManualSearch}
        className="p-2.5 border-b border-studio-border flex items-center gap-1.5 bg-studio-panel shrink-0"
      >
        <div className="relative flex-1 min-w-0">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={queryInput}
            onChange={(e) => setQueryInput(e.target.value)}
            placeholder={t('clipMatcher.searchPlaceholder')}
            className="w-full h-8 pl-8 pr-2.5 rounded-lg bg-studio-bg border border-studio-border text-xs text-white placeholder:text-slate-400 focus:outline-none focus:border-neon-cyan"
          />
        </div>
        <button
          type="submit"
          disabled={isSearching || !queryInput.trim()}
          className="h-8 px-3 rounded-lg bg-neon-cyan/20 border border-neon-cyan/50 text-neon-cyan text-xs font-semibold hover:bg-neon-cyan/30 disabled:opacity-40 transition-colors flex items-center gap-1 shrink-0"
        >
          {isSearching ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Search className="w-3.5 h-3.5" />
          )}
          <span>{t('clipMatcher.searchBtn')}</span>
        </button>
      </form>

      {/* Active Track Context & Match Metadata Bar */}
      <div className="px-3.5 py-1.5 bg-studio-surface/70 border-b border-studio-border flex items-center justify-between gap-2 text-[10px] text-slate-400 shrink-0">
        <span className="truncate">
          {activeTrack ? (
            <>
              <span className="text-neon-cyan font-semibold mr-1">
                {activeTrack.source === 'prolink' ? 'Pro DJ Link' : 'Shazam'}:
              </span>
              <span className="text-white font-medium">{activeTrack.title}</span>
              {activeTrack.artist ? ` — ${activeTrack.artist}` : ''}
            </>
          ) : (
            t('clipMatcher.waitingTrack')
          )}
        </span>
        {response?.status === 'ok' && (
          <span className="font-mono text-slate-400 shrink-0">
            {t('clipMatcher.resultCount', {
              count: response.items.length,
              ms: response.elapsedMs,
            })}
          </span>
        )}
      </div>

      {/* Error Banner */}
      {loadErr && (
        <div className="mx-3 mt-2 px-2.5 py-1.5 rounded-lg bg-red-500/15 border border-red-500/40 text-[11px] text-red-500 shrink-0">
          {loadErr}
        </div>
      )}

      {/* Body: Everything Not Running / Empty / Candidate List */}
      <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-2">
        {isEverythingDown ? (
          <div className="rounded-xl bg-neon-amber/10 border border-neon-amber/40 p-3.5 space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-bold text-neon-amber">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{t('clipMatcher.everythingMissingTitle')}</span>
            </div>
            <p className="text-[11px] leading-relaxed text-slate-200">
              {t('clipMatcher.everythingMissingDesc')}
            </p>
            <div className="flex items-center gap-2 pt-0.5">
              <button
                type="button"
                onClick={() =>
                  void window.luminaAPI?.openExternalUrl('https://www.voidtools.com/')
                }
                className="px-2.5 py-1 rounded-lg bg-neon-amber/20 border border-neon-amber/50 text-neon-amber text-[11px] font-semibold hover:bg-neon-amber/30 transition-colors flex items-center gap-1"
              >
                <ExternalLink className="w-3 h-3" />
                <span>{t('clipMatcher.openEverythingSite')}</span>
              </button>
              <button
                type="button"
                onClick={() => void handleRetryEverything()}
                className="px-2.5 py-1 rounded-lg bg-studio-surface border border-studio-border text-slate-200 text-[11px] font-medium hover:text-neon-cyan transition-colors flex items-center gap-1"
              >
                <RefreshCw className="w-3 h-3" />
                <span>{t('clipMatcher.retryDetect')}</span>
              </button>
            </div>
          </div>
        ) : isSearching && !response?.items.length ? (
          <div className="h-44 flex flex-col items-center justify-center gap-2 text-xs text-slate-400">
            <Loader2 className="w-5 h-5 animate-spin text-neon-cyan" />
            <span>{t('clipMatcher.searching')}</span>
          </div>
        ) : response && response.items.length === 0 ? (
          <div className="h-44 flex flex-col items-center justify-center gap-1.5 text-center px-4">
            <Film className="w-6 h-6 text-slate-400 opacity-60" />
            <div className="text-xs font-medium text-slate-200">
              {t('clipMatcher.noResultsTitle')}
            </div>
            <div className="text-[11px] text-slate-400">
              {t('clipMatcher.noResultsHint')}
            </div>
          </div>
        ) : !response ? (
          <div className="h-44 flex flex-col items-center justify-center gap-1.5 text-center px-4">
            <FolderSearch className="w-6 h-6 text-slate-400 opacity-60" />
            <div className="text-xs font-medium text-slate-200">
              {t('clipMatcher.idleTitle')}
            </div>
            <div className="text-[11px] text-slate-400">
              {t('clipMatcher.idleHint')}
            </div>
          </div>
        ) : (
          response.items.map((item) => (
            <div
              key={item.filePath}
              draggable
              onDragStart={(e) => {
                e.dataTransfer.setData(
                  'application/x-gugugaga-local-file',
                  item.filePath
                );
                e.dataTransfer.setData(
                  'text/plain',
                  `gugugaga-local:${item.filePath}`
                );
                e.dataTransfer.effectAllowed = 'copy';
              }}
              title={`${item.filePath}\n${t('clipMatcher.dragHint')}`}
              className="group rounded-xl bg-studio-panel border border-studio-border hover:border-neon-cyan/50 px-3 py-2 flex items-center justify-between gap-2 transition-colors cursor-grab active:cursor-grabbing"
            >
              <div className="min-w-0 flex-1">
                <div className="text-xs font-semibold text-white truncate">
                  {item.fileName}
                </div>
                <div className="flex items-center gap-1.5 mt-0.5 text-[10px] text-slate-400">
                  <span className="px-1 py-px rounded bg-studio-surface border border-studio-border font-mono text-[9px] text-neon-cyan shrink-0">
                    {item.extension}
                  </span>
                  <span className="font-mono text-slate-300 shrink-0">
                    {formatBytes(item.sizeBytes)}
                  </span>
                  <span className="text-slate-400">·</span>
                  <span className="truncate" title={item.folderPath}>
                    {item.shortFolder}
                  </span>
                </div>
              </div>

              {/* One-click [A] [B] [C] [D] load buttons */}
              <div className="flex items-center gap-1 shrink-0">
                {DECK_IDS.map((deckId) => {
                  const key = `${item.filePath}::${deckId}`;
                  const isBusy = loadingDeckKey === key;
                  const isDone = loadedDeckKey === key;
                  return (
                    <button
                      key={deckId}
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleLoadToDeck(item, deckId)}
                      className={`w-6 h-6 rounded-md font-mono text-[10px] font-bold border transition-colors flex items-center justify-center ${
                        isDone
                          ? 'bg-neon-emerald/25 border-neon-emerald text-neon-emerald'
                          : `bg-studio-surface border-studio-border text-slate-200 ${deckColorClass[deckId]}`
                      }`}
                      title={t('clipMatcher.loadToDeck', { deck: deckId })}
                    >
                      {isBusy ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : isDone ? (
                        <Check className="w-3 h-3" />
                      ) : (
                        deckId
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
