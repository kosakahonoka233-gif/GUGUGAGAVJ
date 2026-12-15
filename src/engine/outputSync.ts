/**
 * Real-time External Projector Output Synchronization.
 *
 * Uses `canvas.captureStream(fps)` + local zero-ICE WebRTC loopback signaled
 * over `BroadcastChannel` so the borderless `#output` Electron BrowserWindow
 * receives the hardware-composited Program Output at full frame rate with
 * minimal CPU overhead and automatic reconnection.
 */

const CHANNEL_NAME = 'lumina-vj-output-sync';

type SyncSignal =
  | { type: 'receiver-ready' }
  | { type: 'offer'; sdp: RTCSessionDescriptionInit }
  | { type: 'answer'; sdp: RTCSessionDescriptionInit }
  | { type: 'ice'; candidate: RTCIceCandidateInit }
  | { type: 'close' };

/**
 * Patches localhost WebRTC SDP so Chromium's Google Congestion Controller (GCC) starts
 * immediately at near-lossless local loopback bitrate (instead of ramping up from 300 kbps
 * and blurring/downscaling 1080p anime line-art on the external output monitor!).
 */
function boostLoopbackSdpBitrate(
  sdp: string | undefined,
  minKbps: number,
  startKbps: number,
  maxKbps: number
): string {
  if (!sdp) return '';
  const lines = sdp.split('\r\n');
  const out: string[] = [];
  let inVideo = false;
  let injectedBandwidth = false;

  for (const line of lines) {
    if (line.startsWith('m=')) {
      inVideo = line.startsWith('m=video');
      injectedBandwidth = false;
      out.push(line);
      continue;
    }

    if (inVideo && line.startsWith('c=') && !injectedBandwidth) {
      out.push(line);
      out.push(`b=AS:${maxKbps}`);
      out.push(`b=TIAS:${maxKbps * 1000}`);
      injectedBandwidth = true;
      continue;
    }

    if (inVideo && line.startsWith('a=fmtp:')) {
      const cleaned = line
        .replace(/;?x-google-(?:min|start|max)-bitrate=\d+/gi, '')
        .trim();
      const sep = cleaned.includes('=') ? ';' : ' ';
      out.push(
        `${cleaned}${sep}x-google-min-bitrate=${minKbps};x-google-start-bitrate=${startKbps};x-google-max-bitrate=${maxKbps}`
      );
      continue;
    }

    out.push(line);
  }
  return out.join('\r\n');
}

export class OutputBroadcaster {
  private canvas: HTMLCanvasElement;
  private channel: BroadcastChannel;
  private pc: RTCPeerConnection | null = null;
  private stream: MediaStream | null = null;
  private fps: number;

  constructor(canvas: HTMLCanvasElement, fps = 30) {
    this.canvas = canvas;
    this.fps = fps;
    this.channel = new BroadcastChannel(CHANNEL_NAME);
    this.channel.onmessage = (event: MessageEvent<SyncSignal>) => {
      void this.handleSignal(event.data);
    };
  }

  private async handleSignal(msg: SyncSignal): Promise<void> {
    if (msg.type === 'receiver-ready') {
      await this.startSession();
    } else if (msg.type === 'answer' && this.pc) {
      const is720p = this.canvas.width <= 1280;
      const boostedAnswer: RTCSessionDescriptionInit = {
        type: msg.sdp.type,
        sdp: boostLoopbackSdpBitrate(
          msg.sdp.sdp,
          is720p ? 10000 : 18000,
          is720p ? 14000 : 24000,
          is720p ? 20000 : 35000
        ),
      };
      await this.pc.setRemoteDescription(new RTCSessionDescription(boostedAnswer));
    } else if (msg.type === 'ice' && this.pc) {
      try {
        await this.pc.addIceCandidate(new RTCIceCandidate(msg.candidate));
      } catch {
        // Ignore stale ICE candidates during reconnect
      }
    } else if (msg.type === 'close') {
      this.cleanupConnection();
    }
  }

  private preferHardwareH264(pc: RTCPeerConnection): void {
    try {
      if (typeof RTCRtpSender === 'undefined' || !RTCRtpSender.getCapabilities) return;
      const caps = RTCRtpSender.getCapabilities('video');
      if (!caps?.codecs?.length) return;
      const h264 = caps.codecs.filter((c) => c.mimeType.toLowerCase() === 'video/h264');
      if (h264.length === 0) return;
      const others = caps.codecs.filter((c) => c.mimeType.toLowerCase() !== 'video/h264');
      const ordered = [...h264, ...others];
      for (const transceiver of pc.getTransceivers()) {
        if (
          transceiver.sender.track?.kind === 'video' &&
          typeof transceiver.setCodecPreferences === 'function'
        ) {
          transceiver.setCodecPreferences(ordered);
        }
      }
    } catch {
      // Fallback to default codec order if hardware H.264 preference is unsupported
    }
  }

  private async startSession(): Promise<void> {
    this.cleanupConnection();

    this.stream = this.canvas.captureStream(this.fps);
    this.pc = new RTCPeerConnection({ iceServers: [] });

    for (const track of this.stream.getTracks()) {
      if (track.kind === 'video') {
        // 'detail' tells Chromium WebRTC to preserve razor-sharp 1080p anime line-art & text
        // instead of aggressively softening or downscaling resolution.
        track.contentHint = 'detail';
      }
      const sender = this.pc.addTrack(track, this.stream);
      if (track.kind === 'video') {
        const params = sender.getParameters();
        if (!params.encodings || params.encodings.length === 0) {
          params.encodings = [{}];
        }
        // Near-lossless localhost loopback bitrate at locked 30fps with STRICT full-resolution preservation
        // (prevents WebRTC from silently downscaling 1080p -> 540p/720p on the external display!)
        const is720p = this.canvas.width <= 1280;
        params.encodings[0].maxBitrate = is720p ? 18_000_000 : 35_000_000;
        params.encodings[0].maxFramerate = this.fps;
        params.encodings[0].scaleResolutionDownBy = 1.0;
        params.degradationPreference = 'maintain-resolution';
        await sender.setParameters(params).catch(() => {});
      }
    }

    // Prefer GPU hardware H.264 (NVENC / QuickSync / AMF) over CPU software VP8/VP9
    this.preferHardwareH264(this.pc);

    this.pc.onicecandidate = (e) => {
      if (e.candidate) {
        this.channel.postMessage({
          type: 'ice',
          candidate: e.candidate.toJSON(),
        } satisfies SyncSignal);
      }
    };

    const is720p = this.canvas.width <= 1280;
    const rawOffer = await this.pc.createOffer();
    const offer: RTCSessionDescriptionInit = {
      type: rawOffer.type,
      sdp: boostLoopbackSdpBitrate(
        rawOffer.sdp,
        is720p ? 10000 : 18000,
        is720p ? 14000 : 24000,
        is720p ? 20000 : 35000
      ),
    };
    await this.pc.setLocalDescription(offer);
    this.channel.postMessage({ type: 'offer', sdp: offer } satisfies SyncSignal);
  }

  /**
   * Explicitly pushes the newly rendered WebGL canvas frame into the WebRTC stream
   * when mainWindow is minimized/hidden and Chromium pauses BeginMainFrame compositing.
   */
  pushFrame(): void {
    if (!this.stream) return;
    const track = this.stream.getVideoTracks()[0] as
      | (MediaStreamTrack & { requestFrame?: () => void })
      | undefined;
    if (track && typeof track.requestFrame === 'function') {
      try {
        track.requestFrame();
      } catch {
        // Ignore transient track state error
      }
    }
  }

  private cleanupConnection(): void {
    if (this.pc) {
      this.pc.close();
      this.pc = null;
    }
    if (this.stream) {
      for (const track of this.stream.getTracks()) {
        track.stop();
      }
      this.stream = null;
    }
  }

  destroy(): void {
    this.cleanupConnection();
    this.channel.close();
  }
}

export class OutputReceiver {
  private video: HTMLVideoElement;
  private channel: BroadcastChannel;
  private pc: RTCPeerConnection | null = null;

  constructor(video: HTMLVideoElement) {
    this.video = video;
    this.channel = new BroadcastChannel(CHANNEL_NAME);
    this.channel.onmessage = (event: MessageEvent<SyncSignal>) => {
      void this.handleSignal(event.data);
    };

    // Announce readiness to the main window broadcaster
    this.channel.postMessage({ type: 'receiver-ready' } satisfies SyncSignal);
  }

  private async handleSignal(msg: SyncSignal): Promise<void> {
    if (msg.type === 'offer') {
      this.cleanupConnection();
      this.pc = new RTCPeerConnection({ iceServers: [] });

      this.pc.ontrack = (e) => {
        if (e.streams[0]) {
          this.video.srcObject = e.streams[0];
          this.video.play().catch(() => {
            // Autoplay fallback
          });
        }
      };

      this.pc.onicecandidate = (e) => {
        if (e.candidate) {
          this.channel.postMessage({
            type: 'ice',
            candidate: e.candidate.toJSON(),
          } satisfies SyncSignal);
        }
      };

      await this.pc.setRemoteDescription(new RTCSessionDescription(msg.sdp));
      const answer = await this.pc.createAnswer();
      await this.pc.setLocalDescription(answer);
      this.channel.postMessage({
        type: 'answer',
        sdp: answer,
      } satisfies SyncSignal);
    } else if (msg.type === 'ice' && this.pc) {
      try {
        await this.pc.addIceCandidate(new RTCIceCandidate(msg.candidate));
      } catch {
        // Ignore stale candidates
      }
    }
  }

  private cleanupConnection(): void {
    if (this.pc) {
      this.pc.close();
      this.pc = null;
    }
    this.video.srcObject = null;
  }

  destroy(): void {
    this.channel.postMessage({ type: 'close' } satisfies SyncSignal);
    this.cleanupConnection();
    this.channel.close();
  }
}
