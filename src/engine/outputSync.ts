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
      await this.pc.setRemoteDescription(new RTCSessionDescription(msg.sdp));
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
        track.contentHint = 'motion';
      }
      const sender = this.pc.addTrack(track, this.stream);
      if (track.kind === 'video') {
        const params = sender.getParameters();
        if (!params.encodings || params.encodings.length === 0) {
          params.encodings = [{}];
        }
        // Crisp, low-overhead loopback bitrate tuned for 30fps projection (avoids 1080p60 25Mbps CPU spikes)
        const is720p = this.canvas.width <= 1280;
        params.encodings[0].maxBitrate = is720p ? 6_000_000 : 12_000_000;
        params.encodings[0].maxFramerate = this.fps;
        params.degradationPreference = 'maintain-framerate';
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

    const offer = await this.pc.createOffer();
    await this.pc.setLocalDescription(offer);
    this.channel.postMessage({ type: 'offer', sdp: offer } satisfies SyncSignal);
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
