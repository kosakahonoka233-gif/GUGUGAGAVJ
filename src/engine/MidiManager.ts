import { useVJStore } from '../store/useVJStore';
import { customFxManager } from './CustomFxManager';
import type { DeckFilters, DeckId } from '../types/vj';
import korgNanoKontrol2 from '../presets/midi/korg-nanokontrol2.json';
import akaiMidimix from '../presets/midi/akai-midimix.json';
import numarkDj2go2 from '../presets/midi/numark-dj2go2-touch.json';
import akaiLpd8 from '../presets/midi/akai-lpd8.json';

export type MidiMsgType = 'cc' | 'note';
export type MidiBindingMode = 'absolute' | 'relative' | 'toggle' | 'momentary' | 'trigger';

export interface MidiMapping {
  channel: number; // 1..16
  type: MidiMsgType;
  number: number; // 0..127
  target: string;
  mode: MidiBindingMode;
  momentaryValue?: number;
  stepSeconds?: number;
  ledFeedback?: boolean;
  deviceName?: string; // Optional device filter for custom bindings
}

export interface MidiPreset {
  id: string;
  name: string;
  matchRegex: string;
  description: string;
  mappings: MidiMapping[];
}

export interface ConnectedMidiDevice {
  id: string;
  name: string;
  manufacturer: string;
  matchedPresetId: string | null;
  matchedPresetName: string | null;
  hasOutput: boolean;
}

export interface MidiActivityEvent {
  deviceName: string;
  channel: number;
  type: MidiMsgType;
  number: number;
  value: number;
  target: string | null;
  timestamp: number;
}

export interface MidiSnapshot {
  supported: boolean;
  initialized: boolean;
  error: string | null;
  devices: ConnectedMidiDevice[];
  learnMode: boolean;
  armedTarget: string | null;
  customMappings: MidiMapping[];
  lastActivity: MidiActivityEvent | null;
  ledLogCount: number;
  jogSensitivity: number;
}

export const FACTORY_MIDI_PRESETS: MidiPreset[] = [
  korgNanoKontrol2 as MidiPreset,
  akaiMidimix as MidiPreset,
  numarkDj2go2 as MidiPreset,
  akaiLpd8 as MidiPreset,
];

const CUSTOM_STORAGE_KEY = 'gugugaga-vj-midi-custom-v1';
const JOG_SENS_STORAGE_KEY = 'gugugaga-vj-midi-jog-sens-v1';
const PLAYBACK_RATE_STEPS = [0.5, 0.75, 1.0, 1.25, 1.5, 2.0];

function snapPlaybackRate(rate: number): number {
  let best = PLAYBACK_RATE_STEPS[2];
  let bestDist = Infinity;
  for (const step of PLAYBACK_RATE_STEPS) {
    const d = Math.abs(rate - step);
    if (d < bestDist) {
      bestDist = d;
      best = step;
    }
  }
  return best;
}

const BOOLEAN_TARGETS = new Set([
  'master.blackout',
  'master.fx.invert',
  'deck.A.cue',
  'deck.B.cue',
  'deck.C.cue',
  'deck.D.cue',
  'deck.A.mute',
  'deck.B.mute',
  'deck.C.mute',
  'deck.D.mute',
  'deck.A.visualMute',
  'deck.B.visualMute',
  'deck.C.visualMute',
  'deck.D.visualMute',
  'deck.A.play',
  'deck.B.play',
  'deck.C.play',
  'deck.D.play',
  'deck.A.loop',
  'deck.B.loop',
  'deck.C.loop',
  'deck.D.loop',
  'deck.A.fx.invert',
  'deck.B.fx.invert',
  'deck.C.fx.invert',
  'deck.D.fx.invert',
]);

function parseCustomFxTarget(target: string): { fxId: string; paramName: string } | null {
  if (!target.startsWith('customFx.')) return null;
  const rest = target.slice('customFx.'.length);
  const dotIdx = rest.indexOf('.');
  if (dotIdx <= 0 || dotIdx >= rest.length - 1) return null;
  return {
    fxId: rest.slice(0, dotIdx),
    paramName: rest.slice(dotIdx + 1),
  };
}

function inferDefaultMode(target: string, msgType: MidiMsgType): MidiBindingMode {
  if (target === 'master.autoTransition') return 'trigger';
  if (target.endsWith('.playbackRate')) return msgType === 'note' ? 'trigger' : 'absolute';
  if (target.endsWith('.scrub')) return 'relative';
  const cfx = parseCustomFxTarget(target);
  if (cfx) {
    if (cfx.paramName === 'enabled') return 'toggle';
    const def = customFxManager.getParamDefs(cfx.fxId).find((d) => d.name === cfx.paramName);
    if (def?.type === 'bool') return 'toggle';
    return msgType === 'note' ? 'momentary' : 'absolute';
  }
  if (BOOLEAN_TARGETS.has(target)) return 'toggle';
  if (msgType === 'note') return 'momentary';
  return 'absolute';
}

function normalizeMidiBaseName(name: string): string {
  return name
    .toLowerCase()
    .replace(/\b(slider\/knob|ctrl|midiin\d*|midiout\d*|in|out)\b/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function isSameMidiDevice(a: string, b: string): boolean {
  const al = a.toLowerCase();
  const bl = b.toLowerCase();
  if (al === bl) return true;
  const an = normalizeMidiBaseName(a);
  const bn = normalizeMidiBaseName(b);
  if (an && bn && (an === bn || an.includes(bn) || bn.includes(an))) return true;
  const pa = matchFactoryPreset(a);
  const pb = matchFactoryPreset(b);
  return Boolean(pa && pb && pa.id === pb.id);
}

function matchFactoryPreset(deviceName: string): MidiPreset | null {
  for (const preset of FACTORY_MIDI_PRESETS) {
    try {
      if (new RegExp(preset.matchRegex, 'i').test(deviceName)) {
        return preset;
      }
    } catch {
      // Ignore invalid regex
    }
  }
  return null;
}

type ScrubListener = (deckId: DeckId, deltaSeconds: number) => void;
type StateListener = (snapshot: MidiSnapshot) => void;

class MidiManagerService {
  private access: MIDIAccess | null = null;
  private supported = typeof navigator !== 'undefined' && typeof navigator.requestMIDIAccess === 'function';
  private initialized = false;
  private error: string | null = null;

  private boundInputs = new Map<string, MIDIInput>();
  private devices = new Map<string, ConnectedMidiDevice>();
  private devicePresetOverride = new Map<string, string | null>();
  private customMappings: MidiMapping[] = [];

  private learnMode = false;
  private armedTarget: string | null = null;
  private armedPreferredMode: MidiBindingMode | undefined = undefined;
  private lastActivity: MidiActivityEvent | null = null;

  // Saved pre-mute opacities for visualMute toggle and pre-momentary values
  private savedVisualOpacity: Record<DeckId, number> = { A: 1, B: 1, C: 1, D: 1 };
  private momentarySnapshots = new Map<string, number | boolean>();
  private lastLedSent = new Map<string, number>();
  private ledLogCount = 0;
  private jogSensitivity = 1.0;

  private scrubListeners = new Set<ScrubListener>();
  private stateListeners = new Set<StateListener>();
  private storeUnsubscribe: (() => void) | null = null;
  private customFxUnsubscribe: (() => void) | null = null;
  private autoTransRaf: number | null = null;

  constructor() {
    this.customMappings = this.loadCustomMappings();
    this.jogSensitivity = this.loadJogSensitivity();
  }

  private loadJogSensitivity(): number {
    try {
      const raw = localStorage.getItem(JOG_SENS_STORAGE_KEY);
      if (!raw) return 1.0;
      const n = Number(raw);
      return Number.isFinite(n) ? Math.max(0.1, Math.min(3.0, n)) : 1.0;
    } catch {
      return 1.0;
    }
  }

  setJogSensitivity(value: number): void {
    const clamped = Math.round(Math.max(0.1, Math.min(3.0, value)) * 100) / 100;
    this.jogSensitivity = clamped;
    try {
      localStorage.setItem(JOG_SENS_STORAGE_KEY, String(clamped));
    } catch {
      // Ignore storage quota errors
    }
    this.emitState();
  }

  private loadCustomMappings(): MidiMapping[] {
    try {
      const raw = localStorage.getItem(CUSTOM_STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as MidiMapping[]) : [];
    } catch {
      return [];
    }
  }

  private saveCustomMappings(): void {
    try {
      localStorage.setItem(CUSTOM_STORAGE_KEY, JSON.stringify(this.customMappings));
    } catch {
      // Ignore storage quota errors
    }
  }

  async init(): Promise<void> {
    if (this.initialized) return;
    if (!this.supported) {
      this.error = 'Web MIDI API is not supported in this environment.';
      this.emitState();
      return;
    }

    try {
      const access = await navigator.requestMIDIAccess({ sysex: false });
      this.access = access;
      this.initialized = true;
      this.error = null;

      access.onstatechange = () => {
        this.refreshDevices();
      };

      this.storeUnsubscribe = useVJStore.subscribe(() => {
        this.syncAllOutputsLed();
      });
      this.customFxUnsubscribe = customFxManager.subscribe(() => {
        this.syncAllOutputsLed();
      });

      this.refreshDevices();
    } catch (err) {
      this.error = err instanceof Error ? err.message : 'Failed to access Web MIDI devices.';
      this.emitState();
    }
  }

  private refreshDevices(): void {
    if (!this.access) return;

    // Detach removed inputs
    const liveInputIds = new Set<string>();
    this.access.inputs.forEach((input) => {
      if (input.state === 'connected') {
        liveInputIds.add(input.id);
      }
    });

    for (const [id, input] of this.boundInputs.entries()) {
      if (!liveInputIds.has(id)) {
        input.onmidimessage = null;
        this.boundInputs.delete(id);
      }
    }

    // Build connected output list for bidirectional LED sync (supports Windows split In/Out port names)
    const connectedOutputNames: string[] = [];
    this.access.outputs.forEach((out) => {
      if (out.state === 'connected' && out.name) {
        connectedOutputNames.push(out.name);
      }
    });

    this.devices.clear();
    this.access.inputs.forEach((input) => {
      if (input.state !== 'connected') return;
      const devName = input.name || `MIDI Device ${input.id}`;

      if (!this.boundInputs.has(input.id)) {
        input.onmidimessage = (evt: MIDIMessageEvent) => {
          this.handleMidiMessage(input, evt);
        };
        this.boundInputs.set(input.id, input);
      }

      const overridePresetId = this.devicePresetOverride.get(input.id);
      const preset =
        overridePresetId !== undefined
          ? FACTORY_MIDI_PRESETS.find((p) => p.id === overridePresetId) ?? null
          : matchFactoryPreset(devName);

      this.devices.set(input.id, {
        id: input.id,
        name: devName,
        manufacturer: input.manufacturer || '',
        matchedPresetId: preset?.id ?? null,
        matchedPresetName: preset?.name ?? null,
        hasOutput: connectedOutputNames.some((outName) => isSameMidiDevice(devName, outName)),
      });
    });

    // Clear LED cache on topology change so freshly plugged controllers light up accurately
    this.lastLedSent.clear();
    this.syncAllOutputsLed();
    this.emitState();
  }

  setDevicePreset(deviceId: string, presetId: string | null): void {
    this.devicePresetOverride.set(deviceId, presetId);
    this.refreshDevices();
  }

  private handleMidiMessage(input: MIDIInput, evt: MIDIMessageEvent): void {
    const data = evt.data;
    if (!data || data.length < 2) return;
    const status = data[0];
    const msgKind = status & 0xf0;
    const channel = (status & 0x0f) + 1; // 1..16
    const number = data[1];
    const value = data.length > 2 ? data[2] : 0;

    let type: MidiMsgType | null = null;
    let normalizedVal = value;
    if (msgKind === 0xb0) {
      type = 'cc';
    } else if (msgKind === 0x90) {
      type = 'note';
      normalizedVal = value; // velocity 0 == note off
    } else if (msgKind === 0x80) {
      type = 'note';
      normalizedVal = 0;
    } else {
      return;
    }

    const dev = this.devices.get(input.id);
    const deviceName = dev?.name || input.name || 'MIDI';
    const presetId = dev?.matchedPresetId ?? null;
    this.processIncoming(deviceName, presetId, channel, type, number, normalizedVal);
  }

  /**
   * Public simulator hook: lets users test presets, MIDI Learn, momentary FX,
   * relative scrubbing, and LED feedback without physical hardware attached.
   */
  simulateMidiMessage(
    channel: number,
    type: MidiMsgType,
    number: number,
    value: number,
    presetId: string | null = null,
    deviceName = 'Virtual MIDI Test'
  ): void {
    this.processIncoming(deviceName, presetId, channel, type, number, value);
  }

  private processIncoming(
    deviceName: string,
    presetId: string | null,
    channel: number,
    type: MidiMsgType,
    number: number,
    value: number
  ): void {
    // 1. MIDI Learn Capture Path
    if (this.learnMode && this.armedTarget) {
      // Ignore note-off release while learning a button/pad
      if (type === 'note' && value === 0) return;

      const target = this.armedTarget;
      const mode = this.armedPreferredMode ?? inferDefaultMode(target, type);
      const boundDeviceName = deviceName === 'Virtual MIDI Test' ? undefined : deviceName;
      const newBinding: MidiMapping = {
        channel,
        type,
        number,
        target,
        mode,
        momentaryValue: mode === 'momentary' ? 0.85 : undefined,
        stepSeconds: mode === 'relative' ? 0.4 : undefined,
        ledFeedback:
          BOOLEAN_TARGETS.has(target) || mode === 'momentary' || mode === 'trigger',
        deviceName: boundDeviceName,
      };

      // Replace prior custom binding on the same target or same physical control on the same device
      this.customMappings = this.customMappings.filter(
        (m) =>
          m.target !== target &&
          !(
            m.channel === channel &&
            m.type === type &&
            m.number === number &&
            (!m.deviceName || !boundDeviceName || isSameMidiDevice(m.deviceName, boundDeviceName))
          )
      );
      this.customMappings.push(newBinding);
      this.saveCustomMappings();

      this.armedTarget = null;
      this.armedPreferredMode = undefined;
      this.lastActivity = {
        deviceName,
        channel,
        type,
        number,
        value,
        target,
        timestamp: Date.now(),
      };
      this.syncAllOutputsLed();
      this.emitState();
      return;
    }

    // 2. Normal Execution Path: Custom bindings take precedence over Factory Preset
    // Prefer device-specific custom bindings first, then global (deviceName undefined) custom bindings.
    const matchedMappings: MidiMapping[] = [];

    const customHit =
      this.customMappings.find(
        (m) =>
          m.channel === channel &&
          m.type === type &&
          m.number === number &&
          Boolean(m.deviceName) &&
          isSameMidiDevice(m.deviceName!, deviceName)
      ) ??
      this.customMappings.find(
        (m) =>
          m.channel === channel &&
          m.type === type &&
          m.number === number &&
          !m.deviceName
      );
    if (customHit) {
      matchedMappings.push(customHit);
    } else if (presetId) {
      const preset = FACTORY_MIDI_PRESETS.find((p) => p.id === presetId);
      if (preset) {
        for (const m of preset.mappings) {
          if (m.channel === channel && m.type === type && m.number === number) {
            matchedMappings.push(m);
          }
        }
      }
    }

    for (const mapping of matchedMappings) {
      this.executeMapping(mapping, value);
    }

    this.lastActivity = {
      deviceName,
      channel,
      type,
      number,
      value,
      target: matchedMappings[0]?.target ?? null,
      timestamp: Date.now(),
    };
    this.emitState();
  }

  private executeMapping(mapping: MidiMapping, rawValue: number): void {
    const store = useVJStore.getState();
    const norm = Math.max(0, Math.min(1, rawValue / 127));
    const { target, mode } = mapping;

    // Relative encoder scrubbing / playback rate stepping
    if (mode === 'relative' && target.endsWith('.scrub')) {
      const deckId = target.split('.')[1] as DeckId;
      if (rawValue === 0) return;
      const rawSteps = rawValue <= 63 ? rawValue : -(128 - rawValue);
      // Soft-clamp velocity spikes (high-res platters like DJ2GO2 Touch emit 300-600 ticks/rev)
      const dampedSteps = Math.sign(rawSteps) * Math.min(Math.abs(rawSteps), 4);
      const baseStep = mapping.stepSeconds ?? 0.03;
      const deltaSec = dampedSteps * baseStep * this.jogSensitivity;
      for (const listener of this.scrubListeners) {
        listener(deckId, deltaSec);
      }
      return;
    }
    if (mode === 'relative' && target.endsWith('.playbackRate')) {
      const deckId = target.split('.')[1] as DeckId;
      if (rawValue === 0) return;
      const dir = rawValue <= 63 ? 1 : -1;
      const cur = store.decks[deckId]?.playbackRate ?? 1.0;
      const curIdx = Math.max(0, PLAYBACK_RATE_STEPS.indexOf(snapPlaybackRate(cur)));
      const nextIdx = Math.max(0, Math.min(PLAYBACK_RATE_STEPS.length - 1, curIdx + dir));
      store.setDeckPlaybackRate(deckId, PLAYBACK_RATE_STEPS[nextIdx]);
      return;
    }

    // One-shot Trigger (e.g., Auto-Transition, or cycling Deck Playback Rate via Note/Pad)
    if (mode === 'trigger') {
      if (rawValue > 0 && target === 'master.autoTransition') {
        this.runAutoTransition();
      } else if (rawValue > 0 && target.endsWith('.playbackRate')) {
        const deckId = target.split('.')[1] as DeckId;
        const cur = store.decks[deckId]?.playbackRate ?? 1.0;
        const curIdx = Math.max(0, PLAYBACK_RATE_STEPS.indexOf(snapPlaybackRate(cur)));
        const nextIdx = (curIdx + 1) % PLAYBACK_RATE_STEPS.length;
        store.setDeckPlaybackRate(deckId, PLAYBACK_RATE_STEPS[nextIdx]);
      }
      return;
    }

    // Momentary Hold-to-Engage FX (press > 0 activates, release === 0 restores prior value!)
    if (mode === 'momentary') {
      const snapKey = `${mapping.channel}:${mapping.type}:${mapping.number}:${target}`;
      if (rawValue > 0) {
        if (!this.momentarySnapshots.has(snapKey)) {
          this.momentarySnapshots.set(snapKey, this.readTargetValue(target));
        }
        if (BOOLEAN_TARGETS.has(target)) {
          this.writeBooleanTarget(target, true);
        } else {
          this.writeNumericTarget(target, mapping.momentaryValue ?? 0.85);
        }
      } else {
        const prev = this.momentarySnapshots.get(snapKey);
        this.momentarySnapshots.delete(snapKey);
        if (BOOLEAN_TARGETS.has(target)) {
          this.writeBooleanTarget(target, Boolean(prev));
        } else {
          this.writeRawNumericTarget(target, typeof prev === 'number' ? prev : 0);
        }
      }
      return;
    }

    // Toggle Button (fires on press >= 64 for CC buttons or velocity > 0 for Note buttons)
    if (mode === 'toggle') {
      const isPress = mapping.type === 'cc' ? rawValue >= 64 : rawValue > 0;
      if (!isPress) return;
      if (target.endsWith('.playbackRate')) {
        const deckId = target.split('.')[1] as DeckId;
        const cur = store.decks[deckId]?.playbackRate ?? 1.0;
        const curIdx = Math.max(0, PLAYBACK_RATE_STEPS.indexOf(snapPlaybackRate(cur)));
        const nextIdx = (curIdx + 1) % PLAYBACK_RATE_STEPS.length;
        store.setDeckPlaybackRate(deckId, PLAYBACK_RATE_STEPS[nextIdx]);
        return;
      }
      const cur = Boolean(this.readTargetValue(target));
      this.writeBooleanTarget(target, !cur);
      return;
    }

    // Absolute Fader / Knob (0..127 -> target parameter range)
    if (target === 'master.crossfader') {
      store.setCrossfader(norm);
    } else if (target === 'master.opacity') {
      store.setMasterOpacity(norm);
    } else {
      this.writeNumericTarget(target, norm);
    }
  }

  private readTargetValue(target: string): number | boolean {
    const { decks, master } = useVJStore.getState();
    if (target === 'master.blackout') return master.blackout;
    if (target === 'master.opacity') return master.masterOpacity;
    if (target === 'master.crossfader') return master.crossfader;
    if (target.startsWith('master.fx.')) {
      const key = target.slice('master.fx.'.length) as keyof DeckFilters;
      return master.activeFilters[key];
    }

    const cfx = parseCustomFxTarget(target);
    if (cfx) {
      if (cfx.paramName === 'enabled') {
        return customFxManager.isFilterEnabled(cfx.fxId);
      }
      const val = customFxManager.getParamValue(cfx.fxId, cfx.paramName);
      if (typeof val === 'boolean' || typeof val === 'number') return val;
      return 0;
    }

    const parts = target.split('.');
    if (parts[0] === 'deck' && parts.length >= 3) {
      const deckId = parts[1] as DeckId;
      const deck = decks[deckId];
      if (!deck) return 0;
      if (parts[2] === 'opacity') return deck.opacity;
      if (parts[2] === 'gain') return deck.audio.gain;
      if (parts[2] === 'cue') return deck.audio.cueEnabled;
      if (parts[2] === 'mute') return deck.audio.muted;
      if (parts[2] === 'visualMute') return deck.opacity <= 0.001;
      if (parts[2] === 'play') return deck.isPlaying;
      if (parts[2] === 'loop') return deck.isLooping;
      if (parts[2] === 'playbackRate') return deck.playbackRate;
      if (parts[2] === 'rotation') return deck.transform.rotation;
      if (parts[2] === 'scale') return deck.transform.scale;
      if (parts[2] === 'fx' && parts[3]) {
        const fxKey = parts[3] as keyof DeckFilters;
        return deck.filters[fxKey];
      }
    }
    return 0;
  }

  private writeBooleanTarget(target: string, active: boolean): void {
    const store = useVJStore.getState();
    if (target === 'master.blackout') {
      if (store.master.blackout !== active) store.toggleBlackout();
      return;
    }
    if (target === 'master.fx.invert') {
      store.setMasterFilter('invert', active);
      return;
    }
    const cfx = parseCustomFxTarget(target);
    if (cfx) {
      if (cfx.paramName === 'enabled') {
        customFxManager.toggleFilterEnabled(cfx.fxId, active);
      } else {
        customFxManager.setParamValue(cfx.fxId, cfx.paramName, active);
      }
      return;
    }
    const parts = target.split('.');
    if (parts[0] === 'deck' && parts.length >= 3) {
      const deckId = parts[1] as DeckId;
      const deck = store.decks[deckId];
      if (!deck) return;
      if (parts[2] === 'cue' && deck.audio.cueEnabled !== active) {
        store.toggleDeckCue(deckId);
      } else if (parts[2] === 'mute' && deck.audio.muted !== active) {
        store.toggleDeckMute(deckId);
      } else if (parts[2] === 'visualMute') {
        if (active) {
          if (deck.opacity > 0.01) this.savedVisualOpacity[deckId] = deck.opacity;
          store.setDeckOpacity(deckId, 0);
        } else {
          store.setDeckOpacity(deckId, Math.max(0.25, this.savedVisualOpacity[deckId] || 1));
        }
      } else if (parts[2] === 'play' && deck.isPlaying !== active) {
        store.toggleDeckPlay(deckId);
      } else if (parts[2] === 'loop' && deck.isLooping !== active) {
        store.toggleDeckLoop(deckId);
      } else if (parts[2] === 'fx' && parts[3] === 'invert') {
        store.setDeckFilter(deckId, 'invert', active);
      }
    }
  }

  private writeNumericTarget(target: string, norm01: number): void {
    const store = useVJStore.getState();
    const clamped = Math.max(0, Math.min(1, norm01));

    if (target === 'master.opacity') {
      store.setMasterOpacity(clamped);
      return;
    }
    if (target === 'master.crossfader') {
      store.setCrossfader(clamped);
      return;
    }
    if (target.startsWith('master.fx.')) {
      const key = target.slice('master.fx.'.length) as keyof DeckFilters;
      if (key === 'invert') {
        store.setMasterFilter('invert', clamped >= 0.5);
      } else if (key === 'hue') {
        store.setMasterFilter('hue', clamped * 360 - 180);
      } else if (key === 'saturation') {
        store.setMasterFilter('saturation', clamped * 2);
      } else if (key === 'contrast') {
        store.setMasterFilter('contrast', 0.2 + clamped * 1.8);
      } else {
        store.setMasterFilter(key, clamped);
      }
      return;
    }

    const cfx = parseCustomFxTarget(target);
    if (cfx) {
      customFxManager.setNormalizedParam(cfx.fxId, cfx.paramName, clamped);
      return;
    }

    const parts = target.split('.');
    if (parts[0] === 'deck' && parts.length >= 3) {
      const deckId = parts[1] as DeckId;
      if (parts[2] === 'opacity') {
        store.setDeckOpacity(deckId, clamped);
      } else if (parts[2] === 'playbackRate') {
        const idx = Math.round(clamped * (PLAYBACK_RATE_STEPS.length - 1));
        store.setDeckPlaybackRate(deckId, PLAYBACK_RATE_STEPS[idx]);
      } else if (parts[2] === 'gain') {
        store.setDeckGain(deckId, clamped * 1.5);
      } else if (parts[2] === 'rotation') {
        store.setDeckTransform(deckId, { rotation: Math.round(clamped * 360 - 180) });
      } else if (parts[2] === 'scale') {
        store.setDeckTransform(deckId, { scale: 0.2 + clamped * 2.8 });
      } else if (parts[2] === 'fx' && parts[3]) {
        const fxKey = parts[3] as keyof DeckFilters;
        if (fxKey === 'invert') {
          store.setDeckFilter(deckId, 'invert', clamped >= 0.5);
        } else if (fxKey === 'hue') {
          store.setDeckFilter(deckId, 'hue', clamped * 360 - 180);
        } else if (fxKey === 'saturation') {
          store.setDeckFilter(deckId, 'saturation', clamped * 2);
        } else if (fxKey === 'contrast') {
          store.setDeckFilter(deckId, 'contrast', 0.2 + clamped * 1.8);
        } else {
          store.setDeckFilter(deckId, fxKey, clamped);
        }
      }
    }
  }

  private writeRawNumericTarget(target: string, rawVal: number): void {
    const store = useVJStore.getState();
    if (target === 'master.opacity') {
      store.setMasterOpacity(Math.max(0, Math.min(1, rawVal)));
      return;
    }
    if (target === 'master.crossfader') {
      store.setCrossfader(Math.max(0, Math.min(1, rawVal)));
      return;
    }
    if (target.startsWith('master.fx.')) {
      const key = target.slice('master.fx.'.length) as keyof DeckFilters;
      if (key === 'invert') {
        store.setMasterFilter('invert', rawVal >= 0.5);
      } else {
        store.setMasterFilter(key, rawVal);
      }
      return;
    }
    const cfxRaw = parseCustomFxTarget(target);
    if (cfxRaw) {
      if (cfxRaw.paramName === 'enabled') {
        customFxManager.toggleFilterEnabled(cfxRaw.fxId, rawVal >= 0.5);
      } else {
        const def = customFxManager
          .getParamDefs(cfxRaw.fxId)
          .find((d) => d.name === cfxRaw.paramName);
        if (def?.type === 'bool') {
          customFxManager.setParamValue(cfxRaw.fxId, cfxRaw.paramName, rawVal >= 0.5);
        } else {
          customFxManager.setParamValue(cfxRaw.fxId, cfxRaw.paramName, rawVal);
        }
      }
      return;
    }
    const parts = target.split('.');
    if (parts[0] === 'deck' && parts.length >= 3) {
      const deckId = parts[1] as DeckId;
      if (parts[2] === 'opacity') {
        store.setDeckOpacity(deckId, Math.max(0, Math.min(1, rawVal)));
      } else if (parts[2] === 'playbackRate') {
        store.setDeckPlaybackRate(deckId, snapPlaybackRate(rawVal));
      } else if (parts[2] === 'gain') {
        store.setDeckGain(deckId, Math.max(0, Math.min(1.5, rawVal)));
      } else if (parts[2] === 'rotation') {
        store.setDeckTransform(deckId, { rotation: Math.round(rawVal) });
      } else if (parts[2] === 'scale') {
        store.setDeckTransform(deckId, { scale: Math.max(0.2, Math.min(3, rawVal)) });
      } else if (parts[2] === 'fx' && parts[3]) {
        const fxKey = parts[3] as keyof DeckFilters;
        if (fxKey === 'invert') {
          store.setDeckFilter(deckId, 'invert', rawVal >= 0.5);
        } else {
          store.setDeckFilter(deckId, fxKey, rawVal);
        }
      }
    }
  }

  private runAutoTransition(): void {
    if (this.autoTransRaf !== null) cancelAnimationFrame(this.autoTransRaf);
    const store = useVJStore.getState();
    const { crossfader, crossfaderLeft, crossfaderRight } = store.master;
    if (store.decks[crossfaderLeft].opacity < 0.05) store.setDeckOpacity(crossfaderLeft, 1);
    if (store.decks[crossfaderRight].opacity < 0.05) store.setDeckOpacity(crossfaderRight, 1);

    const startVal = crossfader;
    const targetVal = startVal < 0.5 ? 1 : 0;
    const durationMs = 650;
    const startTs = performance.now();

    const step = (now: number) => {
      const progress = Math.min(1, (now - startTs) / durationMs);
      const eased =
        progress < 0.5
          ? 4 * progress * progress * progress
          : 1 - Math.pow(-2 * progress + 2, 3) / 2;
      useVJStore.getState().setCrossfader(startVal + (targetVal - startVal) * eased);
      if (progress < 1) {
        this.autoTransRaf = requestAnimationFrame(step);
      } else {
        this.autoTransRaf = null;
      }
    };
    this.autoTransRaf = requestAnimationFrame(step);
  }

  private isTargetLedActive(target: string): boolean {
    const val = this.readTargetValue(target);
    if (typeof val === 'boolean') return val;
    if (target.endsWith('.hue')) return Math.abs(val) > 5;
    if (target.endsWith('.playbackRate')) return Math.abs(val - 1.0) > 0.01;
    if (target.endsWith('.saturation') || target.endsWith('.contrast')) {
      return Math.abs(val - 1) > 0.05;
    }
    return val > 0.05;
  }

  /**
   * Bidirectional MIDIOutput LED Feedback:
   * Sends 127 (LED ON) when Mute / Cue / Blackout / FX is active, 0 (LED OFF) otherwise.
   */
  syncAllOutputsLed(): void {
    if (!this.access) return;
    let sentAny = false;

    this.access.outputs.forEach((output) => {
      if (output.state !== 'connected') return;
      const outName = output.name || '';
      const matchedDev = Array.from(this.devices.values()).find((d) =>
        isSameMidiDevice(d.name, outName)
      );
      const preset = matchedDev?.matchedPresetId
        ? FACTORY_MIDI_PRESETS.find((p) => p.id === matchedDev.matchedPresetId)
        : matchFactoryPreset(outName);

      const ledMappings: MidiMapping[] = [
        ...(preset?.mappings.filter((m) => m.ledFeedback) ?? []),
        ...this.customMappings.filter(
          (m) =>
            m.ledFeedback &&
            (!m.deviceName || isSameMidiDevice(m.deviceName, outName))
        ),
      ];

      for (const m of ledMappings) {
        const active = this.isTargetLedActive(m.target);
        const ledVal = active ? 127 : 0;
        const cacheKey = `${output.id}:${m.type}:${m.channel}:${m.number}`;
        if (this.lastLedSent.get(cacheKey) === ledVal) continue;

        const chNibble = Math.max(0, Math.min(15, m.channel - 1));
        const statusByte = (m.type === 'note' ? 0x90 : 0xb0) | chNibble;
        try {
          output.send([statusByte, m.number & 0x7f, ledVal]);
          this.lastLedSent.set(cacheKey, ledVal);
          this.ledLogCount++;
          sentAny = true;
        } catch {
          // Ignore transient disconnect write error
        }
      }
    });

    if (sentAny) {
      this.emitState();
    }
  }

  // --- MIDI Learn & Custom Config API ---
  setLearnMode(enabled: boolean): void {
    this.learnMode = enabled;
    if (!enabled) {
      this.armedTarget = null;
      this.armedPreferredMode = undefined;
    }
    this.emitState();
  }

  toggleLearnMode(): void {
    this.setLearnMode(!this.learnMode);
  }

  armLearnTarget(target: string, preferredMode?: MidiBindingMode): void {
    if (!this.learnMode) this.learnMode = true;
    this.armedTarget = this.armedTarget === target ? null : target;
    this.armedPreferredMode = this.armedTarget ? preferredMode : undefined;
    this.emitState();
  }

  getBindingLabelForTarget(target: string): string | null {
    const custom = this.customMappings.find((m) => m.target === target);
    if (custom) {
      return `Ch${custom.channel} ${custom.type === 'cc' ? 'CC' : 'N'}${custom.number}`;
    }
    for (const dev of this.devices.values()) {
      if (!dev.matchedPresetId) continue;
      const preset = FACTORY_MIDI_PRESETS.find((p) => p.id === dev.matchedPresetId);
      const hit = preset?.mappings.find((m) => m.target === target);
      if (hit) {
        return `Ch${hit.channel} ${hit.type === 'cc' ? 'CC' : 'N'}${hit.number}`;
      }
    }
    return null;
  }

  removeCustomMapping(target: string): void {
    this.customMappings = this.customMappings.filter((m) => m.target !== target);
    this.saveCustomMappings();
    this.lastLedSent.clear();
    this.syncAllOutputsLed();
    this.emitState();
  }

  clearCustomMappings(): void {
    this.customMappings = [];
    this.saveCustomMappings();
    this.lastLedSent.clear();
    this.syncAllOutputsLed();
    this.emitState();
  }

  exportCustomMappingsJson(): string {
    return JSON.stringify(
      {
        name: 'GUGUGAGAVJ Custom MIDI Mapping',
        version: 1,
        mappings: this.customMappings,
      },
      null,
      2
    );
  }

  importCustomMappingsJson(raw: string): number {
    const parsed = JSON.parse(raw) as { mappings?: MidiMapping[] } | MidiMapping[];
    const list = Array.isArray(parsed) ? parsed : parsed.mappings;
    if (!Array.isArray(list)) {
      throw new Error('Invalid MIDI preset JSON: missing "mappings" array.');
    }
    const valid = list.filter(
      (m) =>
        m &&
        typeof m.channel === 'number' &&
        (m.type === 'cc' || m.type === 'note') &&
        typeof m.number === 'number' &&
        typeof m.target === 'string'
    );
    this.customMappings = valid;
    this.saveCustomMappings();
    this.lastLedSent.clear();
    this.syncAllOutputsLed();
    this.emitState();
    return valid.length;
  }

  onScrub(listener: ScrubListener): () => void {
    this.scrubListeners.add(listener);
    return () => this.scrubListeners.delete(listener);
  }

  subscribe(listener: StateListener): () => void {
    this.stateListeners.add(listener);
    listener(this.getSnapshot());
    return () => this.stateListeners.delete(listener);
  }

  getSnapshot(): MidiSnapshot {
    return {
      supported: this.supported,
      initialized: this.initialized,
      error: this.error,
      devices: Array.from(this.devices.values()),
      learnMode: this.learnMode,
      armedTarget: this.armedTarget,
      customMappings: [...this.customMappings],
      lastActivity: this.lastActivity,
      ledLogCount: this.ledLogCount,
      jogSensitivity: this.jogSensitivity,
    };
  }

  private emitState(): void {
    const snap = this.getSnapshot();
    for (const listener of this.stateListeners) {
      listener(snap);
    }
  }

  destroy(): void {
    this.storeUnsubscribe?.();
    this.storeUnsubscribe = null;
    this.customFxUnsubscribe?.();
    this.customFxUnsubscribe = null;
    for (const input of this.boundInputs.values()) {
      input.onmidimessage = null;
    }
    this.boundInputs.clear();
    if (this.autoTransRaf !== null) {
      cancelAnimationFrame(this.autoTransRaf);
      this.autoTransRaf = null;
    }
  }
}

export const midiManager = new MidiManagerService();
