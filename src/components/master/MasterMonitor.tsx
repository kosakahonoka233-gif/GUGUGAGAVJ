import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Eye,
  EyeOff,
  Layers,
  Monitor,
  Music2,
  Radio,
  RotateCcw,
  SlidersHorizontal,
} from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { useVJStore } from '../../store/useVJStore';
import { WebGLCompositor } from '../../engine/webglCompositor';
import { OutputBroadcaster } from '../../engine/outputSync';
import { trackSenseManager, useTrackSense } from '../../engine/TrackSenseManager';
import { useImageLayers } from '../../engine/ImageLayersManager';
import { MidiLearnable } from '../midi/MidiLearnable';
import { StageOverlayLayer } from './StageOverlayLayer';

const MasterFpsBadge: React.FC = () => {
  const fps = useVJStore((s) => s.master.fps);
  const qualityPreset = useVJStore((s) => s.master.qualityPreset);
  return (
    <span className="px-1.5 py-0.5 rounded bg-black/75 border border-white/10">
      {qualityPreset === 'performance' ? '1920×1080' : '1280×720'} · {fps}fps
    </span>
  );
};

export const MasterMonitor: React.FC = () => {
  const { t } = useTranslation();
  const master = useVJStore(
    useShallow((s) => ({
      blackout: s.master.blackout,
      outputWindowOpen: s.master.outputWindowOpen,
      qualityPreset: s.master.qualityPreset,
      outputSource: s.master.outputSource,
      crossfader: s.master.crossfader,
      crossfaderLeft: s.master.crossfaderLeft,
      crossfaderRight: s.master.crossfaderRight,
    }))
  );
  const hasAnyVideo = useVJStore((s) =>
    Boolean(
      s.decks.A.sourceUrl ||
        s.decks.B.sourceUrl ||
        s.decks.C.sourceUrl ||
        s.decks.D.sourceUrl
    )
  );
  const toggleBlackout = useVJStore((s) => s.toggleBlackout);
  const setLiveFps = useVJStore((s) => s.setLiveFps);
  const ts = useTrackSense();
  const { layers } = useImageLayers();

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [webglError, setWebglError] = useState<string | null>(null);
  const [layersOpen, setLayersOpen] = useState(false);
  const [showGlassMenu, setShowGlassMenu] = useState(false);

  const visibleLayerCount = layers.filter((l) => l.visible).length;

  useEffect(() => {
    const unsub = window.luminaAPI?.onLayersWindowStatus((isOpen) => {
      setLayersOpen(isOpen);
    });
    return () => unsub?.();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    let compositor: WebGLCompositor | null = null;
    let broadcaster: OutputBroadcaster | null = null;

    try {
      compositor = new WebGLCompositor(canvas, (fps) => {
        setLiveFps(fps);
      });
      compositor.start();
      broadcaster = new OutputBroadcaster(canvas, 30);
      setWebglError(null);
    } catch (err) {
      setWebglError(err instanceof Error ? err.message : 'WebGL 2.0 init failed');
    }

    return () => {
      broadcaster?.destroy();
      compositor?.destroy();
    };
  }, [setLiveFps]);

  return (
    <section className="flex flex-col bg-studio-panel border border-studio-border rounded-lg overflow-visible">
      {/* Monitor Header */}
      <div className="h-7 lg:h-9 px-1.5 lg:px-2.5 bg-studio-surface border-b border-studio-border rounded-t-lg flex items-center justify-between gap-1">
        <div className="flex items-center gap-1 lg:gap-1.5 min-w-0">
          <Radio
            className={`w-3.5 h-3.5 shrink-0 ${
              master.blackout ? 'text-slate-500' : 'text-red-500'
            }`}
          />
          <span className="text-[10px] lg:text-xs font-bold tracking-wider uppercase text-white whitespace-nowrap truncate">
            {t('master.programTitle')}
          </span>
          <span
            className={`hidden xl:inline-block text-[10px] font-mono px-1.5 py-0.5 rounded border whitespace-nowrap shrink-0 ${
              master.outputWindowOpen
                ? 'bg-neon-emerald/15 border-neon-emerald/40 text-neon-emerald'
                : 'bg-studio-bg border-studio-border text-slate-400'
            }`}
          >
            {master.outputWindowOpen
              ? t('master.externalActive')
              : t('master.externalStandby')}
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {/* Now Playing Glass Card Visibility + Adjustable 50% Opacity Settings Popover */}
          <div className="relative flex items-center">
            <button
              type="button"
              onClick={() =>
                trackSenseManager.updatePrefs({
                  showNowPlaying: !ts.prefs.showNowPlaying,
                })
              }
              className={`flex items-center gap-1 px-1.5 py-1 rounded-l text-[10px] font-mono font-semibold border transition-colors whitespace-nowrap shrink-0 ${
                ts.prefs.showNowPlaying
                  ? 'bg-neon-cyan/15 border-neon-cyan/50 text-neon-cyan'
                  : 'bg-studio-bg border-studio-border text-slate-400 hover:text-slate-200'
              }`}
              title={t('master.nowPlayingToggle')}
            >
              {ts.prefs.showNowPlaying ? (
                <Eye className="w-3 h-3 shrink-0" />
              ) : (
                <EyeOff className="w-3 h-3 shrink-0" />
              )}
              <Music2 className="w-3 h-3 shrink-0" />
            </button>
            <button
              type="button"
              onClick={() => setShowGlassMenu((v) => !v)}
              className={`px-1 py-1 rounded-r border-y border-r transition-colors shrink-0 ${
                showGlassMenu
                  ? 'bg-neon-cyan/20 border-neon-cyan text-neon-cyan'
                  : 'bg-studio-bg border-studio-border text-slate-400 hover:text-neon-cyan'
              }`}
              title={t('master.nowPlayingGlassSettings')}
            >
              <SlidersHorizontal className="w-3 h-3" />
            </button>

            {showGlassMenu && (
              <div className="absolute right-0 top-full mt-1.5 w-60 bg-studio-panel border border-studio-border rounded-xl shadow-2xl p-3 space-y-2.5 z-50 text-[10px]">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-white">
                    {t('master.nowPlayingGlassSettings')}
                  </span>
                  <button
                    type="button"
                    onClick={() => trackSenseManager.resetNowPlayingLayout()}
                    className="flex items-center gap-1 text-slate-400 hover:text-neon-cyan"
                    title={t('master.nowPlayingReset')}
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>{t('deck.resetGeometry')}</span>
                  </button>
                </div>

                {/* Frosted Glass Opacity Slider (Default 50%) */}
                <label className="block space-y-1">
                  <div className="flex justify-between">
                    <span className="text-slate-400">
                      {t('master.nowPlayingGlassOpacity')}
                    </span>
                    <span className="font-mono text-neon-cyan">
                      {Math.round(ts.prefs.nowPlayingOpacity * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={ts.prefs.nowPlayingOpacity}
                    onChange={(e) =>
                      trackSenseManager.updatePrefs({
                        nowPlayingOpacity: Number(e.target.value),
                      })
                    }
                    className="vj-fader w-full"
                  />
                </label>

                {/* Card Scale Slider */}
                <label className="block space-y-1">
                  <div className="flex justify-between">
                    <span className="text-slate-400">{t('deck.scale')}</span>
                    <span className="font-mono text-slate-300">
                      {Math.round(ts.prefs.nowPlayingScale * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.5}
                    max={2.0}
                    step={0.05}
                    value={ts.prefs.nowPlayingScale}
                    onChange={(e) =>
                      trackSenseManager.updatePrefs({
                        nowPlayingScale: Number(e.target.value),
                      })
                    }
                    className="vj-fader w-full"
                  />
                </label>

                {/* Glass Tone: Auto / Light / Dark (Synced 1:1 to External Output) */}
                <div className="space-y-1">
                  <div className="text-slate-400">
                    {t('master.nowPlayingGlassTone')}
                  </div>
                  <div className="grid grid-cols-3 gap-1 bg-studio-bg p-0.5 rounded">
                    {(['auto', 'light', 'dark'] as const).map((tone) => (
                      <button
                        key={tone}
                        type="button"
                        onClick={() =>
                          trackSenseManager.updatePrefs({
                            nowPlayingGlassTone: tone,
                          })
                        }
                        className={`py-1 rounded font-medium transition-colors ${
                          ts.prefs.nowPlayingGlassTone === tone
                            ? 'bg-neon-cyan/20 text-neon-cyan'
                            : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {t(`master.glassTone.${tone}`)}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Floating Multi-Image / Transparent PNG Layers Window Trigger (Next to Blackout) */}
          <button
            type="button"
            onClick={() => void window.luminaAPI?.toggleLayersWindow()}
            className={`flex items-center gap-1 px-1.5 lg:px-2 py-0.5 lg:py-1 rounded text-[10px] lg:text-[11px] font-medium border transition-colors whitespace-nowrap shrink-0 ${
              layersOpen || visibleLayerCount > 0
                ? 'bg-neon-violet/20 border-neon-violet text-neon-violet'
                : 'bg-studio-bg border-studio-border text-slate-300 hover:border-neon-violet/50 hover:text-neon-violet'
            }`}
            title={t('layers.windowTitle')}
          >
            <Layers className="w-3 h-3 shrink-0" />
            <span className="hidden lg:inline">
              {t('layers.toolbarBtn')}
              {visibleLayerCount > 0 ? ` · ${visibleLayerCount}` : ''}
            </span>
            {visibleLayerCount > 0 && (
              <span className="lg:hidden font-mono">{visibleLayerCount}</span>
            )}
          </button>

          <MidiLearnable target="master.blackout" preferredMode="toggle">
            <button
              type="button"
              onClick={toggleBlackout}
              className={`flex items-center gap-1 px-1.5 lg:px-2 py-0.5 lg:py-1 rounded text-[10px] lg:text-[11px] font-mono font-bold border transition-colors whitespace-nowrap shrink-0 ${
                master.blackout
                  ? 'bg-red-500/25 border-red-500 text-red-400'
                  : 'bg-studio-bg border-studio-border text-slate-300 hover:border-red-500/50 hover:text-red-300'
              }`}
              title={t('master.blackout')}
            >
              <EyeOff className="w-3 h-3 shrink-0" />
              <span className="hidden md:inline">{t('master.blackout')}</span>
            </button>
          </MidiLearnable>
        </div>
      </div>

      {/* 16:9 Program Output WebGL 2.0 Canvas + Exact 1920x1080 WYSIWYG Overlay Stage */}
      <div className="relative w-full aspect-video bg-black flex items-center justify-center overflow-hidden rounded-b-lg">
        <canvas
          ref={canvasRef}
          id="lumina-master-canvas"
          width={master.qualityPreset === 'performance' ? 1920 : 1280}
          height={master.qualityPreset === 'performance' ? 1080 : 720}
          className="w-full h-full block"
        />

        {/* Status Overlay (Blackout / Error / Standby) */}
        {(master.blackout || webglError || !hasAnyVideo) && (
          <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none px-6 text-center">
            {webglError ? (
              <span className="text-xs font-mono text-red-400 bg-black/80 px-3 py-1.5 rounded border border-red-500/40">
                {webglError}
              </span>
            ) : master.blackout ? (
              <span className="text-xs font-mono tracking-widest uppercase text-red-400/80 border border-red-500/40 px-3 py-1 rounded bg-black/80">
                {t('master.blackout')}
              </span>
            ) : (
              <div className="flex flex-col items-center gap-1.5 opacity-60">
                <Monitor className="w-8 h-8 text-neon-cyan/70" />
                <span className="text-[11px] font-mono text-slate-400">
                  WebGL 2.0 Ready · 4-Deck GPU Pipeline
                </span>
              </div>
            )}
          </div>
        )}

        {/* Exact 1920x1080 WYSIWYG Stage Overlay (Multi-PNG Layers + Frosted-Glass Now Playing) */}
        <StageOverlayLayer variant="preview" />

        {/* Bottom HUD */}
        <div className="absolute bottom-1 lg:bottom-2 left-1.5 lg:left-2 right-1.5 lg:right-2 z-30 flex items-center justify-between text-[8px] lg:text-[10px] font-mono text-slate-300 pointer-events-none">
          <MasterFpsBadge />
          <span className="px-1 lg:px-1.5 py-0.5 rounded bg-black/75 border border-white/10 truncate max-w-[60%]">
            {master.outputSource === 'PGM'
              ? `XFADE ${master.crossfaderLeft} ${Math.round((1 - master.crossfader) * 100)}% / ${master.crossfaderRight} ${Math.round(master.crossfader * 100)}%`
              : `DIRECT OUT · DECK ${master.outputSource}`}
          </span>
        </div>
      </div>
    </section>
  );
};
