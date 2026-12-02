// language: TypeScript, file: frontend/src/components/settings/AntiFingerprintSettings.tsx
import React from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import { Fingerprint, Shuffle } from 'lucide-react';

const PRESETS = [
  {
    id: 'sutil',
    label: 'Sutil',
    values: {
      enabled: true,
      speedJitter: 0.02,
      brightnessJitter: 2,
      contrastJitter: 3,
      saturationJitter: 3,
      zoomJitter: 0.02,
      grainStrength: 3,
    },
  },
  {
    id: 'moderado',
    label: 'Moderado',
    values: {
      enabled: true,
      speedJitter: 0.04,
      brightnessJitter: 4,
      contrastJitter: 5,
      saturationJitter: 5,
      zoomJitter: 0.04,
      grainStrength: 6,
    },
  },
  {
    id: 'forte',
    label: 'Forte',
    values: {
      enabled: true,
      speedJitter: 0.06,
      brightnessJitter: 6,
      contrastJitter: 8,
      saturationJitter: 8,
      zoomJitter: 0.06,
      grainStrength: 10,
    },
  },
];

export const AntiFingerprintSettings: React.FC = () => {
  const cfg = useEditorStore((s) => s.antiFingerprint);
  const updateAntiFingerprint = useEditorStore((s) => s.updateAntiFingerprint);

  return (
    <div className="space-y-3 bg-surface-elevated/70 border border-border p-3 rounded-xl select-none">
      <label className="flex items-center justify-between gap-2 cursor-pointer">
        <div className="min-w-0">
          <span className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
            <Fingerprint className="w-3.5 h-3.5 text-emerald-400" />
            Variação Única por Vídeo
          </span>
          <span className="block text-[10px] text-slate-400 mt-0.5 leading-snug">
            Aplica micro-variações automáticas distintas em cada vídeo do lote (assinatura visual e hash únicos).
          </span>
        </div>
        <input
          type="checkbox"
          role="switch"
          checked={cfg.enabled}
          onChange={(e) => updateAntiFingerprint({ enabled: e.target.checked })}
          className="h-5 w-9 shrink-0 cursor-pointer appearance-none rounded-full bg-slate-700 transition-colors checked:bg-emerald-500 relative before:content-[''] before:absolute before:top-0.5 before:left-0.5 before:h-4 before:w-4 before:rounded-full before:bg-white before:transition-transform checked:before:translate-x-4"
        />
      </label>

      {cfg.enabled && (
        <>
          <div className="grid grid-cols-3 gap-1.5">
            {PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => updateAntiFingerprint(p.values)}
                className="py-1.5 px-2 rounded-lg border border-border bg-surface hover:bg-surface-hover text-[11px] font-semibold text-slate-200 transition-colors"
              >
                {p.label}
              </button>
            ))}
          </div>

          <div className="space-y-2.5 pt-1">
            <div>
              <div className="flex justify-between text-[11px]">
                <span className="text-slate-400">Velocidade (±)</span>
                <span className="font-mono text-emerald-300">±{Math.round(cfg.speedJitter * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={0.12}
                step={0.01}
                value={cfg.speedJitter}
                onChange={(e) => updateAntiFingerprint({ speedJitter: parseFloat(e.target.value) })}
                className="w-full h-1.5 bg-surface rounded-lg cursor-pointer accent-emerald-500"
              />
            </div>

            <div>
              <div className="flex justify-between text-[11px]">
                <span className="text-slate-400">Brilho (±)</span>
                <span className="font-mono text-emerald-300">±{cfg.brightnessJitter}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={15}
                step={1}
                value={cfg.brightnessJitter}
                onChange={(e) => updateAntiFingerprint({ brightnessJitter: Number(e.target.value) })}
                className="w-full h-1.5 bg-surface rounded-lg cursor-pointer accent-emerald-500"
              />
            </div>

            <div>
              <div className="flex justify-between text-[11px]">
                <span className="text-slate-400">Contraste / Saturação (±)</span>
                <span className="font-mono text-emerald-300">±{cfg.contrastJitter}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={15}
                step={1}
                value={cfg.contrastJitter}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  updateAntiFingerprint({ contrastJitter: v, saturationJitter: v });
                }}
                className="w-full h-1.5 bg-surface rounded-lg cursor-pointer accent-emerald-500"
              />
            </div>

            <div>
              <div className="flex justify-between text-[11px]">
                <span className="text-slate-400">Zoom extra (sem bordas)</span>
                <span className="font-mono text-emerald-300">+0% a +{Math.round(cfg.zoomJitter * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={0.08}
                step={0.01}
                value={cfg.zoomJitter}
                onChange={(e) => updateAntiFingerprint({ zoomJitter: parseFloat(e.target.value) })}
                className="w-full h-1.5 bg-surface rounded-lg cursor-pointer accent-emerald-500"
              />
            </div>

            <div>
              <div className="flex justify-between text-[11px]">
                <span className="text-slate-400">Grão temporal (Noise)</span>
                <span className="font-mono text-emerald-300">
                  {cfg.grainStrength === 0 ? 'Off' : `Nível ${cfg.grainStrength}`}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={16}
                step={1}
                value={cfg.grainStrength}
                onChange={(e) => updateAntiFingerprint({ grainStrength: Number(e.target.value) })}
                className="w-full h-1.5 bg-surface rounded-lg cursor-pointer accent-emerald-500"
              />
            </div>

            <div className="flex items-center justify-between gap-2 pt-1 border-t border-border/60">
              <span className="text-[11px] text-slate-400 flex items-center gap-1">
                <Shuffle className="w-3 h-3 text-slate-500" />
                Seed (0 = aleatório)
              </span>
              <input
                type="number"
                min={0}
                max={999999}
                value={cfg.seed}
                onChange={(e) => updateAntiFingerprint({ seed: Math.max(0, parseInt(e.target.value, 10) || 0) })}
                className="w-24 rounded-md border border-border bg-surface px-2 py-1 text-xs font-mono text-white text-right"
              />
            </div>
          </div>
        </>
      )}
    </div>
  );
};
