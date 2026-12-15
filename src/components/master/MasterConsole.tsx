import React, { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowLeftRight, LayoutGrid, Play, RotateCcw, Sliders, Wand2 } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { useVJStore } from '../../store/useVJStore';
import { MidiLearnable } from '../midi/MidiLearnable';
import type {
  DeckId,
  OutputLayoutMode,
  SplitPair,
  TransitionType,
} from '../../types/vj';

const TRANSITIONS: TransitionType[] = ['fade', 'wipe', 'glitch', 'zoomBlur'];

const SPLIT_PAIRS: { id: SplitPair; label: string }[] = [
  { id: 'AB', label: 'A / B' },
  { id: 'AD', label: 'A / D' },
  { id: 'BC', label: 'B / C' },
  { id: 'CD', label: 'C / D' },
];

const LAYOUT_PRESETS: OutputLayoutMode[] = [
  'mix',
  'split-lr',
  'split-tb',
  'quad',
  'pip',
  'tri',
  'strip4',
];

const DECK_LIST: { id: DeckId; color: string }[] = [
  { id: 'A', color: 'text-neon-cyan' },
  { id: 'B', color: 'text-neon-magenta' },
  { id: 'C', color: 'text-neon-amber' },
  { id: 'D', color: 'text-neon-violet' },
];

export const MasterConsole: React.FC = () => {
  const { t } = useTranslation();
  const viewMode = useVJStore((s) => s.viewMode);
  // Select only deck opacities & mixer fields (never deck.currentTime or master.fps!)
  // so MasterConsole performs ZERO React re-renders during steady 60fps video playback.
  const deckOpacities = useVJStore(
    useShallow((s) => ({
      A: s.decks.A.opacity,
      B: s.decks.B.opacity,
      C: s.decks.C.opacity,
      D: s.decks.D.opacity,
    }))
  );
  const master = useVJStore(
    useShallow((s) => ({
      layoutMode: s.master.layoutMode,
      splitPair: s.master.splitPair,
      crossfader: s.master.crossfader,
      crossfaderLeft: s.master.crossfaderLeft,
      crossfaderRight: s.master.crossfaderRight,
      transitionType: s.master.transitionType,
      masterOpacity: s.master.masterOpacity,
      activeFilters: s.master.activeFilters,
    }))
  );
  const setCrossfader = useVJStore((s) => s.setCrossfader);
  const setCrossfaderDecks = useVJStore((s) => s.setCrossfaderDecks);
  const setTransitionType = useVJStore((s) => s.setTransitionType);
  const setLayoutMode = useVJStore((s) => s.setLayoutMode);
  const setSplitPair = useVJStore((s) => s.setSplitPair);
  const setMasterOpacity = useVJStore((s) => s.setMasterOpacity);
  const setDeckOpacity = useVJStore((s) => s.setDeckOpacity);
  const setMasterFilter = useVJStore((s) => s.setMasterFilter);
  const resetMasterFilters = useVJStore((s) => s.resetMasterFilters);

  const animFrameRef = useRef<number | null>(null);

  const cancelAutoTransition = () => {
    if (animFrameRef.current !== null) {
      cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = null;
    }
  };

  useEffect(() => {
    return () => cancelAutoTransition();
  }, []);

  const triggerAutoTransition = () => {
    cancelAutoTransition();

    // Ensure both crossfader decks are active at 100% and no stray opaque deck blocks the transition
    const beforeMaster = useVJStore.getState().master;
    setCrossfaderDecks(beforeMaster.crossfaderLeft, beforeMaster.crossfaderRight);

    const { master: curMaster } = useVJStore.getState();
    const startVal = curMaster.crossfader;
    const targetVal = startVal < 0.5 ? 1 : 0;
    const durationMs = 650;
    const startTime = performance.now();

    const step = (now: number) => {
      const progress = Math.min(1, (now - startTime) / durationMs);
      const eased =
        progress < 0.5
          ? 4 * progress * progress * progress
          : 1 - Math.pow(-2 * progress + 2, 3) / 2;
      setCrossfader(startVal + (targetVal - startVal) * eased);
      if (progress < 1) {
        animFrameRef.current = requestAnimationFrame(step);
      } else {
        animFrameRef.current = null;
      }
    };
    animFrameRef.current = requestAnimationFrame(step);
  };

  return (
    <section className="flex-1 min-h-0 flex flex-col gap-1.5 lg:gap-2.5 overflow-y-auto">
      {/* Multi-Deck Output Layout Presets */}
      <div className="bg-studio-panel border border-studio-border rounded-lg p-2 lg:p-3 space-y-1.5 lg:space-y-2">
        <div className="flex items-center justify-between gap-1">
          <span className="text-[11px] lg:text-xs font-semibold text-slate-200 flex items-center gap-1 lg:gap-1.5 truncate">
            <LayoutGrid className="w-3.5 h-3.5 text-neon-emerald shrink-0" />
            <span className="truncate">{t('master.layoutTitle')}</span>
          </span>
          <span className="text-[9px] lg:text-[10px] font-mono text-neon-emerald shrink-0">
            {t(`layouts.${master.layoutMode}`)}
          </span>
        </div>
        <div className="grid grid-cols-4 gap-1 lg:gap-1.5">
          {LAYOUT_PRESETS.map((mode) => {
            const active = master.layoutMode === mode;
            return (
              <button
                key={mode}
                type="button"
                onClick={() => setLayoutMode(mode)}
                className={`py-0.5 lg:py-1 px-1 lg:px-1.5 rounded text-[9px] lg:text-[10px] font-medium border transition-colors truncate ${
                  active
                    ? 'bg-neon-emerald/20 border-neon-emerald text-neon-emerald shadow-neon-emerald'
                    : 'bg-studio-surface border-studio-border text-slate-300 hover:bg-studio-hover'
                }`}
                title={t(`layouts.${mode}`)}
              >
                {t(`layouts.${mode}`)}
              </button>
            );
          })}
        </div>

        {/* Pair Selector for Left/Right and Top/Bottom Split (A/B, A/D, B/C, C/D) */}
        {(master.layoutMode === 'split-lr' || master.layoutMode === 'split-tb') && (
          <div className="grid grid-cols-4 gap-1.5 pt-1.5 border-t border-studio-border/60">
            {SPLIT_PAIRS.map((pair) => {
              const active = master.splitPair === pair.id;
              return (
                <button
                  key={pair.id}
                  type="button"
                  onClick={() => setSplitPair(pair.id)}
                  className={`py-1 rounded text-[10px] font-mono font-semibold border transition-colors ${
                    active
                      ? 'bg-neon-cyan/20 border-neon-cyan text-neon-cyan'
                      : 'bg-studio-bg border-studio-border text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {master.layoutMode === 'split-lr'
                    ? pair.label.replace('/', '|')
                    : pair.label}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Crossfader & 4-Deck Bus Assignment & Transitions */}
      <div className="bg-studio-panel border border-studio-border rounded-lg p-2 lg:p-3 space-y-2 lg:space-y-3">
        <div className="flex items-center justify-between gap-1.5 flex-wrap">
          <span className="text-[11px] lg:text-xs font-semibold text-slate-200 flex items-center gap-1 lg:gap-1.5 shrink-0">
            <Sliders className="w-3.5 h-3.5 text-neon-cyan" />
            {t('master.crossfader')}
          </span>

          {/* 4-Deck Crossfader Bus Selector: Any Deck <-> Any Deck */}
          <div className="flex items-center gap-0.5 lg:gap-1 text-[9px] lg:text-[10px] font-mono">
            <div className="flex items-center bg-studio-bg p-0.5 rounded">
              {DECK_LIST.map(({ id, color }) => (
                <button
                  key={`L-${id}`}
                  type="button"
                  onClick={() => {
                    cancelAutoTransition();
                    setCrossfaderDecks(id, master.crossfaderRight);
                  }}
                  className={`px-1 lg:px-1.5 py-0.5 rounded font-bold transition-colors ${
                    master.crossfaderLeft === id
                      ? `bg-studio-surface ${color}${
                          master.crossfader <= 0.5 ? ' ring-1 ring-current' : ''
                        }`
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {id}
                </button>
              ))}
            </div>
            <ArrowLeftRight className="w-2.5 h-2.5 lg:w-3 lg:h-3 text-slate-400 shrink-0" />
            <div className="flex items-center bg-studio-bg p-0.5 rounded">
              {DECK_LIST.map(({ id, color }) => (
                <button
                  key={`R-${id}`}
                  type="button"
                  onClick={() => {
                    cancelAutoTransition();
                    setCrossfaderDecks(master.crossfaderLeft, id);
                  }}
                  className={`px-1 lg:px-1.5 py-0.5 rounded font-bold transition-colors ${
                    master.crossfaderRight === id
                      ? `bg-studio-surface ${color}${
                          master.crossfader > 0.5 ? ' ring-1 ring-current' : ''
                        }`
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {id}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="space-y-1">
          <MidiLearnable target="master.crossfader" preferredMode="absolute">
            <input
              type="range"
              min={0}
              max={1}
              step={0.005}
              value={master.crossfader}
              onPointerDown={cancelAutoTransition}
              onChange={(e) => {
                cancelAutoTransition();
                setCrossfader(Number(e.target.value));
              }}
              className="vj-fader vj-crossfader w-full"
            />
          </MidiLearnable>
          <div className="flex items-center justify-between text-[10px] font-mono">
            <span className={DECK_LIST.find((d) => d.id === master.crossfaderLeft)?.color ?? 'text-neon-cyan'}>
              {master.crossfaderLeft} {Math.round((1 - master.crossfader) * 100)}%
            </span>
            <span className="text-slate-500">
              {master.crossfaderLeft} ↔ {master.crossfaderRight}
            </span>
            <span className={DECK_LIST.find((d) => d.id === master.crossfaderRight)?.color ?? 'text-neon-magenta'}>
              {master.crossfaderRight} {Math.round(master.crossfader * 100)}%
            </span>
          </div>
        </div>

        {/* Dedicated 4-Deck Opacity Faders when in 4-Deck View */}
        {viewMode === '4-deck' && (
          <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 pt-1 border-t border-studio-border/60">
            {DECK_LIST.map(({ id, color }) => (
              <MidiLearnable key={id} target={`deck.${id}.opacity`} preferredMode="absolute">
                <label className="flex items-center gap-1.5 text-[10px]">
                  <span className={`font-mono font-bold w-4 ${color}`}>{id}</span>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.01}
                    value={deckOpacities[id]}
                    onChange={(e) => setDeckOpacity(id, Number(e.target.value))}
                    className="vj-fader flex-1"
                  />
                  <span className="font-mono text-slate-400 w-7 text-right">
                    {Math.round(deckOpacities[id] * 100)}%
                  </span>
                </label>
              </MidiLearnable>
            ))}
          </div>
        )}

        {/* Separated Transition Style Picker + Dedicated Auto-Transition Trigger */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] text-slate-400">
              {t('master.transitionStyle')}
            </span>
            <MidiLearnable target="master.autoTransition" preferredMode="trigger">
              <button
                type="button"
                onClick={triggerAutoTransition}
                className="flex items-center gap-1 px-2.5 py-0.5 rounded bg-neon-cyan/20 hover:bg-neon-cyan/30 border border-neon-cyan/60 text-[11px] font-semibold text-neon-cyan transition-colors whitespace-nowrap shrink-0"
              >
                <Play className="w-2.5 h-2.5 fill-current" />
                <span>{t('master.autoTransition')}</span>
              </button>
            </MidiLearnable>
          </div>
          <div className="grid grid-cols-4 gap-1.5">
            {TRANSITIONS.map((tr) => {
              const active = master.transitionType === tr;
              return (
                <button
                  key={tr}
                  type="button"
                  onClick={() => setTransitionType(tr)}
                  className={`py-1.5 px-1.5 rounded text-[11px] font-medium border transition-colors whitespace-nowrap truncate ${
                    active
                      ? 'bg-neon-cyan/15 border-neon-cyan/60 text-neon-cyan'
                      : 'bg-studio-surface border-studio-border text-slate-300 hover:bg-studio-hover'
                  }`}
                >
                  {t(`transitions.${tr}`)}
                </button>
              );
            })}
          </div>
        </div>

        {/* Master Opacity */}
        <MidiLearnable target="master.opacity" preferredMode="absolute">
          <div className="flex items-center gap-2.5 pt-1 border-t border-studio-border/60">
            <span className="text-[11px] text-slate-400 shrink-0">
              {t('master.masterOpacity')}
            </span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={master.masterOpacity}
              onChange={(e) => setMasterOpacity(Number(e.target.value))}
              className="vj-fader flex-1"
            />
            <span className="text-[11px] font-mono text-slate-300 w-9 text-right">
              {Math.round(master.masterOpacity * 100)}%
            </span>
          </div>
        </MidiLearnable>
      </div>

      {/* Master FX Quick Rack */}
      <div className="bg-studio-panel border border-studio-border rounded-lg p-2 lg:p-3 space-y-2 lg:space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
            <Wand2 className="w-3.5 h-3.5 text-neon-violet" />
            {t('master.masterFx')}
          </span>
          <button
            type="button"
            onClick={resetMasterFilters}
            className="flex items-center gap-1 text-[11px] text-slate-400 hover:text-slate-200"
          >
            <RotateCcw className="w-3 h-3" />
            <span>{t('master.resetFx')}</span>
          </button>
        </div>

        <div className="grid grid-cols-2 gap-x-4 gap-y-2">
          {(
            ['rgbSplit', 'kaleidoscope', 'sobelEdge', 'mosaic', 'strobe'] as const
          ).map((fxKey) => (
            <MidiLearnable key={fxKey} target={`master.fx.${fxKey}`}>
              <div className="space-y-1">
                <div className="flex justify-between text-[10px]">
                  <span className="text-slate-400">{t(`filters.${fxKey}`)}</span>
                  <span className="font-mono text-slate-300">
                    {Math.round(master.activeFilters[fxKey] * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.01}
                  value={master.activeFilters[fxKey]}
                  onChange={(e) => setMasterFilter(fxKey, Number(e.target.value))}
                  className="vj-fader w-full"
                />
              </div>
            </MidiLearnable>
          ))}

          {/* Invert Toggle */}
          <div className="flex items-end">
            <MidiLearnable target="master.fx.invert" preferredMode="toggle" className="w-full">
              <button
                type="button"
                onClick={() =>
                  setMasterFilter('invert', !master.activeFilters.invert)
                }
                className={`w-full py-1.5 rounded text-[11px] font-medium border transition-colors ${
                  master.activeFilters.invert
                    ? 'bg-neon-magenta/20 border-neon-magenta text-neon-magenta shadow-neon-magenta'
                    : 'bg-studio-surface border-studio-border text-slate-300 hover:bg-studio-hover'
                }`}
              >
                {t('filters.invert')}
              </button>
            </MidiLearnable>
          </div>
        </div>

        {/* Color Grading: Hue / Saturation / Contrast */}
        <div className="grid grid-cols-3 gap-2 pt-2 border-t border-studio-border/60">
          <MidiLearnable target="master.fx.hue" preferredMode="absolute">
            <div className="space-y-1">
              <div className="flex justify-between text-[10px]">
                <span className="text-slate-400">{t('filters.hue')}</span>
                <span className="font-mono text-slate-300">
                  {Math.round(master.activeFilters.hue)}°
                </span>
              </div>
              <input
                type="range"
                min={-180}
                max={180}
                step={1}
                value={master.activeFilters.hue}
                onChange={(e) => setMasterFilter('hue', Number(e.target.value))}
                className="vj-fader w-full"
              />
            </div>
          </MidiLearnable>

          <MidiLearnable target="master.fx.saturation" preferredMode="absolute">
            <div className="space-y-1">
              <div className="flex justify-between text-[10px]">
                <span className="text-slate-400">{t('filters.saturation')}</span>
                <span className="font-mono text-slate-300">
                  {Math.round(master.activeFilters.saturation * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={2}
                step={0.02}
                value={master.activeFilters.saturation}
                onChange={(e) => setMasterFilter('saturation', Number(e.target.value))}
                className="vj-fader w-full"
              />
            </div>
          </MidiLearnable>

          <MidiLearnable target="master.fx.contrast" preferredMode="absolute">
            <div className="space-y-1">
              <div className="flex justify-between text-[10px]">
                <span className="text-slate-400">{t('filters.contrast')}</span>
                <span className="font-mono text-slate-300">
                  {Math.round(master.activeFilters.contrast * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0.2}
                max={2}
                step={0.02}
                value={master.activeFilters.contrast}
                onChange={(e) => setMasterFilter('contrast', Number(e.target.value))}
                className="vj-fader w-full"
              />
            </div>
          </MidiLearnable>
        </div>
      </div>
    </section>
  );
};
