// language: TypeScript, file: frontend/src/components/layout/Header.tsx
import React, { useRef, useEffect } from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import { GlobalIndividualToggle } from '../settings/GlobalIndividualToggle';
import { 
  Film, 
  FolderPlus, 
  Save, 
  FolderOpen, 
  Eye, 
  Play,
  Image as ImageIcon,
  MonitorPlay,
  Undo2,
  Redo2,
  BookMarked
} from 'lucide-react';

export const Header: React.FC = () => {
  const projectName = useEditorStore((s) => s.projectName);
  const setProjectName = useEditorStore((s) => s.setProjectName);
  const editorMode = useEditorStore((s) => s.editorMode);
  const setEditorMode = useEditorStore((s) => s.setEditorMode);
  const videos = useEditorStore((s) => s.videos);
  const resetProject = useEditorStore((s) => s.resetProject);
  const exportProjectJson = useEditorStore((s) => s.exportProjectJson);
  const loadProjectJson = useEditorStore((s) => s.loadProjectJson);
  const setMassPreviewOpen = useEditorStore((s) => s.setMassPreviewOpen);
  const setRenderModalOpen = useEditorStore((s) => s.setRenderModalOpen);
  const setRecipesModalOpen = useEditorStore((s) => s.setRecipesModalOpen);
  const canUndo = useEditorStore((s) => s.historyPast.length > 0);
  const canRedo = useEditorStore((s) => s.historyFuture.length > 0);
  const undo = useEditorStore((s) => s.undo);
  const redo = useEditorStore((s) => s.redo);

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Atalhos globais Ctrl+Z (Desfazer) e Ctrl+Y / Ctrl+Shift+Z (Refazer)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTextField =
        target instanceof HTMLTextAreaElement ||
        (target instanceof HTMLInputElement &&
          ['text', 'search', 'number', 'email', 'url', 'password'].includes(target.type)) ||
        target?.isContentEditable;
      if (isTextField) return;

      const mod = e.ctrlKey || e.metaKey;
      if (!mod) return;

      const key = e.key.toLowerCase();
      if (key === 'z' && !e.shiftKey) {
        if (useEditorStore.getState().historyPast.length > 0) {
          e.preventDefault();
          useEditorStore.getState().undo();
        }
      } else if (key === 'y' || (key === 'z' && e.shiftKey)) {
        if (useEditorStore.getState().historyFuture.length > 0) {
          e.preventDefault();
          useEditorStore.getState().redo();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleSaveProject = () => {
    const json = exportProjectJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${projectName.toLowerCase().replace(/\s+/g, '_')}_config.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleLoadFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result as string;
      if (content) {
        const success = loadProjectJson(content);
        if (success) {
          alert('Projeto carregado com sucesso!');
        } else {
          alert('Erro ao carregar o arquivo do projeto JSON.');
        }
      }
    };
    reader.readAsText(file);
  };

  const handleNewProject = () => {
    if (confirm('Deseja iniciar um novo projeto? Todas as alterações não salvas serão perdidas.')) {
      resetProject();
    }
  };

  return (
    <header className="h-14 bg-surface border-b border-border flex items-center justify-between px-4 select-none z-40 shrink-0">
      <input
        ref={fileInputRef}
        type="file"
        accept=".json"
        onChange={handleLoadFile}
        className="hidden"
      />

      {/* Left: Brand & Project Name */}
      <div className="flex items-center gap-4">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-tr from-primary to-accent-purple flex items-center justify-center shadow-md">
            <Film className="w-4 h-4 text-white" />
          </div>
          <div>
            <h1 className="text-sm font-extrabold tracking-tight text-white flex items-center gap-1.5">
              <span>Mass Video Editor</span>
              <span className="text-[10px] bg-primary/20 text-primary-light font-mono px-1.5 py-0.5 rounded font-normal">v1.0</span>
            </h1>
          </div>
        </div>

        <div className="h-5 w-[1px] bg-border mx-1" />

        {/* Editable Project Name */}
        <input
          type="text"
          value={projectName}
          onChange={(e) => setProjectName(e.target.value)}
          className="bg-transparent hover:bg-surface-elevated focus:bg-surface-elevated border border-transparent hover:border-border focus:border-primary text-xs font-medium text-slate-200 px-2 py-1 rounded-md transition-all outline-none max-w-[150px]"
          title="Clique para renomear o projeto"
        />

        {/* Counter Badge */}
        <div className="flex items-center gap-1.5 bg-surface-elevated/90 border border-border px-2.5 py-1 rounded-full text-xs font-mono">
          <span className="text-slate-400">Vídeos:</span>
          <span className="font-bold text-white">{videos.length}</span>
          <span className="text-slate-500 font-normal">/ 100</span>
        </div>
      </div>

      {/* Right: Actions */}
      <div className="flex items-center gap-2">
        {/* Desfazer / Refazer (Undo / Redo) */}
        <div
          role="group"
          aria-label="Histórico de alterações"
          className="flex items-center gap-0.5 p-0.5 bg-surface-elevated rounded-lg border border-border select-none"
        >
          <button
            type="button"
            onClick={undo}
            disabled={!canUndo}
            title="Desfazer última alteração (Ctrl+Z)"
            aria-label="Desfazer"
            className="flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium text-slate-200 hover:text-white hover:bg-surface-hover transition-colors disabled:opacity-35 disabled:hover:bg-transparent disabled:hover:text-slate-200 disabled:cursor-not-allowed"
          >
            <Undo2 className="w-3.5 h-3.5" />
            <span className="hidden 2xl:inline">Desfazer</span>
          </button>

          <div className="h-3.5 w-[1px] bg-border" />

          <button
            type="button"
            onClick={redo}
            disabled={!canRedo}
            title="Refazer alteração (Ctrl+Y ou Ctrl+Shift+Z)"
            aria-label="Refazer"
            className="flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium text-slate-200 hover:text-white hover:bg-surface-hover transition-colors disabled:opacity-35 disabled:hover:bg-transparent disabled:hover:text-slate-200 disabled:cursor-not-allowed"
          >
            <Redo2 className="w-3.5 h-3.5" />
            <span className="hidden 2xl:inline">Refazer</span>
          </button>
        </div>

        <button
          onClick={handleNewProject}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-surface-elevated hover:bg-surface-hover border border-border text-xs font-medium text-slate-300 hover:text-white transition-colors"
          title="Iniciar novo projeto"
        >
          <FolderPlus className="w-3.5 h-3.5" />
          <span className="hidden md:inline">Novo</span>
        </button>

        {/* Seletor de Modo: Com Template vs Sem Template */}
        <div
          role="group"
          aria-label="Modo de edição"
          className="flex items-center gap-0.5 p-0.5 bg-surface rounded-lg border border-border select-none"
        >
          <button
            type="button"
            onClick={() => setEditorMode('template')}
            aria-pressed={editorMode === 'template'}
            title="Editar vídeos dentro de uma imagem de template"
            className={`flex items-center justify-center gap-1.5 py-1 px-2.5 rounded-md text-xs font-semibold transition-all ${
              editorMode === 'template'
                ? 'bg-primary text-white shadow'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <ImageIcon className="w-3.5 h-3.5" />
            <span className="hidden lg:inline">Com Template</span>
          </button>

          <button
            type="button"
            onClick={() => setEditorMode('direct')}
            aria-pressed={editorMode === 'direct'}
            title="Editar vídeos em massa diretamente, sem necessidade de template"
            className={`flex items-center justify-center gap-1.5 py-1 px-2.5 rounded-md text-xs font-semibold transition-all ${
              editorMode === 'direct'
                ? 'bg-emerald-600 text-white shadow'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <MonitorPlay className="w-3.5 h-3.5" />
            <span className="hidden lg:inline">Sem Template</span>
          </button>
        </div>

        <GlobalIndividualToggle />

        <button
          type="button"
          onClick={() => setRecipesModalOpen(true)}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-xs font-semibold text-amber-200 hover:text-white transition-colors"
          title="Aplicar ou salvar receitas completas de projeto com 1 clique"
        >
          <BookMarked className="w-3.5 h-3.5 text-amber-400" />
          <span className="hidden md:inline">Receitas</span>
        </button>

        <button
          onClick={handleSaveProject}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-surface-elevated hover:bg-surface-hover border border-border text-xs font-medium text-slate-300 hover:text-white transition-colors"
          title="Salvar projeto em arquivo JSON"
        >
          <Save className="w-3.5 h-3.5 text-blue-400" />
          <span className="hidden md:inline">Salvar</span>
        </button>

        <button
          onClick={() => fileInputRef.current?.click()}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-surface-elevated hover:bg-surface-hover border border-border text-xs font-medium text-slate-300 hover:text-white transition-colors"
          title="Carregar projeto JSON existente"
        >
          <FolderOpen className="w-3.5 h-3.5 text-amber-400" />
          <span className="hidden md:inline">Carregar</span>
        </button>

        <div className="h-5 w-[1px] bg-border mx-1" />

        <button
          onClick={() => setMassPreviewOpen(true)}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-surface-elevated hover:bg-surface-hover border border-border text-xs font-semibold text-slate-200 hover:text-white transition-colors"
          title={editorMode === 'direct' ? 'Pré-visualizar todos os vídeos' : 'Pré-visualizar todos os vídeos no template'}
        >
          <Eye className="w-3.5 h-3.5 text-accent-purple" />
          <span>Preview</span>
        </button>

        <button
          onClick={() => setRenderModalOpen(true)}
          className="flex items-center gap-2 px-4 py-1.5 rounded-lg bg-primary hover:bg-primary-hover text-white text-xs font-bold shadow-lg shadow-primary/25 transition-all hover:scale-[1.02] active:scale-[0.98]"
        >
          <Play className="w-3.5 h-3.5 fill-white" />
          <span>Processar Vídeos</span>
        </button>
      </div>
    </header>
  );
};
