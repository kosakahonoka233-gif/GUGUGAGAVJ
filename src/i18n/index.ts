import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import zhCN from './locales/zh-CN.json';
import jaJP from './locales/ja-JP.json';
import enUS from './locales/en-US.json';
import type { SupportedLocale } from '../types/vj';

const STORAGE_KEY = 'lumina-vj-locale';
const prefsChannel =
  typeof BroadcastChannel !== 'undefined'
    ? new BroadcastChannel('lumina-vj-prefs')
    : null;

function getInitialLocale(): SupportedLocale {
  try {
    const saved = localStorage.getItem(STORAGE_KEY) as SupportedLocale | null;
    if (saved === 'zh-CN' || saved === 'ja-JP' || saved === 'en-US') {
      return saved;
    }
  } catch {
    // Ignore storage access errors
  }
  const nav = navigator.language.toLowerCase();
  if (nav.startsWith('ja')) return 'ja-JP';
  if (nav.startsWith('en')) return 'en-US';
  return 'zh-CN';
}

i18n.use(initReactI18next).init({
  resources: {
    'zh-CN': { translation: zhCN },
    'ja-JP': { translation: jaJP },
    'en-US': { translation: enUS },
  },
  lng: getInitialLocale(),
  fallbackLng: 'en-US',
  interpolation: {
    escapeValue: false,
  },
});

export function setAppLocale(locale: SupportedLocale): void {
  void i18n.changeLanguage(locale);
  try {
    localStorage.setItem(STORAGE_KEY, locale);
  } catch {
    // Ignore storage errors
  }
  prefsChannel?.postMessage({ type: 'locale', value: locale });
}

// Live-sync language changes across Main Window & Floating Shazam Window
prefsChannel?.addEventListener('message', (e: MessageEvent) => {
  if (e.data?.type === 'locale' && e.data.value && i18n.language !== e.data.value) {
    void i18n.changeLanguage(e.data.value as SupportedLocale);
  }
});

window.addEventListener('storage', (e) => {
  if (e.key === STORAGE_KEY && e.newValue && i18n.language !== e.newValue) {
    void i18n.changeLanguage(e.newValue as SupportedLocale);
  }
});

export default i18n;
