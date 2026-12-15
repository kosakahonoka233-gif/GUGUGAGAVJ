import React, { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  SlidersHorizontal,
  Download,
  Upload,
  Trash2,
  Radio,
  Sparkles,
  Check,
  X,
} from 'lucide-react';
import {
  FACTORY_MIDI_PRESETS,
  midiManager,
  type MidiMsgType,
} from '../../engine/MidiManager';
import { useMidiSnapshot } from '../midi/MidiLearnable';

export const MidiPopover: React.FC = () => {
  const { t } = useTranslation();
  const snap = useMidiSnapshot();
  const [open, setOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [simType, setSimType] = useState<MidiMsgType>('cc');
  const [simChannel, setSimChannel] = useState(1);
  const [simNumber, setSimNumber] = useState(16);
  const [simValue, setSimValue] = useState(100);
  const [simPresetId, setSimPresetId] = useState<string>('korg-nanokontrol2');
  const fileRef = useRef<HTMLInputElement | null>(null);
  const simNoteDownRef = useRef(false);

  const flashNotice = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice(null), 2400);
  };

  const handleExport = () => {
    const json = midiManager.exportCustomMappingsJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'gugugagavj-midi-mapping.json';
    a.click();
    URL.revokeObjectURL(url);
    flashNotice(t('midi.exportedOk'));
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const count = midiManager.importCustomMappingsJson(text);
      flashNotice(t('midi.importedOk', { count }));
    } catch (err) {
      flashNotice(err instanceof Error ? err.message : 'Invalid JSON');
    }
  };

  const deviceCount = snap.devices.length;

  return (
    <div className="relative flex items-center gap-1 shrink-0">
      {/* Standalone One-Click MIDI Learn Toggle */}
      <button
        type="button"
        onClick={() => midiManager.toggleLearnMode()}
        className={`flex items-center gap-1 px-1.5 lg:px-2 py-1 rounded text-[11px] lg:text-xs font-semibold border transition-all whitespace-nowrap shrink-0 ${
          snap.learnMode
            ? 'bg-neon-amber/25 border-neon-amber text-neon-amber animate-pulse'
            : 'bg-studio-surface border-studio-border text-slate-300 hover:border-neon-amber/50 hover:text-neon-amber'
        }`}
        title={t('midi.learnHint')}
      >
        <Sparkles className="w-3.5 h-3.5 shrink-0" />
        <span className="hidden lg:inline">{t('midi.learnBtn')}</span>
        <span className="lg:hidden">Learn</span>
      </button>

      {/* MIDI Hardware Status & Presets Popover Button */}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={`flex items-center gap-1 px-1.5 lg:px-2 py-1 rounded text-[11px] lg:text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
          open || deviceCount > 0
            ? 'bg-neon-violet/20 border-neon-violet text-neon-violet'
            : 'bg-studio-surface border-studio-border text-slate-300 hover:bg-studio-hover'
        }`}
        title={t('midi.panelTitle')}
      >
        <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
        <span className="font-mono">
          MIDI{deviceCount > 0 ? ` · ${deviceCount}` : ''}
        </span>
      </button>

      {open && (
        <div className="absolute right-0 top-10 z-50 w-96 max-w-[92vw] max-h-[82vh] overflow-y-auto bg-studio-panel border border-studio-border rounded-xl shadow-2xl p-3.5 space-y-3 text-slate-200">
          {/* Header */}
          <div className="flex items-center justify-between border-b border-studio-border/70 pb-2">
            <div className="flex items-center gap-2">
              <SlidersHorizontal className="w-4 h-4 text-neon-violet" />
              <div>
                <div className="text-xs font-bold text-white">
                  {t('midi.panelTitle')}
                </div>
                <div className="text-[10px] text-slate-400">
                  {t('midi.panelSubtitle')}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="p-1 rounded hover:bg-studio-hover text-slate-400"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          {notice && (
            <div className="px-2.5 py-1.5 rounded-lg bg-neon-emerald/15 border border-neon-emerald/40 text-[10px] text-neon-emerald flex items-center gap-1.5">
              <Check className="w-3 h-3 shrink-0" />
              <span>{notice}</span>
            </div>
          )}

          {snap.error && (
            <div className="px-2.5 py-1.5 rounded-lg bg-red-950/70 border border-red-500/40 text-[10px] text-red-200">
              {snap.error}
            </div>
          )}

          {/* Connected Devices (Hot-Plug Multi-Controller) */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[10px] text-slate-400">
              <span>{t('midi.connectedDevices')}</span>
              <span className="font-mono text-neon-cyan">
                {deviceCount} {t('midi.onlineUnit')}
              </span>
            </div>

            {deviceCount === 0 ? (
              <div className="p-2.5 rounded-lg bg-studio-bg text-[10px] text-slate-400 leading-relaxed">
                {t('midi.noDevicesHint')}
              </div>
            ) : (
              <div className="space-y-1.5 max-h-36 overflow-y-auto">
                {snap.devices.map((dev) => (
                  <div
                    key={dev.id}
                    className="p-2 rounded-lg bg-studio-bg border border-studio-border/60 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-white truncate">
                        {dev.name}
                      </span>
                      {dev.hasOutput && (
                        <span className="px-1.5 py-0.2 rounded bg-neon-emerald/15 border border-neon-emerald/40 text-[9px] font-mono text-neon-emerald shrink-0">
                          LED ✓
                        </span>
                      )}
                    </div>
                    <select
                      value={dev.matchedPresetId ?? ''}
                      onChange={(e) =>
                        midiManager.setDevicePreset(
                          dev.id,
                          e.target.value || null
                        )
                      }
                      className="w-full h-6 px-2 rounded bg-studio-surface text-[10px] text-slate-200 focus:outline-none"
                    >
                      <option value="">{t('midi.customOnlyPreset')}</option>
                      {FACTORY_MIDI_PRESETS.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Built-in 4 Factory Presets Reference */}
          <div className="space-y-1">
            <div className="text-[10px] text-slate-400">
              {t('midi.factoryPresetsLabel')}
            </div>
            <div className="grid grid-cols-2 gap-1 text-[10px]">
              {FACTORY_MIDI_PRESETS.map((p) => (
                <div
                  key={p.id}
                  className="px-2 py-1 rounded bg-studio-bg border border-studio-border/50 truncate text-slate-300"
                  title={p.description}
                >
                  <span className="text-neon-cyan font-mono">●</span> {p.name}
                </div>
              ))}
            </div>
          </div>

          {/* Jog Wheel Scrub Sensitivity (DJ2GO2 Touch / Relative Encoders) */}
          <div className="px-2.5 py-2 rounded-lg bg-studio-bg border border-studio-border/50 space-y-1">
            <div className="flex items-center justify-between text-[10px]">
              <span className="text-slate-300 font-medium">
                {t('midi.jogSensitivity')}
              </span>
              <span className="font-mono text-neon-cyan">
                {snap.jogSensitivity.toFixed(2)}x
              </span>
            </div>
            <input
              type="range"
              min={0.1}
              max={3.0}
              step={0.05}
              value={snap.jogSensitivity}
              onChange={(e) => midiManager.setJogSensitivity(Number(e.target.value))}
              className="vj-fader w-full"
            />
          </div>

          {/* Live MIDI Activity & Bidirectional LED Counter */}
          <div className="px-2.5 py-1.5 rounded-lg bg-studio-bg flex items-center justify-between text-[10px] font-mono">
            <span className="flex items-center gap-1.5 text-slate-400 truncate">
              <Radio
                className={`w-3 h-3 shrink-0 ${
                  snap.lastActivity ? 'text-neon-emerald' : 'text-slate-500'
                }`}
              />
              {snap.lastActivity
                ? `Ch${snap.lastActivity.channel} ${
                    snap.lastActivity.type === 'cc' ? 'CC' : 'N'
                  }${snap.lastActivity.number}=${snap.lastActivity.value}${
                    snap.lastActivity.target ? ` → ${snap.lastActivity.target}` : ''
                  }`
                : t('midi.waitingSignal')}
            </span>
            <span className="text-slate-500 shrink-0 ml-2">
              LED:{snap.ledLogCount}
            </span>
          </div>

          {/* Custom MIDI Learn JSON Save / Load / Reset */}
          <div className="flex items-center justify-between gap-1.5 pt-1 border-t border-studio-border/60">
            <span className="text-[10px] text-slate-400 font-mono">
              {t('midi.customCount', { count: snap.customMappings.length })}
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handleExport}
                className="px-2 py-1 rounded bg-studio-surface hover:bg-studio-hover text-[10px] text-slate-200 flex items-center gap-1"
                title={t('midi.exportJson')}
              >
                <Download className="w-3 h-3" />
                <span>{t('midi.exportJson')}</span>
              </button>
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="px-2 py-1 rounded bg-studio-surface hover:bg-studio-hover text-[10px] text-slate-200 flex items-center gap-1"
                title={t('midi.importJson')}
              >
                <Upload className="w-3 h-3" />
                <span>{t('midi.importJson')}</span>
              </button>
              <input
                ref={fileRef}
                type="file"
                accept=".json,application/json"
                className="hidden"
                onChange={(e) => void handleImportFile(e)}
              />
              {snap.customMappings.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    midiManager.clearCustomMappings();
                    flashNotice(t('midi.clearedOk'));
                  }}
                  className="p-1 rounded bg-studio-surface hover:text-red-400 text-slate-400"
                  title={t('midi.clearAll')}
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>

          {/* Hardware-Free Virtual MIDI Test Simulator */}
          <div className="pt-2 border-t border-studio-border/60 space-y-1.5">
            <div className="text-[10px] font-semibold text-slate-400">
              {t('midi.simulatorTitle')}
            </div>
            <div className="grid grid-cols-4 gap-1 text-[10px]">
              <select
                value={simPresetId}
                onChange={(e) => setSimPresetId(e.target.value)}
                className="col-span-2 h-6 px-1.5 rounded bg-studio-bg text-slate-200 focus:outline-none"
              >
                {FACTORY_MIDI_PRESETS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
              <select
                value={simType}
                onChange={(e) => setSimType(e.target.value as MidiMsgType)}
                className="h-6 px-1 rounded bg-studio-bg text-slate-200 focus:outline-none"
              >
                <option value="cc">CC</option>
                <option value="note">Note</option>
              </select>
              <input
                type="number"
                min={1}
                max={16}
                value={simChannel}
                onChange={(e) => setSimChannel(Math.max(1, Math.min(16, Number(e.target.value))))}
                className="h-6 px-1.5 rounded bg-studio-bg text-slate-200 font-mono focus:outline-none"
                title="Channel 1-16"
              />
            </div>
            <div className="flex items-center gap-1.5 text-[10px]">
              <span className="text-slate-400 font-mono">No.</span>
              <input
                type="number"
                min={0}
                max={127}
                value={simNumber}
                onChange={(e) => setSimNumber(Math.max(0, Math.min(127, Number(e.target.value))))}
                className="w-14 h-6 px-1.5 rounded bg-studio-bg text-slate-200 font-mono focus:outline-none"
              />
              <span className="text-slate-400 font-mono">Val</span>
              <input
                type="range"
                min={0}
                max={127}
                value={simValue}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  setSimValue(v);
                  midiManager.simulateMidiMessage(simChannel, simType, simNumber, v, simPresetId);
                }}
                className="flex-1 h-1.5 accent-cyan-400"
              />
              <button
                type="button"
                onMouseDown={() => {
                  if (simType === 'note') simNoteDownRef.current = true;
                  midiManager.simulateMidiMessage(simChannel, simType, simNumber, 127, simPresetId);
                }}
                onMouseUp={() => {
                  if (simType === 'note' && simNoteDownRef.current) {
                    simNoteDownRef.current = false;
                    midiManager.simulateMidiMessage(simChannel, simType, simNumber, 0, simPresetId);
                  }
                }}
                onMouseLeave={() => {
                  if (simType === 'note' && simNoteDownRef.current) {
                    simNoteDownRef.current = false;
                    midiManager.simulateMidiMessage(simChannel, simType, simNumber, 0, simPresetId);
                  }
                }}
                className="px-2 h-6 rounded bg-neon-cyan/20 border border-neon-cyan/50 text-neon-cyan font-semibold shrink-0"
              >
                {t('midi.sendTest')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
