import React, { useEffect, useState } from 'react';
import {
  midiManager,
  type MidiBindingMode,
  type MidiSnapshot,
} from '../../engine/MidiManager';

export function useMidiSnapshot(): MidiSnapshot {
  const [snap, setSnap] = useState<MidiSnapshot>(() => midiManager.getSnapshot());
  useEffect(() => midiManager.subscribe(setSnap), []);
  return snap;
}

interface MidiLearnableProps {
  target: string;
  preferredMode?: MidiBindingMode;
  className?: string;
  children: React.ReactNode;
}

/**
 * Wraps any VJ fader, knob, or button.
 * - Zero visual footprint when MIDI Learn is OFF.
 * - Displays a translucent neon overlay when MIDI Learn is ON; click to arm & twist/press physical MIDI control.
 * - Right-click clears custom binding on that control.
 */
export const MidiLearnable: React.FC<MidiLearnableProps> = ({
  target,
  preferredMode,
  className = '',
  children,
}) => {
  const snap = useMidiSnapshot();

  if (!snap.learnMode) {
    return <>{children}</>;
  }

  const isArmed = snap.armedTarget === target;
  const bindingLabel = midiManager.getBindingLabelForTarget(target);

  return (
    <div className={`relative ${className}`}>
      <div className="pointer-events-none contents">{children}</div>
      <button
        type="button"
        onMouseDown={(e) => {
          e.preventDefault();
          e.stopPropagation();
        }}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          midiManager.armLearnTarget(target, preferredMode);
        }}
        onContextMenu={(e) => {
          e.preventDefault();
          e.stopPropagation();
          midiManager.removeCustomMapping(target);
        }}
        title={
          isArmed
            ? `Waiting for MIDI input -> ${target}`
            : `MIDI Learn: ${target}${bindingLabel ? ` (${bindingLabel})` : ''} (Right-click to clear)`
        }
        className={`absolute inset-0 z-20 rounded flex items-center justify-center transition-all cursor-pointer backdrop-blur-[1px] ${
          isArmed
            ? 'bg-neon-amber/35 border-2 border-neon-amber text-white animate-pulse'
            : bindingLabel
            ? 'bg-neon-magenta/25 border border-neon-magenta/80 text-white hover:bg-neon-magenta/35'
            : 'bg-neon-cyan/20 border border-neon-cyan/70 text-white hover:bg-neon-cyan/35'
        }`}
      >
        <span className="px-1 py-0.2 rounded bg-black/75 text-[9px] font-mono font-bold leading-tight truncate max-w-full">
          {isArmed ? 'WAIT...' : bindingLabel || 'MIDI'}
        </span>
      </button>
    </div>
  );
};
