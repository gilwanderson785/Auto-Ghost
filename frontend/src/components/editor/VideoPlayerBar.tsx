// language: TypeScript, file: frontend/src/components/editor/VideoPlayerBar.tsx
import React, { useRef, useState, useCallback, useEffect } from 'react';
import { useEditorStore, useSelectedVideoSettings } from '../../store/useEditorStore';
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
  RotateCcw,
  Scissors,
  ChevronDown,
  ChevronUp
} from 'lucide-react';

const formatSeconds = (sec: number): string => {
  if (!Number.isFinite(sec) || sec < 0) return '00:00.0';
  const minutes = Math.floor(sec / 60);
  const remainingSec = sec % 60;
  const s = Math.floor(remainingSec);
  const ms = Math.floor((remainingSec - s) * 10);
  return `${minutes.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}.${ms}`;
};

export const VideoPlayerBar: React.FC = () => {
  const videos = useEditorStore((s) => s.videos);
  const selectedVideoId = useEditorStore((s) => s.selectedVideoId);
  const isPlaying = useEditorStore((s) => s.isPlaying);
  const togglePlay = useEditorStore((s) => s.togglePlay);
  const currentTime = useEditorStore((s) => s.currentTime);
  const duration = useEditorStore((s) => s.duration);
  const seekTo = useEditorStore((s) => s.seekTo);
  const isMuted = useEditorStore((s) => s.isMuted);
  const toggleMute = useEditorStore((s) => s.toggleMute);
  const playerVolume = useEditorStore((s) => s.playerVolume);
  const setPlayerVolume = useEditorStore((s) => s.setPlayerVolume);
  const nextVideo = useEditorStore((s) => s.nextVideo);
  const prevVideo = useEditorStore((s) => s.prevVideo);
  const activeSettings = useSelectedVideoSettings();

  const progressRef = useRef<HTMLDivElement>(null);
  const [isHoveringBar, setIsHoveringBar] = useState(false);
  const [hoverTime, setHoverTime] = useState<number | null>(null);
  const [isCollapsed, setIsCollapsed] = useState(false);

  const selectedIndex = videos.findIndex((v) => v.id === selectedVideoId);
  const selectedVideo = videos[selectedIndex] || videos[0];
  const totalVideos = videos.length;

  const effectiveDuration = duration > 0 ? duration : selectedVideo?.duration || 0;
  const progressPct = effectiveDuration > 0 ? Math.min(100, Math.max(0, (currentTime / effectiveDuration) * 100)) : 0;

  const trimEnabled = activeSettings.trimEnabled ?? true;
  const trimStart = activeSettings.trimStart ?? 0.5;
  const trimEnd = activeSettings.trimEnd ?? 0.5;
  const trimStartPct = effectiveDuration > 0 && trimEnabled ? Math.min(50, (trimStart / effectiveDuration) * 100) : 0;
  const trimEndPct = effectiveDuration > 0 && trimEnabled ? Math.min(50, (trimEnd / effectiveDuration) * 100) : 0;

  const handleSeekClick = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      if (!progressRef.current || effectiveDuration <= 0) return;
      const rect = progressRef.current.getBoundingClientRect();
      const clickX = e.clientX - rect.left;
      const pct = Math.max(0, Math.min(1, clickX / rect.width));
      seekTo(pct * effectiveDuration);
    },
    [effectiveDuration, seekTo]
  );

  const handleMouseMove = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      if (!progressRef.current || effectiveDuration <= 0) return;
      const rect = progressRef.current.getBoundingClientRect();
      const hoverX = e.clientX - rect.left;
      const pct = Math.max(0, Math.min(1, hoverX / rect.width));
      setHoverTime(pct * effectiveDuration);
    },
    [effectiveDuration]
  );

  // Atalhos reais de teclado: Espaço (Play/Pause), Shift+Setas (vídeo ant/próx), Setas (±2s), M (Mutar), Alt (Antes/Depois)
  useEffect(() => {
    const isTypingTarget = (el: EventTarget | null): boolean => {
      if (!(el instanceof HTMLElement)) return false;
      return (
        el instanceof HTMLTextAreaElement ||
        el instanceof HTMLSelectElement ||
        (el instanceof HTMLInputElement &&
          ['text', 'search', 'number', 'email', 'url', 'password'].includes(el.type)) ||
        el.isContentEditable
      );
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Alt' && !e.repeat) {
        useEditorStore.getState().setCompareOriginal(true);
        return;
      }
      if (isTypingTarget(e.target)) return;
      const state = useEditorStore.getState();
      if (state.isRenderModalOpen || state.isMassPreviewOpen || state.videos.length === 0) return;

      if (e.code === 'Space' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        state.togglePlay();
      } else if (e.key === 'ArrowRight' && e.shiftKey) {
        e.preventDefault();
        state.nextVideo();
      } else if (e.key === 'ArrowLeft' && e.shiftKey) {
        e.preventDefault();
        state.prevVideo();
      } else if (e.key === 'ArrowRight' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        const maxDur = state.duration || state.videos.find((v) => v.id === state.selectedVideoId)?.duration || 0;
        if (maxDur > 0) state.seekTo(Math.min(maxDur, state.currentTime + 2));
      } else if (e.key === 'ArrowLeft' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        state.seekTo(Math.max(0, state.currentTime - 2));
      } else if (e.key.toLowerCase() === 'm' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        state.toggleMute();
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'Alt') {
        useEditorStore.getState().setCompareOriginal(false);
      }
    };

    const onBlur = () => {
      if (useEditorStore.getState().compareOriginal) {
        useEditorStore.getState().setCompareOriginal(false);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, []);

  if (totalVideos === 0) return null;

  if (isCollapsed) {
    return (
      <div className="flex items-center justify-between w-full max-w-xl mx-auto bg-surface/95 backdrop-blur-xl border border-border/90 rounded-xl px-3 py-1.5 shadow-2xl select-none z-30 transition-all">
        <div className="flex items-center gap-2 min-w-0">
          <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-primary/20 text-primary-light">
            {selectedIndex >= 0 ? `${selectedIndex + 1} / ${totalVideos}` : '1 / 1'}
          </span>
          <span className="truncate font-semibold text-slate-300 text-xs max-w-[150px] md:max-w-xs" title={selectedVideo?.originalName}>
            {selectedVideo?.originalName}
          </span>
          <span className="font-mono text-[11px] text-sky-400">
            {formatSeconds(currentTime)} / {formatSeconds(effectiveDuration)}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={prevVideo}
            disabled={totalVideos <= 1}
            className="p-1 rounded bg-surface-elevated hover:bg-surface-hover text-slate-300 hover:text-white transition-colors disabled:opacity-30"
            title="Vídeo Anterior"
          >
            <SkipBack className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={togglePlay}
            className="flex items-center justify-center w-7 h-7 rounded-lg bg-primary hover:bg-primary-hover text-white shadow transition-all"
            title={isPlaying ? 'Pausar' : 'Reproduzir'}
          >
            {isPlaying ? <Pause className="w-3.5 h-3.5 fill-white" /> : <Play className="w-3.5 h-3.5 fill-white translate-x-0.5" />}
          </button>

          <button
            type="button"
            onClick={nextVideo}
            disabled={totalVideos <= 1}
            className="p-1 rounded bg-surface-elevated hover:bg-surface-hover text-slate-300 hover:text-white transition-colors disabled:opacity-30"
            title="Próximo Vídeo"
          >
            <SkipForward className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={toggleMute}
            className="p-1 rounded text-slate-300 hover:text-white hover:bg-surface-hover transition-colors"
            title={isMuted ? 'Desmutar' : 'Mutar'}
          >
            {isMuted || playerVolume === 0 ? <VolumeX className="w-3.5 h-3.5 text-rose-400" /> : <Volume2 className="w-3.5 h-3.5 text-sky-400" />}
          </button>

          <div className="h-3 w-[1px] bg-border mx-1" />

          <button
            type="button"
            onClick={() => setIsCollapsed(false)}
            className="flex items-center gap-1 text-[11px] px-2 py-0.5 rounded bg-surface-elevated hover:bg-surface-hover text-slate-300 hover:text-white transition-colors border border-border"
            title="Expandir barra de reprodução"
          >
            <ChevronUp className="w-3.5 h-3.5 text-sky-400" />
            <span className="hidden sm:inline">Expandir</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full max-w-3xl bg-surface/95 backdrop-blur-xl border border-border/90 rounded-2xl p-2.5 shadow-2xl flex flex-col gap-1.5 select-none z-30 transition-all">
      {/* Linha superior: Informação do vídeo atual e atalhos rápidos */}
      <div className="flex items-center justify-between text-xs px-1">
        <div className="flex items-center gap-2 min-w-0">
          <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-primary/20 text-primary-light">
            {selectedIndex >= 0 ? `${selectedIndex + 1} / ${totalVideos}` : '1 / 1'}
          </span>
          <span className="truncate font-semibold text-slate-200 text-xs max-w-[260px] md:max-w-md" title={selectedVideo?.originalName}>
            {selectedVideo?.originalName || 'Nenhum vídeo selecionado'}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {trimEnabled && (trimStart > 0 || trimEnd > 0) && (
            <span
              className="hidden sm:flex items-center gap-1 font-mono text-[10px] px-2 py-0.5 rounded-full bg-emerald-950/80 text-emerald-300 border border-emerald-500/40"
              title={`Corte nas pontas ativado: -${trimStart.toFixed(1)}s no início e -${trimEnd.toFixed(1)}s no final`}
            >
              <Scissors className="w-3 h-3" />
              <span>Corte: -{trimStart.toFixed(1)}s / -{trimEnd.toFixed(1)}s</span>
            </span>
          )}

          {activeSettings.speed !== 1 && (
            <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/40">
              {activeSettings.speed.toFixed(2)}x
            </span>
          )}

          <button
            type="button"
            onClick={() => setIsCollapsed(true)}
            className="p-1 rounded text-slate-400 hover:text-white hover:bg-surface-hover transition-colors ml-1"
            title="Minimizar barra para liberar visão do canvas"
          >
            <ChevronDown className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Linha do tempo (Scrubber / Linha do tempo interativa) */}
      <div className="flex items-center gap-3">
        <span className="font-mono text-[11px] font-semibold text-sky-400 tabular-nums min-w-[55px]">
          {formatSeconds(currentTime)}
        </span>

        <div
          ref={progressRef}
          onClick={handleSeekClick}
          onMouseEnter={() => setIsHoveringBar(true)}
          onMouseLeave={() => {
            setIsHoveringBar(false);
            setHoverTime(null);
          }}
          onMouseMove={handleMouseMove}
          className="relative flex-1 h-3 flex items-center cursor-pointer group py-1"
        >
          {/* Trilha base */}
          <div className="w-full h-1.5 bg-surface-elevated group-hover:h-2 rounded-full overflow-hidden relative border border-white/5 transition-all">
            {/* Faixa cortada no início (vermelho/âmbar discreto) */}
            {trimStartPct > 0 && (
              <div
                className="absolute left-0 top-0 bottom-0 bg-rose-500/35 border-r border-rose-400/80 z-10"
                style={{ width: `${trimStartPct}%` }}
                title={`Corte no início: ${trimStart.toFixed(1)}s`}
              />
            )}

            {/* Faixa cortada no fim */}
            {trimEndPct > 0 && (
              <div
                className="absolute right-0 top-0 bottom-0 bg-rose-500/35 border-l border-rose-400/80 z-10"
                style={{ width: `${trimEndPct}%` }}
                title={`Corte no fim: ${trimEnd.toFixed(1)}s`}
              />
            )}

            {/* Progresso reproduzido */}
            <div
              className="h-full bg-gradient-to-r from-primary to-sky-400 rounded-full relative transition-all"
              style={{ width: `${progressPct}%` }}
            />
          </div>

          {/* Marcador (Handle) de arrasto da linha do tempo */}
          <div
            className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3.5 h-3.5 rounded-full bg-white shadow-md border-2 border-primary group-hover:scale-125 transition-transform pointer-events-none"
            style={{ left: `${progressPct}%` }}
          />

          {/* Tooltip de tempo ao passar o mouse */}
          {isHoveringBar && hoverTime !== null && (
            <div
              className="absolute -top-7 -translate-x-1/2 bg-slate-900 border border-slate-700 px-1.5 py-0.5 rounded text-[10px] font-mono font-bold text-white shadow pointer-events-none"
              style={{ left: `${(hoverTime / (effectiveDuration || 1)) * 100}%` }}
            >
              {formatSeconds(hoverTime)}
            </div>
          )}
        </div>

        <span className="font-mono text-[11px] font-medium text-slate-400 tabular-nums min-w-[55px] text-right">
          {formatSeconds(effectiveDuration)}
        </span>
      </div>

      {/* Linha inferior: Botões Voltar, Play/Pause, Próximo, Volume */}
      <div className="flex items-center justify-between pt-1">
        {/* Bloco Esquerdo: Reiniciar / Voltar 5s */}
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => seekTo(0)}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-surface-hover transition-colors"
            title="Reiniciar vídeo do início"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Bloco Central: Voltar (Anterior), Play/Pause, Próximo */}
        <div className="flex items-center gap-2">
          {/* Botão de Vídeo Anterior */}
          <button
            type="button"
            onClick={prevVideo}
            disabled={totalVideos <= 1}
            className="flex items-center justify-center p-2 rounded-xl bg-surface-elevated hover:bg-surface-hover text-slate-300 hover:text-white border border-border transition-all disabled:opacity-30 disabled:pointer-events-none"
            title="Vídeo Anterior (Shift+Esquerda)"
          >
            <SkipBack className="w-4 h-4" />
          </button>

          {/* Botão Play / Pause Principal */}
          <button
            type="button"
            onClick={togglePlay}
            className="flex items-center justify-center w-11 h-11 rounded-2xl bg-primary hover:bg-primary-hover text-white shadow-lg shadow-primary/30 transition-all hover:scale-105 active:scale-95"
            title={isPlaying ? 'Pausar vídeo (Espaço)' : 'Reproduzir vídeo (Espaço)'}
          >
            {isPlaying ? <Pause className="w-5 h-5 fill-white" /> : <Play className="w-5 h-5 fill-white translate-x-0.5" />}
          </button>

          {/* Botão de Próximo Vídeo */}
          <button
            type="button"
            onClick={nextVideo}
            disabled={totalVideos <= 1}
            className="flex items-center justify-center p-2 rounded-xl bg-surface-elevated hover:bg-surface-hover text-slate-300 hover:text-white border border-border transition-all disabled:opacity-30 disabled:pointer-events-none"
            title="Próximo Vídeo (Shift+Direita)"
          >
            <SkipForward className="w-4 h-4" />
          </button>
        </div>

        {/* Bloco Direito: Controle de Volume e Mudo durante a edição */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleMute}
            className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-surface-hover transition-colors"
            title={isMuted ? 'Desmutar áudio' : 'Mutar áudio'}
          >
            {isMuted || playerVolume === 0 ? (
              <VolumeX className="w-4 h-4 text-rose-400" />
            ) : (
              <Volume2 className="w-4 h-4 text-sky-400" />
            )}
          </button>

          <input
            type="range"
            min="0"
            max="1"
            step="0.05"
            value={isMuted ? 0 : playerVolume}
            aria-label="Volume do player"
            onChange={(e) => setPlayerVolume(parseFloat(e.target.value))}
            className="w-16 md:w-20 h-1.5 bg-surface-elevated rounded-lg appearance-none cursor-pointer accent-sky-400"
            title={`Volume: ${Math.round((isMuted ? 0 : playerVolume) * 100)}%`}
          />
        </div>
      </div>
    </div>
  );
};
