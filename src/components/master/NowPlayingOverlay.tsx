import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, Music2, Pencil, Radio, RotateCcw, X } from 'lucide-react';
import {
  PROLINK_SYNC_CHANNEL,
  trackSenseManager,
  useTrackSense,
  type NowPlayingTrackInfo,
  type ProLinkSyncMessage,
} from '../../engine/TrackSenseManager';
import { useVJStore } from '../../store/useVJStore';
import { useTheme } from '../../utils/theme';

interface NowPlayingOverlayProps {
  variant: 'preview' | 'projector';
  /** Uniform scale factor = stageWidthPx / 1920 so Preview & Projector match 1:1 pixel-for-pixel */
  stageScale: number;
}

interface OverlayCardProps {
  track: NowPlayingTrackInfo;
  stageScale: number;
  xPct: number;
  yPct: number;
  scale: number;
  glassOpacity: number;
  glassTheme: 'light' | 'dark';
  interactive?: boolean;
}

const MIN_SCALE = 0.5;
const MAX_SCALE = 2.0;

/**
 * Canonical 1920x1080 Frosted-Glass Now Playing Card.
 * Rendered identically on BOTH Preview & External Projector via `transform: scale(stageScale * scale)`
 * without any transformed parent container, so real GPU `backdrop-filter: blur(...)` works on both screens
 * and position, proportions, typography, and frosted-glass transparency match 100% WYSIWYG.
 */
const OverlayCard: React.FC<OverlayCardProps> = ({
  track,
  stageScale,
  xPct,
  yPct,
  scale,
  glassOpacity,
  glassTheme,
  interactive = false,
}) => {
  const { t } = useTranslation();
  const cardRef = useRef<HTMLDivElement | null>(null);
  const dragStateRef = useRef<{
    mode: 'move' | 'resize';
    startClientX: number;
    startClientY: number;
    startXPct: number;
    startYPct: number;
    startScale: number;
    parentW: number;
    parentH: number;
    cardW: number;
    cardH: number;
  } | null>(null);
  const [activeMode, setActiveMode] = useState<'move' | 'resize' | null>(null);
  const [editing, setEditing] = useState(false);
  const [draftTitle, setDraftTitle] = useState(track.title);
  const [draftArtist, setDraftArtist] = useState(track.artist);

  useEffect(() => {
    if (!editing) {
      setDraftTitle(track.title);
      setDraftArtist(track.artist);
    }
  }, [track.title, track.artist, editing]);

  const openEditor = () => {
    if (!interactive) return;
    setDraftTitle(track.title);
    setDraftArtist(track.artist);
    setEditing(true);
  };

  const commitEdit = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (draftTitle.trim()) {
      trackSenseManager.editNowPlaying(draftTitle, draftArtist);
    }
    setEditing(false);
  };

  const handleMovePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!interactive || editing || e.button !== 0) return;
    if ((e.target as HTMLElement).closest('button, input')) return;
    const card = cardRef.current;
    const parent = card?.parentElement;
    if (!card || !parent) return;

    const pRect = parent.getBoundingClientRect();
    const cRect = card.getBoundingClientRect();
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStateRef.current = {
      mode: 'move',
      startClientX: e.clientX,
      startClientY: e.clientY,
      startXPct: xPct,
      startYPct: yPct,
      startScale: scale,
      parentW: Math.max(1, pRect.width),
      parentH: Math.max(1, pRect.height),
      cardW: cRect.width,
      cardH: cRect.height,
    };
    setActiveMode('move');
  };

  const handleResizePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!interactive || e.button !== 0) return;
    const card = cardRef.current;
    const parent = card?.parentElement;
    if (!card || !parent) return;

    const pRect = parent.getBoundingClientRect();
    const cRect = card.getBoundingClientRect();
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStateRef.current = {
      mode: 'resize',
      startClientX: e.clientX,
      startClientY: e.clientY,
      startXPct: xPct,
      startYPct: yPct,
      startScale: scale,
      parentW: Math.max(1, pRect.width),
      parentH: Math.max(1, pRect.height),
      cardW: cRect.width,
      cardH: cRect.height,
    };
    setActiveMode('resize');
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const ds = dragStateRef.current;
    if (!ds) return;
    e.preventDefault();

    if (ds.mode === 'move') {
      const dxPct = ((e.clientX - ds.startClientX) / ds.parentW) * 100;
      const dyPct = ((e.clientY - ds.startClientY) / ds.parentH) * 100;
      const maxX = Math.max(0, 100 - (ds.cardW / ds.parentW) * 100);
      const maxY = Math.max(0, 100 - (ds.cardH / ds.parentH) * 100);
      const nextX = Math.max(0, Math.min(maxX, ds.startXPct + dxPct));
      const nextY = Math.max(0, Math.min(maxY, ds.startYPct + dyPct));
      trackSenseManager.updatePrefs({
        nowPlayingX: Math.round(nextX * 10) / 10,
        nowPlayingY: Math.round(nextY * 10) / 10,
      });
    } else if (ds.mode === 'resize') {
      const delta =
        (e.clientX - ds.startClientX) * 0.0055 + (e.clientY - ds.startClientY) * 0.003;
      const nextScale = Math.max(MIN_SCALE, Math.min(MAX_SCALE, ds.startScale + delta));
      trackSenseManager.updatePrefs({
        nowPlayingScale: Math.round(nextScale * 100) / 100,
      });
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStateRef.current) return;
    dragStateRef.current = null;
    setActiveMode(null);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (!interactive) return;
    e.stopPropagation();
    const step = e.deltaY < 0 ? 0.06 : -0.06;
    const nextScale = Math.max(MIN_SCALE, Math.min(MAX_SCALE, scale + step));
    trackSenseManager.updatePrefs({
      nowPlayingScale: Math.round(nextScale * 100) / 100,
    });
  };

  const clampedOpacity = Math.max(0, Math.min(1, glassOpacity));
  const useLightGlass = glassTheme === 'light';
  const combinedScale = Math.max(0.05, stageScale * scale);
  // Scale blur & saturation proportionally to BOTH glassOpacity AND combinedScale (without an
  // inflated min floor!) so Preview and 1080p External Output match 100% visually, and low
  // opacity (0%-10%) stays crystal-clear transparent instead of turning into a muddy frosted slab.
  const canonicalBlur =
    clampedOpacity <= 0.001 ? 0 : 18 * Math.pow(clampedOpacity, 0.9);
  const blurPx =
    canonicalBlur <= 0
      ? 0
      : Math.max(0.5, Math.round(canonicalBlur * combinedScale * 10) / 10);
  const satPct = Math.round(100 + clampedOpacity * 35);
  const backdropValue =
    blurPx > 0 ? `blur(${blurPx}px) saturate(${satPct}%)` : 'none';

  const glassStyle: React.CSSProperties = useLightGlass
    ? {
        backgroundColor: `rgba(244, 247, 252, ${clampedOpacity})`,
        borderColor: `rgba(255, 255, 255, ${Math.min(0.85, clampedOpacity * 0.72)})`,
        boxShadow:
          clampedOpacity > 0.02
            ? `0 12px 32px rgba(15, 23, 42, ${Math.min(0.32, clampedOpacity * 0.34)})`
            : 'none',
        backdropFilter: backdropValue,
        WebkitBackdropFilter: backdropValue,
      }
    : {
        backgroundColor: `rgba(15, 23, 36, ${clampedOpacity})`,
        borderColor: `rgba(255, 255, 255, ${Math.min(0.45, clampedOpacity * 0.45)})`,
        boxShadow:
          clampedOpacity > 0.02
            ? `0 14px 36px rgba(0, 0, 0, ${Math.min(0.6, clampedOpacity * 0.62)})`
            : 'none',
        backdropFilter: backdropValue,
        WebkitBackdropFilter: backdropValue,
      };

  const titleColor = useLightGlass ? '#0f172a' : '#f8fafc';
  const artistColor = useLightGlass ? '#334155' : '#cbd5e1';
  const nowPlayingColor = useLightGlass ? '#e11d48' : '#fb7185';
  const metaColor = useLightGlass ? '#334155' : '#cbd5e1';
  const subtleTextShadow =
    clampedOpacity < 0.25
      ? useLightGlass
        ? '0 1px 6px rgba(255,255,255,0.75)'
        : '0 2px 8px rgba(0,0,0,0.85)'
      : undefined;

  return (
    <div
      ref={cardRef}
      onPointerDown={handleMovePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onWheel={handleWheel}
      title={interactive ? t('master.nowPlayingDragHint') : undefined}
      style={{
        left: `${xPct}%`,
        top: `${yPct}%`,
        transform: `scale(${combinedScale})`,
        transformOrigin: 'top left',
        width: 'max-content',
        maxWidth: '780px',
        minWidth: '420px',
        padding: '22px 30px',
        gap: '24px',
        borderRadius: '26px',
        borderWidth: '2px',
        ...glassStyle,
      }}
      className={`group absolute z-40 select-none flex items-center border-solid transition-shadow ${
        interactive
          ? `pointer-events-auto ${
              activeMode === 'move'
                ? 'cursor-grabbing ring-4 ring-cyan-400/70'
                : 'cursor-grab hover:ring-4 hover:ring-white/40'
            }`
          : 'pointer-events-none'
      }`}
    >
      {/* Album Artwork (124x124 canonical 1080p px) */}
      <div
        className="relative shrink-0 overflow-hidden border-2 flex items-center justify-center"
        style={{
          width: '124px',
          height: '124px',
          borderRadius: '20px',
          backgroundColor: useLightGlass
            ? 'rgba(226,232,240,0.75)'
            : 'rgba(15,23,42,0.8)',
          borderColor: useLightGlass
            ? 'rgba(15,23,42,0.14)'
            : 'rgba(255,255,255,0.2)',
        }}
      >
        {track.artworkDataUrl ? (
          <img
            src={track.artworkDataUrl}
            alt={track.title}
            referrerPolicy="no-referrer"
            draggable={false}
            className="w-full h-full object-cover pointer-events-none"
          />
        ) : (
          <Music2 style={{ width: '54px', height: '54px', color: '#22d3ee' }} />
        )}
      </div>

      {/* Track Info (1080p canonical typography; zero Shazam tag) */}
      <div className="min-w-0 flex-1" style={{ paddingRight: '10px' }}>
        <div
          className="flex items-center font-mono uppercase tracking-wider"
          style={{ fontSize: '20px', gap: '12px', marginBottom: '6px' }}
        >
          <span
            className="inline-flex items-center font-bold"
            style={{ color: nowPlayingColor, gap: '8px' }}
          >
            <Radio style={{ width: '22px', height: '22px' }} />
            NOW PLAYING
          </span>
          {track.source === 'prolink' && track.deviceId && (
            <span
              className="font-bold border"
              style={{
                padding: '2px 10px',
                borderRadius: '8px',
                fontSize: '18px',
                color: useLightGlass ? '#0369a1' : '#67e8f9',
                borderColor: useLightGlass
                  ? 'rgba(2,132,199,0.4)'
                  : 'rgba(34,211,238,0.5)',
                backgroundColor: useLightGlass
                  ? 'rgba(14,165,233,0.14)'
                  : 'rgba(6,182,212,0.2)',
              }}
            >
              CDJ-{track.deviceId}
            </span>
          )}
          {track.source === 'prolink' && track.bpm > 0 && (
            <span style={{ color: metaColor, fontSize: '18px' }}>
              {track.bpm.toFixed(1)} BPM
            </span>
          )}
        </div>

        {editing && interactive ? (
          <form
            onSubmit={commitEdit}
            onPointerDown={(e) => e.stopPropagation()}
            style={{ display: 'flex', flexDirection: 'column', gap: '10px', minWidth: '340px' }}
          >
            <input
              type="text"
              autoFocus
              value={draftTitle}
              onChange={(e) => setDraftTitle(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') setEditing(false);
              }}
              placeholder={t('master.nowPlayingTitlePlaceholder')}
              style={{
                fontSize: '30px',
                padding: '6px 12px',
                borderRadius: '10px',
                color: titleColor,
                backgroundColor: useLightGlass
                  ? 'rgba(255,255,255,0.75)'
                  : 'rgba(0,0,0,0.4)',
                border: '2px solid rgba(34,211,238,0.75)',
                outline: 'none',
                fontWeight: 700,
              }}
            />
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <input
                type="text"
                value={draftArtist}
                onChange={(e) => setDraftArtist(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') setEditing(false);
                }}
                placeholder={t('master.nowPlayingArtistPlaceholder')}
                style={{
                  flex: 1,
                  minWidth: 0,
                  fontSize: '24px',
                  padding: '5px 12px',
                  borderRadius: '10px',
                  color: artistColor,
                  backgroundColor: useLightGlass
                    ? 'rgba(255,255,255,0.65)'
                    : 'rgba(0,0,0,0.35)',
                  border: '2px solid rgba(148,163,184,0.5)',
                  outline: 'none',
                }}
              />
              <button
                type="submit"
                style={{
                  padding: '8px 14px',
                  borderRadius: '10px',
                  backgroundColor: '#10b981',
                  color: '#fff',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
                title={t('master.nowPlayingSave')}
              >
                <Check style={{ width: '24px', height: '24px' }} />
              </button>
              <button
                type="button"
                onClick={() => setEditing(false)}
                style={{
                  padding: '8px 14px',
                  borderRadius: '10px',
                  backgroundColor: '#475569',
                  color: '#fff',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
                title={t('master.nowPlayingCancel')}
              >
                <X style={{ width: '24px', height: '24px' }} />
              </button>
            </div>
          </form>
        ) : (
          <div onDoubleClick={openEditor}>
            <div
              className="font-bold truncate leading-tight"
              style={{ color: titleColor, fontSize: '38px', textShadow: subtleTextShadow }}
            >
              {track.title}
            </div>
            {track.artist && (
              <div
                className="truncate leading-tight"
                style={{
                  color: artistColor,
                  fontSize: '25px',
                  marginTop: '4px',
                  textShadow: subtleTextShadow,
                }}
              >
                {track.artist}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Hover Controls on Preview Only (sized in canonical 1080p px so crisp at 0.25x preview scale!) */}
      {interactive && !editing && (
        <>
          <div
            className="absolute flex items-center opacity-0 group-hover:opacity-100 transition-opacity"
            style={{ top: '-22px', right: '-16px', gap: '8px' }}
          >
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                openEditor();
              }}
              style={{
                width: '44px',
                height: '44px',
                borderRadius: '999px',
                backgroundColor: 'rgba(15,23,42,0.9)',
                color: '#f8fafc',
                border: '2px solid rgba(255,255,255,0.35)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
              title={t('master.nowPlayingEdit')}
            >
              <Pencil style={{ width: '20px', height: '20px' }} />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                trackSenseManager.resetNowPlayingLayout();
              }}
              style={{
                width: '44px',
                height: '44px',
                borderRadius: '999px',
                backgroundColor: 'rgba(15,23,42,0.9)',
                color: '#f8fafc',
                border: '2px solid rgba(255,255,255,0.35)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
              title={t('master.nowPlayingReset')}
            >
              <RotateCcw style={{ width: '20px', height: '20px' }} />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                trackSenseManager.updatePrefs({ showNowPlaying: false });
              }}
              style={{
                width: '44px',
                height: '44px',
                borderRadius: '999px',
                backgroundColor: 'rgba(220,38,38,0.92)',
                color: '#ffffff',
                border: '2px solid rgba(255,255,255,0.35)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
              title={t('master.nowPlayingHide')}
            >
              <X style={{ width: '22px', height: '22px' }} />
            </button>
          </div>

          {/* Bottom-Right Diagonal Scale Handle */}
          <div
            onPointerDown={handleResizePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            title={t('master.nowPlayingResizeHint')}
            style={{
              position: 'absolute',
              bottom: '6px',
              right: '6px',
              width: '36px',
              height: '36px',
              display: 'flex',
              alignItems: 'flex-end',
              justifyContent: 'flex-end',
              padding: '6px',
            }}
            className={`cursor-nwse-resize transition-opacity ${
              activeMode === 'resize'
                ? 'opacity-100'
                : 'opacity-0 group-hover:opacity-90'
            }`}
          >
            <span
              style={{
                width: '18px',
                height: '18px',
                borderRight: `4px solid ${
                  useLightGlass ? 'rgba(15,23,42,0.65)' : 'rgba(255,255,255,0.75)'
                }`,
                borderBottom: `4px solid ${
                  useLightGlass ? 'rgba(15,23,42,0.65)' : 'rgba(255,255,255,0.75)'
                }`,
                borderBottomRightRadius: '4px',
              }}
            />
          </div>
        </>
      )}
    </div>
  );
};

const PreviewNowPlaying: React.FC<{ stageScale: number }> = ({ stageScale }) => {
  const ts = useTrackSense();
  const { theme } = useTheme();
  const blackout = useVJStore((s) => s.master.blackout);

  if (blackout || !ts.prefs.showNowPlaying || !ts.nowPlaying) {
    return null;
  }

  const resolvedTheme: 'light' | 'dark' =
    ts.prefs.nowPlayingGlassTone === 'auto' ? theme : ts.prefs.nowPlayingGlassTone;

  return (
    <OverlayCard
      track={ts.nowPlaying}
      stageScale={stageScale}
      xPct={ts.prefs.nowPlayingX}
      yPct={ts.prefs.nowPlayingY}
      scale={ts.prefs.nowPlayingScale}
      glassOpacity={ts.prefs.nowPlayingOpacity}
      glassTheme={resolvedTheme}
      interactive
    />
  );
};

const ProjectorNowPlaying: React.FC<{ stageScale: number }> = ({ stageScale }) => {
  const [nowPlaying, setNowPlaying] = useState<NowPlayingTrackInfo | null>(null);
  const [visible, setVisible] = useState(true);
  const [xPct, setXPct] = useState(3.0);
  const [yPct, setYPct] = useState(75.0);
  const [scale, setScale] = useState(1.0);
  const [glassOpacity, setGlassOpacity] = useState(0.5);
  const [glassTheme, setGlassTheme] = useState<'light' | 'dark'>('dark');
  const [blackout, setBlackout] = useState(false);

  useEffect(() => {
    let ch: BroadcastChannel | null = null;
    try {
      ch = new BroadcastChannel(PROLINK_SYNC_CHANNEL);
      ch.onmessage = (ev: MessageEvent<ProLinkSyncMessage>) => {
        const msg = ev.data;
        if (msg?.type === 'sync-state') {
          setNowPlaying(msg.nowPlaying);
          setVisible(msg.showNowPlaying);
          if (typeof msg.nowPlayingX === 'number') setXPct(msg.nowPlayingX);
          if (typeof msg.nowPlayingY === 'number') setYPct(msg.nowPlayingY);
          if (typeof msg.nowPlayingScale === 'number') setScale(msg.nowPlayingScale);
          if (typeof msg.nowPlayingOpacity === 'number')
            setGlassOpacity(msg.nowPlayingOpacity);
          if (msg.resolvedGlassTheme) setGlassTheme(msg.resolvedGlassTheme);
          setBlackout(msg.blackout);
        }
      };
      ch.postMessage({ type: 'request-sync' } satisfies ProLinkSyncMessage);
    } catch {
      // BroadcastChannel unavailable
    }
    return () => {
      ch?.close();
    };
  }, []);

  if (blackout || !visible || !nowPlaying) {
    return null;
  }

  return (
    <OverlayCard
      track={nowPlaying}
      stageScale={stageScale}
      xPct={xPct}
      yPct={yPct}
      scale={scale}
      glassOpacity={glassOpacity}
      glassTheme={glassTheme}
    />
  );
};

export const NowPlayingOverlay: React.FC<NowPlayingOverlayProps> = ({
  variant,
  stageScale,
}) => {
  return variant === 'projector' ? (
    <ProjectorNowPlaying stageScale={stageScale} />
  ) : (
    <PreviewNowPlaying stageScale={stageScale} />
  );
};
