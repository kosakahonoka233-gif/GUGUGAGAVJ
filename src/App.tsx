import React, { useEffect, useRef, useState } from 'react';
import { TopToolbar } from './components/layout/TopToolbar';
import {
  FirstRunNoticeModal,
  hasAcceptedFirstRunNotice,
} from './components/layout/FirstRunNoticeModal';
import { LocalClipMatcherWindow } from './components/clipmatcher/LocalClipMatcherWindow';
import { DeckGrid } from './components/deck/DeckGrid';
import { MasterMonitor } from './components/master/MasterMonitor';
import { MasterConsole } from './components/master/MasterConsole';
import { ShazamWindow } from './components/shazam/ShazamWindow';
import { ImageLayersWindow } from './components/layers/ImageLayersWindow';
import { OutputReceiver } from './engine/outputSync';
import { midiManager } from './engine/MidiManager';
import { trackSenseManager } from './engine/TrackSenseManager';
import { customFxManager } from './engine/CustomFxManager';
import { StageOverlayLayer } from './components/master/StageOverlayLayer';

const OutputWindowView: React.FC = () => {
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    const receiver = new OutputReceiver(video);
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        window.close();
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      receiver.destroy();
    };
  }, []);

  return (
    <div className="w-screen h-screen bg-black flex items-center justify-center overflow-hidden select-none cursor-none">
      {/* Exact centered 16:9 stage locked to the video frame so Preview & Output match 100% pixel-for-pixel */}
      <div
        className="relative overflow-hidden bg-black"
        style={{
          width: 'min(100vw, calc(100vh * 16 / 9))',
          height: 'min(100vh, calc(100vw * 9 / 16))',
        }}
      >
        <video
          ref={videoRef}
          autoPlay
          muted
          playsInline
          className="w-full h-full object-fill block"
        />
        <StageOverlayLayer variant="projector" />
      </div>
    </div>
  );
};

export const App: React.FC = () => {
  const isMainApp =
    window.location.hash !== '#output' &&
    window.location.hash !== '#shazam' &&
    window.location.hash !== '#layers' &&
    window.location.hash !== '#clipmatch';

  const [noticeMode, setNoticeMode] = useState<'first-run' | 'info' | null>(() =>
    isMainApp && !hasAcceptedFirstRunNotice() ? 'first-run' : null
  );

  useEffect(() => {
    if (!isMainApp) return;
    trackSenseManager.init();
    // Defer Web MIDI hardware enumeration & Custom FX manifest load slightly past first paint
    const midiTimer = window.setTimeout(() => {
      void midiManager.init();
      void customFxManager.init();
    }, 350);
    return () => {
      window.clearTimeout(midiTimer);
      trackSenseManager.destroy();
      midiManager.destroy();
    };
  }, [isMainApp]);

  // Dedicated borderless fullscreen output route for secondary display / projector
  if (window.location.hash === '#output') {
    return <OutputWindowView />;
  }

  // Independent floating Shazam Anisong recognizer window (only launched on user click)
  if (window.location.hash === '#shazam') {
    return <ShazamWindow />;
  }

  // Independent floating Multi-Image / Transparent PNG Layers window (only launched on user click)
  if (window.location.hash === '#layers') {
    return <ImageLayersWindow />;
  }

  // Independent pop-out Local Clip Matcher window (draggable across monitors, zero overhead when closed)
  if (window.location.hash === '#clipmatch') {
    return <LocalClipMatcherWindow />;
  }

  return (
    <div className="h-screen w-screen flex flex-col bg-studio-bg text-slate-100 overflow-hidden">
      <TopToolbar onOpenNotice={() => setNoticeMode('info')} />

      <main className="flex-1 min-h-0 p-1.5 lg:p-3 grid grid-cols-12 gap-1.5 lg:gap-3">
        {/* Left: 2-Deck / 4-Deck Workspace */}
        <div className="col-span-7 xl:col-span-8 min-h-0">
          <DeckGrid />
        </div>

        {/* Right: Master Program Monitor & Performance Console */}
        <div className="col-span-5 xl:col-span-4 min-h-0 flex flex-col gap-1.5 lg:gap-3">
          <MasterMonitor />
          <MasterConsole />
        </div>
      </main>

      <FirstRunNoticeModal
        open={noticeMode !== null}
        mode={noticeMode ?? 'info'}
        onAccept={() => setNoticeMode(null)}
        onClose={() => setNoticeMode(null)}
      />
    </div>
  );
};

export default App;
