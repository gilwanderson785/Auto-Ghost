// language: TypeScript, file: frontend/src/components/editor/MassPreviewModal.tsx
import React, { useState, useEffect, useCallback } from 'react';
import { useEditorStore, ZERO_CROP, effectiveFilters, useCanvasResolution } from '../../store/useEditorStore';
import { analyzeBordersClientSide } from '../../utils/videoUtils';
import { computeVideoFrameGeometry } from '../../utils/videoGeometry';
import type { ManualCrop } from '../../types/editor';
import { X, Grid, Film, ExternalLink, Play, Pause, Crop, Scan, Loader2, Gauge, Scissors } from 'lucide-react';
import {
  filterIdFor,
  hasVisualFilters,
  vignetteBackground,
} from '../../utils/filters';

export const MassPreviewModal: React.FC = () => {
  const isMassPreviewOpen = useEditorStore((s) => s.isMassPreviewOpen);
  const setMassPreviewOpen = useEditorStore((s) => s.setMassPreviewOpen);
  const videos = useEditorStore((s) => s.videos);
  const editorMode = useEditorStore((s) => s.editorMode);
  const directConfig = useEditorStore((s) => s.directConfig);
  const template = useEditorStore((s) => s.template);
  const videoSlot = useEditorStore((s) => s.videoSlot);
  const canvasRes = useCanvasResolution();
  const globalSettings = useEditorStore((s) => s.globalSettings);
  const individualSettings = useEditorStore((s) => s.individualSettings);
  const globalBorderDetection = useEditorStore((s) => s.globalBorderDetection);
  const individualBorderDetections = useEditorStore((s) => s.individualBorderDetections);
  const globalFilters = useEditorStore((s) => s.filters);
  const individualFilters = useEditorStore((s) => s.individualFilters);
  const selectedVideoId = useEditorStore((s) => s.selectedVideoId);
  const selectVideo = useEditorStore((s) => s.selectVideo);

  const [playVideos, setPlayVideos] = useState<boolean>(() => videos.length <= 16);
  const [isScanningAll, setIsScanningAll] = useState<boolean>(false);

  const rescanAllBorders = useCallback(async (onlyMissing: boolean = false) => {
    const currentVideos = useEditorStore.getState().videos;
    const borderCfg = useEditorStore.getState().globalBorderDetection;
    if (!borderCfg.enabled || currentVideos.length === 0) return;

    const toScan = onlyMissing
      ? currentVideos.filter((v) => v.thumbnail && !v.detectedCrop)
      : currentVideos.filter((v) => Boolean(v.thumbnail));
    if (toScan.length === 0) return;

    setIsScanningAll(true);
    try {
      const indMap = useEditorStore.getState().individualBorderDetections;
      const cropResults = new Map<string, ManualCrop>();
      const CHUNK_SIZE = 8;
      for (let i = 0; i < toScan.length; i += CHUNK_SIZE) {
        const batch = toScan.slice(i, i + CHUNK_SIZE);
        const batchCrops = await Promise.all(
          batch.map(async (vid) => {
            const indCfg = indMap[vid.id];
            const detectBlack = indCfg?.detectBlack ?? borderCfg.detectBlack;
            const detectWhite = indCfg?.detectWhite ?? borderCfg.detectWhite;
            const sensitivity = indCfg?.sensitivity ?? borderCfg.sensitivity;
            const crop = await analyzeBordersClientSide(
              vid.thumbnail || '',
              detectBlack,
              detectWhite,
              sensitivity,
              vid.width,
              vid.height
            );
            return [vid.id, crop] as const;
          })
        );
        for (const [id, crop] of batchCrops) {
          cropResults.set(id, crop);
        }
      }
      useEditorStore.setState((prev) => ({
        videos: prev.videos.map((v) =>
          cropResults.has(v.id) ? { ...v, detectedCrop: cropResults.get(v.id)! } : v
        ),
      }));
    } finally {
      setIsScanningAll(false);
    }
  }, []);

  useEffect(() => {
    if (isMassPreviewOpen) {
      setPlayVideos(useEditorStore.getState().videos.length <= 16);
    }
  }, [isMassPreviewOpen]);

  useEffect(() => {
    if (isMassPreviewOpen && globalBorderDetection.enabled) {
      const timer = window.setTimeout(() => {
        void rescanAllBorders(true);
      }, 0);
      return () => window.clearTimeout(timer);
    }
  }, [isMassPreviewOpen, globalBorderDetection.enabled, rescanAllBorders]);

  if (!isMassPreviewOpen) return null;

  const isDirect = editorMode === 'direct';
  const refWidth = canvasRes.width || 1080;
  const refHeight = canvasRes.height || 1920;

  // Resolve effective crop for a given video (exact same priority as useActiveEffectiveCrop)
  const getVideoEffectiveCrop = (vidId: string, detectedCrop?: ManualCrop): ManualCrop => {
    const indBorder = individualBorderDetections[vidId];
    const borderSettings = indBorder
      ? {
          ...globalBorderDetection,
          ...indBorder,
          manualCrop: {
            ...globalBorderDetection.manualCrop,
            ...(indBorder.manualCrop || {}),
          },
        }
      : globalBorderDetection;

    const manual = borderSettings.manualCrop;
    if (manual && (manual.top > 0 || manual.bottom > 0 || manual.left > 0 || manual.right > 0)) {
      return manual;
    }
    if (borderSettings.enabled && detectedCrop) {
      return detectedCrop;
    }
    return ZERO_CROP;
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-6 bg-black/80 backdrop-blur-md select-none">
      <div className="bg-surface border border-border w-full max-w-6xl max-h-[90vh] rounded-2xl flex flex-col shadow-2xl overflow-hidden">
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-border bg-surface-elevated">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-primary/20 text-primary flex items-center justify-center">
              <Grid className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white flex items-center gap-2">
                <span>Pré-visualização em Massa ({videos.length} vídeos)</span>
                {isDirect && (
                  <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                    Sem Template
                  </span>
                )}
              </h2>
              <p className="text-xs text-slate-400">
                {isDirect
                  ? 'Verifique visualmente o resultado real (com cortes, zoom, filtros, legendas e imagens) de cada vídeo sem template.'
                  : 'Verifique visualmente o enquadramento real (com cortes, zoom, posição e filtros) de cada vídeo no template.'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void rescanAllBorders(false)}
              disabled={isScanningAll || videos.length === 0}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-primary/20 hover:bg-primary/30 border border-primary/40 text-xs font-semibold text-primary-light transition-colors disabled:opacity-40"
              title="Re-analisar e cortar bordas/cabeçalhos em todos os vídeos"
            >
              {isScanningAll ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Scan className="w-3.5 h-3.5" />}
              <span>{isScanningAll ? 'Analisando...' : 'Recortar Bordas'}</span>
            </button>

            <button
              type="button"
              onClick={() => setPlayVideos(!playVideos)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-surface hover:bg-surface-hover border border-border text-xs font-semibold text-slate-200 transition-colors"
              title={playVideos ? 'Pausar vídeos na prévia' : 'Reproduzir vídeos na prévia'}
            >
              {playVideos ? <Pause className="w-3.5 h-3.5 text-amber-400" /> : <Play className="w-3.5 h-3.5 text-emerald-400" />}
              <span>{playVideos ? 'Pausar Todos' : 'Reproduzir Todos'}</span>
            </button>

            <button
              onClick={() => setMassPreviewOpen(false)}
              className="p-2 hover:bg-surface-hover rounded-xl text-slate-400 hover:text-white transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Modal Grid Body */}
        <div className="flex-1 overflow-y-auto p-6">
          {videos.length === 0 ? (
            <div className="py-20 text-center text-slate-500">
              <Film className="w-12 h-12 mx-auto mb-3 text-slate-600" />
              <p className="text-sm font-semibold">Nenhum vídeo adicionado ainda.</p>
              <p className="text-xs mt-1">Adicione vídeos no menu lateral para visualizar o mosaico.</p>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
              {videos.map((vid, idx) => {
                const settings = individualSettings[vid.id]
                  ? { ...globalSettings, ...individualSettings[vid.id] }
                  : globalSettings;
                const filters = effectiveFilters(globalFilters, individualFilters, vid.id);
                const speed = settings.speed || 1;
                const overlays = settings.overlays || [];

                const cardW =
                  isDirect && directConfig.resolutionMode === 'original'
                    ? vid.width || refWidth
                    : refWidth;
                const cardH =
                  isDirect && directConfig.resolutionMode === 'original'
                    ? vid.height || refHeight
                    : refHeight;
                const scaleX = cardW / refWidth;
                const scaleY = cardH / refHeight;
                const scaleProportionally =
                  isDirect && directConfig.resolutionMode === 'original' && (cardW !== refWidth || cardH !== refHeight);

                const cardSlot =
                  isDirect && directConfig.fillFrame
                    ? { x: 0, y: 0, width: cardW, height: cardH }
                    : scaleProportionally
                    ? {
                        x: Math.round(videoSlot.x * scaleX),
                        y: Math.round(videoSlot.y * scaleY),
                        width: Math.max(20, Math.round(videoSlot.width * scaleX)),
                        height: Math.max(20, Math.round(videoSlot.height * scaleY)),
                      }
                    : videoSlot;
                const slotW = Math.max(20, cardSlot.width);
                const slotH = Math.max(20, cardSlot.height);

                const baseCrop = getVideoEffectiveCrop(vid.id, vid.detectedCrop);
                const geom = computeVideoFrameGeometry({
                  sourceWidth: vid.width,
                  sourceHeight: vid.height,
                  slotWidth: slotW,
                  slotHeight: slotH,
                  settings,
                  filters,
                  baseCrop,
                  offsetScaleX: scaleProportionally ? scaleX : 1,
                  offsetScaleY: scaleProportionally ? scaleY : 1,
                });
                const {
                  videoW,
                  videoH,
                  cTop,
                  cBottom,
                  cLeft,
                  cRight,
                  hasCrop,
                  effW,
                  effH,
                  frameLeftPct,
                  frameTopPct,
                  fitWPct,
                  fitHPct,
                  isContainFit,
                  totalScale,
                  totalRotation,
                  transformCss,
                  keepClip,
                } = geom;
                const camFilter = hasVisualFilters(filters) ? `url(#${filterIdFor(vid.id)})` : undefined;

                const firstCaption = (settings.captions || []).find((c) => c.text && c.text.trim());
                const isSelected = selectedVideoId === vid.id;
                const isCustomCaption =
                  settings.captionPosition === 'custom' ||
                  (settings.captionX !== undefined && settings.captionY !== undefined);
                const capLeftPct = isCustomCaption && settings.captionX !== undefined
                  ? ((settings.captionX * (scaleProportionally ? scaleX : 1)) / slotW) * 100
                  : isContainFit ? frameLeftPct : 0;
                const capTopPct = isCustomCaption && settings.captionY !== undefined
                  ? ((settings.captionY * (scaleProportionally ? scaleY : 1)) / slotH) * 100
                  : isContainFit ? frameTopPct : 0;
                const trimEnabled = settings.trimEnabled ?? true;
                const trimStart = settings.trimStart ?? 0.5;
                const trimEnd = settings.trimEnd ?? 0.5;
                const hasTrim = trimEnabled && (trimStart > 0 || trimEnd > 0);

                return (
                  <div
                    key={vid.id}
                    onClick={() => {
                      selectVideo(vid.id);
                      setMassPreviewOpen(false);
                    }}
                    className={`group relative rounded-xl border p-2 flex flex-col transition-all cursor-pointer ${
                      isSelected
                        ? 'border-primary bg-primary/10 shadow-[0_0_12px_rgba(59,130,246,0.4)]'
                        : 'border-border bg-surface-elevated hover:border-slate-500 hover:bg-surface-hover'
                    }`}
                  >
                    {/* Miniature Composite Box */}
                    <div
                      style={{
                        aspectRatio: `${cardW} / ${cardH}`,
                        backgroundColor: isDirect ? directConfig.backgroundColor : undefined,
                      }}
                      className="relative w-full rounded-lg overflow-hidden bg-slate-950 border border-white/10 shadow-inner"
                    >
                      {/* Background template (only in template mode) */}
                      {!isDirect && template && (
                        <img
                          src={template.url}
                          alt="Template"
                          className="absolute inset-0 w-full h-full object-fill pointer-events-none select-none"
                        />
                      )}

                      {/* Video Slot in Miniature */}
                      <div
                        style={{
                          left: `${(cardSlot.x / cardW) * 100}%`,
                          top: `${(cardSlot.y / cardH) * 100}%`,
                          width: `${(slotW / cardW) * 100}%`,
                          height: `${(slotH / cardH) * 100}%`,
                          borderRadius: isContainFit ? 0 : `${Math.min(((settings.cornerRadius || 0) / slotW) * 100, 50)}%`,
                          boxSizing: 'border-box',
                        }}
                        className="absolute overflow-hidden bg-transparent"
                      >
                        {/* Optional Blur Slot Background */}
                        {settings.slotBackground === 'blur' && (vid.blobUrl || vid.thumbnail) && (
                          <img
                            src={vid.thumbnail || vid.blobUrl}
                            alt=""
                            className="absolute inset-0 w-full h-full object-cover filter blur-md scale-125 opacity-60 pointer-events-none"
                          />
                        )}

                        {/* Fitted & Cropped Video Frame (1:1 geometry with VideoLayer.tsx) */}
                        <div
                          style={{
                            position: 'absolute',
                            left: `${frameLeftPct}%`,
                            top: `${frameTopPct}%`,
                            width: `${fitWPct}%`,
                            height: `${fitHPct}%`,
                            transform: transformCss,
                            transformOrigin: 'center center',
                            overflow: 'hidden',
                            borderRadius: isContainFit
                              ? `${Math.min(((settings.cornerRadius || 0) / slotW) * 100, 50)}%`
                              : undefined,
                            filter: camFilter,
                          }}
                          className="pointer-events-none z-10"
                        >
                          {vid.blobUrl && playVideos && !(vid.status === 'analyzing' && vid.needsTranscode) ? (
                            <video
                              src={vid.blobUrl}
                              crossOrigin="anonymous"
                              poster={vid.thumbnail}
                              autoPlay
                              loop
                              muted
                              playsInline
                              ref={(el) => {
                                if (el) el.playbackRate = speed;
                              }}
                              style={{
                                position: 'absolute',
                                width: `${(videoW / effW) * 100}%`,
                                height: `${(videoH / effH) * 100}%`,
                                left: `-${(cLeft / effW) * 100}%`,
                                top: `-${(cTop / effH) * 100}%`,
                                objectFit: 'fill',
                                maxWidth: 'none',
                                clipPath: keepClip,
                              }}
                            />
                          ) : vid.status === 'analyzing' && vid.needsTranscode ? (
                            <div className="w-full h-full flex flex-col items-center justify-center bg-slate-950/90 text-cyan-300 text-[10px] gap-1">
                              <Loader2 className="w-4 h-4 animate-spin" />
                              <span>Convertendo...</span>
                            </div>
                          ) : vid.thumbnail ? (
                            <img
                              src={vid.thumbnail}
                              alt={vid.originalName}
                              style={{
                                position: 'absolute',
                                width: `${(videoW / effW) * 100}%`,
                                height: `${(videoH / effH) * 100}%`,
                                left: `-${(cLeft / effW) * 100}%`,
                                top: `-${(cTop / effH) * 100}%`,
                                objectFit: 'fill',
                                maxWidth: 'none',
                                clipPath: keepClip,
                              }}
                            />
                          ) : (
                            <Film className="w-4 h-4 text-slate-600 m-auto" />
                          )}
                          {filters.vignette > 0 && (
                            <div
                              aria-hidden="true"
                              className="absolute inset-0 pointer-events-none"
                              style={{ background: vignetteBackground(filters.vignette) }}
                            />
                          )}
                        </div>

                        {/* Slot Border Overlay */}
                        {settings.borderWidth > 0 && (
                          <div
                            aria-hidden="true"
                            style={{
                              position: 'absolute',
                              left: isContainFit ? `${frameLeftPct}%` : 0,
                              top: isContainFit ? `${frameTopPct}%` : 0,
                              width: isContainFit ? `${fitWPct}%` : '100%',
                              height: isContainFit ? `${fitHPct}%` : '100%',
                              borderRadius: `${Math.min(((settings.cornerRadius || 0) / slotW) * 100, 50)}%`,
                              borderWidth: `${Math.max(1, Math.round((settings.borderWidth / slotW) * 180))}px`,
                              borderStyle: 'solid',
                              borderColor: settings.borderColor || '#000000',
                              transform: isContainFit ? `scale(${totalScale}) rotate(${totalRotation}deg)` : undefined,
                              transformOrigin: 'center center',
                              pointerEvents: 'none',
                              zIndex: 15,
                            }}
                          />
                        )}

                        {/* Miniature Caption Preview */}
                        {firstCaption && (
                          <div
                            aria-hidden="true"
                            style={{
                              position: 'absolute',
                              left: `${capLeftPct}%`,
                              top: `${capTopPct}%`,
                              width: isCustomCaption ? 'auto' : isContainFit ? `${fitWPct}%` : '100%',
                              height: isCustomCaption ? 'auto' : isContainFit ? `${fitHPct}%` : '100%',
                              display: 'flex',
                              alignItems:
                                !isCustomCaption && settings.captionPosition === 'top'
                                  ? 'flex-start'
                                  : !isCustomCaption && settings.captionPosition === 'center'
                                  ? 'center'
                                  : !isCustomCaption
                                  ? 'flex-end'
                                  : 'center',
                              justifyContent: 'center',
                              padding: '4%',
                              color: settings.captionColor || '#ffffff',
                              fontFamily: settings.captionFontFamily || 'Arial',
                              fontSize: `${Math.max(7, Math.round(((settings.captionFontSize || 48) / slotW) * 180))}px`,
                              fontWeight: settings.captionBold ? 700 : 400,
                              textAlign: 'center',
                              textShadow: '0 1px 2px #000',
                              pointerEvents: 'none',
                              zIndex: 16,
                            }}
                          >
                            <span
                              className={
                                settings.captionBackground ? 'bg-black/60 px-1.5 py-0.5 rounded' : ''
                              }
                            >
                              {firstCaption.text}
                            </span>
                          </div>
                        )}
                      </div>

                      {/* Imagens adicionadas (posição em % da tela) */}
                      {overlays.map((o) => (
                        <img
                          key={o.id}
                          src={o.url}
                          alt=""
                          draggable={false}
                          className="absolute pointer-events-none select-none z-[18]"
                          style={{
                            left: `${(o.x / refWidth) * 100}%`,
                            top: `${(o.y / refHeight) * 100}%`,
                            width: `${(o.width / refWidth) * 100}%`,
                            opacity: o.opacity,
                          }}
                        />
                      ))}

                      {/* Top Badges */}
                      <div className="absolute top-1.5 left-1.5 right-1.5 flex items-center justify-between pointer-events-none z-20">
                        <span className="bg-black/80 text-white font-mono text-[10px] font-bold px-1.5 py-0.5 rounded shadow">
                          #{idx + 1}
                        </span>

                        <div className="flex items-center gap-1">
                          {speed !== 1 && (
                            <span className="bg-amber-950/90 text-amber-300 border border-amber-500/40 font-mono text-[9px] font-semibold px-1.5 py-0.5 rounded flex items-center gap-0.5 shadow">
                              <Gauge className="w-2.5 h-2.5" />
                              <span>{speed}x</span>
                            </span>
                          )}
                          {hasTrim && (
                            <span
                              className="bg-sky-950/90 text-sky-300 border border-sky-500/40 font-mono text-[9px] font-semibold px-1.5 py-0.5 rounded flex items-center gap-0.5 shadow"
                              title={`Corte nas pontas: -${trimStart.toFixed(1)}s no início e -${trimEnd.toFixed(1)}s no fim`}
                            >
                              <Scissors className="w-2.5 h-2.5" />
                              <span>Trim</span>
                            </span>
                          )}
                          {hasCrop && (
                            <span
                              className="bg-emerald-950/90 text-emerald-300 border border-emerald-500/40 font-mono text-[9px] font-semibold px-1.5 py-0.5 rounded flex items-center gap-0.5 shadow"
                              title={`Corte aplicado: Topo ${cTop}px, Base ${cBottom}px, Esq ${cLeft}px, Dir ${cRight}px`}
                            >
                              <Crop className="w-2.5 h-2.5" />
                              <span>Crop</span>
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Video info */}
                    <div className="mt-2 flex items-center justify-between text-[11px]">
                      <span className="font-semibold text-slate-200 truncate max-w-[110px]" title={vid.originalName}>
                        {vid.originalName}
                      </span>
                      <span className="font-mono text-[10px] text-slate-400 capitalize">
                        {settings.fit}
                      </span>
                    </div>

                    <div className="mt-1 flex items-center justify-between text-[10px] text-slate-500">
                      <span>
                        {effW}×{effH} {hasCrop ? '(cortado)' : ''}
                      </span>
                      <span className="group-hover:text-primary transition-colors flex items-center gap-0.5">
                        Editar <ExternalLink className="w-2.5 h-2.5" />
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="px-6 py-3 border-t border-border bg-surface-elevated flex items-center justify-between">
          <div className="text-xs text-slate-400">
            Clique em qualquer vídeo para selecioná-lo e fazer ajustes individuais no editor.
          </div>
          <button
            onClick={() => setMassPreviewOpen(false)}
            className="px-5 py-2 bg-primary hover:bg-primary-hover text-white text-xs font-semibold rounded-xl shadow transition-colors"
          >
            Fechar Prévia
          </button>
        </div>
      </div>
    </div>
  );
};
