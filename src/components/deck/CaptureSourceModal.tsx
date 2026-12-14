import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Globe, Monitor, RefreshCw, Video, X } from 'lucide-react';
import type { CaptureSourceItem } from '../../../electron/preload';
import type { DeckId } from '../../types/vj';

interface CaptureSourceModalProps {
  deckId: DeckId;
  onClose: () => void;
  onSelectSource: (sourceId: string, label: string) => void;
}

export const CaptureSourceModal: React.FC<CaptureSourceModalProps> = ({
  deckId,
  onClose,
  onSelectSource,
}) => {
  const { t } = useTranslation();
  const [tab, setTab] = useState<'window' | 'webpage'>('window');
  const [sources, setSources] = useState<CaptureSourceItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [webUrl, setWebUrl] = useState('');
  const [error, setError] = useState<string | null>(null);

  const loadSources = async () => {
    if (!window.luminaAPI?.listCaptureSources) return;
    setLoading(true);
    setError(null);
    try {
      const list = await window.luminaAPI.listCaptureSources();
      setSources(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to list windows');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadSources();
  }, []);

  const handleOpenWebpage = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = webUrl.trim();
    if (!trimmed || !window.luminaAPI?.openWebpageCapture) return;
    setLoading(true);
    setError(null);
    try {
      const res = await window.luminaAPI.openWebpageCapture(deckId, trimmed);
      onSelectSource(res.sourceId, res.title);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to open webpage');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl bg-studio-panel border border-studio-border rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[82vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 py-3 bg-studio-surface border-b border-studio-border flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Video className="w-4 h-4 text-neon-cyan" />
            <span className="text-sm font-semibold text-white">
              {t('capture.modalTitle', { id: deckId })}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded hover:bg-studio-hover text-slate-400 hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode Tabs */}
        <div className="px-4 pt-3 flex items-center justify-between gap-2">
          <div className="flex items-center bg-studio-bg p-1 rounded-md border border-studio-border">
            <button
              type="button"
              onClick={() => setTab('window')}
              className={`flex items-center gap-1.5 px-3 py-1 rounded text-xs font-medium transition-colors ${
                tab === 'window'
                  ? 'bg-neon-cyan/20 text-neon-cyan border border-neon-cyan/40'
                  : 'text-slate-400 hover:text-slate-200 border border-transparent'
              }`}
            >
              <Monitor className="w-3.5 h-3.5" />
              <span>{t('capture.tabWindow')}</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('webpage')}
              className={`flex items-center gap-1.5 px-3 py-1 rounded text-xs font-medium transition-colors ${
                tab === 'webpage'
                  ? 'bg-neon-magenta/20 text-neon-magenta border border-neon-magenta/40'
                  : 'text-slate-400 hover:text-slate-200 border border-transparent'
              }`}
            >
              <Globe className="w-3.5 h-3.5" />
              <span>{t('capture.tabWebpage')}</span>
            </button>
          </div>

          {tab === 'window' && (
            <button
              type="button"
              onClick={() => void loadSources()}
              className="flex items-center gap-1 px-2.5 py-1 rounded bg-studio-surface hover:bg-studio-hover border border-studio-border text-xs text-slate-300"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>{t('capture.refresh')}</span>
            </button>
          )}
        </div>

        {/* Body */}
        <div className="p-4 overflow-y-auto flex-1">
          {error && (
            <div className="mb-3 px-3 py-2 rounded bg-red-950/80 border border-red-500/50 text-xs text-red-200">
              {error}
            </div>
          )}

          {tab === 'window' ? (
            <div className="space-y-2.5">
              <p className="text-xs text-slate-400">{t('capture.windowHint')}</p>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {sources.map((src) => (
                  <button
                    key={src.id}
                    type="button"
                    onClick={() => {
                      onSelectSource(src.id, src.name);
                      onClose();
                    }}
                    className="group flex flex-col bg-studio-bg border border-studio-border hover:border-neon-cyan rounded-lg overflow-hidden text-left transition-all"
                  >
                    <div className="aspect-video w-full bg-black overflow-hidden">
                      <img
                        src={src.thumbnail}
                        alt={src.name}
                        className="w-full h-full object-contain group-hover:scale-105 transition-transform"
                      />
                    </div>
                    <div className="p-2 flex items-center gap-1.5">
                      <span
                        className={`text-[9px] font-mono px-1 py-0.5 rounded shrink-0 ${
                          src.isScreen
                            ? 'bg-neon-amber/20 text-neon-amber'
                            : 'bg-neon-cyan/15 text-neon-cyan'
                        }`}
                      >
                        {src.isScreen ? 'SCR' : 'WIN'}
                      </span>
                      <span className="text-[11px] text-slate-200 truncate">
                        {src.name}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <form onSubmit={(e) => void handleOpenWebpage(e)} className="space-y-3">
              <p className="text-xs text-slate-400 leading-relaxed">
                {t('capture.webpageHint')}
              </p>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={webUrl}
                  onChange={(e) => setWebUrl(e.target.value)}
                  placeholder="https://www.youtube.com/watch?v=... / bilibili.com / shadertoy.com"
                  className="flex-1 px-3 py-2 rounded-md bg-studio-bg border border-studio-border text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-neon-magenta"
                />
                <button
                  type="submit"
                  disabled={loading || !webUrl.trim()}
                  className="px-4 py-2 rounded-md bg-neon-magenta/20 hover:bg-neon-magenta/30 border border-neon-magenta text-xs font-semibold text-neon-magenta disabled:opacity-50"
                >
                  {t('capture.startWebpage')}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
