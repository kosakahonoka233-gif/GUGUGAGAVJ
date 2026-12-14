import React, { useEffect, useRef, useState } from 'react';
import {
  imageLayersManager,
  useImageLayers,
  type ImageOverlayLayer,
} from '../../engine/ImageLayersManager';
import {
  PROLINK_SYNC_CHANNEL,
  type ProLinkSyncMessage,
} from '../../engine/TrackSenseManager';
import { useVJStore } from '../../store/useVJStore';
import { NowPlayingOverlay } from './NowPlayingOverlay';

interface StageOverlayLayerProps {
  variant: 'preview' | 'projector' | 'layers-editor';
}

interface DraggableImageLayerProps {
  layer: ImageOverlayLayer;
  stageScale: number;
  selected: boolean;
  interactive: boolean;
}

const DraggableImageLayer: React.FC<DraggableImageLayerProps> = ({
  layer,
  stageScale,
  selected,
  interactive,
}) => {
  const dragRef = useRef<{
    mode: 'move' | 'scale';
    startClientX: number;
    startClientY: number;
    origX: number;
    origY: number;
    origScale: number;
    stageScale: number;
  } | null>(null);
  const [dragging, setDragging] = useState<'move' | 'scale' | null>(null);

  const handleMoveDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!interactive || e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    imageLayersManager.selectLayer(layer.id);
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      mode: 'move',
      startClientX: e.clientX,
      startClientY: e.clientY,
      origX: layer.x,
      origY: layer.y,
      origScale: layer.scale,
      stageScale: Math.max(0.05, stageScale),
    };
    setDragging('move');
  };

  const handleScaleDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!interactive || e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    imageLayersManager.selectLayer(layer.id);
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      mode: 'scale',
      startClientX: e.clientX,
      startClientY: e.clientY,
      origX: layer.x,
      origY: layer.y,
      origScale: layer.scale,
      stageScale: Math.max(0.05, stageScale),
    };
    setDragging('scale');
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const ds = dragRef.current;
    if (!ds) return;
    e.preventDefault();
    if (ds.mode === 'move') {
      const dxVirtual = (e.clientX - ds.startClientX) / ds.stageScale;
      const dyVirtual = (e.clientY - ds.startClientY) / ds.stageScale;
      imageLayersManager.updateLayer(layer.id, {
        x: ds.origX + dxVirtual,
        y: ds.origY + dyVirtual,
      });
    } else {
      const delta =
        ((e.clientX - ds.startClientX) + (e.clientY - ds.startClientY)) /
        (Math.max(120, layer.width * ds.stageScale));
      imageLayersManager.updateLayer(layer.id, {
        scale: ds.origScale + delta,
      });
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;
    dragRef.current = null;
    setDragging(null);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (!interactive) return;
    e.stopPropagation();
    const step = e.deltaY < 0 ? 0.08 : -0.08;
    imageLayersManager.updateLayer(layer.id, {
      scale: layer.scale + step,
    });
  };

  const renderedW = layer.width * stageScale;
  const renderedH = layer.height * stageScale;

  return (
    <div
      onPointerDown={handleMoveDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onWheel={handleWheel}
      onDoubleClick={(e) => {
        if (!interactive) return;
        e.stopPropagation();
        imageLayersManager.resetLayerTransform(layer.id);
      }}
      style={{
        position: 'absolute',
        left: `${(layer.x / 1920) * 100}%`,
        top: `${(layer.y / 1080) * 100}%`,
        width: `${renderedW}px`,
        height: `${renderedH}px`,
        transform: `translate(-50%, -50%) rotate(${layer.rotation}deg) scale(${layer.scale})`,
        transformOrigin: 'center center',
        opacity: layer.opacity,
        mixBlendMode: layer.blendMode,
      }}
      className={`group/layer select-none ${
        interactive
          ? `pointer-events-auto ${
              dragging === 'move' ? 'cursor-grabbing' : 'cursor-grab'
            } ${
              selected
                ? 'ring-1 ring-cyan-400/90'
                : 'hover:ring-1 hover:ring-white/50'
            }`
          : 'pointer-events-none'
      }`}
    >
      <img
        src={layer.url}
        alt={layer.name}
        draggable={false}
        className="w-full h-full object-contain block pointer-events-none"
      />

      {/* Corner scale handle on interactive Preview / Layers Editor */}
      {interactive && (
        <div
          onPointerDown={handleScaleDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className={`absolute -bottom-1.5 -right-1.5 w-3.5 h-3.5 rounded-sm bg-cyan-400 border border-slate-950 cursor-nwse-resize shadow transition-opacity ${
            selected || dragging === 'scale'
              ? 'opacity-100'
              : 'opacity-0 group-hover/layer:opacity-90'
          }`}
        />
      )}
    </div>
  );
};

/**
 * Unified 1920x1080 WYSIWYG Stage Overlay Container.
 * Deliberately applies ZERO transform/filter to the container itself so child frosted-glass
 * elements (`NowPlayingOverlay`) preserve real GPU `backdrop-filter` blur over the video underneath,
 * while computing exact `stageScale = containerWidth / 1920` so Preview & External Output match 1:1.
 */
export const StageOverlayLayer: React.FC<StageOverlayLayerProps> = React.memo(({ variant }) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [stageScale, setStageScale] = useState(0.25);
  const { layers, selectedId } = useImageLayers();
  const mainBlackout = useVJStore((s) => s.master.blackout);
  const [projectorBlackout, setProjectorBlackout] = useState(false);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const syncScale = () => {
      const w = el.clientWidth;
      if (w > 0) setStageScale(w / 1920);
    };
    syncScale();
    const ro = new ResizeObserver(syncScale);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (variant !== 'projector') return;
    let ch: BroadcastChannel | null = null;
    try {
      ch = new BroadcastChannel(PROLINK_SYNC_CHANNEL);
      ch.onmessage = (ev: MessageEvent<ProLinkSyncMessage>) => {
        if (ev.data?.type === 'sync-state') {
          setProjectorBlackout(ev.data.blackout);
        }
      };
      ch.postMessage({ type: 'request-sync' } satisfies ProLinkSyncMessage);
    } catch {
      // Ignore
    }
    return () => ch?.close();
  }, [variant]);

  const isBlackout =
    variant === 'projector'
      ? projectorBlackout
      : variant === 'preview'
      ? mainBlackout
      : false;
  const interactive = variant === 'preview' || variant === 'layers-editor';

  return (
    <div
      ref={containerRef}
      className="absolute inset-0 overflow-hidden pointer-events-none z-10"
    >
      {/* 1. Multi-Image / Transparent PNG Overlay Stack (hidden cleanly on Blackout) */}
      {!isBlackout &&
        layers.map((layer) =>
          layer.visible ? (
            <DraggableImageLayer
              key={layer.id}
              layer={layer}
              stageScale={stageScale}
              selected={layer.id === selectedId}
              interactive={interactive}
            />
          ) : null
        )}

      {/* 2. Frosted-Glass Now Playing Card (identical 1920x1080 scale on Preview & Projector) */}
      {variant !== 'layers-editor' && (
        <NowPlayingOverlay variant={variant} stageScale={stageScale} />
      )}
    </div>
  );
});
