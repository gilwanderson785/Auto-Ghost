// language: TypeScript, file: frontend/src/components/settings/PositionSettings.tsx
import React from 'react';
import { useEditorStore, useCanvasResolution } from '../../store/useEditorStore';
import { 
  AlignCenterHorizontal, 
  AlignCenterVertical, 
  Maximize, 
  MoveHorizontal, 
  MoveVertical,
  Crosshair,
  Maximize2,
  Unlock
} from 'lucide-react';

export const PositionSettings: React.FC = () => {
  const editorMode = useEditorStore((s) => s.editorMode);
  const directConfig = useEditorStore((s) => s.directConfig);
  const updateDirectConfig = useEditorStore((s) => s.updateDirectConfig);
  const videoSlot = useEditorStore((s) => s.videoSlot);
  const updateVideoSlot = useEditorStore((s) => s.updateVideoSlot);
  const alignSlot = useEditorStore((s) => s.alignSlot);
  const canvasRes = useCanvasResolution();

  const isDirectFullFrame = editorMode === 'direct' && directConfig.fillFrame;

  if (isDirectFullFrame) {
    return (
      <div className="space-y-2.5 bg-surface-elevated/70 border border-emerald-500/30 p-3 rounded-xl select-none">
        <div className="flex items-center justify-between">
          <label className="text-xs font-bold text-emerald-300 uppercase tracking-wider flex items-center gap-1.5">
            <Maximize2 className="w-3.5 h-3.5 text-emerald-400" />
            <span>Tela Cheia (Sem Template)</span>
          </label>
          <span className="text-[10px] text-slate-300 font-mono">
            {directConfig.resolutionMode === 'original'
              ? 'Original'
              : `${canvasRes.width}×${canvasRes.height}`}
          </span>
        </div>
        <p className="text-[11px] text-slate-400 leading-snug">
          Cada vídeo preenche 100% da tela automaticamente sem moldura.
        </p>
        <button
          type="button"
          onClick={() => updateDirectConfig({ fillFrame: false })}
          className="w-full flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-surface hover:bg-surface-hover border border-border text-xs font-medium text-slate-200 transition-colors"
        >
          <Unlock className="w-3.5 h-3.5 text-emerald-400" />
          <span>Personalizar posição / tamanho na tela</span>
        </button>
      </div>
    );
  }

  const handleChange = (key: 'x' | 'y' | 'width' | 'height', val: string) => {
    const num = parseInt(val, 10);
    if (!isNaN(num)) {
      updateVideoSlot({ [key]: num });
    }
  };

  return (
    <div className="space-y-3 bg-surface-elevated/70 border border-border p-3 rounded-xl select-none">
      <div className="flex items-center justify-between">
        <label className="text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
          <Crosshair className="w-3.5 h-3.5 text-primary" />
          <span>Área do Vídeo (Slot)</span>
        </label>
        {editorMode === 'direct' ? (
          <button
            type="button"
            onClick={() => updateDirectConfig({ fillFrame: true })}
            className="text-[10px] font-semibold text-emerald-400 hover:text-emerald-300 flex items-center gap-1"
          >
            <Maximize2 className="w-3 h-3" /> Tela Cheia
          </button>
        ) : (
          <span className="text-[10px] text-slate-400 font-mono">Resolução Nativa</span>
        )}
      </div>

      {/* 2x2 Numeric Inputs */}
      <div className="grid grid-cols-2 gap-2">
        <div className="bg-surface border border-border rounded-lg p-2 focus-within:border-primary transition-colors">
          <div className="text-[10px] uppercase font-bold text-slate-400 mb-1">Posição X</div>
          <div className="flex items-center gap-1">
            <input
              type="number"
              value={videoSlot.x}
              onChange={(e) => handleChange('x', e.target.value)}
              className="w-full bg-transparent text-sm font-mono font-semibold text-white focus:outline-none"
            />
            <span className="text-[10px] text-slate-500 font-mono">px</span>
          </div>
        </div>

        <div className="bg-surface border border-border rounded-lg p-2 focus-within:border-primary transition-colors">
          <div className="text-[10px] uppercase font-bold text-slate-400 mb-1">Posição Y</div>
          <div className="flex items-center gap-1">
            <input
              type="number"
              value={videoSlot.y}
              onChange={(e) => handleChange('y', e.target.value)}
              className="w-full bg-transparent text-sm font-mono font-semibold text-white focus:outline-none"
            />
            <span className="text-[10px] text-slate-500 font-mono">px</span>
          </div>
        </div>

        <div className="bg-surface border border-border rounded-lg p-2 focus-within:border-primary transition-colors">
          <div className="text-[10px] uppercase font-bold text-slate-400 mb-1">Largura</div>
          <div className="flex items-center gap-1">
            <input
              type="number"
              value={videoSlot.width}
              onChange={(e) => handleChange('width', e.target.value)}
              className="w-full bg-transparent text-sm font-mono font-semibold text-white focus:outline-none"
            />
            <span className="text-[10px] text-slate-500 font-mono">px</span>
          </div>
        </div>

        <div className="bg-surface border border-border rounded-lg p-2 focus-within:border-primary transition-colors">
          <div className="text-[10px] uppercase font-bold text-slate-400 mb-1">Altura</div>
          <div className="flex items-center gap-1">
            <input
              type="number"
              value={videoSlot.height}
              onChange={(e) => handleChange('height', e.target.value)}
              className="w-full bg-transparent text-sm font-mono font-semibold text-white focus:outline-none"
            />
            <span className="text-[10px] text-slate-500 font-mono">px</span>
          </div>
        </div>
      </div>

      {/* Alignment Actions */}
      <div className="pt-2 border-t border-border space-y-1.5">
        <span className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
          Alinhamento Rápido
        </span>
        <div className="grid grid-cols-3 gap-1.5">
          <button
            onClick={() => alignSlot('center-h')}
            className="flex items-center justify-center gap-1 p-2 rounded-lg bg-surface hover:bg-surface-hover border border-border text-xs text-slate-300 hover:text-white transition-colors"
            title="Centralizar Horizontalmente"
          >
            <AlignCenterHorizontal className="w-3.5 h-3.5 text-primary" />
            <span className="text-[11px]">Centro H</span>
          </button>

          <button
            onClick={() => alignSlot('center-v')}
            className="flex items-center justify-center gap-1 p-2 rounded-lg bg-surface hover:bg-surface-hover border border-border text-xs text-slate-300 hover:text-white transition-colors"
            title="Centralizar Verticalmente"
          >
            <AlignCenterVertical className="w-3.5 h-3.5 text-primary" />
            <span className="text-[11px]">Centro V</span>
          </button>

          <button
            onClick={() => alignSlot('center-both')}
            className="flex items-center justify-center gap-1 p-2 rounded-lg bg-surface hover:bg-surface-hover border border-border text-xs text-slate-300 hover:text-white transition-colors"
            title="Centralizar Ambos"
          >
            <Maximize className="w-3.5 h-3.5 text-accent-purple" />
            <span className="text-[11px]">Centro</span>
          </button>

          <button
            onClick={() => alignSlot('fill-w')}
            className="flex items-center justify-center gap-1 p-2 rounded-lg bg-surface hover:bg-surface-hover border border-border text-xs text-slate-300 hover:text-white transition-colors"
            title="Preencher toda a largura"
          >
            <MoveHorizontal className="w-3.5 h-3.5 text-slate-400" />
            <span className="text-[11px]">Largura</span>
          </button>

          <button
            onClick={() => alignSlot('fill-h')}
            className="flex items-center justify-center gap-1 p-2 rounded-lg bg-surface hover:bg-surface-hover border border-border text-xs text-slate-300 hover:text-white transition-colors col-span-2"
            title="Preencher toda a altura"
          >
            <MoveVertical className="w-3.5 h-3.5 text-slate-400" />
            <span className="text-[11px]">Preencher Altura Total</span>
          </button>
        </div>
      </div>
    </div>
  );
};
