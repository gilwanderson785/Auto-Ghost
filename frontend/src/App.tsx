import React from 'react';
import { Header } from './components/layout/Header';
import { Sidebar } from './components/layout/Sidebar';
import { EditorCanvas } from './components/editor/EditorCanvas';
import { MassPreviewModal } from './components/editor/MassPreviewModal';
import { RenderModal } from './components/render/RenderModal';
import { RecipesModal } from './components/layout/RecipesModal';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { VideoFilterDefs } from './components/common/VideoFilterDefs';

export const App: React.FC = () => {
  return (
    <ErrorBoundary fallbackTitle="Erro na Interface Principal">
      <div className="flex flex-col w-screen h-screen bg-background text-slate-100 overflow-hidden font-sans">
        {/* Filtro SVG compartilhado: prévia dos filtros em tempo real */}
        <VideoFilterDefs />

        {/* Top Header */}
        <Header />

        {/* Main Workspace (2 Regions: Sidebar with every edit option, EditorCanvas) */}
        <main className="flex-1 flex overflow-hidden relative">
          {/* Left Panel: Videos, Template, Config, Filters, Audio */}
          <Sidebar />

          {/* Central Visual Workspace: Template + Video Slot */}
          <ErrorBoundary fallbackTitle="Erro no Editor Visual">
            <EditorCanvas />
          </ErrorBoundary>
        </main>

        {/* Mass Preview Grid Modal */}
        <MassPreviewModal />

        {/* Batch Rendering Modal */}
        <RenderModal />

        {/* Project Recipes / Presets Modal */}
        <RecipesModal />
      </div>
    </ErrorBoundary>
  );
};

export default App;
