// language: TypeScript, file: frontend/src/components/settings/TransformSettings.tsx
import React from 'react';
import { useEditorStore, useActiveSettings } from '../../store/useEditorStore';
import { ZoomIn, Move, RotateCw, RotateCcw, FlipHorizontal2 } from 'lucide-react';

export const TransformSettings: React.FC = () => {
  const activeSettings = useActiveSettings();
  const updateVideoSettings = useEditorStore((s) => s.updateVideoSettings);
  const isAutoFit = activeSettings.fit === 'auto';

  const handleZoomChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    updateVideoSettings({ zoom: parseFloat(e.target.value) });
  };

  const handleOffsetChange = (axis: 'offsetX' | 'offsetY', val: string) => {
    const num = parseInt(val, 10);
    if (!isNaN(num)) {
      updateVideoSettings({ [axis]: num });
    }
  };

  const handleRotate = (angle: number) => {
    const next = (activeSettings.rotation + angle + 360) % 360;
    updateVideoSettings({ rotation: next });
  };

  const resetTransforms = () => {
    updateVideoSettings({
      zoom: 1.0,
      offsetX: 0,
      offsetY: 0,
      rotation: 0,
      flipH: false,
    });
  };

  return (
    <div className="space-y-3 bg-surface-elevated/70 border border-border p-3 rounded-xl select-none">
      <div className="flex items-center justify-between">
        <label className="text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
          <ZoomIn className="w-3.5 h-3.5 text-primary" />
          <span>Ajustes Manuais do Vídeo</span>
        </label>
        <button
          type="button"
          onClick={resetTransforms}
          className="text-[10px] text-slate-400 hover:text-white transition-colors"
          title="Resetar transformações"
        >
          Resetar
        </button>
      </div>

      {/* Espelhar Horizontal (H-Flip) — funciona em qualquer modo */}
      <button
        type="button"
        onClick={() => updateVideoSettings({ flipH: !activeSettings.flipH })}
        aria-pressed={Boolean(activeSettings.flipH)}
        className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg border text-xs font-semibold transition-all ${
          activeSettings.flipH
            ? 'border-emerald-500/60 bg-emerald-950/40 text-emerald-200'
            : 'border-border bg-surface hover:bg-surface-hover text-slate-300'
        }`}
      >
        <span className="flex items-center gap-2">
          <FlipHorizontal2 className="w-4 h-4" />
          <span>Espelhar Horizontal (H-Flip)</span>
        </span>
        <span className="text-[10px] font-mono uppercase">
          {activeSettings.flipH ? 'Ativo' : 'Off'}
        </span>
      </button>

      {isAutoFit && (
        <p className="text-[10px] text-slate-400">
          O auto ajuste centraliza e dimensiona o vídeo sozinho. Selecione Cover para alterar zoom, posição ou rotação manualmente.
        </p>
      )}

      {/* Zoom Slider */}
      <div className="space-y-1">
        <div className="flex items-center justify-between text-xs">
          <span className="text-slate-400 font-medium">Zoom</span>
          <span className="text-primary-light font-mono font-semibold">
            {Math.round(activeSettings.zoom * 100)}%
          </span>
        </div>
        <input
          type="range"
          min="0.5"
          max="3.0"
          step="0.05"
          value={activeSettings.zoom}
          onChange={handleZoomChange}
          disabled={isAutoFit}
          className="w-full h-1.5 bg-surface rounded-lg appearance-none cursor-pointer disabled:cursor-not-allowed disabled:opacity-40"
        />
        <div className="flex justify-between text-[10px] text-slate-500 font-mono">
          <span>50%</span>
          <span>100%</span>
          <span>200%</span>
          <span>300%</span>
        </div>
      </div>

      {/* Offset X & Offset Y */}
      <div className="grid grid-cols-2 gap-2 pt-1">
        <div className="bg-surface border border-border rounded-lg p-2 focus-within:border-primary">
          <div className="flex items-center justify-between text-[10px] uppercase font-bold text-slate-400 mb-1">
            <span>Deslocamento X</span>
            <Move className="w-2.5 h-2.5 text-slate-500" />
          </div>
          <div className="flex items-center gap-1">
            <input
              type="number"
              value={activeSettings.offsetX}
              onChange={(e) => handleOffsetChange('offsetX', e.target.value)}
              disabled={isAutoFit}
              className="w-full bg-transparent text-sm font-mono font-semibold text-white focus:outline-none disabled:opacity-40"
            />
            <span className="text-[10px] text-slate-500 font-mono">px</span>
          </div>
        </div>

        <div className="bg-surface border border-border rounded-lg p-2 focus-within:border-primary">
          <div className="flex items-center justify-between text-[10px] uppercase font-bold text-slate-400 mb-1">
            <span>Deslocamento Y</span>
            <Move className="w-2.5 h-2.5 text-slate-500" />
          </div>
          <div className="flex items-center gap-1">
            <input
              type="number"
              value={activeSettings.offsetY}
              onChange={(e) => handleOffsetChange('offsetY', e.target.value)}
              disabled={isAutoFit}
              className="w-full bg-transparent text-sm font-mono font-semibold text-white focus:outline-none disabled:opacity-40"
            />
            <span className="text-[10px] text-slate-500 font-mono">px</span>
          </div>
        </div>
      </div>

      {/* Rotation */}
      <div className="flex items-center justify-between pt-1">
        <span className="text-xs text-slate-400 font-medium">
          Rotação: <span className="font-mono text-white">{activeSettings.rotation}°</span>
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => handleRotate(-90)}
            disabled={isAutoFit}
            className="p-1.5 rounded-lg bg-surface hover:bg-surface-hover border border-border text-slate-300 hover:text-white transition-colors disabled:opacity-40"
            title="Girar 90° anti-horário"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => handleRotate(90)}
            disabled={isAutoFit}
            className="p-1.5 rounded-lg bg-surface hover:bg-surface-hover border border-border text-slate-300 hover:text-white transition-colors disabled:opacity-40"
            title="Girar 90° horário"
          >
            <RotateCw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
