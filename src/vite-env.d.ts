/// <reference types="vite/client" />

import type { LuminaElectronAPI } from '../electron/preload';

declare global {
  interface Window {
    luminaAPI?: LuminaElectronAPI;
  }
}
