import { useEffect, useState } from 'react';

export type ThemeMode = 'dark' | 'light';

const STORAGE_KEY = 'lumina-vj-theme';
const themeChannel =
  typeof BroadcastChannel !== 'undefined'
    ? new BroadcastChannel('lumina-vj-theme-sync')
    : null;

function getSystemTheme(): ThemeMode {
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches
    ? 'dark'
    : 'light';
}

function getInitialTheme(): ThemeMode {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === 'dark' || saved === 'light') {
      return saved;
    }
  } catch {
    // Ignore storage errors
  }
  return getSystemTheme();
}

export function applyThemeToDom(theme: ThemeMode): void {
  const root = document.documentElement;
  if (theme === 'dark') {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }
}

// Apply immediately on module load before React paints to avoid flash
applyThemeToDom(getInitialTheme());

// Keep Floating Shazam Window synchronized when theme toggles in Main Window
themeChannel?.addEventListener('message', (e: MessageEvent) => {
  if (e.data?.type === 'theme' && (e.data.value === 'dark' || e.data.value === 'light')) {
    applyThemeToDom(e.data.value);
  }
});
window.addEventListener('storage', (e) => {
  if (e.key === STORAGE_KEY && (e.newValue === 'dark' || e.newValue === 'light')) {
    applyThemeToDom(e.newValue);
  }
});

export function useTheme(): {
  theme: ThemeMode;
  toggleTheme: () => void;
} {
  const [theme, setTheme] = useState<ThemeMode>(getInitialTheme);

  useEffect(() => {
    applyThemeToDom(theme);
  }, [theme]);

  // Follow OS system theme changes automatically if user has not manually overridden
  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-color-scheme: dark)');
    if (!mq) return;
    const handleChange = (e: MediaQueryListEvent) => {
      try {
        if (!localStorage.getItem(STORAGE_KEY)) {
          setTheme(e.matches ? 'dark' : 'light');
        }
      } catch {
        setTheme(e.matches ? 'dark' : 'light');
      }
    };
    mq.addEventListener('change', handleChange);
    return () => mq.removeEventListener('change', handleChange);
  }, []);

  const toggleTheme = () => {
    setTheme((prev) => {
      const next: ThemeMode = prev === 'dark' ? 'light' : 'dark';
      try {
        localStorage.setItem(STORAGE_KEY, next);
      } catch {
        // Ignore storage errors
      }
      themeChannel?.postMessage({ type: 'theme', value: next });
      return next;
    });
  };

  return { theme, toggleTheme };
}
