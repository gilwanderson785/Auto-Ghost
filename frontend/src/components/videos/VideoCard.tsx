// language: TypeScript, file: frontend/src/components/videos/VideoCard.tsx
import React from 'react';
import type { VideoItem, VideoStatus } from '../../types/editor';
import { useEditorStore } from '../../store/useEditorStore';
import { convertSingleVideoForBrowser } from '../../utils/videoCompat';
import { Trash2, CheckCircle2, Clock, Loader2, AlertCircle, Play, Sliders, RotateCcw, Wrench } from 'lucide-react';

interface VideoCardProps {
  video: VideoItem;
  isSelected: boolean;
}

const STATUS_CONFIG: Record<VideoStatus, { label: string; color: string; icon: React.ReactNode }> = {
  waiting: {
    label: 'Aguardando',
    color: 'bg-slate-700/50 text-slate-300 border-slate-600',
    icon: <Clock className="w-3 h-3 text-slate-400" />
  },
  analyzing: {
    label: 'Analisando',
    color: 'bg-cyan-950/60 text-cyan-300 border-cyan-800',
    icon: <Loader2 className="w-3 h-3 text-cyan-400 animate-spin" />
  },
  ready: {
    label: 'Pronto',
    color: 'bg-blue-950/60 text-blue-300 border-blue-800',
    icon: <CheckCircle2 className="w-3 h-3 text-blue-400" />
  },
  processing: {
    label: 'Processando',
    color: 'bg-amber-950/60 text-amber-300 border-amber-800',
    icon: <Loader2 className="w-3 h-3 text-amber-400 animate-spin" />
  },
  done: {
    label: 'Finalizado',
    color: 'bg-emerald-950/60 text-emerald-300 border-emerald-800',
    icon: <CheckCircle2 className="w-3 h-3 text-emerald-400" />
  },
  error: {
    label: 'Erro',
    color: 'bg-rose-950/60 text-rose-300 border-rose-800',
    icon: <AlertCircle className="w-3 h-3 text-rose-400" />
  }
};

export const VideoCard: React.FC<VideoCardProps> = ({ video, isSelected }) => {
  const selectVideo = useEditorStore((s) => s.selectVideo);
  const removeVideo = useEditorStore((s) => s.removeVideo);
  const toggleVideoForRender = useEditorStore((s) => s.toggleVideoForRender);
  const individualSettings = useEditorStore((s) => s.individualSettings);
  const updateVideoStatus = useEditorStore((s) => s.updateVideoStatus);
  const hasCustomSettings = !!individualSettings[video.id];
  const isIncluded = video.enabledForRender !== false;

  const formatDuration = (seconds: number) => {
    if (!seconds || isNaN(seconds)) return '00:00';
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const statusInfo = STATUS_CONFIG[video.status] || STATUS_CONFIG.waiting;

  return (
    <div
      onClick={() => selectVideo(video.id)}
      className={`group relative flex items-center gap-2.5 p-2.5 rounded-xl border transition-all cursor-pointer select-none ${
        isSelected
          ? 'bg-primary/10 border-primary shadow-[0_0_12px_rgba(59,130,246,0.3)] ring-1 ring-primary'
          : 'bg-surface-elevated/70 border-border hover:bg-surface-hover hover:border-slate-600'
      } ${!isIncluded ? 'opacity-55' : ''}`}
    >
      {/* Checkbox de seleção para renderização seletiva */}
      <input
        type="checkbox"
        checked={isIncluded}
        onClick={(e) => e.stopPropagation()}
        onChange={() => toggleVideoForRender(video.id)}
        aria-label={`Incluir ${video.originalName} na renderização`}
        title={isIncluded ? 'Incluído no lote de renderização (clique para pular)' : 'Pulado na renderização (clique para incluir)'}
        className="w-3.5 h-3.5 rounded border-border bg-surface accent-primary cursor-pointer shrink-0"
      />

      {/* Thumbnail */}
      <div className="relative w-16 h-16 rounded-lg overflow-hidden bg-slate-900 shrink-0 border border-white/5 flex items-center justify-center">
        {video.thumbnail ? (
          <img
            src={video.thumbnail}
            alt={video.originalName}
            className="w-full h-full object-cover"
          />
        ) : (
          <Play className="w-6 h-6 text-slate-600" />
        )}

        {/* Duration badge */}
        <span className="absolute bottom-1 right-1 bg-black/80 text-[10px] font-mono text-slate-200 px-1 rounded">
          {formatDuration(video.duration)}
        </span>
      </div>

      {/* Info */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between gap-1 mb-1">
          <p className="text-xs font-semibold text-slate-200 truncate group-hover:text-white" title={video.originalName}>
            {video.originalName}
          </p>
          <button
            onClick={(e) => {
              e.stopPropagation();
              removeVideo(video.id);
            }}
            className="text-slate-500 hover:text-rose-400 p-1 rounded opacity-0 group-hover:opacity-100 transition-opacity"
            title="Remover vídeo"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="flex items-center gap-2 text-[11px] text-slate-400 font-mono mb-1.5">
          <span>
            {video.width > 0 && video.height > 0 ? `${video.width}×${video.height}` : 'Convertendo...'}
          </span>
          <span>•</span>
          <span>{(video.size / (1024 * 1024)).toFixed(1)} MB</span>
        </div>

        {/* Status & Custom override badges */}
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className={`inline-flex items-center gap-1 text-[10px] font-medium px-2 py-0.5 rounded-full border ${statusInfo.color}`}>
            {statusInfo.icon}
            <span>
              {video.status === 'analyzing' && video.needsTranscode ? 'Convertendo' : statusInfo.label}
            </span>
          </span>

          {video.transcodedPreview && (
            <span
              className="inline-flex items-center gap-1 text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded bg-emerald-950/60 text-emerald-300 border border-emerald-700/50"
              title={`Convertido automaticamente de ${(video.originalCodec || 'HEVC').toUpperCase()} para H.264 compatível`}
            >
              H.264 ✓
            </span>
          )}

          {video.status !== 'analyzing' && video.status !== 'processing' && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                void convertSingleVideoForBrowser(video.id);
              }}
              className={`inline-flex items-center gap-1 text-[10px] font-medium px-1.5 py-0.5 rounded border transition-colors ${
                video.needsTranscode
                  ? 'bg-amber-600/25 hover:bg-amber-600/40 text-amber-200 border-amber-500/50'
                  : 'bg-surface hover:bg-surface-hover text-slate-400 hover:text-white border-border opacity-0 group-hover:opacity-100'
              }`}
              title="Vídeo ficou preto? Converter para formato compatível com o navegador (H.264)"
            >
              <Wrench className="w-2.5 h-2.5 text-amber-400" />
              <span>{video.needsTranscode ? 'Corrigir vídeo' : 'Corrigir'}</span>
            </button>
          )}

          {(video.status === 'done' || video.status === 'error') && !video.needsTranscode && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                updateVideoStatus(video.id, 'ready', 0, undefined, undefined, undefined, undefined, undefined);
              }}
              className="inline-flex items-center gap-1 text-[10px] font-medium px-1.5 py-0.5 rounded bg-surface hover:bg-surface-hover text-slate-400 hover:text-white border border-border transition-colors"
              title="Resetar status deste vídeo para permitir reprocessamento"
            >
              <RotateCcw className="w-2.5 h-2.5 text-accent-purple" />
              <span>Reprocessar</span>
            </button>
          )}

          {hasCustomSettings && (
            <span className="inline-flex items-center gap-1 text-[10px] font-medium px-1.5 py-0.5 rounded bg-purple-950/60 text-purple-300 border border-purple-800">
              <Sliders className="w-2.5 h-2.5" /> Custom
            </span>
          )}
        </div>
      </div>
    </div>
  );
};
