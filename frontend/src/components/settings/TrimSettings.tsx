// language: TypeScript, file: frontend/src/components/settings/TrimSettings.tsx
import React from 'react';
import { useEditorStore, useActiveSettings } from '../../store/useEditorStore';
import { Scissors, RotateCcw, Sparkles } from 'lucide-react';

export const TrimSettings: React.FC = () => {
  const activeSettings = useActiveSettings();
  const updateVideoSettings = useEditorStore((s) => s.updateVideoSettings);
  const editScope = useEditorStore((s) => s.editScope);

  const trimEnabled = activeSettings.trimEnabled ?? true;
  const trimStart = activeSettings.trimStart ?? 0.5;
  const trimEnd = activeSettings.trimEnd ?? 0.5;

  const setTrim = (patch: { trimEnabled?: boolean; trimStart?: number; trimEnd?: number }) => {
    updateVideoSettings(patch);
  };

  const applyRecommendation = () => {
    setTrim({ trimEnabled: true, trimStart: 0.5, trimEnd: 0.5 });
  };

  const clearTrim = () => {
    setTrim({ trimEnabled: false, trimStart: 0, trimEnd: 0 });
  };

  return (
    <div className="space-y-3 bg-surface-elevated/70 border border-border p-3 rounded-xl select-none">
      <div className="flex items-center justify-between">
        <label className="text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
          <Scissors className="w-3.5 h-3.5 text-primary" />
          <span>Cortar Vídeo (Início e Fim)</span>
        </label>
        <span className="text-[10px] text-slate-400 font-mono">
          {editScope === 'global' ? 'Todos os vídeos' : 'Apenas este'}
        </span>
      </div>

      <p className="text-[11px] text-slate-400 leading-snug">
        Corta um pedaço do vídeo na frente e atrás para eliminar introduções, engasgos ou marcas d'água no final.
      </p>

      {/* Switch Ativar/Desativar */}
      <label className="flex items-center justify-between gap-3 cursor-pointer rounded-lg border border-border bg-surface px-3 py-2 hover:border-primary/50 transition-colors">
        <span className="min-w-0">
          <span className="block text-xs font-semibold text-slate-100">Ativar corte nas pontas</span>
          <span className="block text-[10px] text-slate-500">
            {trimEnabled ? 'Corte ativado na renderização' : 'Vídeo completo sem cortes'}
          </span>
        </span>
        <input
          type="checkbox"
          role="switch"
          checked={trimEnabled}
          onChange={(e) => setTrim({ trimEnabled: e.target.checked })}
          className="h-5 w-9 shrink-0 cursor-pointer appearance-none rounded-full bg-slate-700 transition-colors checked:bg-primary relative before:content-[''] before:absolute before:top-0.5 before:left-0.5 before:h-4 before:w-4 before:rounded-full before:bg-white before:transition-transform checked:before:translate-x-4"
        />
      </label>

      {/* Inputs de Corte: Frente e Trás */}
      <div className="grid grid-cols-2 gap-2 pt-1">
        <div className={`bg-surface border border-border rounded-lg p-2 transition-opacity ${!trimEnabled ? 'opacity-40 pointer-events-none' : ''}`}>
          <div className="flex items-center justify-between text-[10px] uppercase font-bold text-slate-400 mb-1">
            <span>Cortar Início</span>
            <span className="text-primary-light font-mono font-semibold">{trimStart.toFixed(1)}s</span>
          </div>
          <div className="flex items-center gap-1">
            <input
              type="number"
              step="0.1"
              min="0"
              max="15"
              value={trimStart}
              onChange={(e) => setTrim({ trimStart: Math.max(0, parseFloat(e.target.value) || 0) })}
              className="w-full bg-transparent text-sm font-mono font-semibold text-white focus:outline-none"
            />
            <span className="text-[10px] text-slate-500 font-mono">seg</span>
          </div>
          <input
            type="range"
            min="0"
            max="5"
            step="0.1"
            value={trimStart}
            aria-label="Corte no início em segundos"
            onChange={(e) => setTrim({ trimStart: parseFloat(e.target.value) || 0 })}
            className="w-full h-1 mt-2 bg-surface-elevated rounded-lg appearance-none cursor-pointer accent-primary"
          />
        </div>

        <div className={`bg-surface border border-border rounded-lg p-2 transition-opacity ${!trimEnabled ? 'opacity-40 pointer-events-none' : ''}`}>
          <div className="flex items-center justify-between text-[10px] uppercase font-bold text-slate-400 mb-1">
            <span>Cortar Fim</span>
            <span className="text-primary-light font-mono font-semibold">{trimEnd.toFixed(1)}s</span>
          </div>
          <div className="flex items-center gap-1">
            <input
              type="number"
              step="0.1"
              min="0"
              max="15"
              value={trimEnd}
              onChange={(e) => setTrim({ trimEnd: Math.max(0, parseFloat(e.target.value) || 0) })}
              className="w-full bg-transparent text-sm font-mono font-semibold text-white focus:outline-none"
            />
            <span className="text-[10px] text-slate-500 font-mono">seg</span>
          </div>
          <input
            type="range"
            min="0"
            max="5"
            step="0.1"
            value={trimEnd}
            aria-label="Corte no fim em segundos"
            onChange={(e) => setTrim({ trimEnd: parseFloat(e.target.value) || 0 })}
            className="w-full h-1 mt-2 bg-surface-elevated rounded-lg appearance-none cursor-pointer accent-primary"
          />
        </div>
      </div>

      {/* Botões rápidos de recomendação */}
      <div className="flex items-center gap-2 pt-1">
        <button
          type="button"
          onClick={applyRecommendation}
          className="flex-1 flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg border border-primary/40 bg-primary/15 hover:bg-primary/25 text-[11px] font-semibold text-primary-light transition-all"
          title="Aplica 0,5s cortado no início e 0,5s cortado no final (recomendado)"
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>Recomendado (0,5s / 0,5s)</span>
        </button>

        <button
          type="button"
          onClick={clearTrim}
          className="flex items-center justify-center gap-1 py-1.5 px-2.5 rounded-lg border border-border bg-surface hover:bg-surface-hover text-[11px] font-medium text-slate-400 hover:text-white transition-all"
          title="Desativar corte"
        >
          <RotateCcw className="w-3 h-3" />
          <span>Zerar</span>
        </button>
      </div>
    </div>
  );
};
