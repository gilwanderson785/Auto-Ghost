// language: TypeScript, file: frontend/src/components/videos/VideoList.tsx
import React, { useState } from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import { convertVideosInQueue } from '../../utils/videoCompat';
import { VideoCard } from './VideoCard';
import { VideoUploader } from './VideoUploader';
import { Film, Trash2, Search, RotateCcw, Loader2, Wrench } from 'lucide-react';

export const VideoList: React.FC = () => {
  const videos = useEditorStore((s) => s.videos);
  const selectedVideoId = useEditorStore((s) => s.selectedVideoId);
  const clearVideos = useEditorStore((s) => s.clearVideos);
  const resetAllVideosStatus = useEditorStore((s) => s.resetAllVideosStatus);
  const setAllVideosForRender = useEditorStore((s) => s.setAllVideosForRender);

  const [searchQuery, setSearchQuery] = useState('');

  const filteredVideos = videos.filter((v) =>
    v.originalName.toLowerCase().includes(searchQuery.toLowerCase())
  );
  const convertingVideos = videos.filter((v) => v.status === 'analyzing' && v.needsTranscode);
  const failedCompatVideos = videos.filter((v) => v.status !== 'analyzing' && v.needsTranscode);
  const convertedCount = videos.filter((v) => v.transcodedPreview).length;
  const includedCount = videos.filter((v) => v.enabledForRender !== false).length;

  return (
    <div className="flex flex-col h-full space-y-4">
      {/* Header with counter */}
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
            Vídeos Adicionados
          </h3>
          <p className="text-sm font-semibold text-white font-mono">
            {videos.length} <span className="text-slate-500 font-normal">/ 100</span>
          </p>
        </div>

        {videos.length > 0 && (
          <div className="flex items-center gap-2">
            {videos.some((v) => v.status === 'done' || v.status === 'error') && (
              <button
                onClick={() => resetAllVideosStatus('ready')}
                className="flex items-center gap-1 text-[11px] text-slate-400 hover:text-slate-200 transition-colors p-1"
                title="Resetar status dos vídeos para permitir novo processamento"
              >
                <RotateCcw className="w-3.5 h-3.5 text-accent-purple" />
                <span>Resetar Status</span>
              </button>
            )}

            <button
              onClick={() => {
                if (confirm('Deseja remover todos os vídeos da lista?')) {
                  clearVideos();
                }
              }}
              className="flex items-center gap-1 text-[11px] text-slate-400 hover:text-rose-400 transition-colors p-1"
              title="Limpar todos os vídeos"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Limpar</span>
            </button>
          </div>
        )}
      </div>

      {/* Uploader Drop Zone */}
      <VideoUploader />

      {/* Live status banner for automatic HEVC -> H.264 browser compatibility conversion */}
      {convertingVideos.length > 0 && (
        <div className="rounded-xl border border-cyan-500/40 bg-cyan-950/35 px-3 py-2 text-[11px] text-cyan-200 flex items-center gap-2">
          <Loader2 className="w-3.5 h-3.5 text-cyan-400 animate-spin shrink-0" />
          <div className="min-w-0">
            <p className="font-semibold">
              Corrigindo formato p/ navegador ({convertedCount}/{convertedCount + convertingVideos.length})
            </p>
            <p className="text-[10px] text-cyan-300/80">
              Convertendo vídeos HEVC/H.265 para H.264 (sem tela preta)...
            </p>
          </div>
        </div>
      )}

      {failedCompatVideos.length > 0 && (
        <div className="rounded-xl border border-amber-500/40 bg-amber-950/35 px-3 py-2 text-[11px] text-amber-200 space-y-1.5">
          <p className="font-semibold">
            {failedCompatVideos.length} vídeo(s) com codec incompatível (tela preta no navegador).
          </p>
          <button
            type="button"
            onClick={() => void convertVideosInQueue(failedCompatVideos.map((v) => v.id), 3)}
            className="w-full flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded-lg bg-amber-600/30 hover:bg-amber-600/45 border border-amber-500/50 text-[11px] font-semibold text-amber-100 transition-colors"
          >
            <Wrench className="w-3.5 h-3.5" />
            <span>Converter pendentes ({failedCompatVideos.length})</span>
          </button>
        </div>
      )}

      {/* Barra de seleção rápida para renderização seletiva */}
      {videos.length > 0 && (
        <div className="flex items-center justify-between text-[11px] px-2 py-1.5 rounded-lg bg-surface-elevated/60 border border-border">
          <span className="text-slate-400">
            No lote: <strong className="text-white font-mono">{includedCount}/{videos.length}</strong>
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setAllVideosForRender(true)}
              disabled={includedCount === videos.length}
              className="text-primary-light hover:text-white disabled:opacity-40 font-medium"
            >
              Todos
            </button>
            <span className="text-slate-600">•</span>
            <button
              type="button"
              onClick={() => setAllVideosForRender(false)}
              disabled={includedCount === 0}
              className="text-slate-400 hover:text-white disabled:opacity-40 font-medium"
            >
              Nenhum
            </button>
          </div>
        </div>
      )}

      {/* Search filter if more than 3 videos */}
      {videos.length > 3 && (
        <div className="relative">
          <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
          <input
            type="text"
            placeholder="Buscar vídeo..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-surface-elevated border border-border text-xs rounded-lg pl-8 pr-3 py-1.5 text-slate-200 placeholder-slate-500 focus:outline-none focus:border-primary"
          />
        </div>
      )}

      {/* Videos List */}
      <div className="flex-1 overflow-y-auto space-y-2 pr-1 min-h-[160px]">
        {filteredVideos.map((video) => (
          <VideoCard
            key={video.id}
            video={video}
            isSelected={selectedVideoId === video.id}
          />
        ))}

        {videos.length === 0 && (
          <div className="py-8 text-center border border-dashed border-border rounded-xl p-4 text-slate-500 text-xs">
            <Film className="w-8 h-8 mx-auto mb-2 text-slate-600" />
            <p>Nenhum vídeo adicionado ainda.</p>
            <p className="text-[11px] text-slate-600 mt-1">
              Adicione arquivos para começar o enquadramento em massa.
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
