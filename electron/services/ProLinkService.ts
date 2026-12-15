import os from 'node:os';
import { EventEmitter } from 'node:events';
import {
  bringOnline,
  CDJStatus,
  DeviceType,
  type Device,
  type ProlinkNetwork,
} from 'prolink-connect';

export interface ProLinkInterfaceInfo {
  name: string;
  address: string;
  netmask: string;
  mac: string;
  isLinkLocal: boolean;
  isEthernet: boolean;
  isVirtual: boolean;
}

export interface ProLinkDeviceInfo {
  id: number;
  name: string;
  type: 'CDJ' | 'Mixer' | 'Rekordbox';
  ip: string;
  connectedAt: number;
}

export interface ProLinkTrackMetadata {
  trackId: number;
  title: string;
  artist: string;
  album: string;
  duration: number;
  originalBpm: number;
  artworkDataUrl: string | null;
  key?: string;
  genre?: string;
}

export type ProLinkPlayStateLabel =
  | 'Empty'
  | 'Loading'
  | 'Playing'
  | 'Looping'
  | 'Paused'
  | 'Cued'
  | 'Searching'
  | 'Ended';

export interface ProLinkDeckState {
  deviceId: number;
  deviceName: string;
  playState: ProLinkPlayStateLabel;
  isPlaying: boolean;
  isOnAir: boolean;
  isMaster: boolean;
  isSync: boolean;
  trackBpm: number;
  effectiveBpm: number;
  pitchPercent: number;
  beat: number;
  beatInMeasure: number; // 1..4 (0 if stopped/empty)
  faderPosition: number; // 0..1
  mixerShare: number; // 0..1 share of active DJ mixer output
  track: ProLinkTrackMetadata | null;
  loadedAt: number | null;
  onAirSince: number | null;
}

export interface ProLinkBeatEvent {
  deviceId: number;
  bpm: number;
  beatInMeasure: number;
  beat: number;
  isMaster: boolean;
  isOnAir: boolean;
  timestamp: number;
}

export interface ProLinkTrackLoadedEvent {
  deviceId: number;
  deviceName: string;
  isOnAir: boolean;
  track: ProLinkTrackMetadata;
  timestamp: number;
}

export interface ProLinkConnectOptions {
  interfaceName?: string;
  vcdjId?: number | 'auto';
  passiveMode?: boolean;
}

export type ProLinkConnectionStatus =
  | 'offline'
  | 'connecting'
  | 'online'
  | 'connected'
  | 'simulated'
  | 'error';

export interface ProLinkSnapshot {
  status: ProLinkConnectionStatus;
  error: string | null;
  selectedInterface: string | null;
  selectedIp: string | null;
  vcdjId: number;
  vcdjSetting: number | 'auto';
  passiveMode: boolean;
  devices: ProLinkDeviceInfo[];
  decks: Record<number, ProLinkDeckState>;
  masterBpm: number;
  onAirDeviceId: number | null;
  nextCueDeviceId: number | null;
  simulatorActive: boolean;
}

export type ProLinkSimAction =
  | { type: 'loadNext'; deviceId: number }
  | { type: 'toggleOnAir'; deviceId: number }
  | { type: 'swapOnAir' }
  | { type: 'setFader'; deviceId: number; value: number }
  | { type: 'setBpm'; bpm: number }
  | { type: 'togglePlay'; deviceId: number };

const VIRTUAL_NIC_REGEX =
  /vethernet|vmware|virtualbox|vbox|wsl|hyper-?v|docker|tailscale|zerotier|loopback|npcap|tap-?windows|wintun|wireguard|bluetooth|radmin|hamachi|sangfor|openvpn|clash|mihomo|sing-?box|utun/i;

const WIRELESS_NIC_REGEX = /wi-?fi|wlan|wireless|802\.11|无线/i;

const ETHERNET_NIC_REGEX =
  /ethernet|以太网|イーサネット|^eth\d|^en\d|^eno\d|^enp\d|\blan\b|realtek.*(?:gbe|pci|usb|family)|intel.*(?:gigabit|ethernet|i2\d\d)|usb.*gbe|asix|ax88|killer\s*e\d/i;

function mapPlayState(ps: CDJStatus.PlayState): ProLinkPlayStateLabel {
  switch (ps) {
    case CDJStatus.PlayState.Loading:
      return 'Loading';
    case CDJStatus.PlayState.Playing:
      return 'Playing';
    case CDJStatus.PlayState.Looping:
      return 'Looping';
    case CDJStatus.PlayState.Paused:
    case CDJStatus.PlayState.SpunDown:
      return 'Paused';
    case CDJStatus.PlayState.Cued:
    case CDJStatus.PlayState.Cuing:
    case CDJStatus.PlayState.PlatterHeld:
      return 'Cued';
    case CDJStatus.PlayState.Searching:
      return 'Searching';
    case CDJStatus.PlayState.Ended:
      return 'Ended';
    default:
      return 'Empty';
  }
}

function mapDeviceType(t: DeviceType): 'CDJ' | 'Mixer' | 'Rekordbox' {
  if (t === DeviceType.Mixer) return 'Mixer';
  if (t === DeviceType.Rekordbox) return 'Rekordbox';
  return 'CDJ';
}

function makeDemoArtworkSvg(label: string, colorA: string, colorB: string): string {
  const safe = label.replace(/[<>&"']/g, '').slice(0, 14);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160" viewBox="0 0 160 160"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${colorA}"/><stop offset="100%" stop-color="${colorB}"/></linearGradient></defs><rect width="160" height="160" rx="18" fill="url(#g)"/><circle cx="80" cy="70" r="36" fill="none" stroke="rgba(255,255,255,0.35)" stroke-width="5"/><circle cx="80" cy="70" r="10" fill="rgba(255,255,255,0.85)"/><text x="80" y="136" font-family="sans-serif" font-size="15" font-weight="700" fill="#ffffff" text-anchor="middle">${safe}</text></svg>`;
  return `data:image/svg+xml;base64,${Buffer.from(svg, 'utf8').toString('base64')}`;
}

const DEMO_TRACKS: ProLinkTrackMetadata[] = [
  {
    trackId: 9001,
    title: 'INNOCENCE',
    artist: '藍井エイル',
    album: 'BLAU (Sword Art Online OP2)',
    duration: 278,
    originalBpm: 136,
    artworkDataUrl: makeDemoArtworkSvg('SAO OP2', '#06b6d4', '#3b82f6'),
    key: 'Am',
    genre: 'Anisong',
  },
  {
    trackId: 9002,
    title: 'ノーポイッ!',
    artist: "Petit Rabbit's",
    album: 'ご注文はうさぎですか?? OP',
    duration: 245,
    originalBpm: 176,
    artworkDataUrl: makeDemoArtworkSvg('GOCHIUSA', '#ec4899', '#f59e0b'),
    key: 'D',
    genre: 'Anisong',
  },
  {
    trackId: 9003,
    title: 'Snow halation',
    artist: "μ's",
    album: 'Love Live! Insert Song',
    duration: 259,
    originalBpm: 173,
    artworkDataUrl: makeDemoArtworkSvg('LOVE LIVE!', '#f97316', '#facc15'),
    key: 'A',
    genre: '2.5D Idol',
  },
  {
    trackId: 9004,
    title: 'ALIVE',
    artist: 'ClariS',
    album: 'リコリス・リコイル OP',
    duration: 215,
    originalBpm: 140,
    artworkDataUrl: makeDemoArtworkSvg('LYCORIS', '#ef4444', '#7c3aed'),
    key: 'F#m',
    genre: 'Anisong',
  },
  {
    trackId: 9005,
    title: 'crossing field',
    artist: 'LiSA',
    album: 'Sword Art Online OP1',
    duration: 249,
    originalBpm: 179,
    artworkDataUrl: makeDemoArtworkSvg('CROSSING', '#0ea5e9', '#9333ea'),
    key: 'Bm',
    genre: 'Anisong',
  },
];

export class ProLinkService extends EventEmitter {
  private network: ProlinkNetwork | null = null;
  private status: ProLinkConnectionStatus = 'offline';
  private error: string | null = null;
  private selectedInterface: string | null = null;
  private selectedIp: string | null = null;
  private vcdjId = 5;
  private vcdjSetting: number | 'auto' = 'auto';
  private passiveMode = false;

  private devices = new Map<number, ProLinkDeviceInfo>();
  private decks = new Map<number, ProLinkDeckState>();
  private lastTrackKeyByDeck = new Map<number, string>();
  private lastBeatByDeck = new Map<number, number>();
  private metadataCache = new Map<string, ProLinkTrackMetadata>();
  private metadataInFlight = new Set<string>();

  // Virtual CDJ-3000 + DJM-A9 simulator state (for hardware-free testing)
  private simulatorActive = false;
  private simBeatTimer: NodeJS.Timeout | null = null;
  private simTrackCursor: Record<number, number> = { 1: 0, 2: 1 };
  private simMasterBpm = 136;

  private lastStateEmitTs = 0;
  private pendingStateTimer: NodeJS.Timeout | null = null;
  private lastDominantOnAirDeviceId: number | null = null;

  /**
   * Scans local IPv4 interfaces, tagging wired Ethernet & Pioneer 169.254.x.x Link-Local
   * adapters and filtering virtual/VPN adapters to the bottom (or omitting them by default).
   */
  listNetworkInterfaces(includeVirtual = false): ProLinkInterfaceInfo[] {
    const raw = os.networkInterfaces();
    const list: ProLinkInterfaceInfo[] = [];

    for (const [name, addrs] of Object.entries(raw)) {
      if (!addrs) continue;
      for (const info of addrs) {
        if (info.family !== 'IPv4' || info.internal) continue;
        const isLinkLocal = info.address.startsWith('169.254.');
        const isVirtual = VIRTUAL_NIC_REGEX.test(name);
        const isWireless = WIRELESS_NIC_REGEX.test(name);
        const isEthernet = !isVirtual && !isWireless && ETHERNET_NIC_REGEX.test(name);
        list.push({
          name,
          address: info.address,
          netmask: info.netmask,
          mac: info.mac,
          isLinkLocal,
          isEthernet,
          isVirtual,
        });
      }
    }

    const score = (i: ProLinkInterfaceInfo): number => {
      if (i.isVirtual) return 0;
      if (i.isLinkLocal && i.isEthernet) return 100;
      if (i.isLinkLocal) return 90;
      if (i.isEthernet) return 70;
      return 40;
    };

    list.sort((a, b) => score(b) - score(a));

    const physical = list.filter((i) => !i.isVirtual);
    if (!includeVirtual && physical.length > 0) {
      return physical;
    }
    return list;
  }

  private resolveOsInterface(interfaceName?: string): {
    name: string;
    iface: os.NetworkInterfaceInfoIPv4;
  } | null {
    const all = os.networkInterfaces();
    const ranked = this.listNetworkInterfaces(true);
    const chosen =
      (interfaceName ? ranked.find((r) => r.name === interfaceName) : undefined) ??
      ranked[0];
    if (!chosen) return null;

    const addrs = all[chosen.name] ?? [];
    const exact = addrs.find(
      (a): a is os.NetworkInterfaceInfoIPv4 =>
        a.family === 'IPv4' && !a.internal && a.address === chosen.address
    );
    if (!exact) return null;
    return { name: chosen.name, iface: exact };
  }

  private pickFreeVirtualCdjId(setting: number | 'auto'): number {
    if (setting !== 'auto') {
      return Math.max(1, Math.min(7, Math.round(setting)));
    }
    // Prefer ID 5 (leaves CDJ 1-4 untouched for CDJ-2000NXS2 4-device rigs AND stays in 1-6 for DBServer queries!)
    const occupied = new Set(Array.from(this.devices.keys()));
    for (const candidate of [5, 6, 4, 3, 2, 1, 7]) {
      if (!occupied.has(candidate)) return candidate;
    }
    return 5;
  }

  async connect(opts: ProLinkConnectOptions = {}): Promise<ProLinkSnapshot> {
    await this.disconnect();

    this.vcdjSetting = opts.vcdjId ?? this.vcdjSetting;
    this.passiveMode = opts.passiveMode ?? this.passiveMode;

    const resolved = this.resolveOsInterface(opts.interfaceName ?? this.selectedInterface ?? undefined);
    if (!resolved) {
      this.status = 'error';
      this.error = 'No active IPv4 network interface found. Connect an Ethernet cable and retry.';
      this.emitStateNow();
      return this.getSnapshot();
    }

    this.selectedInterface = resolved.name;
    this.selectedIp = resolved.iface.address;
    this.status = 'connecting';
    this.error = null;
    this.emitStateNow();

    try {
      const network = await bringOnline();
      this.network = network;

      // Track live CDJ / DJM devices on the Pro DJ Link LAN
      network.deviceManager.on('connected', (dev: Device) => {
        this.devices.set(dev.id, {
          id: dev.id,
          name: dev.name || `Device #${dev.id}`,
          type: mapDeviceType(dev.type),
          ip: dev.ip?.address ?? '',
          connectedAt: Date.now(),
        });
        if (dev.type === DeviceType.CDJ && !this.decks.has(dev.id)) {
          this.decks.set(dev.id, this.createEmptyDeck(dev.id, dev.name || `CDJ-${dev.id}`));
        }
        this.status = 'connected';
        this.emitStateNow();
      });

      network.deviceManager.on('disconnected', (dev: Device) => {
        this.devices.delete(dev.id);
        this.decks.delete(dev.id);
        this.lastTrackKeyByDeck.delete(dev.id);
        this.lastBeatByDeck.delete(dev.id);
        if (this.devices.size === 0 && this.network) {
          this.status = 'online';
        }
        this.emitStateNow();
      });

      this.vcdjId = this.pickFreeVirtualCdjId(this.vcdjSetting);
      network.configure({
        iface: resolved.iface,
        vcdjId: this.vcdjId,
      });

      if (!this.passiveMode) {
        network.connect();
        this.attachConnectedListeners(network);
      } else {
        // Passive observe-only mode: still listen to status packets if available without VCDJ announcement
        try {
          if (network.statusEmitter) {
            network.statusEmitter.on('status', (st) => this.handleCdjStatus(st));
          }
        } catch {
          // Safe guard in passive mode
        }
      }

      this.status = this.devices.size > 0 ? 'connected' : 'online';
      this.error = null;
      this.emitStateNow();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.status = 'error';
      this.error = msg.includes('EADDRINUSE')
        ? 'UDP Port 50000–50002 is already in use by Rekordbox or another Pro DJ Link app.'
        : `Pro DJ Link failed: ${msg}`;
      await this.safeTeardownNetwork();
      this.emitStateNow();
    }

    return this.getSnapshot();
  }

  private attachConnectedListeners(network: ProlinkNetwork): void {
    try {
      network.statusEmitter?.on('status', (state: CDJStatus.State) => {
        try {
          this.handleCdjStatus(state);
        } catch {
          // Guard against malformed third-party UDP status packets
        }
      });
    } catch {
      // Ignore listener attach issues
    }
  }

  private createEmptyDeck(deviceId: number, deviceName: string): ProLinkDeckState {
    return {
      deviceId,
      deviceName,
      playState: 'Empty',
      isPlaying: false,
      isOnAir: false,
      isMaster: false,
      isSync: false,
      trackBpm: 0,
      effectiveBpm: 0,
      pitchPercent: 0,
      beat: 0,
      beatInMeasure: 0,
      faderPosition: 0,
      mixerShare: 0,
      track: null,
      loadedAt: null,
      onAirSince: null,
    };
  }

  private handleCdjStatus(state: CDJStatus.State): void {
    const devInfo = this.devices.get(state.deviceId);
    const devName = devInfo?.name ?? `CDJ-${state.deviceId}`;
    const prev = this.decks.get(state.deviceId) ?? this.createEmptyDeck(state.deviceId, devName);

    const playLabel = mapPlayState(state.playState);
    const isPlaying =
      state.playState === CDJStatus.PlayState.Playing ||
      state.playState === CDJStatus.PlayState.Looping;
    const trackBpm = Number.isFinite(state.trackBPM) && state.trackBPM ? state.trackBPM : 0;
    const pitchPercent = Number.isFinite(state.effectivePitch) ? state.effectivePitch : 0;
    const effectiveBpm =
      trackBpm > 0 ? Math.round(trackBpm * (1 + pitchPercent / 100) * 100) / 100 : 0;

    const now = Date.now();
    const isOnAir = Boolean(state.isOnAir);
    const onAirSince =
      isOnAir && isPlaying ? prev.onAirSince ?? now : null;

    const nextDeck: ProLinkDeckState = {
      ...prev,
      deviceId: state.deviceId,
      deviceName: devName,
      playState: playLabel,
      isPlaying,
      isOnAir,
      isMaster: Boolean(state.isMaster),
      isSync: Boolean(state.isSync),
      trackBpm,
      effectiveBpm,
      pitchPercent,
      beat: state.beat ?? prev.beat,
      beatInMeasure: state.beatInMeasure ?? 0,
      faderPosition: isOnAir ? (prev.faderPosition > 0.05 ? prev.faderPosition : 1) : 0,
      mixerShare: prev.mixerShare,
      onAirSince,
    };

    if (state.trackId === 0) {
      nextDeck.track = null;
      nextDeck.loadedAt = null;
      this.lastTrackKeyByDeck.delete(state.deviceId);
    }

    this.decks.set(state.deviceId, nextDeck);
    this.status = 'connected';

    // 1. Millisecond-accurate beat pulse detection (immune to audio bass cuts / filters!)
    const currentBeat = state.beat ?? 0;
    const prevBeat = this.lastBeatByDeck.get(state.deviceId) ?? 0;
    if (isPlaying && currentBeat > 0 && currentBeat !== prevBeat && effectiveBpm > 0) {
      this.lastBeatByDeck.set(state.deviceId, currentBeat);
      const beatEvent: ProLinkBeatEvent = {
        deviceId: state.deviceId,
        bpm: effectiveBpm,
        beatInMeasure: state.beatInMeasure || ((currentBeat - 1) % 4) + 1,
        beat: currentBeat,
        isMaster: nextDeck.isMaster,
        isOnAir: nextDeck.isOnAir,
        timestamp: now,
      };
      this.emit('beat', beatEvent);
    }

    // 2. Zero-latency track metadata & artwork fetch when a CDJ loads a new track (even before On-Air!)
    if (state.trackId > 0) {
      const trackKey = `${state.trackDeviceId}:${state.trackSlot}:${state.trackType}:${state.trackId}`;
      if (this.lastTrackKeyByDeck.get(state.deviceId) !== trackKey) {
        this.lastTrackKeyByDeck.set(state.deviceId, trackKey);
        void this.fetchTrackMetadata(state, trackKey);
      }
    }

    // Throttle high-frequency UDP status snapshots (~12Hz) while keeping beat events instantaneous
    const significantChange =
      prev.isOnAir !== nextDeck.isOnAir ||
      prev.isPlaying !== nextDeck.isPlaying ||
      prev.isMaster !== nextDeck.isMaster ||
      prev.playState !== nextDeck.playState ||
      Math.abs(prev.effectiveBpm - nextDeck.effectiveBpm) >= 0.05;

    if (significantChange) {
      this.emitStateNow();
    } else {
      this.emitStateThrottled();
    }
  }

  private async fetchTrackMetadata(
    state: CDJStatus.State,
    trackKey: string
  ): Promise<void> {
    const cached = this.metadataCache.get(trackKey);
    if (cached) {
      this.applyLoadedTrack(state.deviceId, cached);
      return;
    }

    if (this.metadataInFlight.has(trackKey) || !this.network?.db) return;
    this.metadataInFlight.add(trackKey);

    try {
      const track = await this.network.db.getMetadata({
        deviceId: state.trackDeviceId,
        trackSlot: state.trackSlot,
        trackType: state.trackType,
        trackId: state.trackId,
      });

      if (!track) return;

      let artworkDataUrl: string | null = null;
      try {
        const artBuf = await this.network.db.getArtwork({
          deviceId: state.trackDeviceId,
          trackSlot: state.trackSlot,
          trackType: state.trackType,
          track,
        });
        if (artBuf && artBuf.length > 0) {
          artworkDataUrl = `data:image/jpeg;base64,${artBuf.toString('base64')}`;
        }
      } catch {
        // Artwork fetch is optional; never block track title/artist delivery
      }

      const meta: ProLinkTrackMetadata = {
        trackId: track.id,
        title: track.title || 'Unknown Track',
        artist: track.artist?.name || track.originalArtist?.name || '',
        album: track.album?.name || '',
        duration: Number.isFinite(track.duration) ? track.duration : 0,
        originalBpm: Number.isFinite(track.tempo) ? track.tempo : state.trackBPM ?? 0,
        artworkDataUrl,
        key: track.key?.name,
        genre: track.genre?.name,
      };

      // Bound cache size cleanly
      if (this.metadataCache.size > 200) {
        const firstKey = this.metadataCache.keys().next().value;
        if (firstKey) this.metadataCache.delete(firstKey);
      }
      this.metadataCache.set(trackKey, meta);
      this.applyLoadedTrack(state.deviceId, meta);
    } catch {
      // Ignore transient DBServer timeout on older CDJs
    } finally {
      this.metadataInFlight.delete(trackKey);
    }
  }

  private applyLoadedTrack(deviceId: number, meta: ProLinkTrackMetadata): void {
    const deck = this.decks.get(deviceId);
    if (!deck) return;
    const now = Date.now();
    deck.track = meta;
    deck.loadedAt = now;
    if (deck.trackBpm <= 0 && meta.originalBpm > 0) {
      deck.trackBpm = meta.originalBpm;
      deck.effectiveBpm = meta.originalBpm;
    }

    const ev: ProLinkTrackLoadedEvent = {
      deviceId,
      deviceName: deck.deviceName,
      isOnAir: deck.isOnAir,
      track: meta,
      timestamp: now,
    };
    this.emit('trackLoaded', ev);
    this.emitStateNow();
  }

  // ============================================================================
  // Hardware-Free Virtual CDJ-3000 + DJM-A9 Simulator (for testing without CDJs)
  // ============================================================================
  async startSimulator(): Promise<ProLinkSnapshot> {
    await this.disconnect();
    this.simulatorActive = true;
    this.status = 'simulated';
    this.error = null;
    this.selectedInterface = 'Virtual Pro DJ Link (169.254.10.1)';
    this.selectedIp = '169.254.10.1';
    this.vcdjId = 5;

    const now = Date.now();
    this.devices.set(1, {
      id: 1,
      name: 'CDJ-3000 #1',
      type: 'CDJ',
      ip: '169.254.10.11',
      connectedAt: now,
    });
    this.devices.set(2, {
      id: 2,
      name: 'CDJ-3000 #2',
      type: 'CDJ',
      ip: '169.254.10.12',
      connectedAt: now,
    });
    this.devices.set(33, {
      id: 33,
      name: 'DJM-A9',
      type: 'Mixer',
      ip: '169.254.10.33',
      connectedAt: now,
    });

    const t1 = DEMO_TRACKS[0];
    const t2 = DEMO_TRACKS[1];
    this.simTrackCursor = { 1: 0, 2: 1 };
    this.simMasterBpm = t1.originalBpm;

    this.decks.set(1, {
      deviceId: 1,
      deviceName: 'CDJ-3000 #1',
      playState: 'Playing',
      isPlaying: true,
      isOnAir: true,
      isMaster: true,
      isSync: true,
      trackBpm: t1.originalBpm,
      effectiveBpm: t1.originalBpm,
      pitchPercent: 0,
      beat: 1,
      beatInMeasure: 1,
      faderPosition: 1,
      mixerShare: 1,
      track: t1,
      loadedAt: now,
      onAirSince: now,
    });

    this.decks.set(2, {
      deviceId: 2,
      deviceName: 'CDJ-3000 #2',
      playState: 'Cued',
      isPlaying: false,
      isOnAir: false,
      isMaster: false,
      isSync: true,
      trackBpm: t2.originalBpm,
      effectiveBpm: this.simMasterBpm,
      pitchPercent: Math.round(((this.simMasterBpm - t2.originalBpm) / t2.originalBpm) * 1000) / 10,
      beat: 0,
      beatInMeasure: 1,
      faderPosition: 0,
      mixerShare: 0,
      track: t2,
      loadedAt: now,
      onAirSince: null,
    });

    this.emit('trackLoaded', {
      deviceId: 1,
      deviceName: 'CDJ-3000 #1',
      isOnAir: true,
      track: t1,
      timestamp: now,
    } satisfies ProLinkTrackLoadedEvent);
    this.emit('trackLoaded', {
      deviceId: 2,
      deviceName: 'CDJ-3000 #2',
      isOnAir: false,
      track: t2,
      timestamp: now,
    } satisfies ProLinkTrackLoadedEvent);

    this.restartSimBeatClock();
    this.emitStateNow();
    return this.getSnapshot();
  }

  private restartSimBeatClock(): void {
    if (this.simBeatTimer) {
      clearInterval(this.simBeatTimer);
      this.simBeatTimer = null;
    }
    if (!this.simulatorActive) return;

    const intervalMs = Math.max(200, Math.round(60000 / Math.max(60, this.simMasterBpm)));
    this.simBeatTimer = setInterval(() => {
      if (!this.simulatorActive) return;
      const now = Date.now();
      for (const deck of this.decks.values()) {
        if (!deck.isPlaying) continue;
        deck.beat += 1;
        deck.beatInMeasure = ((deck.beat - 1) % 4) + 1;
        deck.effectiveBpm = this.simMasterBpm;
        if (deck.isMaster || deck.isOnAir) {
          this.emit('beat', {
            deviceId: deck.deviceId,
            bpm: deck.effectiveBpm,
            beatInMeasure: deck.beatInMeasure,
            beat: deck.beat,
            isMaster: deck.isMaster,
            isOnAir: deck.isOnAir,
            timestamp: now,
          } satisfies ProLinkBeatEvent);
        }
      }
      this.emitStateThrottled();
    }, intervalMs);
  }

  simulatorAction(action: ProLinkSimAction): ProLinkSnapshot {
    if (!this.simulatorActive) return this.getSnapshot();
    const now = Date.now();

    if (action.type === 'loadNext') {
      const deck = this.decks.get(action.deviceId);
      if (deck) {
        const otherTrackIds = new Set(
          Array.from(this.decks.values())
            .filter((d) => d.deviceId !== action.deviceId && d.track)
            .map((d) => d.track!.trackId)
        );
        let nextIdx = ((this.simTrackCursor[action.deviceId] ?? 0) + 1) % DEMO_TRACKS.length;
        for (let tries = 0; tries < DEMO_TRACKS.length; tries++) {
          if (!otherTrackIds.has(DEMO_TRACKS[nextIdx].trackId)) break;
          nextIdx = (nextIdx + 1) % DEMO_TRACKS.length;
        }
        this.simTrackCursor[action.deviceId] = nextIdx;
        const nextTrack = DEMO_TRACKS[nextIdx];
        deck.track = nextTrack;
        deck.trackBpm = nextTrack.originalBpm;
        deck.effectiveBpm = deck.isMaster ? nextTrack.originalBpm : this.simMasterBpm;
        deck.loadedAt = now;
        if (deck.isMaster) {
          this.simMasterBpm = nextTrack.originalBpm;
          this.restartSimBeatClock();
        }
        if (deck.isOnAir && deck.isPlaying) {
          deck.onAirSince = now;
        }
        this.emit('trackLoaded', {
          deviceId: deck.deviceId,
          deviceName: deck.deviceName,
          isOnAir: deck.isOnAir,
          track: nextTrack,
          timestamp: now,
        } satisfies ProLinkTrackLoadedEvent);
      }
    } else if (action.type === 'toggleOnAir') {
      const deck = this.decks.get(action.deviceId);
      if (deck) {
        deck.isOnAir = !deck.isOnAir;
        deck.faderPosition = deck.isOnAir ? 1 : 0;
        if (deck.isOnAir && !deck.isPlaying) {
          deck.isPlaying = true;
          deck.playState = 'Playing';
        }
        deck.onAirSince = deck.isOnAir && deck.isPlaying ? now : null;
      }
    } else if (action.type === 'swapOnAir') {
      const d1 = this.decks.get(1);
      const d2 = this.decks.get(2);
      if (d1 && d2) {
        const d1WasOn = d1.isOnAir;
        d1.isOnAir = !d1WasOn;
        d1.faderPosition = d1.isOnAir ? 1 : 0;
        d1.isMaster = d1.isOnAir;
        d1.isPlaying = d1.isOnAir;
        d1.playState = d1.isOnAir ? 'Playing' : 'Cued';
        d1.onAirSince = d1.isOnAir ? now : null;

        d2.isOnAir = d1WasOn;
        d2.faderPosition = d2.isOnAir ? 1 : 0;
        d2.isMaster = d2.isOnAir;
        d2.isPlaying = d2.isOnAir;
        d2.playState = d2.isOnAir ? 'Playing' : 'Cued';
        d2.onAirSince = d2.isOnAir ? now : null;

        const activeTrack = (d1.isOnAir ? d1 : d2).track;
        if (activeTrack) {
          this.simMasterBpm = activeTrack.originalBpm;
          this.restartSimBeatClock();
        }
      }
    } else if (action.type === 'setFader') {
      const deck = this.decks.get(action.deviceId);
      if (deck) {
        const v = Math.max(0, Math.min(1, action.value));
        deck.faderPosition = v;
        const wasOnAir = deck.isOnAir;
        deck.isOnAir = v > 0.05;
        if (deck.isOnAir && !deck.isPlaying) {
          deck.isPlaying = true;
          deck.playState = 'Playing';
        }
        if (deck.isOnAir && !wasOnAir) {
          deck.onAirSince = now;
        } else if (!deck.isOnAir) {
          deck.onAirSince = null;
        }
      }
    } else if (action.type === 'setBpm') {
      this.simMasterBpm = Math.max(70, Math.min(220, Math.round(action.bpm * 10) / 10));
      for (const deck of this.decks.values()) {
        deck.effectiveBpm = this.simMasterBpm;
        if (deck.trackBpm > 0) {
          deck.pitchPercent =
            Math.round(((this.simMasterBpm - deck.trackBpm) / deck.trackBpm) * 1000) / 10;
        }
      }
      this.restartSimBeatClock();
    } else if (action.type === 'togglePlay') {
      const deck = this.decks.get(action.deviceId);
      if (deck) {
        deck.isPlaying = !deck.isPlaying;
        deck.playState = deck.isPlaying ? 'Playing' : 'Paused';
        deck.onAirSince = deck.isOnAir && deck.isPlaying ? deck.onAirSince ?? now : null;
      }
    }

    this.emitStateNow();
    return this.getSnapshot();
  }

  private async safeTeardownNetwork(): Promise<void> {
    const net = this.network;
    this.network = null;
    if (net) {
      try {
        await net.disconnect();
      } catch {
        // Ignore socket already closed errors
      }
    }
  }

  async disconnect(): Promise<ProLinkSnapshot> {
    this.simulatorActive = false;
    if (this.simBeatTimer) {
      clearInterval(this.simBeatTimer);
      this.simBeatTimer = null;
    }
    if (this.pendingStateTimer) {
      clearTimeout(this.pendingStateTimer);
      this.pendingStateTimer = null;
    }
    await this.safeTeardownNetwork();
    this.devices.clear();
    this.decks.clear();
    this.lastTrackKeyByDeck.clear();
    this.lastBeatByDeck.clear();
    this.lastDominantOnAirDeviceId = null;
    this.status = 'offline';
    this.error = null;
    this.emitStateNow();
    return this.getSnapshot();
  }

  getSnapshot(): ProLinkSnapshot {
    const decksObj: Record<number, ProLinkDeckState> = {};
    let masterBpm = 0;
    let onAirDeviceId: number | null = null;
    let nextCueDeviceId: number | null = null;
    let latestCueTs = -1;

    const sortedDecks = Array.from(this.decks.values()).sort(
      (a, b) => a.deviceId - b.deviceId
    );

    // Compute DJ Mixer output share across all active On-Air playing CDJs.
    // Falls back to playing CDJs when no Pro DJ Link mixer broadcasts isOnAir (e.g., analog mixer rigs).
    const onAirPlaying = sortedDecks.filter(
      (d) => d.isOnAir && d.isPlaying && d.faderPosition > 0.01
    );
    const anyOnAirFlag = sortedDecks.some((d) => d.isOnAir);
    const fallbackPlaying =
      onAirPlaying.length === 0 && !anyOnAirFlag
        ? sortedDecks.filter((d) => d.isPlaying && d.track !== null)
        : [];
    const activePool = onAirPlaying.length > 0 ? onAirPlaying : fallbackPlaying;
    const totalFader = activePool.reduce(
      (sum, d) => sum + Math.max(onAirPlaying.length > 0 ? d.faderPosition : 1, 0),
      0
    );

    const shareByDevice = new Map<number, number>();
    for (const d of activePool) {
      const weight = onAirPlaying.length > 0 ? Math.max(0, d.faderPosition) : 1;
      shareByDevice.set(d.deviceId, totalFader > 0 ? weight / totalFader : 0);
    }

    if (activePool.length === 1) {
      onAirDeviceId = activePool[0].deviceId;
    } else if (activePool.length > 1) {
      // Primary rule: highest DJ Mixer share (>50% or strictly highest fader wins).
      // Tie-breaker (e.g., equal 50/50 faders or binary On-Air DJMs):
      // prefer Master CDJ -> keep previously dominant CDJ to avoid flicker -> newest onAirSince.
      let maxShare = -1;
      for (const d of activePool) {
        const s = shareByDevice.get(d.deviceId) ?? 0;
        if (s > maxShare) maxShare = s;
      }
      const leaders = activePool.filter(
        (d) => maxShare - (shareByDevice.get(d.deviceId) ?? 0) <= 0.015
      );
      if (leaders.length === 1) {
        onAirDeviceId = leaders[0].deviceId;
      } else {
        const masterLeader = leaders.find((d) => d.isMaster);
        const prevLeader =
          this.lastDominantOnAirDeviceId !== null
            ? leaders.find((d) => d.deviceId === this.lastDominantOnAirDeviceId)
            : undefined;
        if (masterLeader) {
          onAirDeviceId = masterLeader.deviceId;
        } else if (prevLeader) {
          onAirDeviceId = prevLeader.deviceId;
        } else {
          leaders.sort((a, b) => (b.onAirSince ?? 0) - (a.onAirSince ?? 0));
          onAirDeviceId = leaders[0].deviceId;
        }
      }
    }

    this.lastDominantOnAirDeviceId = onAirDeviceId;

    for (const d of sortedDecks) {
      const mixerShare = Math.round((shareByDevice.get(d.deviceId) ?? 0) * 1000) / 1000;
      decksObj[d.deviceId] = { ...d, mixerShare };
      if (d.isMaster && d.effectiveBpm > 0) {
        masterBpm = d.effectiveBpm;
      }
      if (d.deviceId !== onAirDeviceId && d.track && (d.loadedAt ?? 0) >= latestCueTs) {
        latestCueTs = d.loadedAt ?? 0;
        nextCueDeviceId = d.deviceId;
      }
    }

    if (masterBpm === 0) {
      const anyPlaying = sortedDecks.find((d) => d.effectiveBpm > 0);
      masterBpm = anyPlaying?.effectiveBpm ?? 0;
    }

    return {
      status: this.status,
      error: this.error,
      selectedInterface: this.selectedInterface,
      selectedIp: this.selectedIp,
      vcdjId: this.vcdjId,
      vcdjSetting: this.vcdjSetting,
      passiveMode: this.passiveMode,
      devices: Array.from(this.devices.values()).sort((a, b) => a.id - b.id),
      decks: decksObj,
      masterBpm,
      onAirDeviceId,
      nextCueDeviceId,
      simulatorActive: this.simulatorActive,
    };
  }

  private emitStateThrottled(): void {
    const now = Date.now();
    if (now - this.lastStateEmitTs >= 85) {
      this.emitStateNow();
      return;
    }
    if (!this.pendingStateTimer) {
      this.pendingStateTimer = setTimeout(() => {
        this.pendingStateTimer = null;
        this.emitStateNow();
      }, 85);
    }
  }

  private emitStateNow(): void {
    this.lastStateEmitTs = Date.now();
    this.emit('state', this.getSnapshot());
  }
}

export const proLinkService = new ProLinkService();
