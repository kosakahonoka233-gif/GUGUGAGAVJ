import type { DeckId } from '../types/vj';

export interface OffscreenFrame {
  width: number;
  height: number;
  data: Uint8Array;
  seq: number;
}

/**
 * Lightweight imperative registry mapping each DeckId to its live HTMLVideoElement
 * AND optional zero-window Offscreen Rendering frame buffers.
 * Allows WebGLCompositor to upload GPU textures directly at 60fps without React re-renders.
 */
class VideoElementRegistry {
  private elements = new Map<DeckId, HTMLVideoElement>();
  private imageElements = new Map<DeckId, HTMLImageElement>();
  private offscreenFrames = new Map<DeckId, OffscreenFrame>();
  private frameSeq = 0;
  private initializedIpc = false;

  ensureOffscreenListener(): void {
    if (this.initializedIpc) return;
    if (!window.luminaAPI?.onOffscreenFrame) return;
    this.initializedIpc = true;
    window.luminaAPI.onOffscreenFrame((payload) => {
      const id = payload.deckId as DeckId;
      this.offscreenFrames.set(id, {
        width: payload.width,
        height: payload.height,
        data:
          payload.data instanceof Uint8Array
            ? payload.data
            : new Uint8Array(payload.data),
        seq: ++this.frameSeq,
      });
      window.luminaAPI?.ackOffscreenFrame(payload.deckId);
    });
  }

  register(deckId: DeckId, video: HTMLVideoElement | null): void {
    if (video) {
      this.elements.set(deckId, video);
    } else {
      this.elements.delete(deckId);
    }
  }

  registerImage(deckId: DeckId, img: HTMLImageElement | null): void {
    if (img) {
      this.imageElements.set(deckId, img);
    } else {
      this.imageElements.delete(deckId);
    }
  }

  get(deckId: DeckId): HTMLVideoElement | undefined {
    return this.elements.get(deckId);
  }

  getImage(deckId: DeckId): HTMLImageElement | undefined {
    return this.imageElements.get(deckId);
  }

  getOffscreenFrame(deckId: DeckId): OffscreenFrame | undefined {
    return this.offscreenFrames.get(deckId);
  }

  clearOffscreenFrame(deckId: DeckId): void {
    this.offscreenFrames.delete(deckId);
  }

  hasReadyFrame(deckId: DeckId): boolean {
    if (this.offscreenFrames.has(deckId)) return true;
    const v = this.elements.get(deckId);
    return Boolean(v && v.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA && v.videoWidth > 0);
  }
}

export const videoRegistry = new VideoElementRegistry();
