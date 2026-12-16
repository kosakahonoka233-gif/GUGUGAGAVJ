import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Network,
  RefreshCw,
  X,
  Radio,
  Sparkles,
  Tv,
  Shuffle,
  Search,
  Play,
  Square,
  ArrowLeftRight,
  SkipForward,
  Music2,
  PlugZap,
  Unplug,
  ChevronDown,
} from 'lucide-react';
import {
  trackSenseManager,
  useTrackSense,
} from '../../engine/TrackSenseManager';
import { useDjay } from '../../djay/automation';
import { DjayDialog } from './DjayPanel';
import type { ProLinkDeckState } from '../../../electron/preload';

const VCDJ_SLOTS: (number | 'auto')[] = ['auto', 5, 6, 4, 3, 2, 1, 7];
const DEMO_BPMS = [128, 145, 172];

export const ProLinkPopover: React.FC = () => {
  const { t } = useTranslation();
  const ts = useTrackSense();
  const djayStatus = useDjay((s) => s.status);
  const [open, setOpen] = useState(false);
  const [linkMenuOpen, setLinkMenuOpen] = useState(false);
  const [djayOpen, setDjayOpen] = useState(false);
  const [includeVirtual, setIncludeVirtual] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const status = ts.prolink.status;
  const isLive = status === 'connected' || status === 'simulated';
  const isListening = status === 'online' || status === 'connecting';
  const isOn = isLive || isListening;
  const djayActive = djayStatus !== 'off';

  useEffect(() => {
    if (!linkMenuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setLinkMenuOpen(false);
      }
    };
    window.addEventListener('mousedown', onPointerDown);
    return () => window.removeEventListener('mousedown', onPointerDown);
  }, [linkMenuOpen]);

  useEffect(() => {
    if (open) {
      void trackSenseManager.refreshInterfaces(includeVirtual);
    }
  }, [open, includeVirtual]);

  const handleConnect = async () => {
    setConnecting(true);
    try {
      await trackSenseManager.connect();
    } finally {
      setConnecting(false);
    }
  };

  const handleDisconnect = async () => {
    setConnecting(true);
    try {
      await trackSenseManager.disconnect();
    } finally {
      setConnecting(false);
    }
  };

  const handleToggleSimulator = async () => {
    setConnecting(true);
    try {
      if (ts.prolink.simulatorActive) {
        await trackSenseManager.disconnect();
      } else {
        await trackSenseManager.startSimulator();
      }
    } finally {
      setConnecting(false);
    }
  };

  const handleSearchInShazam = (deck: ProLinkDeckState) => {
    if (!deck.track) return;
    void window.luminaAPI?.searchProLinkInShazam({
      title: deck.track.title,
      artist: deck.track.artist,
      album: deck.track.album,
      coverArt: deck.track.artworkDataUrl ?? undefined,
    });
  };

  const deckList = Object.values(ts.prolink.decks).sort(
    (a, b) => a.deviceId - b.deviceId
  );

  // Compact badge indicator styling
  const badgeStyle = isLive
    ? ts.prolink.onAirDeviceId !== null
      ? 'bg-red-500/20 border-red-500/80 text-red-300 shadow-[0_0_10px_rgba(239,68,68,0.25)]'
      : 'bg-neon-emerald/20 border-neon-emerald text-neon-emerald'
    : isListening
    ? 'bg-neon-cyan/20 border-neon-cyan text-neon-cyan'
    : status === 'error'
    ? 'bg-red-950/60 border-red-500/60 text-red-300'
    : djayStatus === 'live'
    ? 'bg-neon-emerald/20 border-neon-emerald text-neon-emerald'
    : djayActive
    ? 'bg-neon-amber/15 border-neon-amber/70 text-neon-amber'
    : 'bg-studio-surface border-studio-border text-slate-300 hover:border-neon-cyan/50 hover:text-neon-cyan';

  const dotStyle = isLive
    ? ts.prolink.onAirDeviceId !== null
      ? 'bg-red-500 animate-pulse'
      : 'bg-neon-emerald'
    : isListening
    ? 'bg-neon-cyan animate-pulse'
    : status === 'error'
    ? 'bg-red-400'
    : djayStatus === 'live'
    ? 'bg-neon-emerald'
    : djayActive
    ? 'bg-neon-amber animate-pulse'
    : 'bg-slate-500';

  const badgeText =
    status === 'simulated'
      ? 'LINK: SIM'
      : isOn
      ? 'LINK: ON'
      : djayActive
      ? 'LINK: djay'
      : 'LINK: OFF';

  return (
    <div ref={containerRef} className="relative flex items-center shrink-0">
      {/* Compact [LINK: ON/OFF | v] Split Button (Pro DJ Link + djay Pro OSC dropdown) */}
      <button
        type="button"
        onClick={() => {
          setLinkMenuOpen(false);
          setOpen((v) => !v);
        }}
        className={`flex items-center gap-1 px-1.5 lg:px-2 py-1 rounded-l text-[10px] lg:text-[11px] font-mono font-bold border transition-all whitespace-nowrap shrink-0 ${badgeStyle}`}
        title={t('prolink.toolbarTooltip')}
      >
        <span className={`w-2 h-2 rounded-full shrink-0 ${dotStyle}`} />
        <span>{badgeText}</span>
        {isLive && ts.liveBpm > 0 && (
          <span className="hidden xl:inline text-[10px] opacity-85">
            · {Math.round(ts.liveBpm)}
          </span>
        )}
      </button>
      <button
        type="button"
        data-djay-menu="true"
        onClick={() => {
          setOpen(false);
          setLinkMenuOpen((v) => !v);
        }}
        className={`px-1 py-1 rounded-r border-y border-r text-[10px] lg:text-[11px] transition-colors shrink-0 ${
          djayStatus === 'live'
            ? 'bg-neon-emerald/15 border-neon-emerald text-neon-emerald'
            : djayActive
            ? 'bg-neon-amber/15 border-neon-amber/70 text-neon-amber'
            : 'bg-studio-surface border-studio-border text-slate-400 hover:text-neon-cyan'
        }`}
        title={t('prolink.djLinkMenuTitle')}
        aria-label={t('prolink.djLinkMenuTitle')}
      >
        <ChevronDown className="w-3.5 h-3.5" />
      </button>

      {linkMenuOpen && (
        <div className="absolute right-0 top-10 z-50 w-60 bg-studio-panel border border-studio-border rounded-xl shadow-2xl p-1.5 space-y-1 text-slate-200">
          <button
            type="button"
            onClick={() => {
              setLinkMenuOpen(false);
              setOpen(true);
            }}
            className="w-full px-2.5 py-2 rounded-lg bg-studio-bg/70 hover:bg-studio-surface border border-transparent hover:border-neon-cyan/40 flex items-center justify-between gap-2 text-left transition-colors"
          >
            <span className="flex items-center gap-2 min-w-0">
              <Network className="w-3.5 h-3.5 text-neon-cyan shrink-0" />
              <span className="text-xs font-semibold text-white truncate">
                Pro DJ Link
              </span>
            </span>
            <span
              className={`text-[10px] font-mono px-1.5 py-0.5 rounded shrink-0 ${
                isLive
                  ? 'bg-neon-emerald/20 text-neon-emerald'
                  : isListening
                  ? 'bg-neon-cyan/20 text-neon-cyan'
                  : 'bg-studio-surface text-slate-400'
              }`}
            >
              {t(`prolink.status.${status}`)}
            </span>
          </button>

          <button
            type="button"
            title="djay Pro OSC"
            onClick={() => {
              setLinkMenuOpen(false);
              setDjayOpen(true);
            }}
            className="w-full px-2.5 py-2 rounded-lg bg-studio-bg/70 hover:bg-studio-surface border border-transparent hover:border-neon-cyan/40 flex items-center justify-between gap-2 text-left transition-colors"
          >
            <span className="flex items-center gap-2 min-w-0">
              <Radio
                className={`w-3.5 h-3.5 shrink-0 ${
                  djayStatus === 'live'
                    ? 'text-neon-emerald'
                    : djayActive
                    ? 'text-neon-amber'
                    : 'text-neon-cyan'
                }`}
              />
              <span className="text-xs font-semibold text-white truncate">
                djay Pro (OSC)
              </span>
            </span>
            <span
              className={`text-[10px] font-mono px-1.5 py-0.5 rounded shrink-0 ${
                djayStatus === 'live'
                  ? 'bg-neon-emerald/20 text-neon-emerald'
                  : djayActive
                  ? 'bg-neon-amber/20 text-neon-amber'
                  : 'bg-studio-surface text-slate-400'
              }`}
            >
              {t(`djay.${djayStatus}`)}
            </span>
          </button>
        </div>
      )}

      {djayOpen && <DjayDialog close={() => setDjayOpen(false)} />}

      {open && (
        <div className="absolute right-0 top-10 z-50 w-[430px] max-w-[92vw] max-h-[82vh] overflow-y-auto bg-studio-panel border border-studio-border rounded-xl shadow-2xl p-3.5 space-y-3 text-slate-200">
          {/* Header */}
          <div className="flex items-center justify-between border-b border-studio-border/70 pb-2">
            <div className="flex items-center gap-2 min-w-0">
              <Network className="w-4 h-4 text-neon-cyan shrink-0" />
              <div className="min-w-0">
                <div className="text-xs font-bold text-white flex items-center gap-1.5">
                  <span>Pro DJ Link</span>
                  <span
                    className={`px-1.5 py-0.2 rounded text-[9px] font-mono border ${
                      status === 'simulated'
                        ? 'bg-neon-violet/20 border-neon-violet text-neon-violet'
                        : status === 'connected'
                        ? 'bg-neon-emerald/20 border-neon-emerald text-neon-emerald'
                        : status === 'online'
                        ? 'bg-neon-cyan/20 border-neon-cyan text-neon-cyan'
                        : status === 'error'
                        ? 'bg-red-500/20 border-red-500 text-red-300'
                        : 'bg-studio-bg border-studio-border text-slate-400'
                    }`}
                  >
                    {t(`prolink.status.${status}`)}
                  </span>
                </div>
                <div className="text-[10px] text-slate-400 truncate">
                  {t('prolink.subtitle')}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="p-1 rounded hover:bg-studio-hover text-slate-400 shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Track Sense Priority Engine + Live Beat Grid Bar */}
          <div className="p-2.5 rounded-lg bg-studio-bg border border-studio-border/60 flex items-center justify-between gap-2">
            <div className="min-w-0 space-y-0.5">
              <div className="text-[10px] text-slate-400 flex items-center gap-1.5">
                <span>{t('prolink.senseMode')}</span>
                <span
                  className={`px-1.5 py-0.2 rounded text-[9px] font-mono font-bold border ${
                    ts.activeSource === 'prolink'
                      ? 'bg-red-500/20 border-red-500/60 text-red-300'
                      : ts.activeSource === 'shazam'
                      ? 'bg-neon-magenta/20 border-neon-magenta/60 text-neon-magenta'
                      : 'bg-studio-surface border-studio-border text-slate-400'
                  }`}
                >
                  {ts.activeSource === 'prolink'
                    ? t('prolink.priorityProLink')
                    : ts.activeSource === 'shazam'
                    ? t('prolink.priorityShazam')
                    : t('prolink.priorityStandby')}
                </span>
              </div>
              {ts.shazamAutoPaused && (
                <div className="text-[9px] text-neon-emerald">
                  {t('prolink.shazamPausedNote')}
                </div>
              )}
              {ts.pendingOnAirTitle && (
                <div className="text-[9px] text-neon-amber truncate">
                  {t('prolink.nowPlayingCountdown', { title: ts.pendingOnAirTitle })}
                </div>
              )}
            </div>

            {/* Live BPM & 4-Beat Grid LEDs */}
            <div className="flex flex-col items-end shrink-0">
              <div className="text-sm font-mono font-bold text-white leading-none">
                {ts.liveBpm > 0 ? ts.liveBpm.toFixed(1) : '---.-'}{' '}
                <span className="text-[9px] text-slate-400 font-normal">BPM</span>
              </div>
              <div className="flex items-center gap-1 mt-1.5" title="Beat Grid">
                {[1, 2, 3, 4].map((b) => {
                  const active = ts.beatInMeasure === b;
                  return (
                    <span
                      key={b}
                      className={`w-2.5 h-2.5 rounded-full transition-all duration-75 ${
                        active
                          ? b === 1
                            ? 'bg-red-500 shadow-[0_0_8px_#ef4444] scale-110'
                            : 'bg-neon-cyan shadow-[0_0_8px_#22d3ee] scale-110'
                          : 'bg-studio-surface border border-studio-border'
                      }`}
                    />
                  );
                })}
              </div>
            </div>
          </div>

          {ts.prolink.error && (
            <div className="px-2.5 py-2 rounded-lg bg-red-950/75 border border-red-500/50 text-[10px] text-red-200 leading-snug">
              {ts.prolink.error}
            </div>
          )}

          {/* Ethernet NIC Selection & VCDJ Config */}
          <div className="space-y-2 p-2.5 rounded-lg bg-studio-bg border border-studio-border/60">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-semibold text-slate-300">
                {t('prolink.nicLabel')}
              </span>
              <div className="flex items-center gap-2">
                <label className="flex items-center gap-1 text-[10px] text-slate-400 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeVirtual}
                    onChange={(e) => setIncludeVirtual(e.target.checked)}
                    className="accent-cyan-400"
                  />
                  <span>{t('prolink.showVirtualNics')}</span>
                </label>
                <button
                  type="button"
                  onClick={() => void trackSenseManager.refreshInterfaces(includeVirtual)}
                  className="p-1 rounded bg-studio-surface hover:text-neon-cyan text-slate-400"
                  title={t('prolink.refreshNics')}
                >
                  <RefreshCw className="w-3 h-3" />
                </button>
              </div>
            </div>

            <select
              value={ts.prefs.preferredInterface}
              onChange={(e) =>
                trackSenseManager.updatePrefs({ preferredInterface: e.target.value })
              }
              className="w-full h-7 px-2 rounded bg-studio-surface border border-studio-border text-[11px] text-slate-200 focus:outline-none focus:border-neon-cyan"
            >
              <option value="">{t('prolink.autoNicOption')}</option>
              {ts.interfaces.map((iface) => (
                <option key={`${iface.name}-${iface.address}`} value={iface.name}>
                  {iface.isLinkLocal ? '★ [169.254 Link-Local] ' : ''}
                  {iface.isEthernet ? '[LAN] ' : ''}
                  {iface.name} ({iface.address})
                </option>
              ))}
            </select>

            <div className="flex items-center gap-2">
              <div className="flex items-center gap-1.5 flex-1">
                <span className="text-[10px] text-slate-400 whitespace-nowrap">
                  {t('prolink.vcdjIdLabel')}
                </span>
                <select
                  value={String(ts.prefs.vcdjSetting)}
                  onChange={(e) => {
                    const val = e.target.value;
                    trackSenseManager.updatePrefs({
                      vcdjSetting: val === 'auto' ? 'auto' : Number(val),
                    });
                  }}
                  className="flex-1 h-7 px-1.5 rounded bg-studio-surface border border-studio-border text-[10px] font-mono text-slate-200 focus:outline-none"
                  title={t('prolink.vcdjIdHint')}
                >
                  {VCDJ_SLOTS.map((slot) => (
                    <option key={String(slot)} value={String(slot)}>
                      {slot === 'auto' ? t('prolink.vcdjAuto') : `ID ${slot}`}
                    </option>
                  ))}
                </select>
              </div>

              <label
                className="flex items-center gap-1 text-[10px] text-slate-300 cursor-pointer shrink-0"
                title={t('prolink.passiveHint')}
              >
                <input
                  type="checkbox"
                  checked={ts.prefs.passiveMode}
                  onChange={(e) =>
                    trackSenseManager.updatePrefs({ passiveMode: e.target.checked })
                  }
                  className="accent-cyan-400"
                />
                <span>{t('prolink.passiveMode')}</span>
              </label>
            </div>

            <div className="flex items-center gap-1.5 pt-0.5">
              <button
                type="button"
                disabled={connecting}
                onClick={() => void handleConnect()}
                className="flex-1 h-7 px-2.5 rounded bg-neon-cyan/20 hover:bg-neon-cyan/30 border border-neon-cyan/70 text-[11px] font-semibold text-neon-cyan flex items-center justify-center gap-1.5 disabled:opacity-50"
              >
                <PlugZap className="w-3.5 h-3.5" />
                <span>
                  {isOn && !ts.prolink.simulatorActive
                    ? t('prolink.reconnectBtn')
                    : t('prolink.connectBtn')}
                </span>
              </button>
              {isOn && (
                <button
                  type="button"
                  disabled={connecting}
                  onClick={() => void handleDisconnect()}
                  className="h-7 px-2.5 rounded bg-studio-surface hover:border-red-500/60 hover:text-red-300 border border-studio-border text-[11px] text-slate-300 flex items-center gap-1"
                >
                  <Unplug className="w-3.5 h-3.5" />
                  <span>{t('prolink.disconnectBtn')}</span>
                </button>
              )}
            </div>
          </div>

          {/* Live CDJ 1-4 Cards + Next Cue Indicator */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[10px] text-slate-400">
              <span>{t('prolink.cdjDecksTitle')}</span>
              <span className="font-mono text-slate-400">
                {ts.prolink.devices.length} {t('prolink.devicesOnline')}
              </span>
            </div>

            {deckList.length === 0 ? (
              <div className="p-3 rounded-lg bg-studio-bg border border-studio-border/50 text-[10px] text-slate-400 leading-relaxed">
                {t('prolink.noCdjHint')}
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-2">
                {deckList.map((deck) => {
                  const isNextCue =
                    ts.prolink.nextCueDeviceId === deck.deviceId && !deck.isOnAir;
                  return (
                    <div
                      key={deck.deviceId}
                      className={`p-2 rounded-lg bg-studio-bg border transition-all ${
                        deck.isOnAir
                          ? 'border-red-500 ring-1 ring-red-500/50 shadow-[0_0_12px_rgba(239,68,68,0.22)]'
                          : isNextCue
                          ? 'border-neon-amber/60'
                          : 'border-studio-border/60'
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        {/* Album Art */}
                        <div className="relative w-10 h-10 rounded-md overflow-hidden bg-studio-surface border border-studio-border shrink-0 flex items-center justify-center">
                          {deck.track?.artworkDataUrl ? (
                            <img
                              src={deck.track.artworkDataUrl}
                              alt={deck.track.title}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <Music2 className="w-4 h-4 text-slate-500" />
                          )}
                          {deck.isOnAir && (
                            <span className="absolute inset-0 ring-2 ring-inset ring-red-500 rounded-md pointer-events-none" />
                          )}
                        </div>

                        {/* Deck Status & Metadata */}
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-1.5">
                            <div className="flex items-center gap-1 min-w-0">
                              <span className="text-[10px] font-mono font-bold text-white shrink-0">
                                CDJ-{deck.deviceId}
                              </span>
                              {deck.isOnAir && (
                                <span className="px-1.5 py-0.2 rounded bg-red-500/25 border border-red-500 text-[9px] font-mono font-bold text-red-300 flex items-center gap-0.5 shrink-0">
                                  <Radio className="w-2.5 h-2.5 animate-pulse" />
                                  ON-AIR
                                </span>
                              )}
                              {isNextCue && (
                                <span className="px-1.5 py-0.2 rounded bg-neon-amber/20 border border-neon-amber/60 text-[9px] font-mono font-bold text-neon-amber shrink-0">
                                  {t('prolink.nextCueBadge')}
                                </span>
                              )}
                              {deck.isMaster && (
                                <span className="px-1 py-0.2 rounded bg-neon-cyan/15 border border-neon-cyan/50 text-[8px] font-mono text-neon-cyan shrink-0">
                                  MST
                                </span>
                              )}
                              {deck.mixerShare > 0 && (
                                <span
                                  className={`px-1 py-0.2 rounded border text-[8px] font-mono font-bold shrink-0 ${
                                    ts.prolink.onAirDeviceId === deck.deviceId
                                      ? 'bg-neon-emerald/20 border-neon-emerald/60 text-neon-emerald'
                                      : 'bg-studio-surface border-studio-border text-slate-400'
                                  }`}
                                >
                                  MIX {Math.round(deck.mixerShare * 100)}%
                                </span>
                              )}
                            </div>

                            <span className="text-[10px] font-mono text-slate-300 shrink-0">
                              {deck.effectiveBpm > 0
                                ? `${deck.effectiveBpm.toFixed(1)} BPM`
                                : deck.playState}
                            </span>
                          </div>

                          <div className="text-[11px] font-semibold text-white truncate mt-0.5">
                            {deck.track?.title || t('prolink.noTrackLoaded')}
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[10px] text-slate-400 truncate">
                              {deck.track?.artist || deck.deviceName}
                            </span>
                            {deck.track && (
                              <button
                                type="button"
                                onClick={() => handleSearchInShazam(deck)}
                                className="px-1.5 py-0.5 rounded bg-studio-surface hover:bg-neon-magenta/20 hover:text-neon-magenta border border-studio-border text-[9px] font-medium text-slate-300 flex items-center gap-1 shrink-0"
                                title={t('prolink.searchVideoHint')}
                              >
                                <Search className="w-2.5 h-2.5" />
                                <span>{t('prolink.searchVideoBtn')}</span>
                              </button>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* DJM Channel Fader Bar (Interactive Slider in Simulator Mode to test Mixer Share >50% switching) */}
                      <div className="mt-1.5 flex items-center gap-2 text-[9px] font-mono text-slate-400">
                        <span>FADER</span>
                        {ts.prolink.simulatorActive ? (
                          <input
                            type="range"
                            min={0}
                            max={1}
                            step={0.05}
                            value={deck.faderPosition}
                            onChange={(e) =>
                              void trackSenseManager.sendSimulatorAction({
                                type: 'setFader',
                                deviceId: deck.deviceId,
                                value: Number(e.target.value),
                              })
                            }
                            className="flex-1 h-1.5 accent-red-500 cursor-pointer"
                          />
                        ) : (
                          <div className="flex-1 h-1 rounded-full bg-studio-surface overflow-hidden">
                            <div
                              className={`h-full transition-all duration-100 ${
                                deck.isOnAir ? 'bg-red-500' : 'bg-slate-500'
                              }`}
                              style={{ width: `${Math.round(deck.faderPosition * 100)}%` }}
                            />
                          </div>
                        )}
                        <span className="w-7 text-right">
                          {Math.round(deck.faderPosition * 100)}%
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* VJ Visual & Automation Triggers */}
          <div className="p-2.5 rounded-lg bg-studio-bg border border-studio-border/60 space-y-2">
            <div className="text-[10px] font-semibold text-slate-300">
              {t('prolink.automationTitle')}
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() =>
                  trackSenseManager.updatePrefs({
                    showNowPlaying: !ts.prefs.showNowPlaying,
                  })
                }
                className={`px-2 py-1.5 rounded-lg border text-[10px] font-medium flex items-center gap-1.5 transition-colors ${
                  ts.prefs.showNowPlaying
                    ? 'bg-neon-cyan/15 border-neon-cyan/60 text-neon-cyan'
                    : 'bg-studio-surface border-studio-border text-slate-400'
                }`}
              >
                <Tv className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{t('prolink.toggleNowPlaying')}</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  trackSenseManager.updatePrefs({
                    autoCrossfadeOnAir: !ts.prefs.autoCrossfadeOnAir,
                  })
                }
                className={`px-2 py-1.5 rounded-lg border text-[10px] font-medium flex items-center gap-1.5 transition-colors ${
                  ts.prefs.autoCrossfadeOnAir
                    ? 'bg-neon-magenta/20 border-neon-magenta/70 text-neon-magenta'
                    : 'bg-studio-surface border-studio-border text-slate-400'
                }`}
                title={t('prolink.autoCrossfadeHint')}
              >
                <Shuffle className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{t('prolink.toggleAutoCrossfade')}</span>
              </button>
            </div>

            {/* Beat-Sync GPU Shader FX Controls */}
            <div className="pt-1 border-t border-studio-border/50 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() =>
                    trackSenseManager.updatePrefs({
                      beatSyncEnabled: !ts.prefs.beatSyncEnabled,
                    })
                  }
                  className={`flex items-center gap-1.5 text-[10px] font-semibold ${
                    ts.prefs.beatSyncEnabled ? 'text-neon-emerald' : 'text-slate-400'
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{t('prolink.beatSyncTitle')}</span>
                  <span className="font-mono text-[9px] opacity-80">
                    ({ts.prefs.beatSyncEnabled ? 'ON' : 'OFF'})
                  </span>
                </button>
                <span className="text-[10px] font-mono text-slate-400">
                  {Math.round(ts.prefs.beatSyncIntensity * 100)}%
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                {(
                  [
                    ['beatSyncZoom', t('prolink.fxZoom')],
                    ['beatSyncRgb', t('prolink.fxRgb')],
                    ['beatSyncStrobe', t('prolink.fxStrobe')],
                  ] as const
                ).map(([key, label]) => {
                  const active = ts.prefs[key];
                  return (
                    <button
                      key={key}
                      type="button"
                      disabled={!ts.prefs.beatSyncEnabled}
                      onClick={() =>
                        trackSenseManager.updatePrefs({ [key]: !active })
                      }
                      className={`flex-1 py-1 rounded text-[10px] font-medium border transition-colors disabled:opacity-40 ${
                        active
                          ? 'bg-neon-emerald/20 border-neon-emerald/60 text-neon-emerald'
                          : 'bg-studio-surface border-studio-border text-slate-400'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>

              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                disabled={!ts.prefs.beatSyncEnabled}
                value={ts.prefs.beatSyncIntensity}
                onChange={(e) =>
                  trackSenseManager.updatePrefs({
                    beatSyncIntensity: Number(e.target.value),
                  })
                }
                className="w-full h-1.5 accent-emerald-400 disabled:opacity-40"
              />
            </div>
          </div>

          {/* Hardware-Free Virtual CDJ-3000 + DJM-A9 Test Bench */}
          <div className="p-2.5 rounded-lg bg-studio-bg border border-neon-violet/40 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-semibold text-neon-violet">
                {t('prolink.simTitle')}
              </span>
              <button
                type="button"
                disabled={connecting}
                onClick={() => void handleToggleSimulator()}
                className={`px-2 py-0.5 rounded text-[10px] font-semibold border flex items-center gap-1 ${
                  ts.prolink.simulatorActive
                    ? 'bg-red-500/20 border-red-500/60 text-red-300'
                    : 'bg-neon-violet/20 border-neon-violet text-neon-violet'
                }`}
              >
                {ts.prolink.simulatorActive ? (
                  <>
                    <Square className="w-2.5 h-2.5" />
                    <span>{t('prolink.simStop')}</span>
                  </>
                ) : (
                  <>
                    <Play className="w-2.5 h-2.5" />
                    <span>{t('prolink.simStart')}</span>
                  </>
                )}
              </button>
            </div>

            {ts.prolink.simulatorActive ? (
              <div className="space-y-1.5">
                <div className="grid grid-cols-3 gap-1">
                  <button
                    type="button"
                    onClick={() =>
                      void trackSenseManager.sendSimulatorAction({ type: 'swapOnAir' })
                    }
                    className="px-1.5 py-1 rounded bg-studio-surface hover:border-red-400 border border-studio-border text-[10px] text-slate-200 flex items-center justify-center gap-1"
                  >
                    <ArrowLeftRight className="w-3 h-3 text-red-400" />
                    <span>{t('prolink.simSwapOnAir')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void trackSenseManager.sendSimulatorAction({
                        type: 'loadNext',
                        deviceId: 1,
                      })
                    }
                    className="px-1.5 py-1 rounded bg-studio-surface hover:border-neon-cyan border border-studio-border text-[10px] text-slate-200 flex items-center justify-center gap-1"
                  >
                    <SkipForward className="w-3 h-3 text-neon-cyan" />
                    <span>CDJ-1</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void trackSenseManager.sendSimulatorAction({
                        type: 'loadNext',
                        deviceId: 2,
                      })
                    }
                    className="px-1.5 py-1 rounded bg-studio-surface hover:border-neon-magenta border border-studio-border text-[10px] text-slate-200 flex items-center justify-center gap-1"
                  >
                    <SkipForward className="w-3 h-3 text-neon-magenta" />
                    <span>CDJ-2</span>
                  </button>
                </div>

                <div className="flex items-center gap-1.5 text-[10px]">
                  <span className="text-slate-400 font-mono">BPM</span>
                  {DEMO_BPMS.map((bpm) => (
                    <button
                      key={bpm}
                      type="button"
                      onClick={() =>
                        void trackSenseManager.sendSimulatorAction({
                          type: 'setBpm',
                          bpm,
                        })
                      }
                      className={`px-2 py-0.5 rounded font-mono border ${
                        Math.round(ts.liveBpm) === bpm
                          ? 'bg-neon-cyan/20 border-neon-cyan text-neon-cyan'
                          : 'bg-studio-surface border-studio-border text-slate-300'
                      }`}
                    >
                      {bpm}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="text-[10px] text-slate-400 leading-snug">
                {t('prolink.simHint')}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
