// language: TypeScript, file: frontend/src/components/editor/EditorCanvas.tsx
import React, { useRef, useEffect } from 'react';
import { useEditorStore, useCanvasResolution, useSelectedVideoSettings } from '../../store/useEditorStore';
import { TemplateLayer } from './TemplateLayer';
import { VideoSlot } from './VideoSlot';
import { VideoLayer } from './VideoLayer';
import { OverlayLayer } from './OverlayLayer';
import { VideoPlayerBar } from './VideoPlayerBar';
import { SafeAreaOverlay } from './SafeAreaOverlay';
import { AlignmentGuides } from './AlignmentGuides';
import { generateSampleTemplate } from '../../utils/sampleTemplates';
import { 
  ZoomIn, 
  ZoomOut, 
  Maximize2, 
  ShieldAlert, 
  Ruler, 
  Plus, 
  Sparkles, 
  Upload, 
  Layers,
  MonitorPlay,
  SlidersHorizontal,
  SplitSquareHorizontal
} from 'lucide-react';

export const EditorCanvas: React.FC = () => {
  const editorMode = useEditorStore((s) => s.editorMode);
  const setEditorMode = useEditorStore((s) => s.setEditorMode);
  const directConfig = useEditorStore((s) => s.directConfig);
  const updateDirectConfig = useEditorStore((s) => s.updateDirectConfig);
  const template = useEditorStore((s) => s.template);
  const setTemplate = useEditorStore((s) => s.setTemplate);
  const isSlotCreated = useEditorStore((s) => s.isSlotCreated);
  const createVideoSlot = useEditorStore((s) => s.createVideoSlot);
  const setActiveSidebarTab = useEditorStore((s) => s.setActiveSidebarTab);
  const videos = useEditorStore((s) => s.videos);
  
  const canvasZoom = useEditorStore((s) => s.canvasZoom);
  const setCanvasZoom = useEditorStore((s) => s.setCanvasZoom);
  
  const showSafeArea = useEditorStore((s) => s.showSafeArea);
  const setShowSafeArea = useEditorStore((s) => s.setShowSafeArea);
  
  const showGuides = useEditorStore((s) => s.showGuides);
  const setShowGuides = useEditorStore((s) => s.setShowGuides);
  const compareOriginal = useEditorStore((s) => s.compareOriginal);
  const setCompareOriginal = useEditorStore((s) => s.setCompareOriginal);
  const currentTime = useEditorStore((s) => s.currentTime);
  const selectedSettings = useSelectedVideoSettings();

  const canvasRes = useCanvasResolution();
  const isDirect = editorMode === 'direct';
  const isCanvasActive = isDirect || Boolean(template);
  const wm = selectedSettings.watermark;
  const showWatermark = Boolean(!compareOriginal && wm?.enabled && wm.text.trim());

  const containerRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Auto calculate initial fit zoom when canvas dimensions change or window resizes
  useEffect(() => {
    if (!isCanvasActive || !containerRef.current) return;

    const fitCanvas = () => {
      if (!containerRef.current) return;
      const { clientWidth, clientHeight } = containerRef.current;
      const paddingW = 60;
      const paddingH = 180; // Espaço reservado para controles superiores (40px) + player inferior (110px) + margem de segurança
      const availableW = clientWidth - paddingW;
      const availableH = clientHeight - paddingH;

      const tW = canvasRes.width || 1080;
      const tH = canvasRes.height || 1920;
      const scaleW = availableW / tW;
      const scaleH = availableH / tH;
      if (scaleW > 0 && scaleH > 0) {
        const optimalZoom = Math.min(scaleW, scaleH, 1.0);
        setCanvasZoom(Math.max(0.15, Math.min(1.2, optimalZoom)));
      }
    };

    fitCanvas();
    window.addEventListener('resize', fitCanvas);
    return () => window.removeEventListener('resize', fitCanvas);
  }, [isCanvasActive, editorMode, template?.id, canvasRes.width, canvasRes.height, setCanvasZoom]);

  const handleZoom = (delta: number) => {
    setCanvasZoom(Math.max(0.15, Math.min(2.0, canvasZoom + delta)));
  };

  const handleFitScreen = () => {
    if (!containerRef.current || !isCanvasActive) return;
    const { clientWidth, clientHeight } = containerRef.current;
    const paddingW = 60;
    const paddingH = 180;
    const tW = canvasRes.width || 1080;
    const tH = canvasRes.height || 1920;
    const scaleW = (clientWidth - paddingW) / tW;
    const scaleH = (clientHeight - paddingH) / tH;
    if (scaleW > 0 && scaleH > 0) {
      setCanvasZoom(Math.max(0.15, Math.min(1.0, Math.min(scaleW, scaleH))));
    }
  };

  const handleTemplateUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      setTemplate({
        id: `tpl-${Date.now()}`,
        file,
        filename: file.name,
        url,
        width: img.naturalWidth || 1080,
        height: img.naturalHeight || 1920,
      });
      createVideoSlot();
    };
    img.src = url;
    e.target.value = '';
  };

  const handleLoadSample = (sampleType: 'reels-clean' | 'podcast-dark' | 'gradient-glow') => {
    const tpl = generateSampleTemplate(sampleType);
    setTemplate(tpl);
    createVideoSlot();
  };

  const handleStartWithoutTemplate = () => {
    setEditorMode('direct');
    if (videos.length === 0) {
      setActiveSidebarTab('videos');
    }
  };

  return (
    <div 
      ref={containerRef}
      className="relative flex-1 h-full canvas-grid-pattern overflow-auto flex items-center justify-center p-8 pb-36 select-none"
    >
      {/* Hidden Template File Input */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/png, image/jpeg, image/jpg, image/webp"
        onChange={handleTemplateUpload}
        className="hidden"
      />

      {/* Floating Canvas Top Left Controls */}
      {isCanvasActive && (
        <div className="absolute top-4 left-4 z-40 flex items-center gap-2 bg-surface/90 backdrop-blur-md border border-border px-3 py-1.5 rounded-lg shadow-xl">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-200 pr-2 border-r border-border">
            {isDirect ? (
              <MonitorPlay className="w-4 h-4 text-emerald-400" />
            ) : (
              <Layers className="w-4 h-4 text-primary" />
            )}
            <span>{canvasRes.width} × {canvasRes.height}</span>
          </div>

          {isDirect ? (
            <div className="flex items-center gap-2">
              <span className="text-[11px] text-emerald-400 font-mono flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                Sem Template
                {directConfig.resolutionMode === 'original' ? ' (Original)' : ` (${directConfig.resolutionMode})`}
              </span>
              <button
                type="button"
                onClick={() => updateDirectConfig({ fillFrame: !directConfig.fillFrame })}
                className="text-[10px] font-semibold px-2 py-0.5 rounded bg-surface-elevated hover:bg-surface-hover border border-border text-slate-300 hover:text-white transition-colors"
                title={directConfig.fillFrame ? 'Desbloquear para redimensionar a área do vídeo' : 'Voltar o vídeo para tela cheia'}
              >
                {directConfig.fillFrame ? 'Tela Cheia' : 'Área Livre'}
              </button>
              <button
                type="button"
                onClick={() => setActiveSidebarTab('template')}
                className="flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-300 transition-colors"
                title="Alterar formato e fundo do modo sem template"
              >
                <SlidersHorizontal className="w-3 h-3" />
                <span>Formato</span>
              </button>
            </div>
          ) : !isSlotCreated ? (
            <button
              onClick={() => createVideoSlot()}
              className="flex items-center gap-1.5 bg-primary hover:bg-primary-hover text-white text-xs font-medium px-2.5 py-1 rounded transition-colors"
            >
              <Plus className="w-3.5 h-3.5" /> Criar Área de Vídeo
            </button>
          ) : (
            <span className="text-[11px] text-emerald-400 font-mono flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" /> Área Ativa
            </span>
          )}
        </div>
      )}

      {/* Floating Canvas Top Right: Zoom, Fit, Safe Area, Guides */}
      {isCanvasActive && (
        <div className="absolute top-4 right-4 z-40 flex items-center gap-1 bg-surface/90 backdrop-blur-md border border-border p-1 rounded-xl shadow-2xl">
          <button
            onClick={() => handleZoom(-0.05)}
            className="p-1.5 hover:bg-surface-hover rounded text-slate-300 hover:text-white transition-colors"
            title="Diminuir Zoom"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          
          <span className="px-2 text-xs font-mono font-medium text-slate-300 min-w-[45px] text-center">
            {Math.round(canvasZoom * 100)}%
          </span>

          <button
            onClick={() => handleZoom(0.05)}
            className="p-1.5 hover:bg-surface-hover rounded text-slate-300 hover:text-white transition-colors"
            title="Aumentar Zoom"
          >
            <ZoomIn className="w-4 h-4" />
          </button>

          <div className="h-4 w-[1px] bg-border mx-1" />

          <button
            onClick={handleFitScreen}
            className="p-1.5 hover:bg-surface-hover rounded text-slate-300 hover:text-white transition-colors flex items-center gap-1 text-xs px-2"
            title="Ajustar à Tela"
          >
            <Maximize2 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Ajustar</span>
          </button>

          <div className="h-4 w-[1px] bg-border mx-1" />

          <button
            onClick={() => setShowSafeArea(!showSafeArea)}
            className={`p-1.5 rounded transition-colors flex items-center gap-1 text-xs px-2 ${
              showSafeArea 
                ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40' 
                : 'hover:bg-surface-hover text-slate-300 hover:text-white'
            }`}
            title="Safe Area Instagram/Reels"
          >
            <ShieldAlert className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Safe Area</span>
          </button>

          <button
            onClick={() => setShowGuides(!showGuides)}
            className={`p-1.5 rounded transition-colors flex items-center gap-1 text-xs px-2 ${
              showGuides 
                ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40' 
                : 'hover:bg-surface-hover text-slate-300 hover:text-white'
            }`}
            title="Guias de Alinhamento"
          >
            <Ruler className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Guias</span>
          </button>

          <button
            type="button"
            onClick={() => setCompareOriginal(!compareOriginal)}
            className={`p-1.5 rounded transition-colors flex items-center gap-1 text-xs px-2 ${
              compareOriginal
                ? 'bg-amber-500/25 text-amber-200 border border-amber-500/50'
                : 'hover:bg-surface-hover text-slate-300 hover:text-white'
            }`}
            title="Comparar Antes / Depois (clique ou segure Alt)"
          >
            <SplitSquareHorizontal className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Original</span>
          </button>
        </div>
      )}

      {/* Barra de Reprodução e Transporte abaixo do vídeo */}
      {isCanvasActive && (
        <div className="absolute bottom-2 left-1/2 -translate-x-1/2 z-40 w-[96%] max-w-2xl">
          <VideoPlayerBar />
        </div>
      )}

      {/* Main Content: Active Canvas (Template or Direct) or Empty Onboarding State */}
      {isCanvasActive ? (
        <div
          style={{
            width: `${canvasRes.width}px`,
            height: `${canvasRes.height}px`,
            transform: `scale(${canvasZoom})`,
            transformOrigin: 'center center',
            backgroundColor: isDirect ? directConfig.backgroundColor : undefined,
          }}
          className="relative bg-slate-950 shadow-2xl transition-transform duration-100 ease-out border border-white/10"
        >
          {/* Background visual template (only in template mode) */}
          {!isDirect && template && <TemplateLayer template={template} />}

          {/* Direct Full-Frame Video or Interactive Video Slot */}
          {isDirect && directConfig.fillFrame ? (
            <div className="absolute inset-0 z-20">
              <VideoLayer
                slotWidth={canvasRes.width}
                slotHeight={canvasRes.height}
                canvasZoom={canvasZoom}
              />
            </div>
          ) : (
            isSlotCreated && (
              <VideoSlot
                canvasZoom={canvasZoom}
                templateWidth={canvasRes.width}
                templateHeight={canvasRes.height}
              />
            )
          )}

          {/* User images on top of the video */}
          {!compareOriginal && (
            <OverlayLayer
              canvasZoom={canvasZoom}
              templateWidth={canvasRes.width}
              templateHeight={canvasRes.height}
            />
          )}

          {/* Text Watermark (@handle) Preview */}
          {showWatermark && wm && (() => {
            const margin = Math.max(0, wm.margin ?? 28);
            const posStyle: React.CSSProperties = {
              position: 'absolute',
              fontFamily: wm.fontFamily || 'Arial',
              fontSize: `${wm.fontSize || 34}px`,
              fontWeight: 700,
              color: wm.color || '#ffffff',
              opacity: wm.opacity ?? 0.65,
              textShadow: '0 2px 4px rgba(0,0,0,0.85)',
              pointerEvents: 'none',
              zIndex: 26,
              whiteSpace: 'nowrap',
            };
            if (wm.position === 'top-left') {
              posStyle.left = `${margin}px`;
              posStyle.top = `${margin}px`;
            } else if (wm.position === 'top-right') {
              posStyle.right = `${margin}px`;
              posStyle.top = `${margin}px`;
            } else if (wm.position === 'bottom-left') {
              posStyle.left = `${margin}px`;
              posStyle.bottom = `${margin}px`;
            } else if (wm.position === 'center') {
              posStyle.left = '50%';
              posStyle.top = '50%';
              posStyle.transform = 'translate(-50%, -50%)';
            } else if (wm.position === 'moving') {
              const rx = Math.max(0, canvasRes.width * 0.36 - margin);
              const ry = Math.max(0, canvasRes.height * 0.38 - margin);
              const px = canvasRes.width / 2 + rx * Math.sin(currentTime * 0.55);
              const py = canvasRes.height / 2 + ry * Math.cos(currentTime * 0.41);
              posStyle.left = `${px}px`;
              posStyle.top = `${py}px`;
              posStyle.transform = 'translate(-50%, -50%)';
            } else {
              posStyle.right = `${margin}px`;
              posStyle.bottom = `${margin}px`;
            }
            return (
              <div
                aria-hidden="true"
                style={posStyle}
                className={wm.background ? 'px-3 py-1 rounded-lg bg-black/50' : ''}
              >
                {wm.text}
              </div>
            );
          })()}

          {/* Instagram / TikTok Safe Area Overlay */}
          <SafeAreaOverlay width={canvasRes.width} height={canvasRes.height} />

          {/* Smart Alignment Guides */}
          <AlignmentGuides
            templateWidth={canvasRes.width}
            templateHeight={canvasRes.height}
          />
        </div>
      ) : (
        /* Empty Onboarding State */
        <div className="max-w-2xl w-full bg-surface/95 border border-border rounded-2xl p-8 shadow-2xl backdrop-blur-xl text-center">
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-primary to-accent-purple flex items-center justify-center mx-auto mb-6 shadow-glow-primary">
            <Sparkles className="w-8 h-8 text-white" />
          </div>

          <h2 className="text-2xl font-bold text-white tracking-tight mb-2">
            Crie seu primeiro projeto
          </h2>
          <p className="text-slate-400 text-sm mb-6">
            Edite até 100 vídeos simultâneos com um template visual ou direto sem template.
          </p>

          {/* Numbered guide */}
          <div className="bg-surface-elevated/70 border border-border/80 rounded-xl p-4 text-left mb-6 space-y-2.5">
            {[
              "1. Escolha editar sem template (direto) ou adicione seu template visual",
              "2. Adicione seus vídeos (até 100 arquivos)",
              "3. Ajuste filtros, áudio, velocidade, corte, legendas ou imagens",
              "4. Verifique o resultado na pré-visualização em massa",
              "5. Processe todos os vídeos em lote com 1 clique"
            ].map((step, idx) => (
              <div key={idx} className="flex items-center text-xs font-medium text-slate-300 gap-2.5">
                <span className="w-5 h-5 rounded-full bg-primary/20 text-primary-light flex items-center justify-center font-mono text-[11px] font-bold shrink-0">
                  {idx + 1}
                </span>
                <span>{step.substring(3)}</span>
              </div>
            ))}
          </div>

          {/* Action buttons */}
          <div className="flex flex-col sm:flex-row items-center gap-3 justify-center mb-6 flex-wrap">
            <button
              type="button"
              onClick={handleStartWithoutTemplate}
              className="w-full sm:w-auto flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-500 text-white font-semibold px-6 py-3 rounded-xl shadow-lg shadow-emerald-600/20 transition-all hover:scale-[1.02] active:scale-[0.98]"
            >
              <MonitorPlay className="w-4 h-4" />
              <span>
                Editar Sem Template
                {videos.length > 0 ? ` (${videos.length})` : ''}
              </span>
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="w-full sm:w-auto flex items-center justify-center gap-2 bg-primary hover:bg-primary-hover text-white font-semibold px-5 py-3 rounded-xl shadow-lg shadow-primary/20 transition-all hover:scale-[1.02] active:scale-[0.98]"
            >
              <Upload className="w-4 h-4" />
              <span>Enviar Template</span>
            </button>

            <button
              type="button"
              onClick={() => handleLoadSample('reels-clean')}
              className="w-full sm:w-auto flex items-center justify-center gap-2 bg-surface-elevated hover:bg-surface-hover border border-border text-slate-200 font-semibold px-5 py-3 rounded-xl transition-all"
            >
              <Sparkles className="w-4 h-4 text-accent-purple" />
              <span>Usar Template Pronto</span>
            </button>
          </div>

          {/* Quick preset chips */}
          <div className="pt-4 border-t border-border flex items-center justify-center gap-2 flex-wrap text-xs text-slate-400">
            <span>Modelos rápidos:</span>
            <button
              type="button"
              onClick={() => handleLoadSample('reels-clean')}
              className="px-2.5 py-1 rounded-full bg-surface-elevated hover:bg-surface-hover border border-border text-slate-300 hover:text-white transition-colors"
            >
              Cortes Reais 9:16
            </button>
            <button
              type="button"
              onClick={() => handleLoadSample('podcast-dark')}
              className="px-2.5 py-1 rounded-full bg-surface-elevated hover:bg-surface-hover border border-border text-slate-300 hover:text-white transition-colors"
            >
              Dark Podcast
            </button>
            <button
              type="button"
              onClick={() => handleLoadSample('gradient-glow')}
              className="px-2.5 py-1 rounded-full bg-surface-elevated hover:bg-surface-hover border border-border text-slate-300 hover:text-white transition-colors"
            >
              Cyberpunk Glow
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
