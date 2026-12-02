// language: TypeScript, file: frontend/src/components/settings/QualitySettings.tsx
import React from 'react';
import {
  useEditorStore,
  useCanvasResolution,
  VIDEO_QUALITY_OPTIONS,
  computeQualityDimensions,
} from '../../store/useEditorStore';
import { Tv } from 'lucide-react';

interface QualitySettingsProps {
  disabled?: boolean;
  compact?: boolean;
}

export const QualitySettings: React.FC<QualitySettingsProps> = ({
  disabled = false,
  compact = false,
}) => {
  const exportQuality = useEditorStore((s) => s.exportQuality);
  const setExportQuality = useEditorStore((s) => s.setExportQuality);
  const editorMode = useEditorStore((s) => s.editorMode);
  const directConfig = useEditorStore((s) => s.directConfig);
  const canvasRes = useCanvasResolution();

  const outDims = computeQualityDimensions(canvasRes.width, canvasRes.height, exportQuality);
  const isMixedOriginal =
    exportQuality === 'original' &&
    editorMode === 'direct' &&
    directConfig.resolutionMode === 'original';

  return (
    <div
      className={`space-y-2.5 rounded-xl border border-border bg-surface-elevated/70 select-none ${
        compact ? 'p-3.5' : 'p-3'
      }`}
    >
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <label className="text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
          <Tv className="w-3.5 h-3.5 text-primary" />
          <span>Qualidade de Exportação</span>
        </label>
        <span className="text-[11px] font-mono text-primary-light bg-primary/10 border border-primary/30 px-2 py-0.5 rounded-md">
          {isMixedOriginal
            ? `Original (${outDims.width}×${outDims.height})`
            : `${exportQuality === 'original' ? 'Original' : exportQuality} • ${outDims.width}×${outDims.height}`}
        </span>
      </div>

      <div
        role="group"
        aria-label="Qualidade do vídeo ao exportar"
        className={`grid gap-1.5 ${
          compact ? 'grid-cols-4 sm:grid-cols-7' : 'grid-cols-4'
        }`}
      >
        {VIDEO_QUALITY_OPTIONS.map((opt) => {
          const isActive = exportQuality === opt.id;
          const previewDims = computeQualityDimensions(canvasRes.width, canvasRes.height, opt.id);
          return (
            <button
              key={opt.id}
              type="button"
              disabled={disabled}
              onClick={() => setExportQuality(opt.id)}
              aria-pressed={isActive}
              title={`${opt.label} (${opt.tag}) — ${previewDims.width}×${previewDims.height}px`}
              className={`flex flex-col items-center justify-center rounded-lg border py-1.5 px-1.5 transition-all disabled:opacity-50 ${
                isActive
                  ? 'border-primary bg-primary/20 text-white shadow-sm ring-1 ring-primary/60'
                  : 'border-border bg-surface text-slate-300 hover:border-slate-500 hover:bg-surface-hover hover:text-white'
              }`}
            >
              <span className="text-xs font-bold font-mono leading-tight">{opt.label}</span>
              <span
                className={`text-[9px] leading-tight mt-0.5 ${
                  isActive ? 'text-primary-light' : 'text-slate-500'
                }`}
              >
                {opt.tag}
              </span>
            </button>
          );
        })}
      </div>

      <p className="text-[10px] text-slate-400 leading-snug">
        {exportQuality === 'original'
          ? 'Mantém a resolução original do projeto sem redimensionamento adicional.'
          : `Redimensiona mantendo a proporção (menor lado em ${exportQuality} → ${outDims.width}×${outDims.height}px) e ajusta o bitrate de vídeo e áudio automaticamente.`}
      </p>
    </div>
  );
};
