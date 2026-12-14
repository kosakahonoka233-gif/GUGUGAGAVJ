import React, { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Layers,
  ImagePlus,
  Eye,
  EyeOff,
  ArrowUp,
  ArrowDown,
  RotateCcw,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  imageLayersManager,
  useImageLayers,
  type LayerBlendMode,
} from '../../engine/ImageLayersManager';
import { StageOverlayLayer } from '../master/StageOverlayLayer';
import '../../utils/theme';

const BLEND_OPTIONS: { id: LayerBlendMode; key: string }[] = [
  { id: 'normal', key: 'blend.normal' },
  { id: 'screen', key: 'blend.screen' },
  { id: 'lighten', key: 'blend.add' },
  { id: 'multiply', key: 'blend.multiply' },
  { id: 'difference', key: 'blend.difference' },
];

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.readAsDataURL(file);
  });
}

export const ImageLayersWindow: React.FC = () => {
  const { t } = useTranslation();
  const { layers, selectedId } = useImageLayers();
  const [isDragOver, setIsDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const selectedLayer =
    layers.find((l) => l.id === selectedId) ?? layers[layers.length - 1] ?? null;

  // Display top-most layer first in the stack UI (Photoshop / Resolume convention)
  const displayLayers = [...layers].reverse();

  const importFiles = async (files: FileList | File[]) => {
    const list = Array.from(files).filter((f) =>
      /\.(png|webp|gif|jpe?g|svg|bmp)$/i.test(f.name) || f.type.startsWith('image/')
    );
    for (const file of list) {
      const nativePath = (file as File & { path?: string }).path;
      if (window.luminaAPI?.registerLocalVideo && nativePath) {
        try {
          const res = await window.luminaAPI.registerLocalVideo(nativePath);
          await imageLayersManager.addImageLayer(res.fileName, res.streamUrl);
          continue;
        } catch {
          // Fall back to DataURL
        }
      }
      const dataUrl = await fileToDataUrl(file);
      if (dataUrl) {
        await imageLayersManager.addImageLayer(file.name, dataUrl);
      }
    }
  };

  const handleOpenDialog = async () => {
    if (window.luminaAPI?.openImageFilesDialog) {
      const picked = await window.luminaAPI.openImageFilesDialog();
      for (const item of picked) {
        await imageLayersManager.addImageLayer(item.fileName, item.streamUrl);
      }
      return;
    }
    fileInputRef.current?.click();
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    if (e.dataTransfer.files?.length) {
      void importFiles(e.dataTransfer.files);
    }
  };

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragOver(true);
      }}
      onDragLeave={() => setIsDragOver(false)}
      onDrop={handleDrop}
      className={`h-screen w-screen bg-studio-bg text-slate-100 flex flex-col p-3 gap-2.5 select-none overflow-hidden ${
        isDragOver ? 'ring-2 ring-inset ring-neon-cyan' : ''
      }`}
    >
      {/* Header */}
      <div className="bg-studio-panel rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-2 border border-studio-border shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <Layers className="w-5 h-5 text-neon-cyan shrink-0" />
          <div className="min-w-0">
            <div className="text-xs font-bold text-white truncate">
              {t('layers.windowTitle')}
            </div>
            <div className="text-[10px] text-slate-400 truncate">
              {t('layers.windowSubtitle')}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept="image/png,image/webp,image/gif,image/jpeg,image/svg+xml"
            className="hidden"
            onChange={(e) => {
              if (e.target.files?.length) void importFiles(e.target.files);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            onClick={() => void handleOpenDialog()}
            className="px-2.5 py-1.5 rounded-lg bg-neon-cyan/20 hover:bg-neon-cyan/30 border border-neon-cyan/70 text-[11px] font-semibold text-neon-cyan flex items-center gap-1 whitespace-nowrap"
          >
            <ImagePlus className="w-3.5 h-3.5" />
            <span>{t('layers.addImages')}</span>
          </button>
          {layers.length > 0 && (
            <button
              type="button"
              onClick={() => imageLayersManager.clearAll()}
              className="p-1.5 rounded-lg bg-studio-surface hover:text-red-400 text-slate-400 border border-studio-border"
              title={t('layers.clearAll')}
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* 16:9 Interactive WYSIWYG Stage Preview (1920x1080 synced to Main PGM & Projector) */}
      <div
        style={{
          backgroundImage:
            'repeating-conic-gradient(#1f2937 0% 25%, #111827 0% 50%)',
          backgroundSize: '16px 16px',
        }}
        className="relative w-full aspect-video rounded-xl overflow-hidden border border-studio-border shrink-0"
      >
        <StageOverlayLayer variant="layers-editor" />
        {layers.length === 0 && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 text-center px-6 pointer-events-none">
            <Upload className="w-6 h-6 text-slate-400" />
            <span className="text-[11px] text-slate-300 font-medium">
              {t('layers.emptyDropHint')}
            </span>
          </div>
        )}
        <div className="absolute bottom-1.5 left-2 px-1.5 py-0.5 rounded bg-black/70 text-[9px] font-mono text-slate-300 pointer-events-none">
          16:9 WYSIWYG · {t('layers.stageDragTip')}
        </div>
      </div>

      {/* Selected Layer Fine Controls */}
      {selectedLayer && (
        <div className="bg-studio-panel rounded-xl p-2.5 border border-studio-border space-y-2 shrink-0 text-[10px]">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-neon-cyan truncate">
              {selectedLayer.name}
            </span>
            <div className="flex items-center gap-1.5 shrink-0">
              <select
                value={selectedLayer.blendMode}
                onChange={(e) =>
                  imageLayersManager.updateLayer(selectedLayer.id, {
                    blendMode: e.target.value as LayerBlendMode,
                  })
                }
                className="h-6 px-1.5 rounded bg-studio-bg border border-studio-border text-[10px] text-slate-200 focus:outline-none"
              >
                {BLEND_OPTIONS.map((b) => (
                  <option key={b.id} value={b.id}>
                    {t(b.key)}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => imageLayersManager.resetLayerTransform(selectedLayer.id)}
                className="px-1.5 h-6 rounded bg-studio-surface text-slate-300 hover:text-neon-cyan flex items-center gap-1"
                title={t('deck.resetGeometry')}
              >
                <RotateCcw className="w-2.5 h-2.5" />
                <span>{t('deck.resetGeometry')}</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <label className="space-y-0.5">
              <div className="flex justify-between">
                <span className="text-slate-400">{t('deck.opacity')}</span>
                <span className="font-mono text-slate-300">
                  {Math.round(selectedLayer.opacity * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={selectedLayer.opacity}
                onChange={(e) =>
                  imageLayersManager.updateLayer(selectedLayer.id, {
                    opacity: Number(e.target.value),
                  })
                }
                className="vj-fader w-full"
              />
            </label>

            <label className="space-y-0.5">
              <div className="flex justify-between">
                <span className="text-slate-400">{t('deck.scale')}</span>
                <span className="font-mono text-slate-300">
                  {Math.round(selectedLayer.scale * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0.1}
                max={3.5}
                step={0.02}
                value={selectedLayer.scale}
                onChange={(e) =>
                  imageLayersManager.updateLayer(selectedLayer.id, {
                    scale: Number(e.target.value),
                  })
                }
                className="vj-fader w-full"
              />
            </label>

            <label className="space-y-0.5">
              <div className="flex justify-between">
                <span className="text-slate-400">{t('deck.rotation')}</span>
                <span className="font-mono text-slate-300">
                  {selectedLayer.rotation}°
                </span>
              </div>
              <input
                type="range"
                min={-180}
                max={180}
                step={1}
                value={selectedLayer.rotation}
                onChange={(e) =>
                  imageLayersManager.updateLayer(selectedLayer.id, {
                    rotation: Number(e.target.value),
                  })
                }
                className="vj-fader w-full"
              />
            </label>
          </div>
        </div>
      )}

      {/* Ordered Multi-Layer Stack (Top Layer First) */}
      <div className="flex-1 min-h-0 overflow-y-auto space-y-1.5 pr-0.5">
        {displayLayers.map((layer, displayIdx) => {
          const isSelected = selectedLayer?.id === layer.id;
          const isTop = displayIdx === 0;
          const isBottom = displayIdx === displayLayers.length - 1;
          return (
            <div
              key={layer.id}
              onClick={() => imageLayersManager.selectLayer(layer.id)}
              className={`p-2 rounded-xl border flex items-center gap-2.5 cursor-pointer transition-colors ${
                isSelected
                  ? 'bg-studio-panel border-neon-cyan/70'
                  : 'bg-studio-panel/70 border-studio-border hover:border-slate-500'
              }`}
            >
              {/* Checkerboard Thumbnail */}
              <div
                style={{
                  backgroundImage:
                    'repeating-conic-gradient(#334155 0% 25%, #1e293b 0% 50%)',
                  backgroundSize: '8px 8px',
                }}
                className="w-11 h-11 rounded-lg overflow-hidden border border-studio-border shrink-0 flex items-center justify-center"
              >
                <img
                  src={layer.url}
                  alt={layer.name}
                  className="max-w-full max-h-full object-contain"
                />
              </div>

              <div className="min-w-0 flex-1">
                <div className="text-[11px] font-semibold text-white truncate">
                  {layer.name}
                </div>
                <div className="text-[10px] font-mono text-slate-400">
                  {Math.round(layer.opacity * 100)}% · {Math.round(layer.scale * 100)}%
                  {layer.rotation !== 0 ? ` · ${layer.rotation}°` : ''}
                </div>
              </div>

              {/* Layer Stack Controls */}
              <div
                className="flex items-center gap-1 shrink-0"
                onClick={(e) => e.stopPropagation()}
              >
                <button
                  type="button"
                  onClick={() => imageLayersManager.toggleLayerVisible(layer.id)}
                  className={`p-1 rounded border ${
                    layer.visible
                      ? 'bg-neon-cyan/15 border-neon-cyan/60 text-neon-cyan'
                      : 'bg-studio-bg border-studio-border text-slate-500'
                  }`}
                  title={layer.visible ? t('layers.hideLayer') : t('layers.showLayer')}
                >
                  {layer.visible ? (
                    <Eye className="w-3.5 h-3.5" />
                  ) : (
                    <EyeOff className="w-3.5 h-3.5" />
                  )}
                </button>
                <button
                  type="button"
                  disabled={isTop}
                  onClick={() => imageLayersManager.moveLayerOrder(layer.id, 'up')}
                  className="p-1 rounded bg-studio-surface text-slate-300 hover:text-neon-cyan disabled:opacity-30"
                  title={t('layers.moveUp')}
                >
                  <ArrowUp className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  disabled={isBottom}
                  onClick={() => imageLayersManager.moveLayerOrder(layer.id, 'down')}
                  className="p-1 rounded bg-studio-surface text-slate-300 hover:text-neon-cyan disabled:opacity-30"
                  title={t('layers.moveDown')}
                >
                  <ArrowDown className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={() => imageLayersManager.removeLayer(layer.id)}
                  className="p-1 rounded bg-studio-surface text-slate-400 hover:text-red-400"
                  title={t('layers.deleteLayer')}
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
