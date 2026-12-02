// language: TypeScript, file: frontend/src/components/settings/GlobalIndividualToggle.tsx
import React from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import { Users, User } from 'lucide-react';

/**
 * Seletor de escopo das alterações (fica no cabeçalho, ao lado de "Novo").
 * - Todos os vídeos: qualquer ajuste (corte, filtro, áudio, velocidade, imagem...) vale para todos.
 * - Apenas este: o ajuste vale somente para o vídeo selecionado.
 */
export const GlobalIndividualToggle: React.FC = () => {
  const editScope = useEditorStore((s) => s.editScope);
  const setEditScope = useEditorStore((s) => s.setEditScope);
  const selectedVideoId = useEditorStore((s) => s.selectedVideoId);
  const videos = useEditorStore((s) => s.videos);

  const selectedVideo = videos.find((v) => v.id === selectedVideoId);

  return (
    <div
      role="group"
      aria-label="Aplicar alterações em"
      className="flex items-center gap-0.5 p-0.5 bg-surface rounded-lg border border-border select-none"
    >
      <button
        type="button"
        onClick={() => setEditScope('global')}
        aria-pressed={editScope === 'global'}
        title="Qualquer alteração será aplicada em todos os vídeos"
        className={`flex items-center justify-center gap-1.5 py-1 px-2.5 rounded-md text-xs font-semibold transition-all ${
          editScope === 'global' ? 'bg-primary text-white shadow' : 'text-slate-400 hover:text-white'
        }`}
      >
        <Users className="w-3.5 h-3.5" />
        <span className="hidden lg:inline">Todos os vídeos</span>
      </button>

      <button
        type="button"
        onClick={() => setEditScope('individual')}
        disabled={!selectedVideo}
        aria-pressed={editScope === 'individual'}
        title={
          !selectedVideo
            ? 'Selecione um vídeo primeiro'
            : `Alterações apenas em: ${selectedVideo.originalName}`
        }
        className={`flex items-center justify-center gap-1.5 py-1 px-2.5 rounded-md text-xs font-semibold transition-all ${
          editScope === 'individual'
            ? 'bg-purple-600 text-white shadow'
            : 'text-slate-400 hover:text-white disabled:opacity-40 disabled:hover:text-slate-400'
        }`}
      >
        <User className="w-3.5 h-3.5" />
        <span className="hidden lg:inline">Apenas este</span>
      </button>
    </div>
  );
};
