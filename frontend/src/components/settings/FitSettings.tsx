import React from 'react';
import { useEditorStore, useActiveSettings } from '../../store/useEditorStore';
import type { VideoFitMode, SlotBackgroundMode } from '../../types/editor';
import { Crop, Maximize2, Minimize2, StretchHorizontal, Sparkles, AlertTriangle, Eye, Layers } from 'lucide-react';

interface FitOption {
  id: VideoFitMode;
  label: string;
  desc: string;
  icon: React.ReactNode;
  warning?: string;
}

const FIT_OPTIONS: FitOption[] = [
  {
    id: 'auto',
    label: 'Auto Ajuste',
    desc: 'Preenche a área marcada, centraliza e corta o excesso',
    icon: <Crop className="w-4 h-4 text-emerald-400" />
  },
  {
    id: 'cover',
    label: 'Cover',
    desc: 'Preenche toda a área sem barras pretas',
    icon: <Maximize2 className="w-4 h-4 text-primary" />
  },
  {
    id: 'contain',
    label: 'Contain',
    desc: 'Mostra o vídeo completo preservando proporção',
    icon: <Minimize2 className="w-4 h-4 text-emerald-400" />
  },
  {
    id: 'smart',
    label: 'Smart Crop',
    desc: 'Centraliza inteligente focando no conteúdo',
    icon: <Sparkles className="w-4 h-4 text-accent-purple" />
  },
  {
    id: 'stretch',
    label: 'Stretch',
    desc: 'Estica para preencher o slot por completo',
    icon: <StretchHorizontal className="w-4 h-4 text-amber-400" />,
    warning: 'Pode distorcer a proporção do vídeo'
  }
];

export const FitSettings: React.FC = () => {
  const activeSettings = useActiveSettings();
  const updateVideoSettings = useEditorStore((s) => s.updateVideoSettings);
  const editorMode = useEditorStore((s) => s.editorMode);

  const currentBg: SlotBackgroundMode = activeSettings.slotBackground || 'transparent';
  const isDirect = editorMode === 'direct';

  return (
    <div className="space-y-3 bg-surface-elevated/70 border border-border p-3 rounded-xl select-none">
      <div className="flex items-center justify-between">
        <label className="text-xs font-bold text-slate-300 uppercase tracking-wider">
          Enquadramento
        </label>
        <span className="text-[10px] text-primary-light font-mono capitalize">
          Modo: {activeSettings.fit === 'auto' ? 'Auto Ajuste' : activeSettings.fit}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-1.5">
        {FIT_OPTIONS.map((opt) => (
          <button
            key={opt.id}
            onClick={() => updateVideoSettings({ fit: opt.id })}
            className={`flex flex-col text-left p-2.5 rounded-lg border transition-all ${
              activeSettings.fit === opt.id
                ? 'bg-primary/15 border-primary text-white shadow-sm'
                : 'bg-surface border-border text-slate-300 hover:bg-surface-hover hover:border-slate-600'
            }`}
          >
            <div className="flex items-center gap-1.5 mb-1 font-semibold text-xs">
              {opt.icon}
              <span>{opt.label}</span>
            </div>
            <span className="text-[10px] text-slate-400 leading-tight">
              {opt.desc}
            </span>
          </button>
        ))}
      </div>

      {activeSettings.fit === 'stretch' && (
        <div className="flex items-center gap-1.5 p-2 rounded-lg bg-amber-950/40 border border-amber-800/60 text-amber-300 text-[11px]">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
          <span>Atenção: o modo Stretch distorce a proporção original do vídeo.</span>
        </div>
      )}

      <div className="pt-2 border-t border-border space-y-2">
        <div className="flex items-center justify-between">
          <label htmlFor="video-corner-radius" className="text-[11px] font-bold text-slate-300 uppercase tracking-wider">Cantos arredondados</label>
          <span className="text-[10px] font-mono text-primary-light">{activeSettings.cornerRadius || 0} px</span>
        </div>
        <input
          id="video-corner-radius"
          type="range"
          min="0"
          max="160"
          step="2"
          value={activeSettings.cornerRadius || 0}
          onChange={(event) => updateVideoSettings({ cornerRadius: Number(event.target.value) })}
          className="w-full accent-primary"
        />
        <p className="text-[10px] text-slate-400">0 px mantém os cantos retos. O ajuste segue o escopo global ou individual selecionado.</p>
      </div>

      <div className="pt-2 border-t border-border space-y-2">
        <div className="flex items-center justify-between">
          <label htmlFor="video-border-width" className="text-[11px] font-bold text-slate-300 uppercase tracking-wider">Contorno do vídeo</label>
          <span className="text-[10px] font-mono text-primary-light">{activeSettings.borderWidth || 0} px</span>
        </div>
        <input
          id="video-border-width"
          type="range"
          min="0"
          max="32"
          step="1"
          value={activeSettings.borderWidth || 0}
          onChange={(event) => updateVideoSettings({ borderWidth: Number(event.target.value) })}
          className="w-full accent-primary"
        />
        <div className="flex items-center gap-2">
          <input
            id="video-border-color"
            type="color"
            aria-label="Cor do contorno do vídeo"
            value={activeSettings.borderColor || '#000000'}
            onChange={(event) => updateVideoSettings({ borderColor: event.target.value })}
            className="h-8 w-10 cursor-pointer rounded border border-border bg-transparent p-0.5"
          />
          <label htmlFor="video-border-color" className="text-xs text-slate-300">Cor da linha</label>
          <span className="ml-auto font-mono text-[10px] text-slate-400">{activeSettings.borderColor || '#000000'}</span>
        </div>
        <p className="text-[10px] text-slate-400">0 px desativa o contorno. Ele permanece sobre o vídeo após o auto ajuste.</p>
      </div>

      {/* Background fill / Sobras treatment */}
      <div className="pt-2 border-t border-border space-y-1.5">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-bold text-slate-300 uppercase tracking-wider flex items-center gap-1">
            <Layers className="w-3 h-3 text-primary" />
            <span>Fundo das Sobras (Sem Barras Pretas)</span>
          </span>
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          <button
            onClick={() => updateVideoSettings({ slotBackground: 'transparent' })}
            className={`flex items-center justify-center gap-1.5 p-2 rounded-lg border text-xs font-medium transition-all ${
              currentBg === 'transparent'
                ? 'bg-primary/20 border-primary text-white font-semibold'
                : 'bg-surface border-border text-slate-400 hover:text-white hover:bg-surface-hover'
            }`}
          >
            <Eye className="w-3.5 h-3.5 text-primary" />
            <span>{isDirect ? 'Cor de Fundo' : 'Mostra Template'}</span>
          </button>

          <button
            onClick={() => updateVideoSettings({ slotBackground: 'blur' })}
            className={`flex items-center justify-center gap-1.5 p-2 rounded-lg border text-xs font-medium transition-all ${
              currentBg === 'blur'
                ? 'bg-purple-600/30 border-purple-500 text-white font-semibold shadow-sm'
                : 'bg-surface border-border text-slate-400 hover:text-white hover:bg-surface-hover'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 text-accent-purple" />
            <span>Desfoque (Blur)</span>
          </button>
        </div>
        <p className="text-[10px] text-slate-400">
          {currentBg === 'transparent'
            ? isDirect
              ? 'A cor de fundo configurada na aba Tela aparece por baixo de qualquer espaço restante.'
              : 'O template visual aparece diretamente por baixo de qualquer espaço restante.'
            : 'Preenche os cantos restantes com um desfoque estético do próprio vídeo.'}
        </p>
      </div>
    </div>
  );
};
