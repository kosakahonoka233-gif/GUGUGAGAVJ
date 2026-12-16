import type { DeckId } from '../types/vj';

export interface OffscreenFrame {
  width: number;
  height: number;
  data: Uint8Array;
  seq: number;
}

type RvfcVideoElement = HTMLVideoElement & {
  requestVideoFrameCallback?: (
    callback: (now: DOMHighResTimeStamp, metadata: unknown) => void
  ) => number;
  cancelVideoFrameCallback?: (handle: number) => void;
};

/**
 * Lightweight imperative registry mapping each DeckId to its live HTMLVideoElement
 * AND optional zero-window Offscreen Rendering frame buffers.
 * Tracks hardware-decoded video frame sequence via `requestVideoFrameCallback` so
 * WebGLCompositor uploads GPU textures ONLY when the video decoder presents a fresh frame.
 */
class VideoElementRegistry {
  // The program compositor can still draw its last texture during a seek.
  // Check the exact URL so a replacement never inherits another clip's frame.
  heldVideoSource?: (id: DeckId) => string;

  private elements = new Map<DeckId, HTMLVideoElement>();
  private imageElements = new Map<DeckId, HTMLImageElement>();
  private offscreenFrames = new Map<DeckId, OffscreenFrame>();
  private videoFrameSeq = new Map<DeckId, number>();
  private rvfcHandles = new Map<DeckId, { video: RvfcVideoElement; handle: number }>();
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

  private detachRvfc(deckId: DeckId): void {
    const existing = this.rvfcHandles.get(deckId);
    if (existing) {
      try {
        existing.video.cancelVideoFrameCallback?.(existing.handle);
      } catch {
        // Ignore stale callback handle
      }
      this.rvfcHandles.delete(deckId);
    }
  }

  private attachRvfc(deckId: DeckId, rawVideo: HTMLVideoElement): void {
    this.detachRvfc(deckId);
    const video = rawVideo as RvfcVideoElement;
    if (typeof video.requestVideoFrameCallback !== 'function') {
      this.videoFrameSeq.delete(deckId);
      return;
    }

    this.videoFrameSeq.set(deckId, 0);
    const onFrame = () => {
      if (this.elements.get(deckId) !== rawVideo) return;
      this.videoFrameSeq.set(deckId, (this.videoFrameSeq.get(deckId) ?? 0) + 1);
      try {
        const nextHandle = video.requestVideoFrameCallback!(onFrame);
        this.rvfcHandles.set(deckId, { video, handle: nextHandle });
      } catch {
        this.rvfcHandles.delete(deckId);
      }
    };

    try {
      const handle = video.requestVideoFrameCallback(onFrame);
      this.rvfcHandles.set(deckId, { video, handle });
    } catch {
      this.videoFrameSeq.delete(deckId);
    }
  }

  register(deckId: DeckId, video: HTMLVideoElement | null): void {
    if (video) {
      if (this.elements.get(deckId) === video) return;
      this.elements.set(deckId, video);
      this.attachRvfc(deckId, video);
    } else {
      this.detachRvfc(deckId);
      this.videoFrameSeq.delete(deckId);
      this.elements.delete(deckId);
    }
  }

  getVideoFrameSeq(deckId: DeckId): number {
    return this.videoFrameSeq.get(deckId) ?? -1;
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
