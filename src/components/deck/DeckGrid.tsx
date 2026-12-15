import React from 'react';
import { useVJStore } from '../../store/useVJStore';
import { DeckPanel } from './DeckPanel';
import type { DeckId } from '../../types/vj';

const ALL_DECKS: DeckId[] = ['A', 'B', 'C', 'D'];

export const DeckGrid: React.FC = () => {
  const viewMode = useVJStore((s) => s.viewMode);

  // All 4 decks remain mounted so switching between 2-Deck and 4-Deck never interrupts playback
  return (
    <div
      className={`grid gap-1.5 lg:gap-2.5 h-full min-h-0 ${
        viewMode === '2-deck'
          ? 'grid-cols-1 grid-rows-2'
          : 'grid-cols-2 grid-rows-2'
      }`}
    >
      {ALL_DECKS.map((deckId) => {
        const isHidden =
          viewMode === '2-deck' && (deckId === 'C' || deckId === 'D');
        return (
          <DeckPanel
            key={deckId}
            deckId={deckId}
            hidden={isHidden}
            layoutOrientation={viewMode === '2-deck' ? 'horizontal' : 'vertical'}
          />
        );
      })}
    </div>
  );
};
