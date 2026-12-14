/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        studio: {
          bg: 'rgb(var(--studio-bg) / <alpha-value>)',
          panel: 'rgb(var(--studio-panel) / <alpha-value>)',
          surface: 'rgb(var(--studio-surface) / <alpha-value>)',
          border: 'rgb(var(--studio-border) / <alpha-value>)',
          hover: 'rgb(var(--studio-hover) / <alpha-value>)',
        },
        neon: {
          cyan: 'rgb(var(--neon-cyan) / <alpha-value>)',
          magenta: 'rgb(var(--neon-magenta) / <alpha-value>)',
          amber: 'rgb(var(--neon-amber) / <alpha-value>)',
          emerald: 'rgb(var(--neon-emerald) / <alpha-value>)',
          violet: 'rgb(var(--neon-violet) / <alpha-value>)',
        },
      },
      fontFamily: {
        mono: ['"JetBrains Mono"', '"Cascadia Code"', 'Consolas', 'monospace'],
      },
      boxShadow: {
        'neu-panel': 'var(--neu-panel)',
        'neu-btn': 'var(--neu-btn)',
        'neu-inset': 'var(--neu-inset)',
        'neon-cyan': '0 0 12px rgb(var(--neon-cyan) / 0.35)',
        'neon-magenta': '0 0 12px rgb(var(--neon-magenta) / 0.35)',
        'neon-amber': '0 0 12px rgb(var(--neon-amber) / 0.35)',
        'neon-emerald': '0 0 12px rgb(var(--neon-emerald) / 0.35)',
      },
    },
  },
  plugins: [],
};
