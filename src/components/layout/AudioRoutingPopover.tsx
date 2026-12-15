import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Headphones, RefreshCw, Speaker } from 'lucide-react';
import { audioEngine, type AudioOutputDevice } from '../../engine/audioEngine';

export const AudioRoutingPopover: React.FC = () => {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [devices, setDevices] = useState<AudioOutputDevice[]>([]);
  const [mainId, setMainId] = useState('default');
  const [cueId, setCueId] = useState('default');
  const [cueVol, setCueVol] = useState(0.85);

  const refreshDevices = async () => {
    const list = await audioEngine.listOutputDevices();
    setDevices(list);
    const current = audioEngine.getRoutingState();
    setMainId(current.mainDeviceId);
    setCueId(current.cueDeviceId);
    setCueVol(current.cueVolume);
  };

  useEffect(() => {
    if (open) {
      void refreshDevices();
    }
  }, [open]);

  const handleMainChange = async (id: string) => {
    setMainId(id);
    await audioEngine.resume();
    await audioEngine.setMainOutputDevice(id);
  };

  const handleCueChange = async (id: string) => {
    setCueId(id);
    await audioEngine.resume();
    await audioEngine.setCueOutputDevice(id);
  };

  const handleCueVolume = (val: number) => {
    setCueVol(val);
    audioEngine.setCueVolume(val);
  };

  return (
    <div className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={`flex items-center gap-1 px-1.5 lg:px-2 py-1 rounded text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
          open
            ? 'bg-neon-amber/20 border-neon-amber text-neon-amber shadow-neon-amber'
            : 'bg-studio-surface border-studio-border text-slate-200 hover:border-neon-amber/50 hover:text-neon-amber'
        }`}
        title={t('toolbar.audioSettings')}
      >
        <Headphones className="w-3.5 h-3.5 shrink-0" />
        <span className="hidden xl:inline">{t('toolbar.audioSettings')}</span>
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-72 max-w-[92vw] max-h-[82vh] overflow-y-auto bg-studio-panel border border-studio-border rounded-lg shadow-2xl p-3 space-y-3 z-50">
          <div className="flex items-center justify-between border-b border-studio-border pb-2">
            <span className="text-xs font-semibold text-white">
              {t('audio.routingTitle')}
            </span>
            <button
              type="button"
              onClick={() => void refreshDevices()}
              className="p-1 rounded hover:bg-studio-hover text-slate-400 hover:text-neon-cyan"
              title="Refresh"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Main Output Soundcard */}
          <div className="space-y-1">
            <label className="flex items-center gap-1.5 text-[11px] text-slate-300">
              <Speaker className="w-3.5 h-3.5 text-neon-cyan" />
              <span>{t('audio.mainOutput')}</span>
            </label>
            <select
              value={mainId}
              onChange={(e) => void handleMainChange(e.target.value)}
              className="w-full h-7 px-2 rounded bg-studio-bg border border-studio-border text-[11px] text-slate-200 focus:outline-none focus:border-neon-cyan"
            >
              <option value="default">{t('audio.defaultDevice')}</option>
              {devices.map((d) => (
                <option key={d.deviceId} value={d.deviceId}>
                  {d.label}
                </option>
              ))}
            </select>
          </div>

          {/* CUE Headphone Soundcard */}
          <div className="space-y-1">
            <label className="flex items-center gap-1.5 text-[11px] text-slate-300">
              <Headphones className="w-3.5 h-3.5 text-neon-amber" />
              <span>{t('audio.cueOutput')}</span>
            </label>
            <select
              value={cueId}
              onChange={(e) => void handleCueChange(e.target.value)}
              className="w-full h-7 px-2 rounded bg-studio-bg border border-studio-border text-[11px] text-slate-200 focus:outline-none focus:border-neon-amber"
            >
              <option value="default">{t('audio.defaultDevice')}</option>
              {devices.map((d) => (
                <option key={d.deviceId} value={d.deviceId}>
                  {d.label}
                </option>
              ))}
            </select>
          </div>

          {/* CUE Master Volume */}
          <div className="space-y-1">
            <div className="flex justify-between text-[11px]">
              <span className="text-slate-400">{t('audio.cueVolume')}</span>
              <span className="font-mono text-neon-amber">
                {Math.round(cueVol * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={1.5}
              step={0.01}
              value={cueVol}
              onChange={(e) => handleCueVolume(Number(e.target.value))}
              className="vj-fader w-full"
            />
          </div>
        </div>
      )}
    </div>
  );
};
