// language: TypeScript, file: frontend/src/components/settings/SpeedSettings.tsx
import React from 'react';
import { useEditorStore, useActiveSettings } from '../../store/useEditorStore';
import { Gauge } from 'lucide-react';

const QUICK_SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2, 3];

const MIN_SPEED = 0.25;
const MAX_SPEED = 4;

export const SpeedSettings: React.FC = () => {
  const activeSettings = useActiveSettings();
  const updateVideoSettings = useEditorStore((s) => s.updateVideoSettings);
  const speed = activeSettings.speed ?? 1;

  const setSpeed = (value: number) => {
    if (!Number.isFinite(value)) return;
    const clamped = Math.max(MIN_SPEED, Math.min(MAX_SPEED, Math.round(value * 100) / 100));
    updateVideoSettings({ speed: clamped });
  };

  return (
    <div className="space-y-3 bg-surface-elevated/70 border border-border p-3 rounded-xl select-none">
      <div className="flex items-center justify-between">
        <label className="text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
          <Gauge className="w-3.5 h-3.5 text-primary" />
          <span>Velocidade do Vídeo</span>
        </label>
        <button
          type="button"
          onClick={() => setSpeed(1)}
          disabled={speed === 1}
          className="text-[10px] text-slate-400 hover:text-white transition-colors disabled:opacity-40"
          title="Voltar para a velocidade normal"
        >
          Resetar
        </button>
      </div>

      <div className="space-y-1">
        <div className="flex items-center justify-between text-xs">
          <span className="text-slate-400 font-medium">Velocidade</span>
          <span className="text-primary-light font-mono font-semibold">{speed.toFixed(2)}x</span>
        </div>
        <input
          type="range"
          min={MIN_SPEED}
          max={MAX_SPEED}
          step="0.05"
          value={speed}
          aria-label="Velocidade do vídeo"
          onChange={(e) => setSpeed(parseFloat(e.target.value))}
          onDoubleClick={() => setSpeed(1)}
          className="w-full h-1.5 bg-surface rounded-lg appearance-none cursor-pointer"
        />
        <div className="flex justify-between text-[10px] text-slate-500 font-mono">
          <span>0.25x</span>
          <span>1x</span>
          <span>2x</span>
          <span>4x</span>
        </div>
      </div>

      <div className="grid grid-cols-7 gap-1">
        {QUICK_SPEEDS.map((q) => (
          <button
            key={q}
            type="button"
            onClick={() => setSpeed(q)}
            className={`rounded-md border py-1 text-[11px] font-mono font-semibold transition-colors ${
              Math.abs(speed - q) < 0.005
                ? 'border-primary bg-primary/20 text-white'
                : 'border-border bg-surface text-slate-300 hover:text-white hover:border-slate-500'
            }`}
          >
            {q}x
          </button>
        ))}
      </div>

      <p className="text-[10px] text-slate-500 leading-snug">
        Acelera (ou desacelera) imagem, áudio e legendas juntos. O tom da voz é preservado.
      </p>
    </div>
  );
};
