// language: TypeScript, file: frontend/src/components/layout/Sidebar.tsx
import React from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import type { SidebarTab } from '../../store/useEditorStore';
import { VideoList } from '../videos/VideoList';
import { TemplateSection } from './TemplateSection';
import { SettingsTab } from './SettingsTab';
import { FiltersTab } from './FiltersTab';
import { AudioTab } from './AudioTab';
import { Film, Image as ImageIcon, MonitorPlay, Palette, SlidersHorizontal, AudioLines, Users, User } from 'lucide-react';
import { hasEdgeCrop, hasVisualFilters } from '../../utils/filters';
import { hasAudioProcessing } from '../../utils/audio';

const EDIT_TABS: SidebarTab[] = ['config', 'filtros', 'audio'];

export const Sidebar: React.FC = () => {
  const activeTab = useEditorStore((s) => s.activeSidebarTab);
  const setActiveTab = useEditorStore((s) => s.setActiveSidebarTab);
  const editorMode = useEditorStore((s) => s.editorMode);
  const videos = useEditorStore((s) => s.videos);
  const filters = useEditorStore((s) => s.filters);
  const audio = useEditorStore((s) => s.audio);
  const editScope = useEditorStore((s) => s.editScope);
  const selectedVideoId = useEditorStore((s) => s.selectedVideoId);
  const filtersActive = hasVisualFilters(filters) || filters.vignette > 0 || hasEdgeCrop(filters);
  const audioActive = hasAudioProcessing(audio);
  const selectedVideo = videos.find((v) => v.id === selectedVideoId);
  const isEditTab = EDIT_TABS.includes(activeTab);

  const tabClass = (tab: SidebarTab, highlighted = false) =>
    `flex-1 min-w-0 flex flex-col items-center justify-center gap-0.5 py-1.5 text-[10px] font-semibold rounded-lg transition-all ${
      activeTab === tab
        ? 'bg-primary text-white shadow-md'
        : highlighted
        ? 'text-sky-300 bg-sky-950/40 hover:bg-sky-900/50 border border-sky-500/30'
        : 'text-slate-400 hover:text-white hover:bg-surface-hover'
    }`;

  return (
    <aside
      className={`${
        isEditTab ? 'w-[26rem]' : 'w-80'
      } h-full bg-surface border-r border-border flex flex-col shrink-0 select-none z-30 transition-all duration-200`}
    >
      {/* Sidebar Tabs */}
      <div className="flex border-b border-border bg-surface-elevated/50 p-1 gap-1">
        <button type="button" onClick={() => setActiveTab('videos')} className={tabClass('videos')}>
          <span className="flex items-center gap-1">
            <Film className="w-4 h-4 shrink-0" />
            {videos.length > 0 && (
              <span
                className={`text-[9px] px-1 rounded-full font-mono ${
                  activeTab === 'videos' ? 'bg-white/20 text-white' : 'bg-surface-elevated text-slate-300'
                }`}
              >
                {videos.length}
              </span>
            )}
          </span>
          <span>Vídeos</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('template')}
          className={
            activeTab === 'template'
              ? tabClass('template')
              : editorMode === 'direct'
              ? 'flex-1 min-w-0 flex flex-col items-center justify-center gap-0.5 py-1.5 text-[10px] font-semibold rounded-lg transition-all text-emerald-300 bg-emerald-950/40 hover:bg-emerald-900/50 border border-emerald-500/30'
              : tabClass('template')
          }
          title={editorMode === 'direct' ? 'Modo Sem Template (Formato e Fundo)' : 'Template Visual e Capa'}
        >
          {editorMode === 'direct' ? (
            <MonitorPlay className="w-4 h-4 shrink-0" />
          ) : (
            <ImageIcon className="w-4 h-4 shrink-0" />
          )}
          <span>{editorMode === 'direct' ? 'Tela' : 'Template'}</span>
        </button>

        <button type="button" onClick={() => setActiveTab('config')} className={tabClass('config')}>
          <SlidersHorizontal className="w-4 h-4 shrink-0" />
          <span>Config.</span>
        </button>

        <button type="button" onClick={() => setActiveTab('filtros')} className={tabClass('filtros', filtersActive)}>
          <Palette className="w-4 h-4 shrink-0" />
          <span>Filtros</span>
        </button>

        <button type="button" onClick={() => setActiveTab('audio')} className={tabClass('audio', audioActive)}>
          <AudioLines className="w-4 h-4 shrink-0" />
          <span>Áudio</span>
        </button>
      </div>

      {/* Escopo atual das alterações (definido ao lado de "Novo", no topo) */}
      {isEditTab && (
        <div
          className={`flex items-center gap-1.5 px-3 py-1.5 text-[11px] border-b ${
            editScope === 'individual' && selectedVideo
              ? 'text-purple-200 bg-purple-950/40 border-purple-800/60'
              : 'text-slate-300 bg-surface-elevated/40 border-border'
          }`}
        >
          {editScope === 'individual' && selectedVideo ? (
            <>
              <User className="w-3 h-3 shrink-0" />
              <span className="truncate">
                Apenas este: <b className="text-white">{selectedVideo.originalName}</b>
              </span>
            </>
          ) : (
            <>
              <Users className="w-3 h-3 shrink-0" />
              <span>
                Alterações em <b className="text-white">todos os vídeos</b> ({videos.length})
              </span>
            </>
          )}
        </div>
      )}

      {/* Tab Content */}
      <div className="flex-1 p-4 overflow-y-auto">
        {activeTab === 'videos' && <VideoList />}
        {activeTab === 'template' && <TemplateSection />}
        {activeTab === 'config' && <SettingsTab />}
        {activeTab === 'filtros' && <FiltersTab />}
        {activeTab === 'audio' && <AudioTab />}
      </div>
    </aside>
  );
};
