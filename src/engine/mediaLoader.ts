import Hls from 'hls.js';

export interface MediaAttachment {
  destroy: () => void;
}

/**
 * Attaches an MP4/WebM/proxied URL or an HLS (.m3u8) stream to an HTMLVideoElement.
 * Returns a disposer that releases MSE / hls.js buffers cleanly when switching clips.
 */
export function attachMediaSource(
  video: HTMLVideoElement,
  url: string,
  isHls: boolean
): MediaAttachment {
  // Live desktop/webpage capture streams are bound directly via video.srcObject
  if (url.startsWith('capture://')) {
    return {
      destroy: () => {
        const stream = video.srcObject as MediaStream | null;
        if (stream) {
          for (const track of stream.getTracks()) track.stop();
        }
        video.srcObject = null;
      },
    };
  }

  if (!url) {
    const stream = video.srcObject as MediaStream | null;
    if (stream) {
      for (const track of stream.getTracks()) track.stop();
    }
    video.srcObject = null;
    video.removeAttribute('src');
    video.load();
    return { destroy: () => {} };
  }

  if (isHls && Hls.isSupported()) {
    const hls = new Hls({
      enableWorker: true,
      lowLatencyMode: false,
      backBufferLength: 30,
      maxBufferLength: 30,
    });
    hls.loadSource(url);
    hls.attachMedia(video);

    return {
      destroy: () => {
        hls.destroy();
        video.removeAttribute('src');
        video.load();
      },
    };
  }

  // Assigning `video.src` automatically starts loading per HTMLMediaElement spec;
  // calling `video.load()` right after aborts the initial `/mux` HTTP request and spawns a duplicate FFmpeg!
  if (video.src !== url) {
    video.src = url;
  } else {
    video.load();
  }

  return {
    destroy: () => {
      // Pause cleanly without calling empty video.load(), which fires a phantom onError
      // right after a replacement src is assigned on 1-click Shazam deck import.
      video.pause();
    },
  };
}

/**
 * Acquires a hardware-accelerated 60fps MediaStream from an Electron desktopCapturer sourceId.
 */
export async function acquireDesktopCaptureStream(
  sourceId: string
): Promise<MediaStream> {
  // Electron uses Chromium's mandatory chromeMediaSource constraint
  const constraints = {
    audio: false,
    video: {
      mandatory: {
        chromeMediaSource: 'desktop',
        chromeMediaSourceId: sourceId,
        minWidth: 1280,
        maxWidth: 1920,
        minHeight: 720,
        maxHeight: 1080,
        minFrameRate: 30,
        maxFrameRate: 60,
      },
    },
  } as unknown as MediaStreamConstraints;

  return navigator.mediaDevices.getUserMedia(constraints);
}
