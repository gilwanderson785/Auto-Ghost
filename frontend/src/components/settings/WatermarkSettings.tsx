// language: TypeScript, file: frontend/src/components/settings/WatermarkSettings.tsx
import React from 'react';
import { useEditorStore, useActiveSettings, DEFAULT_WATERMARK } from '../../store/useEditorStore';
import type { WatermarkPosition } from '../../types/editor';
import { AtSign } from 'lucide-react';

const POSITIONS: { id: WatermarkPosition; label: string }[] = [
  { id: 'top-left', label: 'Sup. Esq' },
  { id: 'top-right', label: 'Sup. Dir' },
  { id: 'center', label: 'Centro' },
  { id: 'bottom-left', label: 'Inf. Esq' },
  { id: 'bottom-right', label: 'Inf. Dir' },
  { id: 'moving', label: 'Móvel Suave' },
];

const FONTS = ['Arial', 'Verdana', 'Georgia', 'Times New Roman'];

export const WatermarkSettings: React.FC = () => {
  const settings = useActiveSettings();
  const updateWatermark = useEditorStore((s) => s.updateWatermark);
  const wm = { ...DEFAULT_WATERMARK, ...(settings.watermark || {}) };

  return (
    <div className="space-y-3 bg-surface-elevated/70 border border-border p-3 rounded-xl select-none">
      <label className="flex items-center justify-between gap-2 cursor-pointer">
        <div className="min-w-0">
          <span className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
            <AtSign className="w-3.5 h-3.5 text-primary" />
            Marca d'Água de Texto (@perfil)
          </span>
          <span className="block text-[10px] text-slate-400 mt-0.5">
            Sobrepõe seu @arroba fixo ou em movimento suave para evitar cópia.
          </span>
        </div>
        <input
          type="checkbox"
          role="switch"
          checked={wm.enabled}
          onChange={(e) => updateWatermark({ enabled: e.target.checked })}
          className="h-5 w-9 shrink-0 cursor-pointer appearance-none rounded-full bg-slate-700 transition-colors checked:bg-primary relative before:content-[''] before:absolute before:top-0.5 before:left-0.5 before:h-4 before:w-4 before:rounded-full before:bg-white before:transition-transform checked:before:translate-x-4"
        />
      </label>

      {wm.enabled && (
        <div className="space-y-2.5 pt-1">
          <input
            type="text"
            value={wm.text}
            onChange={(e) => updateWatermark({ text: e.target.value })}
            placeholder="@seuperfil"
            className="w-full rounded-lg border border-border bg-surface px-2.5 py-2 text-xs text-white placeholder:text-slate-500 focus:border-primary focus:outline-none"
          />

          <div className="grid grid-cols-3 gap-1">
            {POSITIONS.map((pos) => (
              <button
                key={pos.id}
                type="button"
                onClick={() => updateWatermark({ position: pos.id })}
                className={`py-1.5 px-1.5 rounded-md border text-[10px] font-semibold transition-all ${
                  wm.position === pos.id
                    ? 'border-primary bg-primary/20 text-white'
                    : 'border-border bg-surface text-slate-400 hover:text-white'
                }`}
              >
                {pos.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <div className="flex justify-between text-[10px] text-slate-400 mb-1">
                <span>Tamanho</span>
                <span className="font-mono text-primary-light">{wm.fontSize}px</span>
              </div>
              <input
                type="range"
                min={16}
                max={96}
                step={2}
                value={wm.fontSize}
                onChange={(e) => updateWatermark({ fontSize: Number(e.target.value) })}
                className="w-full h-1.5 bg-surface rounded-lg cursor-pointer accent-primary"
              />
            </div>

            <div>
              <div className="flex justify-between text-[10px] text-slate-400 mb-1">
                <span>Opacidade</span>
                <span className="font-mono text-primary-light">{Math.round(wm.opacity * 100)}%</span>
              </div>
              <input
                type="range"
                min={0.15}
                max={1}
                step={0.05}
                value={wm.opacity}
                onChange={(e) => updateWatermark({ opacity: parseFloat(e.target.value) })}
                className="w-full h-1.5 bg-surface rounded-lg cursor-pointer accent-primary"
              />
            </div>
          </div>

          <div className="flex items-center gap-2">
            <input
              type="color"
              aria-label="Cor da marca d'água"
              value={wm.color}
              onChange={(e) => updateWatermark({ color: e.target.value })}
              className="h-7 w-9 cursor-pointer rounded border border-border bg-transparent p-0.5"
            />
            <select
              value={wm.fontFamily}
              onChange={(e) => updateWatermark({ fontFamily: e.target.value })}
              className="flex-1 rounded-md border border-border bg-surface px-2 py-1 text-xs text-white"
            >
              {FONTS.map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </select>
            <label className="flex items-center gap-1.5 text-[11px] text-slate-300 cursor-pointer shrink-0">
              <input
                type="checkbox"
                checked={wm.background}
                onChange={(e) => updateWatermark({ background: e.target.checked })}
                className="accent-primary"
              />
              Fundo
            </label>
          </div>

          <div>
            <div className="flex justify-between text-[10px] text-slate-400 mb-1">
              <span>Margem das bordas</span>
              <span className="font-mono text-slate-300">{wm.margin}px</span>
            </div>
            <input
              type="range"
              min={8}
              max={120}
              step={4}
              value={wm.margin}
              onChange={(e) => updateWatermark({ margin: Number(e.target.value) })}
              className="w-full h-1.5 bg-surface rounded-lg cursor-pointer accent-primary"
            />
          </div>
        </div>
      )}
    </div>
  );
};
