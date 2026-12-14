import { useSyncExternalStore } from 'react';

export type LayerBlendMode =
  | 'normal'
  | 'screen'
  | 'lighten'
  | 'multiply'
  | 'difference';

export interface ImageOverlayLayer {
  id: string;
  name: string;
  url: string;
  visible: boolean;
  /** Center X in 1920x1080 virtual stage coordinates */
  x: number;
  /** Center Y in 1920x1080 virtual stage coordinates */
  y: number;
  /** Base width on 1920x1080 stage at scale = 1 (preserves native aspect ratio) */
  width: number;
  /** Base height on 1920x1080 stage at scale = 1 (preserves native aspect ratio) */
  height: number;
  scale: number; // 0.1 .. 3.5
  rotation: number; // -180 .. 180 deg
  opacity: number; // 0 .. 1
  blendMode: LayerBlendMode;
}

export interface ImageLayersSnapshot {
  layers: ImageOverlayLayer[];
  selectedId: string | null;
}

export const IMAGE_LAYERS_CHANNEL = 'gugugaga-image-layers-v1';
const STORAGE_KEY = 'gugugaga-image-layers-state-v1';

type LayerSyncMsg =
  | { type: 'request-layers' }
  | {
      type: 'layers-sync';
      layers: ImageOverlayLayer[];
      selectedId: string | null;
      senderId: string;
    };

function measureImageNaturalSize(url: string): Promise<{ w: number; h: number }> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      resolve({
        w: img.naturalWidth || 540,
        h: img.naturalHeight || 540,
      });
    };
    img.onerror = () => resolve({ w: 540, h: 540 });
    img.src = url;
  });
}

function fitToStageBaseSize(natW: number, natH: number): { width: number; height: number } {
  const maxW = 680;
  const maxH = 520;
  const ratio = Math.min(maxW / Math.max(1, natW), maxH / Math.max(1, natH), 1);
  // If image is tiny (e.g. 128x128 icon), keep native size up to reasonable minimum
  const boost = natW < 240 && natH < 240 ? Math.min(2.2, 260 / Math.max(natW, natH)) : 1;
  const factor = ratio < 1 ? ratio : boost;
  return {
    width: Math.max(48, Math.round(natW * factor)),
    height: Math.max(48, Math.round(natH * factor)),
  };
}

function makeLayerId(): string {
  return `img-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

/**
 * Cross-Window Multi-Image / Transparent PNG Overlay Layer Manager.
 * Synchronizes an ordered stack of transparent PNG/GIF/WebP/JPG layers in exact
 * 1920x1080 virtual stage coordinates across:
 *   - Floating Image Layers window (#layers)
 *   - Main Program Output Preview (MasterMonitor)
 *   - External Fullscreen Projector Output (#output)
 */
class ImageLayersManager {
  private state: ImageLayersSnapshot = {
    layers: [],
    selectedId: null,
  };
  private listeners = new Set<() => void>();
  private channel: BroadcastChannel | null = null;
  private senderId = `win-${Math.random().toString(36).slice(2, 9)}`;
  private initialized = false;

  constructor() {
    this.ensureChannel();
  }

  private ensureChannel(): void {
    if (this.initialized || typeof window === 'undefined') return;
    this.initialized = true;

    try {
      const ch = new BroadcastChannel(IMAGE_LAYERS_CHANNEL);
      this.channel = ch;
      ch.onmessage = (ev: MessageEvent<LayerSyncMsg>) => {
        const msg = ev.data;
        if (!msg) return;
        if (msg.type === 'request-layers') {
          if (this.state.layers.length > 0) {
            this.broadcast();
          }
        } else if (msg.type === 'layers-sync' && msg.senderId !== this.senderId) {
          this.state = {
            layers: msg.layers,
            selectedId: msg.selectedId,
          };
          this.notifyLocal();
        }
      };
      // Request existing layers from already-open windows (e.g., when #output or #layers opens)
      ch.postMessage({ type: 'request-layers' } satisfies LayerSyncMsg);
    } catch {
      this.channel = null;
    }

    // Restore persisted data-URL layers if available (session-local HTTP URLs expire on app restart)
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw && this.state.layers.length === 0) {
        const parsed = JSON.parse(raw) as ImageOverlayLayer[];
        if (Array.isArray(parsed)) {
          const valid = parsed.filter(
            (l) => l && typeof l.url === 'string' && l.url.startsWith('data:image/')
          );
          if (valid.length > 0) {
            this.state = { layers: valid, selectedId: valid[valid.length - 1].id };
          }
        }
      }
    } catch {
      // Ignore storage error
    }
  }

  subscribe = (listener: () => void): (() => void) => {
    this.ensureChannel();
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  getSnapshot = (): ImageLayersSnapshot => {
    this.ensureChannel();
    return this.state;
  };

  private notifyLocal(): void {
    this.state = { ...this.state };
    for (const fn of this.listeners) fn();
  }

  private persistAndBroadcast(): void {
    this.notifyLocal();
    this.broadcast();
    try {
      // Only persist data-URL layers across cold restarts (localhost ephemeral port changes each launch)
      const persistable = this.state.layers.filter((l) => l.url.startsWith('data:image/'));
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(persistable));
    } catch {
      // Ignore quota errors
    }
  }

  private broadcast(): void {
    if (!this.channel) return;
    try {
      this.channel.postMessage({
        type: 'layers-sync',
        layers: this.state.layers,
        selectedId: this.state.selectedId,
        senderId: this.senderId,
      } satisfies LayerSyncMsg);
    } catch {
      // Ignore closed channel
    }
  }

  async addImageLayer(name: string, url: string): Promise<ImageOverlayLayer> {
    this.ensureChannel();
    const { w, h } = await measureImageNaturalSize(url);
    const { width, height } = fitToStageBaseSize(w, h);
    const offsetStep = (this.state.layers.length % 5) * 36;
    const layer: ImageOverlayLayer = {
      id: makeLayerId(),
      name,
      url,
      visible: true,
      x: 960 + offsetStep - 36,
      y: 540 + offsetStep - 36,
      width,
      height,
      scale: 1,
      rotation: 0,
      opacity: 1,
      blendMode: 'normal',
    };
    this.state = {
      layers: [...this.state.layers, layer],
      selectedId: layer.id,
    };
    this.persistAndBroadcast();
    return layer;
  }

  selectLayer(id: string | null): void {
    if (this.state.selectedId === id) return;
    this.state = { ...this.state, selectedId: id };
    this.persistAndBroadcast();
  }

  updateLayer(id: string, partial: Partial<ImageOverlayLayer>): void {
    const idx = this.state.layers.findIndex((l) => l.id === id);
    if (idx < 0) return;
    const next = [...this.state.layers];
    const merged: ImageOverlayLayer = { ...next[idx], ...partial };
    merged.x = Math.max(-400, Math.min(2320, Math.round(merged.x)));
    merged.y = Math.max(-300, Math.min(1380, Math.round(merged.y)));
    merged.scale = Math.max(0.08, Math.min(4.0, Math.round(merged.scale * 100) / 100));
    merged.opacity = Math.max(0, Math.min(1, Math.round(merged.opacity * 100) / 100));
    merged.rotation = Math.max(-180, Math.min(180, Math.round(merged.rotation)));
    next[idx] = merged;
    this.state = { ...this.state, layers: next };
    this.persistAndBroadcast();
  }

  toggleLayerVisible(id: string): void {
    const layer = this.state.layers.find((l) => l.id === id);
    if (!layer) return;
    this.updateLayer(id, { visible: !layer.visible });
  }

  resetLayerTransform(id: string): void {
    this.updateLayer(id, {
      x: 960,
      y: 540,
      scale: 1,
      rotation: 0,
    });
  }

  moveLayerOrder(id: string, direction: 'up' | 'down'): void {
    const idx = this.state.layers.findIndex((l) => l.id === id);
    if (idx < 0) return;
    // Higher array index = drawn on top (higher z-index)
    const targetIdx = direction === 'up' ? idx + 1 : idx - 1;
    if (targetIdx < 0 || targetIdx >= this.state.layers.length) return;
    const next = [...this.state.layers];
    const [item] = next.splice(idx, 1);
    next.splice(targetIdx, 0, item);
    this.state = { ...this.state, layers: next };
    this.persistAndBroadcast();
  }

  removeLayer(id: string): void {
    const next = this.state.layers.filter((l) => l.id !== id);
    const nextSelected =
      this.state.selectedId === id
        ? next[next.length - 1]?.id ?? null
        : this.state.selectedId;
    this.state = { layers: next, selectedId: nextSelected };
    this.persistAndBroadcast();
  }

  clearAll(): void {
    this.state = { layers: [], selectedId: null };
    this.persistAndBroadcast();
  }
}

export const imageLayersManager = new ImageLayersManager();

export function useImageLayers(): ImageLayersSnapshot {
  return useSyncExternalStore(
    imageLayersManager.subscribe,
    imageLayersManager.getSnapshot
  );
}
