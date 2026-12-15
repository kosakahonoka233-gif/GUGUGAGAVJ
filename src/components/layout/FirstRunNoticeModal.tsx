import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ShieldCheck, AlertTriangle, HeartHandshake, Check, X } from 'lucide-react';
import { setAppLocale } from '../../i18n';
import type { SupportedLocale } from '../../types/vj';

const NOTICE_STORAGE_KEY = 'gugugaga-vj-notice-accepted-v1';

const LOCALES: { code: SupportedLocale; label: string }[] = [
  { code: 'zh-CN', label: '中文' },
  { code: 'ja-JP', label: '日本語' },
  { code: 'en-US', label: 'EN' },
];

export function hasAcceptedFirstRunNotice(): boolean {
  try {
    return localStorage.getItem(NOTICE_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function markFirstRunNoticeAccepted(): void {
  try {
    localStorage.setItem(NOTICE_STORAGE_KEY, '1');
  } catch {
    // Ignore storage access errors
  }
}

interface FirstRunNoticeModalProps {
  open: boolean;
  mode: 'first-run' | 'info';
  onAccept: () => void;
  onClose?: () => void;
}

export const FirstRunNoticeModal: React.FC<FirstRunNoticeModalProps> = ({
  open,
  mode,
  onAccept,
  onClose,
}) => {
  const { t, i18n } = useTranslation();
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    if (open && mode === 'first-run') {
      setChecked(false);
    }
  }, [open, mode]);

  useEffect(() => {
    if (!open || mode !== 'info' || !onClose) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, mode, onClose]);

  if (!open) return null;

  const isFirstRun = mode === 'first-run';

  const handleConfirm = () => {
    if (isFirstRun && !checked) return;
    markFirstRunNoticeAccepted();
    onAccept();
  };

  const handleQuit = () => {
    window.close();
  };

  return (
    <div
      className="fixed inset-0 z-[200] flex items-center justify-center p-3 sm:p-5 bg-black/55 backdrop-blur-sm select-none"
      onClick={() => {
        if (!isFirstRun && onClose) onClose();
      }}
    >
      <div
        className="w-full max-w-2xl max-h-[92vh] flex flex-col rounded-2xl bg-studio-panel border border-studio-border overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="shrink-0 px-4 sm:px-5 py-3.5 border-b border-studio-border flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src="./app-icon.png"
              alt="GUGUGAGAVJ"
              className="w-9 h-9 rounded-xl object-cover shadow-neon-cyan border border-studio-border shrink-0"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-sm sm:text-base font-bold text-white truncate">
                  {t('notice.title')}
                </h2>
                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-neon-violet/15 text-neon-violet border border-neon-violet/40 whitespace-nowrap">
                  {t('notice.licenseBadge')}
                </span>
              </div>
              <p className="text-[11px] text-slate-400 mt-0.5 truncate">
                {isFirstRun ? t('notice.subtitle') : t('notice.infoSubtitle')}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {/* Inline Trilingual Switcher so first-time users can immediately read in their language */}
            <div className="flex items-center bg-studio-bg p-0.5 rounded border border-studio-border">
              {LOCALES.map((loc) => {
                const active = i18n.language === loc.code;
                return (
                  <button
                    key={loc.code}
                    type="button"
                    onClick={() => setAppLocale(loc.code)}
                    className={`px-1.5 py-0.5 rounded text-[10px] font-medium transition-colors ${
                      active
                        ? 'bg-studio-surface text-white border border-studio-border'
                        : 'text-slate-400 hover:text-slate-200 border border-transparent'
                    }`}
                  >
                    {loc.label}
                  </button>
                );
              })}
            </div>

            {!isFirstRun && onClose && (
              <button
                type="button"
                onClick={onClose}
                className="p-1.5 rounded-lg bg-studio-surface text-slate-300 hover:text-white transition-colors"
                title={t('notice.closeBtn')}
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Scrollable Legal / Pledge / Credits Cards */}
        <div className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-5 py-3.5 space-y-3 select-text">
          {/* 1. Free Forever & Non-Commercial Pledge */}
          <div className="rounded-xl bg-studio-bg p-3.5 border border-neon-emerald/35">
            <div className="flex items-center gap-2 text-xs sm:text-[13px] font-bold text-neon-emerald mb-1.5">
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>{t('notice.pledgeTitle')}</span>
            </div>
            <p className="text-xs leading-relaxed text-slate-200">
              {t('notice.pledgeBody')}
            </p>
          </div>

          {/* 2. Copyright & Third-Party Platform Disclaimer */}
          <div className="rounded-xl bg-studio-bg p-3.5 border border-neon-amber/40">
            <div className="flex items-center gap-2 text-xs sm:text-[13px] font-bold text-neon-amber mb-1.5">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{t('notice.disclaimerTitle')}</span>
            </div>
            <p className="text-xs leading-relaxed text-slate-200">
              {t('notice.disclaimerBody')}
            </p>
          </div>

          {/* 3. Open-Source Acknowledgements */}
          <div className="rounded-xl bg-studio-bg p-3.5 border border-neon-cyan/30">
            <div className="flex items-center gap-2 text-xs sm:text-[13px] font-bold text-neon-cyan mb-1.5">
              <HeartHandshake className="w-4 h-4 shrink-0" />
              <span>{t('notice.creditsTitle')}</span>
            </div>
            <p className="text-[11px] leading-relaxed text-slate-300">
              {t('notice.creditsBody')}
            </p>
          </div>
        </div>

        {/* Footer */}
        <div className="shrink-0 px-4 sm:px-5 py-3 border-t border-studio-border flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          {isFirstRun ? (
            <>
              <label className="flex items-center gap-2.5 cursor-pointer group">
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={checked}
                  onClick={() => setChecked((v) => !v)}
                  className={`w-[18px] h-[18px] rounded flex items-center justify-center border transition-all shrink-0 ${
                    checked
                      ? 'bg-neon-emerald border-neon-emerald text-white shadow-neon-emerald'
                      : 'bg-studio-bg border-studio-border text-transparent group-hover:border-neon-cyan'
                  }`}
                >
                  <Check className="w-3.5 h-3.5 stroke-[3]" />
                </button>
                <span className="text-xs font-medium text-slate-200 leading-snug">
                  {t('notice.agreeCheckbox')}
                </span>
              </label>

              <div className="flex items-center justify-end gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleQuit}
                  className="px-3 py-1.5 rounded-lg bg-studio-surface text-xs font-medium text-slate-300 hover:text-red-400 transition-colors"
                >
                  {t('notice.quitBtn')}
                </button>
                <button
                  type="button"
                  disabled={!checked}
                  onClick={handleConfirm}
                  className={`px-4 py-1.5 rounded-lg text-xs font-bold border transition-all ${
                    checked
                      ? 'bg-neon-emerald/20 border-neon-emerald text-neon-emerald shadow-neon-emerald hover:bg-neon-emerald/30 cursor-pointer'
                      : 'bg-studio-surface/60 border-studio-border text-slate-400 opacity-55 cursor-not-allowed'
                  }`}
                >
                  {t('notice.agreeBtn')}
                </button>
              </div>
            </>
          ) : (
            <div className="w-full flex items-center justify-between gap-2">
              <span className="text-[11px] font-mono text-slate-400">
                Copyright (c) 2026 GUGUGAGAVJ (kosakahonoka233-gif)
              </span>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-1.5 rounded-lg bg-neon-cyan/20 border border-neon-cyan/50 text-neon-cyan text-xs font-bold hover:bg-neon-cyan/30 transition-colors"
              >
                {t('notice.closeBtn')}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
