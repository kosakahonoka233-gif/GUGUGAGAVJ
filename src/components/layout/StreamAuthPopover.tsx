import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  KeyRound,
  FolderOpen,
  Globe2,
  ShieldCheck,
  LogIn,
  Download,
  ClipboardPaste,
  Trash2,
  RefreshCw,
  CheckCircle2,
  ExternalLink,
  AlertCircle,
} from 'lucide-react';
import type { CookieAuthConfig } from '../../../electron/preload';

const BROWSERS: { id: CookieAuthConfig['browser']; label: string }[] = [
  { id: 'firefox', label: 'Mozilla Firefox' },
  { id: 'edge', label: 'Microsoft Edge' },
  { id: 'chrome', label: 'Google Chrome' },
  { id: 'brave', label: 'Brave' },
  { id: 'opera', label: 'Opera' },
  { id: 'vivaldi', label: 'Vivaldi' },
];

const DEFAULT_CONFIG: CookieAuthConfig = {
  mode: 'none',
  browser: 'firefox',
  cookiesFilePath: '',
  status: {
    loaded: false,
    totalCount: 0,
    hasYouTube: false,
    hasBilibili: false,
  },
};

export const StreamAuthPopover: React.FC = () => {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [config, setConfig] = useState<CookieAuthConfig>(DEFAULT_CONFIG);
  const [showPasteBox, setShowPasteBox] = useState(false);
  const [pastedText, setPastedText] = useState('');
  const [syncingFirefox, setSyncingFirefox] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    void window.luminaAPI?.getCookieAuth().then((saved) => {
      if (saved) setConfig(saved);
    });
    const unsub = window.luminaAPI?.onCookieAuthUpdated((updated) => {
      setConfig(updated);
    });
    return () => {
      unsub?.();
    };
  }, []);

  const flashStatus = (msg: string) => {
    setErrorMsg(null);
    setStatusMsg(msg);
    setTimeout(() => setStatusMsg(null), 3500);
  };

  const updateConfig = async (next: CookieAuthConfig) => {
    setErrorMsg(null);
    setConfig(next);
    if (window.luminaAPI) {
      const saved = await window.luminaAPI.setCookieAuth(next);
      setConfig(saved);
    }
  };

  const handleSyncFirefox = async () => {
    if (!window.luminaAPI?.syncFirefoxCookies) return;
    setSyncingFirefox(true);
    setErrorMsg(null);
    try {
      const synced = await window.luminaAPI.syncFirefoxCookies();
      setConfig(synced);
      flashStatus(t('auth.firefoxSyncedOk'));
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : t('auth.firefoxSyncFail')
      );
    } finally {
      setSyncingFirefox(false);
    }
  };

  const handlePickFile = async () => {
    if (!window.luminaAPI) return;
    const saved = await window.luminaAPI.pickCookiesFile();
    if (saved) {
      setConfig(saved);
      flashStatus(t('auth.importedOk'));
    }
  };

  const handleSavePasted = async () => {
    const trimmed = pastedText.trim();
    if (!trimmed || !window.luminaAPI) return;
    const saved = await window.luminaAPI.savePastedCookies(trimmed);
    setConfig(saved);
    setPastedText('');
    setShowPasteBox(false);
    flashStatus(t('auth.importedOk'));
  };

  const handleExport = async () => {
    if (!window.luminaAPI) return;
    const exportedPath = await window.luminaAPI.exportCookiesFile();
    if (exportedPath) {
      flashStatus(t('auth.exportedOk'));
    }
  };

  const handleClear = async () => {
    if (!window.luminaAPI) return;
    const cleared = await window.luminaAPI.clearCookies();
    setConfig(cleared);
    flashStatus(t('auth.clearedOk'));
  };

  const status = config.status ?? DEFAULT_CONFIG.status!;
  const isLoaded = config.mode !== 'none' && status.loaded;

  return (
    <div className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={`flex items-center gap-1 px-1.5 lg:px-2 py-1 rounded text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
          isLoaded
            ? 'bg-neon-emerald/15 border-neon-emerald text-neon-emerald shadow-neon-emerald'
            : open
            ? 'bg-studio-hover border-neon-cyan/50 text-neon-cyan'
            : 'bg-studio-surface border-studio-border text-slate-200 hover:border-neon-cyan/50 hover:text-neon-cyan'
        }`}
        title={t('auth.title')}
      >
        {isLoaded ? (
          <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
        ) : (
          <KeyRound className="w-3.5 h-3.5 shrink-0" />
        )}
        <span className="hidden xl:inline">
          {isLoaded ? t('auth.loadedBadge') : t('auth.button')}
        </span>
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-[340px] max-w-[92vw] max-h-[82vh] overflow-y-auto bg-studio-panel border border-studio-border rounded-lg shadow-2xl p-3 space-y-3 z-50">
          {/* Header */}
          <div className="border-b border-studio-border pb-2 flex items-start justify-between gap-2">
            <div>
              <div className="text-xs font-semibold text-white">
                {t('auth.title')}
              </div>
              <p className="text-[10px] text-slate-400 mt-0.5 leading-relaxed">
                {t('auth.subtitle')}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void handleClear()}
              className="p-1 rounded hover:bg-studio-hover text-slate-400 hover:text-red-400 shrink-0"
              title={t('auth.clearCookies')}
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Live Loaded Status Banner */}
          <div
            className={`px-2.5 py-2 rounded border text-[11px] flex items-center justify-between gap-2 ${
              isLoaded
                ? 'bg-neon-emerald/10 border-neon-emerald/40 text-neon-emerald'
                : 'bg-studio-bg border-studio-border text-slate-400'
            }`}
          >
            <div className="flex items-center gap-1.5">
              <CheckCircle2
                className={`w-3.5 h-3.5 ${
                  isLoaded ? 'text-neon-emerald' : 'text-slate-600'
                }`}
              />
              <span className="font-medium">
                {isLoaded
                  ? status.totalCount > 0
                    ? t('auth.statusLoadedCount', { count: status.totalCount })
                    : t('auth.statusLoaded')
                  : t('auth.statusEmpty')}
              </span>
            </div>
            {isLoaded && (
              <div className="flex items-center gap-1 text-[10px] font-mono">
                {status.hasYouTube && (
                  <span className="px-1.5 py-0.5 rounded bg-red-500/20 text-red-300 border border-red-500/40">
                    YT ✓
                  </span>
                )}
                {status.hasBilibili && (
                  <span className="px-1.5 py-0.5 rounded bg-neon-cyan/20 text-neon-cyan border border-neon-cyan/40">
                    Bilibili ✓
                  </span>
                )}
              </div>
            )}
          </div>

          {statusMsg && (
            <div className="px-2 py-1 rounded bg-neon-emerald/15 border border-neon-emerald/40 text-[11px] text-neon-emerald">
              {statusMsg}
            </div>
          )}

          {errorMsg && (
            <div className="px-2 py-1.5 rounded bg-red-950/80 border border-red-500/50 text-[10px] text-red-200 flex items-start gap-1.5">
              <AlertCircle className="w-3.5 h-3.5 text-red-400 shrink-0 mt-0.5" />
              <span className="break-all">{errorMsg}</span>
            </div>
          )}

          {/* One-Click Firefox Auto Sync */}
          <div className="space-y-1.5 pb-2 border-b border-studio-border/80">
            <button
              type="button"
              disabled={syncingFirefox}
              onClick={() => void handleSyncFirefox()}
              className="w-full py-1.5 px-2.5 rounded bg-orange-500/20 hover:bg-orange-500/30 border border-orange-400/60 text-xs font-semibold text-orange-300 flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${syncingFirefox ? 'animate-spin' : ''}`}
              />
              <span>
                {syncingFirefox
                  ? t('auth.syncingFirefox')
                  : t('auth.syncFirefoxBtn')}
              </span>
            </button>
            <p className="text-[10px] text-slate-400 leading-relaxed">
              {t('auth.firefoxHint')}
            </p>
          </div>

          {/* Built-in Import / Paste / Export Quick Actions */}
          <div className="space-y-1.5 pb-2 border-b border-studio-border/80">
            <div className="flex items-center justify-between text-[10px] text-slate-400">
              <span>{t('auth.chromeGuideTitle')}</span>
              <button
                type="button"
                onClick={() =>
                  void window.luminaAPI?.openExternalUrl(
                    'https://chromewebstore.google.com/detail/get-cookiestxt-locally/cclelndahbckbenkjhflpdbgdldlbecc'
                  )
                }
                className="text-neon-cyan hover:underline flex items-center gap-0.5"
              >
                <span>{t('auth.getExtension')}</span>
                <ExternalLink className="w-2.5 h-2.5" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                onClick={() => void handlePickFile()}
                className="py-1.5 px-2 rounded bg-neon-cyan/15 hover:bg-neon-cyan/25 border border-neon-cyan/50 text-[11px] font-medium text-neon-cyan flex items-center justify-center gap-1"
              >
                <FolderOpen className="w-3 h-3" />
                <span>{t('auth.importBtn')}</span>
              </button>
              <button
                type="button"
                onClick={() => setShowPasteBox((v) => !v)}
                className="py-1.5 px-2 rounded bg-studio-surface hover:bg-studio-hover border border-studio-border text-[11px] font-medium text-slate-200 flex items-center justify-center gap-1"
              >
                <ClipboardPaste className="w-3 h-3 text-neon-violet" />
                <span>{t('auth.pasteBtn')}</span>
              </button>
              <button
                type="button"
                onClick={() => void handleExport()}
                className="py-1.5 px-2 rounded bg-studio-surface hover:bg-studio-hover border border-studio-border text-[11px] font-medium text-slate-200 flex items-center justify-center gap-1"
              >
                <Download className="w-3 h-3 text-neon-emerald" />
                <span>{t('auth.exportBtn')}</span>
              </button>
            </div>
          </div>

          {/* Inline Paste Netscape Cookies Box */}
          {showPasteBox && (
            <div className="space-y-1.5 pb-2 border-b border-studio-border/80">
              <textarea
                rows={4}
                value={pastedText}
                onChange={(e) => setPastedText(e.target.value)}
                placeholder="# Netscape HTTP Cookie File..."
                className="w-full p-2 rounded bg-studio-bg border border-studio-border text-[10px] font-mono text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-neon-cyan resize-none"
              />
              <button
                type="button"
                onClick={() => void handleSavePasted()}
                disabled={!pastedText.trim()}
                className="w-full py-1 rounded bg-neon-emerald/20 hover:bg-neon-emerald/30 border border-neon-emerald/60 text-[11px] font-medium text-neon-emerald disabled:opacity-40"
              >
                {t('auth.savePasted')}
              </button>
            </div>
          )}

          {/* Built-in Bilibili Login Window */}
          <div className="space-y-1.5 pb-2 border-b border-studio-border/80">
            <div className="text-[11px] font-medium text-neon-emerald flex items-center gap-1">
              <LogIn className="w-3.5 h-3.5" />
              <span>{t('auth.builtInTitle')}</span>
            </div>
            <button
              type="button"
              onClick={() => void window.luminaAPI?.openLoginWindow('bilibili')}
              className="w-full py-1.5 px-2 rounded bg-neon-cyan/15 hover:bg-neon-cyan/25 border border-neon-cyan/50 text-xs font-medium text-neon-cyan transition-colors"
            >
              {t('auth.loginBilibili')}
            </button>
          </div>

          {/* Advanced Mode Selector */}
          <div className="grid grid-cols-3 gap-1 bg-studio-bg p-1 rounded border border-studio-border">
            {(
              [
                ['none', 'auth.modeNone'],
                ['file', 'auth.modeFile'],
                ['browser', 'auth.modeBrowser'],
              ] as const
            ).map(([mode, labelKey]) => (
              <button
                key={mode}
                type="button"
                onClick={() => void updateConfig({ ...config, mode })}
                className={`py-1 px-1.5 rounded text-[11px] font-medium transition-colors ${
                  config.mode === mode
                    ? 'bg-neon-cyan/20 text-neon-cyan border border-neon-cyan/50'
                    : 'text-slate-400 hover:text-slate-200 border border-transparent'
                }`}
              >
                {t(labelKey)}
              </button>
            ))}
          </div>

          {config.mode === 'browser' && (
            <div className="space-y-1.5">
              <label className="flex items-center gap-1.5 text-[11px] text-slate-300">
                <Globe2 className="w-3.5 h-3.5 text-neon-cyan" />
                <span>{t('auth.selectBrowser')}</span>
              </label>
              <select
                value={config.browser}
                onChange={(e) =>
                  void updateConfig({
                    ...config,
                    browser: e.target.value as CookieAuthConfig['browser'],
                  })
                }
                className="w-full h-7 px-2 rounded bg-studio-bg border border-studio-border text-[11px] text-slate-200 focus:outline-none focus:border-neon-cyan"
              >
                {BROWSERS.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.label}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
