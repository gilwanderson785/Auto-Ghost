import React, { useRef, useState, useCallback, useEffect } from 'react';
import {
  useEditorStore,
  useActiveEffectiveCrop,
  useSelectedVideoSettings,
  useSelectedVideoFilters,
  useSelectedVideoAudio,
} from '../../store/useEditorStore';
import { useAudioPreview } from '../../utils/useAudioPreview';
import { convertSingleVideoForBrowser } from '../../utils/videoCompat';
import { computeVideoFrameGeometry } from '../../utils/videoGeometry';
import { Film, Move, Sparkles, Loader2, Wrench } from 'lucide-react';
import {
  FILTER_SVG_ID,
  hasVisualFilters,
  vignetteBackground,
} from '../../utils/filters';

interface VideoLayerProps {
  slotWidth: number;
  slotHeight: number;
  canvasZoom: number;
}

export const VideoLayer: React.FC<VideoLayerProps> = ({
  slotWidth,
  slotHeight,
  canvasZoom
}) => {
  const selectedVideoId = useEditorStore((s) => s.selectedVideoId);
  const videos = useEditorStore((s) => s.videos);
  const editorMode = useEditorStore((s) => s.editorMode);
  const setActiveSidebarTab = useEditorStore((s) => s.setActiveSidebarTab);
  const compareOriginal = useEditorStore((s) => s.compareOriginal);

  // Store player controls
  const isPlaying = useEditorStore((s) => s.isPlaying);
  const setIsPlaying = useEditorStore((s) => s.setIsPlaying);
  const currentTime = useEditorStore((s) => s.currentTime);
  const setCurrentTime = useEditorStore((s) => s.setCurrentTime);
  const setDuration = useEditorStore((s) => s.setDuration);
  const seekTarget = useEditorStore((s) => s.seekTarget);
  const clearSeekTarget = useEditorStore((s) => s.clearSeekTarget);
  const isMuted = useEditorStore((s) => s.isMuted);
  const playerVolume = useEditorStore((s) => s.playerVolume);

  // Settings & Audio
  const activeSettings = useSelectedVideoSettings();
  const activeCrop = useActiveEffectiveCrop();
  const filters = useSelectedVideoFilters();
  const audioSettings = useSelectedVideoAudio();
  const audioPreview = useEditorStore((s) => s.audioPreview);
  const updateVideoSettings = useEditorStore((s) => s.updateVideoSettings);

  const videoRef = useRef<HTMLVideoElement>(null);
  const [isHovered, setIsHovered] = useState<boolean>(false);

  const selectedVideo = videos.find((v) => v.id === selectedVideoId);
  const speed = activeSettings.speed || 1;
  const videoMediaKey = selectedVideo ? `${selectedVideo.id}:${selectedVideo.blobUrl}` : undefined;

  // Garante que o áudio do vídeo seja escutado durante a edição
  useAudioPreview(videoRef, audioSettings, audioPreview, videoMediaKey, isMuted, playerVolume, isPlaying);

  // Atualiza velocidade de reprodução
  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.playbackRate = speed;
    }
  }, [speed, videoMediaKey]);

  // Sincroniza Play / Pause vindo da barra de transporte
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (isPlaying) {
      const p = video.play();
      if (p !== undefined) {
        p.catch(() => {
          // Autoplay com áudio pode exigir interação do usuário no navegador
        });
      }
    } else {
      video.pause();
    }
  }, [isPlaying, videoMediaKey]);

  // Sincroniza clique na linha do tempo (seek)
  useEffect(() => {
    if (seekTarget !== null && videoRef.current) {
      videoRef.current.currentTime = seekTarget;
      clearSeekTarget();
    }
  }, [seekTarget, clearSeekTarget]);

  const isAutoFit = activeSettings.fit === 'auto';
  const isContainFit = activeSettings.fit === 'contain';

  // Trecho de legenda atual no segundo do vídeo
  const currentCaption = (activeSettings.captions || []).find(
    (cue) => currentTime >= cue.start && currentTime <= cue.end && cue.text.trim()
  );

  // Permite arrastar a legenda para QUALQUER área do vídeo com o mouse
  const handleCaptionDrag = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      e.preventDefault();

      const startMouseX = e.clientX;
      const startMouseY = e.clientY;

      const initialX =
        activeSettings.captionX ??
        Math.round((slotWidth - Math.min(slotWidth * 0.9, 600)) / 2);
      const initialY =
        activeSettings.captionY ??
        (activeSettings.captionPosition === 'top'
          ? Math.round(slotHeight * 0.08)
          : activeSettings.captionPosition === 'center'
          ? Math.round(slotHeight * 0.45)
          : Math.round(slotHeight * 0.82));

      const onMouseMove = (moveEvt: MouseEvent) => {
        const deltaX = (moveEvt.clientX - startMouseX) / canvasZoom;
        const deltaY = (moveEvt.clientY - startMouseY) / canvasZoom;

        updateVideoSettings({
          captionPosition: 'custom',
          captionX: Math.round(initialX + deltaX),
          captionY: Math.round(initialY + deltaY),
        });
      };

      const onMouseUp = () => {
        window.removeEventListener('mousemove', onMouseMove);
        window.removeEventListener('mouseup', onMouseUp);
      };

      window.addEventListener('mousemove', onMouseMove);
      window.addEventListener('mouseup', onMouseUp);
    },
    [
      activeSettings.captionX,
      activeSettings.captionY,
      activeSettings.captionPosition,
      slotWidth,
      slotHeight,
      canvasZoom,
      updateVideoSettings,
    ]
  );

  // Permite reposicionar o vídeo internamente no slot caso não seja auto-fit
  const handleInternalVideoDrag = useCallback(
    (e: React.MouseEvent) => {
      if (
        (e.target as HTMLElement).closest('button') ||
        (e.target as HTMLElement).closest('.caption-drag-handle') ||
        isAutoFit
      ) {
        return;
      }

      e.stopPropagation();
      e.preventDefault();

      const startX = e.clientX;
      const startY = e.clientY;
      const initialOffsetX = activeSettings.offsetX;
      const initialOffsetY = activeSettings.offsetY;

      const onMouseMove = (moveEvt: MouseEvent) => {
        const deltaX = (moveEvt.clientX - startX) / canvasZoom;
        const deltaY = (moveEvt.clientY - startY) / canvasZoom;

        updateVideoSettings({
          offsetX: Math.round(initialOffsetX + deltaX),
          offsetY: Math.round(initialOffsetY + deltaY),
        });
      };

      const onMouseUp = () => {
        window.removeEventListener('mousemove', onMouseMove);
        window.removeEventListener('mouseup', onMouseUp);
      };

      window.addEventListener('mousemove', onMouseMove);
      window.addEventListener('mouseup', onMouseUp);
    },
    [activeSettings.offsetX, activeSettings.offsetY, canvasZoom, isAutoFit, updateVideoSettings]
  );

  if (!selectedVideo) {
    const isDirect = editorMode === 'direct';
    return (
      <div className="w-full h-full flex flex-col items-center justify-center bg-slate-900/60 border-2 border-dashed border-primary/50 text-slate-400 p-6 text-center select-none backdrop-blur-xs">
        <Film className={`w-12 h-12 mb-3 animate-pulse ${isDirect ? 'text-emerald-400/70' : 'text-primary/60'}`} />
        <span className="text-base font-semibold text-slate-200">
          {isDirect ? 'Modo Sem Template Pronto' : 'Área de Vídeo Selecionada'}
        </span>
        <span className="text-xs text-slate-400 mt-1 max-w-[300px]">
          {isDirect
            ? 'Adicione seus vídeos no menu lateral esquerdo para editar e exportar todos em massa sem template.'
            : 'Faça upload ou selecione um vídeo no menu lateral esquerdo para visualizar a prévia aqui.'}
        </span>
        <div className="mt-3 inline-flex items-center gap-1.5 text-[11px] font-mono bg-primary/20 text-primary-light px-2.5 py-1 rounded">
          {slotWidth} x {slotHeight} px
        </div>
        {isDirect && (
          <button
            type="button"
            onClick={() => setActiveSidebarTab('videos')}
            className="mt-4 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold shadow transition-colors"
          >
            Adicionar Vídeos
          </button>
        )}
      </div>
    );
  }

  const rawNeutralSettings = {
    ...activeSettings,
    fit: 'contain' as const,
    zoom: 1,
    offsetX: 0,
    offsetY: 0,
    rotation: 0,
    flipH: false,
    cornerRadius: 0,
    borderWidth: 0,
  };
  const displaySettings = compareOriginal ? rawNeutralSettings : activeSettings;
  const geom = computeVideoFrameGeometry({
    sourceWidth: selectedVideo.width,
    sourceHeight: selectedVideo.height,
    slotWidth,
    slotHeight,
    settings: displaySettings,
    filters: compareOriginal
      ? { ...filters, edgeCrop: { top: 0, bottom: 0, left: 0, right: 0 }, vignette: 0 }
      : filters,
    baseCrop: compareOriginal ? { top: 0, bottom: 0, left: 0, right: 0 } : activeCrop || { top: 0, bottom: 0, left: 0, right: 0 },
  });

  const { videoW, videoH, cTop, cLeft, effW, effH, fitW, fitH, frameLeft, frameTop, transformCss, keepClip } = geom;

  // Posição da legenda: custom (arrastada pelo usuário) ou preset (top/center/bottom)
  const isCustomCaption =
    activeSettings.captionPosition === 'custom' ||
    (activeSettings.captionX !== undefined && activeSettings.captionY !== undefined);

  const captionLeft = isCustomCaption
    ? `${activeSettings.captionX ?? Math.round((slotWidth - 400) / 2)}px`
    : isContainFit
    ? `${frameLeft}px`
    : '0px';

  const captionTop = isCustomCaption
    ? `${activeSettings.captionY ?? Math.round(slotHeight * 0.8)}px`
    : isContainFit
    ? `${frameTop}px`
    : '0px';

  const captionWidth = isCustomCaption ? 'auto' : isContainFit ? `${fitW}px` : '100%';
  const captionHeight = isCustomCaption ? 'auto' : isContainFit ? `${fitH}px` : '100%';

  return (
    <div
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      onMouseDown={handleInternalVideoDrag}
      className="relative w-full h-full overflow-hidden bg-transparent cursor-grab active:cursor-grabbing select-none group"
      title={isAutoFit ? 'Auto ajuste ativo: vídeo centralizado' : 'Arraste para reposicionar o vídeo dentro do slot'}
      style={{
        cursor: isAutoFit ? 'default' : undefined,
        borderRadius: compareOriginal || isContainFit ? 0 : `${activeSettings.cornerRadius || 0}px`,
      }}
    >
      {/* Background fill quando vídeo não preenche: Blur Mode */}
      {!compareOriginal && activeSettings.slotBackground === 'blur' && (
        <video
          key={`blur-${videoMediaKey}`}
          src={selectedVideo.blobUrl}
          crossOrigin="anonymous"
          autoPlay
          loop
          muted
          playsInline
          className="absolute inset-0 w-full h-full object-cover filter blur-xl scale-125 opacity-60 pointer-events-none"
        />
      )}

      {/* Frame Principal do Vídeo */}
      <div
        style={{
          position: 'absolute',
          left: `${frameLeft}px`,
          top: `${frameTop}px`,
          width: `${fitW}px`,
          height: `${fitH}px`,
          transform: transformCss,
          transformOrigin: 'center center',
          overflow: 'hidden',
          borderRadius: !compareOriginal && isContainFit ? `${activeSettings.cornerRadius || 0}px` : undefined,
          background: 'transparent',
          filter: !compareOriginal && hasVisualFilters(filters) ? `url(#${FILTER_SVG_ID})` : undefined,
        }}
        className="pointer-events-none z-10"
      >
        <video
          ref={videoRef}
          key={videoMediaKey}
          src={selectedVideo.blobUrl}
          crossOrigin="anonymous"
          poster={selectedVideo.thumbnail}
          autoPlay
          loop
          muted={isMuted || audioSettings.mute}
          playsInline
          onTimeUpdate={() => {
            if (videoRef.current) {
              setCurrentTime(videoRef.current.currentTime);
            }
          }}
          onLoadedMetadata={(e) => {
            const vid = e.currentTarget;
            vid.playbackRate = speed;
            if (vid.duration && Number.isFinite(vid.duration)) {
              setDuration(vid.duration);
            }
            if (
              (!vid.videoWidth || !vid.videoHeight) &&
              !selectedVideo.transcodedPreview &&
              selectedVideo.status !== 'analyzing' &&
              selectedVideo.status !== 'error'
            ) {
              void convertSingleVideoForBrowser(selectedVideo.id);
              return;
            }
            if (isPlaying) {
              vid.play().catch(() => {});
            }
          }}
          onPlay={() => setIsPlaying(true)}
          onPause={() => setIsPlaying(false)}
          style={{
            position: 'absolute',
            width: `${(videoW / effW) * 100}%`,
            height: `${(videoH / effH) * 100}%`,
            left: `-${(cLeft / effW) * 100}%`,
            top: `-${(cTop / effH) * 100}%`,
            objectFit: 'fill',
            background: 'transparent',
            clipPath: compareOriginal ? undefined : keepClip,
          }}
          className="max-w-none transition-transform duration-75"
        />
        {!compareOriginal && filters.vignette > 0 && (
          <div
            aria-hidden="true"
            className="absolute inset-0 pointer-events-none"
            style={{ background: vignetteBackground(filters.vignette) }}
          />
        )}
      </div>

      {/* Borda decorativa do slot */}
      {!compareOriginal && activeSettings.borderWidth > 0 && (
        <div
          aria-hidden="true"
          style={{
            position: 'absolute',
            left: isContainFit ? `${frameLeft}px` : 0,
            top: isContainFit ? `${frameTop}px` : 0,
            width: isContainFit ? `${fitW}px` : '100%',
            height: isContainFit ? `${fitH}px` : '100%',
            borderRadius: `${activeSettings.cornerRadius || 0}px`,
            boxShadow: `inset 0 0 0 ${activeSettings.borderWidth}px ${activeSettings.borderColor || '#000000'}`,
            transform: isContainFit ? `scale(${activeSettings.zoom}) rotate(${activeSettings.rotation}deg)` : undefined,
            transformOrigin: 'center center',
            pointerEvents: 'none',
            zIndex: 15,
          }}
        />
      )}

      {/* Legenda: Arrastável para qualquer área do vídeo */}
      {!compareOriginal && currentCaption && (
        <div
          onMouseDown={handleCaptionDrag}
          className="caption-drag-handle group/caption transition-shadow"
          style={{
            position: 'absolute',
            left: captionLeft,
            top: captionTop,
            width: captionWidth,
            height: captionHeight,
            maxWidth: isCustomCaption ? `${slotWidth * 0.95}px` : undefined,
            display: 'flex',
            alignItems:
              !isCustomCaption && activeSettings.captionPosition === 'top'
                ? 'flex-start'
                : !isCustomCaption && activeSettings.captionPosition === 'center'
                ? 'center'
                : !isCustomCaption
                ? 'flex-end'
                : 'center',
            justifyContent: 'center',
            padding: `${Math.max(6, (activeSettings.captionFontSize || 48) * 0.2)}px`,
            boxSizing: 'border-box',
            color: activeSettings.captionColor || '#ffffff',
            fontFamily: activeSettings.captionFontFamily || 'Arial',
            fontSize: `${activeSettings.captionFontSize || 48}px`,
            fontWeight: activeSettings.captionBold ? 700 : 400,
            textAlign: 'center',
            textShadow: '0 1px 3px #000, 1px 0 3px #000, 0 -1px 3px #000, -1px 0 3px #000',
            transform:
              isContainFit && !isCustomCaption
                ? `scale(${activeSettings.zoom}) rotate(${activeSettings.rotation}deg)`
                : undefined,
            transformOrigin: 'center center',
            whiteSpace: 'pre-wrap',
            cursor: 'move',
            pointerEvents: 'auto',
            zIndex: 22,
          }}
          title="Clique e arraste para mover a legenda para qualquer área do vídeo"
        >
          <div
            className={`relative rounded-lg px-3 py-1 transition-all ${
              activeSettings.captionBackground ? 'bg-black/60 shadow-lg' : ''
            } hover:ring-2 hover:ring-primary/80 hover:ring-dashed`}
          >
            <span>{currentCaption.text}</span>
            <div className="absolute -top-5 left-1/2 -translate-x-1/2 opacity-0 group-hover/caption:opacity-100 transition-opacity bg-primary text-white text-[9px] font-sans font-bold px-1.5 py-0.5 rounded shadow pointer-events-none whitespace-nowrap flex items-center gap-1">
              <Move className="w-2.5 h-2.5" /> Arrastar legenda
            </div>
          </div>
        </div>
      )}

      {/* Mini indicador flutuante com nome do vídeo */}
      <div
        className={`absolute bottom-3 right-3 flex items-center gap-1 bg-black/80 backdrop-blur-md px-2 py-1 rounded-full border border-white/10 text-[10px] text-slate-300 pointer-events-none transition-opacity duration-200 z-20 ${
          isHovered ? 'opacity-100' : 'opacity-0'
        }`}
      >
        <Move className="w-3 h-3 text-primary" />
        <span>Arraste p/ reposicionar</span>
      </div>

      {/* Badge de Comparação Antes / Depois */}
      {compareOriginal && (
        <div className="absolute top-3 left-3 bg-amber-500 text-slate-950 text-xs font-extrabold px-3 py-1 rounded-md shadow-xl z-30 pointer-events-none">
          ORIGINAL (ANTES)
        </div>
      )}

      {/* Smart Crop badge if active */}
      {!compareOriginal && activeSettings.fit === 'smart' && (
        <div className="absolute top-3 left-3 bg-purple-600/90 text-white text-[10px] font-bold px-2 py-0.5 rounded shadow-lg flex items-center gap-1 z-20">
          <Sparkles className="w-3 h-3" /> SMART CROP
        </div>
      )}

      {/* Overlay de conversão automática para codecs incompatíveis (ex: HEVC/H.265) */}
      {selectedVideo.status === 'analyzing' && selectedVideo.needsTranscode && (
        <div className="absolute inset-0 z-30 flex flex-col items-center justify-center bg-slate-950/85 backdrop-blur-sm p-8 text-center">
          <Loader2 className="w-14 h-14 text-cyan-400 animate-spin mb-4" />
          <p className="text-xl font-bold text-white">Convertendo formato do vídeo...</p>
          <p className="text-sm text-slate-300 mt-2 max-w-md">
            Este vídeo usa codec incompatível com o navegador (ex: HEVC/H.265). Gerando prévia H.264 compatível automaticamente...
          </p>
        </div>
      )}

      {/* Overlay de correção manual caso a conversão automática tenha falhado (ex: backend parado) */}
      {selectedVideo.status === 'error' && selectedVideo.needsTranscode && (
        <div className="absolute inset-0 z-30 flex flex-col items-center justify-center bg-slate-950/90 backdrop-blur-sm p-8 text-center">
          <Wrench className="w-14 h-14 text-amber-400 mb-4" />
          <p className="text-xl font-bold text-white">Codec incompatível com o navegador</p>
          <p className="text-sm text-amber-200/90 mt-2 max-w-md">
            {selectedVideo.errorMessage || 'Este vídeo precisa ser convertido para H.264 para aparecer no navegador.'}
          </p>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              void convertSingleVideoForBrowser(selectedVideo.id);
            }}
            className="mt-5 inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm shadow-lg transition-colors"
          >
            <Wrench className="w-4 h-4" />
            <span>Converter Vídeo (Corrigir Tela Preta)</span>
          </button>
        </div>
      )}
    </div>
  );
};
