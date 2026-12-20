import type {
  CustomFxItem,
  CustomFxParamDef,
  CustomFxParamValue,
  CustomFxSaveShaderInput,
  CustomFxSaveVideoInput,
} from '../types/customFx';
import {
  STARTER_CUSTOM_FX_PRESETS,
  transpileCustomShader,
  type TranspiledCustomShader,
} from './customShaderCompiler';
import { useVJStore } from '../store/useVJStore';

export const MAX_ACTIVE_CUSTOM_FILTERS = 3;

export type CustomFxCompileState = 'idle' | 'compiling' | 'ready' | 'error';

export interface CustomFxSnapshot {
  loaded: boolean;
  items: CustomFxItem[];
  enabledFilterIds: string[];
  paramValues: Record<string, Record<string, CustomFxParamValue>>;
  paramDefs: Record<string, CustomFxParamDef[]>;
  runtimeErrors: Record<string, string>;
  compileStates: Record<string, CustomFxCompileState>;
  shaderVersions: Record<string, number>;
}

type SnapshotListener = (snap: CustomFxSnapshot) => void;

class CustomFxManagerService {
  private loaded = false;
  private loadingPromise: Promise<void> | null = null;
  private items: CustomFxItem[] = [];
  private enabledFilterIds: string[] = [];
  private paramValues: Record<string, Record<string, CustomFxParamValue>> = {};
  private transpiledCache = new Map<string, TranspiledCustomShader>();
  private runtimeErrors: Record<string, string> = {};
  private compileStates: Record<string, CustomFxCompileState> = {};
  private shaderVersions: Record<string, number> = {};
  private listeners = new Set<SnapshotListener>();
  private persistTimers = new Map<string, number>();

  // Lazy single hidden <video> element for Luma Matte / Stinger video transitions
  private transitionVideoEl: HTMLVideoElement | null = null;
  private transitionVideoItemId: string | null = null;
  private transitionVideoUrl = '';
  private lastSyncedProgress = -1;
  private lastSeekTs = 0;

  // Optional live compile tester hooked up by WebGLCompositor
  private liveTestCompiler:
    | ((kind: 'filter-shader' | 'transition-shader', code: string) => {
        ok: boolean;
        error: string | null;
        params: CustomFxParamDef[];
      })
    | null = null;

  /**
   * Loads saved custom FX manifest asynchronously (never blocks boot, never compiles shaders!).
   * Seeds the 4 starter presets on first run.
   */
  async init(): Promise<void> {
    if (this.loaded) return;
    if (this.loadingPromise) return this.loadingPromise;

    this.loadingPromise = (async () => {
      try {
        if (window.luminaAPI?.listCustomFx) {
          const res = await window.luminaAPI.listCustomFx();
          let list = res.items;
          if (!res.seededStarters && window.luminaAPI.seedCustomFxStarters) {
            list = await window.luminaAPI.seedCustomFxStarters(STARTER_CUSTOM_FX_PRESETS, false);
          }
          this.hydrateItems(list);
        } else {
          // Pure browser dev fallback without Electron preload
          const now = Date.now();
          this.hydrateItems(
            STARTER_CUSTOM_FX_PRESETS.map((s) => ({
              id: s.id || `cfx_${Math.random().toString(36).slice(2, 8)}`,
              name: s.name,
              kind: s.kind,
              format: s.format,
              code: s.code,
              builtinStarter: true,
              createdAt: now,
              updatedAt: now,
            }))
          );
        }
      } catch (err) {
        console.warn('[CustomFxManager] Failed to load custom FX list:', err);
      } finally {
        this.loaded = true;
        this.emit();
      }
    })();

    return this.loadingPromise;
  }

  private hydrateItems(list: CustomFxItem[]): void {
    this.items = list;
    for (const item of list) {
      this.prepareItemMetadata(item, false);
    }
  }

  private prepareItemMetadata(item: CustomFxItem, bumpVersion: boolean): void {
    if (bumpVersion) {
      this.shaderVersions[item.id] = (this.shaderVersions[item.id] ?? 0) + 1;
      delete this.runtimeErrors[item.id];
      this.compileStates[item.id] = 'idle';
    } else if (!this.shaderVersions[item.id]) {
      this.shaderVersions[item.id] = 1;
    }

    if (item.kind === 'transition-video') {
      this.transpiledCache.delete(item.id);
      return;
    }

    const transpiled = transpileCustomShader(item.code ?? '', item.kind);
    this.transpiledCache.set(item.id, transpiled);

    if (transpiled.safetyError) {
      this.runtimeErrors[item.id] = transpiled.safetyError;
      this.compileStates[item.id] = 'error';
    }

    // Merge defaults -> savedParams -> existing live values
    const prevVals = this.paramValues[item.id] ?? {};
    const nextVals: Record<string, CustomFxParamValue> = {};
    for (const p of transpiled.params) {
      if (prevVals[p.name] !== undefined) {
        nextVals[p.name] = prevVals[p.name];
      } else if (item.savedParams?.[p.name] !== undefined) {
        nextVals[p.name] = item.savedParams[p.name];
      } else {
        nextVals[p.name] = p.defaultValue;
      }
    }
    this.paramValues[item.id] = nextVals;
  }

  getItemById(id: string | null | undefined): CustomFxItem | undefined {
    if (!id) return undefined;
    return this.items.find((i) => i.id === id);
  }

  getTranspiled(id: string): TranspiledCustomShader | undefined {
    const existing = this.transpiledCache.get(id);
    if (existing) return existing;
    const item = this.getItemById(id);
    if (!item || item.kind === 'transition-video') return undefined;
    const transpiled = transpileCustomShader(item.code ?? '', item.kind);
    this.transpiledCache.set(id, transpiled);
    return transpiled;
  }

  getShaderVersion(id: string): number {
    return this.shaderVersions[id] ?? 1;
  }

  getEnabledFilterIds(): string[] {
    return this.enabledFilterIds;
  }

  getParamDefs(id: string): CustomFxParamDef[] {
    return this.getTranspiled(id)?.params ?? [];
  }

  getParamValues(id: string): Record<string, CustomFxParamValue> {
    return this.paramValues[id] ?? {};
  }

  getParamValue(id: string, paramName: string): CustomFxParamValue | undefined {
    return this.paramValues[id]?.[paramName];
  }

  isFilterEnabled(id: string): boolean {
    return this.enabledFilterIds.includes(id);
  }

  toggleFilterEnabled(id: string, forceState?: boolean): boolean {
    const item = this.getItemById(id);
    if (!item || item.kind !== 'filter-shader') return false;

    const currentlyOn = this.enabledFilterIds.includes(id);
    const nextOn = forceState !== undefined ? forceState : !currentlyOn;
    if (nextOn === currentlyOn) return nextOn;

    if (nextOn) {
      if (this.enabledFilterIds.length >= MAX_ACTIVE_CUSTOM_FILTERS) {
        // Drop the oldest active custom filter so clicking a new one always responds cleanly while capping at 3
        this.enabledFilterIds = [...this.enabledFilterIds.slice(1), id];
      } else {
        this.enabledFilterIds = [...this.enabledFilterIds, id];
      }
    } else {
      this.enabledFilterIds = this.enabledFilterIds.filter((x) => x !== id);
    }

    this.emit();
    return nextOn;
  }

  setParamValue(id: string, paramName: string, value: CustomFxParamValue): void {
    const defs = this.getParamDefs(id);
    const def = defs.find((d) => d.name === paramName);
    let sanitized: CustomFxParamValue = value;
    if (def?.type === 'float' && typeof value === 'number') {
      const min = def.min ?? 0;
      const max = def.max ?? 1;
      sanitized = Math.max(min, Math.min(max, value));
    } else if (def?.type === 'bool') {
      sanitized = Boolean(value);
    }

    const current = this.paramValues[id] ?? {};
    this.paramValues = {
      ...this.paramValues,
      [id]: {
        ...current,
        [paramName]: sanitized,
      },
    };
    this.emit();
    this.schedulePersistParams(id);
  }

  /**
   * Normalized 0..1 setter used by MIDI Learn controllers.
   */
  setNormalizedParam(id: string, paramName: string, norm01: number): void {
    const clamped = Math.max(0, Math.min(1, norm01));
    if (paramName === 'enabled') {
      this.toggleFilterEnabled(id, clamped >= 0.5);
      return;
    }
    const def = this.getParamDefs(id).find((d) => d.name === paramName);
    if (!def) return;
    if (def.type === 'bool') {
      this.setParamValue(id, paramName, clamped >= 0.5);
    } else if (def.type === 'float') {
      const min = def.min ?? 0;
      const max = def.max ?? 1;
      this.setParamValue(id, paramName, min + clamped * (max - min));
    }
  }

  resetItemParams(id: string): void {
    const defs = this.getParamDefs(id);
    const defaults: Record<string, CustomFxParamValue> = {};
    for (const d of defs) {
      defaults[d.name] = d.defaultValue;
    }
    this.paramValues = {
      ...this.paramValues,
      [id]: defaults,
    };
    this.emit();
    this.schedulePersistParams(id);
  }

  private schedulePersistParams(id: string): void {
    const existing = this.persistTimers.get(id);
    if (existing !== undefined) {
      window.clearTimeout(existing);
    }
    const timer = window.setTimeout(() => {
      this.persistTimers.delete(id);
      const vals = this.paramValues[id];
      if (vals && window.luminaAPI?.updateCustomFxParams) {
        void window.luminaAPI.updateCustomFxParams(id, vals).catch(() => {});
      }
    }, 800);
    this.persistTimers.set(id, timer);
  }

  /**
   * Emergency Club Safety: instantly turns off all active custom filters & reverts custom transition to built-in.
   */
  disableAllCustomFx(): void {
    this.enabledFilterIds = [];
    const store = useVJStore.getState();
    if (store.master.customTransitionId) {
      store.setCustomTransitionId(null);
    }
    this.emit();
  }

  async saveShaderFx(input: CustomFxSaveShaderInput): Promise<CustomFxItem> {
    const transpiled = transpileCustomShader(input.code, input.kind);
    const payload: CustomFxSaveShaderInput = {
      ...input,
      format: transpiled.format,
    };

    let saved: CustomFxItem;
    if (window.luminaAPI?.saveCustomShaderFx) {
      saved = await window.luminaAPI.saveCustomShaderFx(payload);
    } else {
      const now = Date.now();
      saved = {
        id: payload.id || `cfx_${Math.random().toString(36).slice(2, 10)}`,
        name: payload.name,
        kind: payload.kind,
        format: payload.format,
        code: payload.code,
        createdAt: now,
        updatedAt: now,
      };
    }

    const idx = this.items.findIndex((i) => i.id === saved.id);
    if (idx >= 0) {
      this.items = this.items.map((i) => (i.id === saved.id ? saved : i));
    } else {
      this.items = [saved, ...this.items];
    }

    this.prepareItemMetadata(saved, true);
    this.emit();
    return saved;
  }

  async saveVideoTransition(input: CustomFxSaveVideoInput): Promise<CustomFxItem> {
    let saved: CustomFxItem;
    if (window.luminaAPI?.saveCustomVideoFx) {
      saved = await window.luminaAPI.saveCustomVideoFx(input);
    } else {
      const now = Date.now();
      saved = {
        id: input.id || `cfx_${Math.random().toString(36).slice(2, 10)}`,
        name: input.name,
        kind: 'transition-video',
        videoMode: input.videoMode,
        videoFileName: input.videoFileName ?? 'transition.webm',
        videoFilePath: input.videoFilePath,
        streamUrl: input.videoFilePath,
        lumaSoftness: input.lumaSoftness ?? 0.08,
        lumaInvert: input.lumaInvert ?? false,
        stingerCutPoint: input.stingerCutPoint ?? 0.5,
        createdAt: now,
        updatedAt: now,
      };
    }

    const idx = this.items.findIndex((i) => i.id === saved.id);
    if (idx >= 0) {
      this.items = this.items.map((i) => (i.id === saved.id ? saved : i));
    } else {
      this.items = [saved, ...this.items];
    }

    this.prepareItemMetadata(saved, true);
    // Reset cached video element if this item was active
    if (this.transitionVideoItemId === saved.id) {
      this.transitionVideoUrl = '';
    }
    this.emit();
    return saved;
  }

  async deleteFx(id: string): Promise<void> {
    if (window.luminaAPI?.deleteCustomFx) {
      await window.luminaAPI.deleteCustomFx(id);
    }
    this.items = this.items.filter((i) => i.id !== id);
    this.enabledFilterIds = this.enabledFilterIds.filter((x) => x !== id);
    this.transpiledCache.delete(id);
    delete this.paramValues[id];
    delete this.runtimeErrors[id];
    delete this.compileStates[id];

    const store = useVJStore.getState();
    if (store.master.customTransitionId === id) {
      store.setCustomTransitionId(null);
    }
    if (this.transitionVideoItemId === id) {
      this.releaseTransitionVideo();
    }
    this.emit();
  }

  async restoreStarterPresets(): Promise<void> {
    if (window.luminaAPI?.seedCustomFxStarters) {
      const list = await window.luminaAPI.seedCustomFxStarters(STARTER_CUSTOM_FX_PRESETS, true);
      this.hydrateItems(list);
      for (const s of STARTER_CUSTOM_FX_PRESETS) {
        if (s.id) {
          this.shaderVersions[s.id] = (this.shaderVersions[s.id] ?? 0) + 1;
          delete this.runtimeErrors[s.id];
          this.compileStates[s.id] = 'idle';
        }
      }
      this.emit();
    }
  }

  // --- Called by WebGLCompositor to report async shader compile status/errors ---
  reportCompileState(id: string, state: CustomFxCompileState, error?: string | null): void {
    const prevState = this.compileStates[id];
    const prevErr = this.runtimeErrors[id] ?? null;
    const nextErr = error ?? null;
    if (prevState === state && prevErr === nextErr) return;

    this.compileStates[id] = state;
    if (nextErr) {
      this.runtimeErrors[id] = nextErr;
    } else {
      delete this.runtimeErrors[id];
    }
    this.emit();
  }

  registerLiveTestCompiler(
    fn:
      | ((kind: 'filter-shader' | 'transition-shader', code: string) => {
          ok: boolean;
          error: string | null;
          params: CustomFxParamDef[];
        })
      | null
  ): void {
    this.liveTestCompiler = fn;
  }

  testCompileDraft(
    kind: 'filter-shader' | 'transition-shader',
    code: string
  ): { ok: boolean; error: string | null; params: CustomFxParamDef[] } {
    if (this.liveTestCompiler) {
      return this.liveTestCompiler(kind, code);
    }
    const transpiled = transpileCustomShader(code, kind);
    return {
      ok: !transpiled.safetyError,
      error: transpiled.safetyError,
      params: transpiled.params,
    };
  }

  // --- Lazy Video Transition <video> synchronization (0 overhead when unused) ---
  getTransitionVideoElement(
    item: CustomFxItem,
    progress: number,
    nowMs: number
  ): HTMLVideoElement | null {
    if (item.kind !== 'transition-video' || !item.streamUrl) return null;

    if (!this.transitionVideoEl) {
      const video = document.createElement('video');
      video.muted = true;
      video.playsInline = true;
      video.preload = 'auto';
      video.loop = false;
      video.crossOrigin = 'anonymous';
      this.transitionVideoEl = video;
    }

    const video = this.transitionVideoEl;
    if (this.transitionVideoItemId !== item.id || this.transitionVideoUrl !== item.streamUrl) {
      this.transitionVideoItemId = item.id;
      this.transitionVideoUrl = item.streamUrl;
      this.lastSyncedProgress = -1;
      video.pause();
      video.src = item.streamUrl;
      video.load();
    }

    if (
      video.readyState >= HTMLMediaElement.HAVE_METADATA &&
      Number.isFinite(video.duration) &&
      video.duration > 0.05
    ) {
      const clampedP = Math.max(0, Math.min(0.998, progress));
      const targetTime = clampedP * video.duration;
      const diff = Math.abs(video.currentTime - targetTime);
      if (
        !video.seeking &&
        (diff > 0.022 || Math.abs(clampedP - this.lastSyncedProgress) > 0.015) &&
        nowMs - this.lastSeekTs >= 24
      ) {
        try {
          video.currentTime = targetTime;
          this.lastSyncedProgress = clampedP;
          this.lastSeekTs = nowMs;
        } catch {
          // Ignore transient seek before buffer ready
        }
      }
    }

    return video;
  }

  private releaseTransitionVideo(): void {
    if (this.transitionVideoEl) {
      try {
        this.transitionVideoEl.pause();
        this.transitionVideoEl.removeAttribute('src');
        this.transitionVideoEl.load();
      } catch {
        // Ignore cleanup errors
      }
    }
    this.transitionVideoItemId = null;
    this.transitionVideoUrl = '';
    this.lastSyncedProgress = -1;
  }

  getSnapshot(): CustomFxSnapshot {
    const paramDefs: Record<string, CustomFxParamDef[]> = {};
    for (const item of this.items) {
      if (item.kind !== 'transition-video') {
        paramDefs[item.id] = this.getParamDefs(item.id);
      }
    }
    return {
      loaded: this.loaded,
      items: this.items,
      enabledFilterIds: this.enabledFilterIds,
      paramValues: this.paramValues,
      paramDefs,
      runtimeErrors: { ...this.runtimeErrors },
      compileStates: { ...this.compileStates },
      shaderVersions: { ...this.shaderVersions },
    };
  }

  subscribe(listener: SnapshotListener): () => void {
    this.listeners.add(listener);
    listener(this.getSnapshot());
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(): void {
    const snap = this.getSnapshot();
    for (const l of this.listeners) {
      l(snap);
    }
  }
}

export const customFxManager = new CustomFxManagerService();
